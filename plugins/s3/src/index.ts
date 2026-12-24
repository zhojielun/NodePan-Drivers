/**
 * S3-compatible object storage driver (AWS S3, MinIO, Backblaze B2, Wasabi, Aliyun OSS,
 * Tencent COS, Qiniu Kodo, DogeCloud, R2 via its S3 API, …).
 *
 * Like R2, directories are key prefixes; empty directories are `<dir>/` marker objects.
 */
import { AwsClient, AwsV4Signer } from "aws4fetch";
import { DriverError, defineDriver, errorFromStatus, fileBody, mimeFromName, notFound, sizedBody, type Driver, type Obj } from "@cf-pan/sdk";

interface Config {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  prefix: string;
  forcePathStyle: boolean;
  customHost: string;
  signExpiry: number;
}

export default defineDriver<Config>({
  manifest: {
    name: "s3",
    displayName: "S3 Compatible",
    version: "1.0.0",
    sdk: 1,
    description: "Any S3-compatible object storage: AWS S3, MinIO, Backblaze B2, Wasabi, Aliyun OSS, Tencent COS, Qiniu, DogeCloud…",
    openlist: ["S3", "Doge"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "endpoint", label: "Endpoint", type: "url", required: true, placeholder: "https://s3.us-east-1.amazonaws.com" },
      { key: "region", label: "Region", type: "string", default: "auto", help: "Use `auto` for R2, `us-east-1` if the provider ignores regions." },
      { key: "bucket", label: "Bucket", type: "string", required: true },
      { key: "accessKeyId", label: "Access key ID", type: "string", required: true },
      { key: "secretAccessKey", label: "Secret access key", type: "password", required: true },
      { key: "prefix", label: "Key prefix", type: "string", default: "", help: "Only show objects under this prefix." },
      { key: "forcePathStyle", label: "Path-style addressing", type: "boolean", default: true, help: "`endpoint/bucket/key` instead of `bucket.endpoint/key`. Required by MinIO and most self-hosted servers." },
      { key: "customHost", label: "Custom download host", type: "url", default: "", placeholder: "https://cdn.example.com", help: "Public/CDN base URL for downloads. When set, links are `customHost/key` (unsigned)." },
      { key: "signExpiry", label: "Presigned URL lifetime (seconds)", type: "number", default: 3600 },
    ],
  },

  create(ctx) {
    const c = ctx.config;
    if (!c.endpoint || !c.bucket) throw new DriverError("INVALID_CONFIG", "endpoint and bucket are required");
    const credentials = { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region || "auto", service: "s3" };
    /** For signing only: its own `fetch()` uses the global one, which would bypass the mount's proxy. */
    const aws = new AwsClient(credentials);
    const endpoint = new URL(c.endpoint.replace(/\/+$/, ""));
    const bucketBase = c.forcePathStyle !== false
      ? `${endpoint.origin}${endpoint.pathname.replace(/\/+$/, "")}/${c.bucket}`
      : `${endpoint.protocol}//${c.bucket}.${endpoint.host}${endpoint.pathname.replace(/\/+$/, "")}`;
    const base = (c.prefix ?? "").replace(/^\/+|\/+$/g, "");
    const expiry = Number(c.signExpiry) || 3600;

    const key = (path: string) => [base, path.replace(/^\/+/, "")].filter(Boolean).join("/");
    const dirKey = (path: string) => {
      const k = key(path);
      return k ? k + "/" : "";
    };
    const p = (o: Obj) => o.path ?? "/";
    const objUrl = (k: string, query = "") => `${bucketBase}/${encodeKey(k)}${query}`;

    type Init = { method?: string; headers?: Record<string, string>; body?: BodyInit };

    /** Send a signed request; when the provider is overloaded, try again unless the body can only be sent once. */
    async function send(url: string, { method = "GET", headers, body }: Init = {}): Promise<Response> {
      for (let attempt = 0; ; attempt++) {
        const signed = await new AwsV4Signer({ ...credentials, method, url, headers: { "x-amz-content-sha256": "UNSIGNED-PAYLOAD", ...headers } }).sign();
        const res = await ctx.fetch(signed.url.toString(), { method, headers: signed.headers, body });
        if ((res.status < 500 && res.status !== 429) || attempt === 3 || body instanceof ReadableStream) return res;
        await res.body?.cancel();
        await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
      }
    }

    async function s3(url: string, init: Init = {}): Promise<Response> {
      const res = await send(url, init);
      if (!res.ok) {
        const text = await res.text();
        const msg = unescapeXml(tag(text, "Message")) || tag(text, "Code") || text.slice(0, 300) || res.statusText;
        throw errorFromStatus(res.status, msg);
      }
      return res;
    }

    async function listPage(prefix: string, delimiter: boolean, token?: string, max?: number) {
      const qs = new URLSearchParams({ "list-type": "2", prefix });
      if (delimiter) qs.set("delimiter", "/");
      if (token) qs.set("continuation-token", token);
      if (max) qs.set("max-keys", String(max));
      // URLSearchParams writes spaces as "+", which strict servers take for a plus sign.
      const xml = await (await s3(`${bucketBase}/?${qs.toString().replace(/\+/g, "%20")}`)).text();
      // Web pages and other services may well answer 200, too.
      if (!/<ListBucketResult[\s>]/.test(xml)) throw new DriverError("UPSTREAM", "the endpoint did not answer like an S3 service: check the endpoint and path-style addressing");
      return {
        objects: tags(xml, "Contents").map((x) => ({
          key: unescapeXml(tag(x, "Key")),
          size: Number(tag(x, "Size") || 0),
          modified: seconds(tag(x, "LastModified")),
          etag: unescapeXml(tag(x, "ETag")).replace(/"/g, ""),
        })),
        prefixes: tags(xml, "CommonPrefixes").map((x) => unescapeXml(tag(x, "Prefix"))),
        next: tag(xml, "IsTruncated") === "true" ? unescapeXml(tag(xml, "NextContinuationToken")) : undefined,
      };
    }

    async function* walk(prefix: string) {
      let token: string | undefined;
      do {
        const r = await listPage(prefix, false, token);
        yield* r.objects;
        token = r.next;
      } while (token);
    }

    async function copyOne(from: string, to: string) {
      // Folder markers are empty; some servers (SeaweedFS) cannot copy them.
      if (from.endsWith("/")) {
        await s3(objUrl(to), { method: "PUT", headers: { "content-length": "0" }, body: "" });
        return;
      }
      const source = `/${c.bucket}/${encodeKey(from)}`;
      const res = await s3(objUrl(to), { method: "PUT", headers: { "x-amz-copy-source": source } });
      const body = await res.text();
      // CopyObject can return 200 with an <Error> body.
      if (/<Error>/.test(body)) throw new DriverError("UPSTREAM", tag(body, "Message") || "copy failed");
    }

    async function deleteKeys(keys: string[]) {
      for (let i = 0; i < keys.length; i += 1000) {
        const batch = keys.slice(i, i + 1000);
        const xml = `<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>${batch
          .map((k) => `<Object><Key>${escapeXml(k)}</Key></Object>`)
          .join("")}</Delete>`;
        const md5 = await crypto.subtle.digest("MD5", new TextEncoder().encode(xml));
        await s3(`${bucketBase}/?delete`, {
          method: "POST",
          headers: { "content-type": "application/xml", "content-md5": btoa(String.fromCharCode(...new Uint8Array(md5))) },
          body: xml,
        });
      }
    }

    /** `keys` = everything below the folder `dir`, a key that ends in "/". */
    async function deleteFolder(dir: string, keys: string[]) {
      // Servers that keep real folders only remove empty ones: contents first.
      const inward = (list: Iterable<string>) => [...list].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
      await deleteKeys(inward(keys));
      const left = await send(objUrl(dir), { method: "HEAD" });
      if (!left.ok) return;
      // They may also have folders that were never listed as keys.
      const folders = new Set([dir]);
      for (const k of keys) for (let i = k.indexOf("/", dir.length); i > 0; i = k.indexOf("/", i + 1)) folders.add(k.slice(0, i + 1));
      await deleteKeys(inward(folders));
    }

    async function copyTree(src: string, dst: string, deleteSource: boolean, isDir: boolean) {
      if (!isDir) {
        await copyOne(key(src), key(dst));
        if (deleteSource) await deleteKeys([key(src)]);
        return;
      }
      const from = dirKey(src);
      const to = dirKey(dst);
      const moved: string[] = [];
      for await (const o of walk(from)) {
        await copyOne(o.key, to + o.key.slice(from.length));
        moved.push(o.key);
      }
      if (!moved.length) throw notFound(src);
      if (deleteSource) await deleteFolder(from, moved);
    }

    const driver: Driver = {
      async check() {
        await listPage(dirKey("/"), true, undefined, 1);
      },

      async list(dir) {
        const prefix = dirKey(p(dir));
        const out: Obj[] = [];
        let token: string | undefined;
        do {
          const r = await listPage(prefix, true, token);
          for (const d of r.prefixes) out.push({ name: d.slice(prefix.length, -1), size: 0, isDir: true });
          for (const o of r.objects) {
            const name = o.key.slice(prefix.length);
            if (!name || name.endsWith("/")) continue;
            out.push({ name, size: o.size, isDir: false, modified: o.modified, mime: mimeFromName(name), ...version(o.etag) });
          }
          token = r.next;
        } while (token);
        return out;
      },

      async get(path) {
        if (path === "/") return { name: "", size: 0, isDir: true };
        const name = path.slice(path.lastIndexOf("/") + 1);
        const res = await send(objUrl(key(path)), { method: "HEAD" });
        if (res.ok) {
          return {
            name,
            size: Number(res.headers.get("content-length") ?? 0),
            isDir: false,
            modified: seconds(res.headers.get("last-modified") ?? ""),
            ...version((res.headers.get("etag") ?? "").replace(/"/g, "")),
            mime: res.headers.get("content-type") ?? mimeFromName(name),
          };
        }
        if (res.status !== 404 && res.status !== 403) throw errorFromStatus(res.status, res.statusText);
        if (res.status === 403) {
          // Some services answer this for missing files, but it also comes when a file may not be read,
          // e.g. because a daily limit is used up. Reading it then tells the reason.
          const [o] = (await listPage(key(path), false, undefined, 1)).objects;
          if (o?.key === key(path)) return { name, size: o.size, isDir: false, modified: o.modified, mime: mimeFromName(name), ...version(o.etag) };
        }
        const r = await listPage(dirKey(path), false, undefined, 1);
        return r.objects.length ? { name, size: 0, isDir: true } : null;
      },

      async link(file, { disposition }) {
        const k = key(p(file));
        if (c.customHost) return { url: `${c.customHost.replace(/\/+$/, "")}/${encodeKey(k)}` };
        const u = new URL(objUrl(k));
        u.searchParams.set("X-Amz-Expires", String(expiry));
        if (disposition) u.searchParams.set("response-content-disposition", disposition);
        const signed = await aws.sign(u.toString(), { method: "GET", aws: { signQuery: true } });
        // As in listPage().
        const [path, query] = signed.url.split("?");
        return { url: `${path}?${query.replace(/\+/g, "%20")}`, expiresAt: Date.now() + expiry * 1000 - 60_000 };
      },

      async mkdir(parent, name) {
        await s3(objUrl(dirKey(joinRel(p(parent), name))), { method: "PUT", headers: { "content-length": "0" }, body: "" });
      },

      async rename(obj, newName) {
        const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
        await copyTree(p(obj), joinRel(parent, newName), true, obj.isDir);
      },

      async move(obj, dst) {
        await copyTree(p(obj), joinRel(p(dst), obj.name), true, obj.isDir);
      },

      async copy(obj, dst) {
        await copyTree(p(obj), joinRel(p(dst), obj.name), false, obj.isDir);
      },

      async remove(obj) {
        if (!obj.isDir) return deleteKeys([key(p(obj))]);
        const keys: string[] = [];
        for await (const o of walk(dirKey(p(obj)))) keys.push(o.key);
        await deleteFolder(dirKey(p(obj)), keys);
      },

      async put(dir, file) {
        const { body } = await fileBody(file);
        await s3(objUrl(key(joinRel(p(dir), file.name))), {
          method: "PUT",
          headers: { "content-type": file.mime || mimeFromName(file.name) },
          body,
        });
      },

      multipart: {
        async init(dir, name, _size, mime) {
          const res = await s3(objUrl(key(joinRel(p(dir), name)), "?uploads"), {
            method: "POST",
            headers: { "content-type": mime || mimeFromName(name) },
          });
          const uploadId = tag(await res.text(), "UploadId");
          if (!uploadId) throw new DriverError("UPSTREAM", "no UploadId in response");
          return { uploadId: unescapeXml(uploadId), partSize: 20 * 1024 * 1024 };
        },
        async part(dir, name, uploadId, partNumber, body, size) {
          const q = `?partNumber=${partNumber}&uploadId=${encodeURIComponent(uploadId)}`;
          const res = await s3(objUrl(key(joinRel(p(dir), name)), q), { method: "PUT", body: (await sizedBody(body, size)).body });
          const etag = res.headers.get("etag");
          if (!etag) throw new DriverError("UPSTREAM", "no ETag for uploaded part (check bucket CORS ExposeHeaders)");
          return { etag };
        },
        async complete(dir, name, uploadId, parts) {
          const xml = `<CompleteMultipartUpload>${[...parts]
            .sort((a, b) => a.partNumber - b.partNumber)
            .map((x) => `<Part><PartNumber>${x.partNumber}</PartNumber><ETag>${escapeXml(x.etag)}</ETag></Part>`)
            .join("")}</CompleteMultipartUpload>`;
          const res = await s3(objUrl(key(joinRel(p(dir), name)), `?uploadId=${encodeURIComponent(uploadId)}`), {
            method: "POST",
            headers: { "content-type": "application/xml" },
            body: xml,
          });
          const text = await res.text();
          if (/<Error>/.test(text)) throw new DriverError("UPSTREAM", tag(text, "Message") || "complete failed");
        },
        async abort(dir, name, uploadId) {
          await s3(objUrl(key(joinRel(p(dir), name)), `?uploadId=${encodeURIComponent(uploadId)}`), { method: "DELETE" });
        },
      },
    };
    return driver;
  },
});

/** Lists have milliseconds, HEAD replies don't: use what both can tell. */
const seconds = (date: string) => Math.floor(Date.parse(date) / 1000) * 1000 || undefined;

/** The ETag of an object uploaded in one piece is usually its MD5; of others it contains a dash. */
const version = (etag: string) => (etag ? { etag, hash: /^[0-9a-f]{32}$/i.test(etag) ? { md5: etag } : undefined } : {});

function joinRel(dir: string, name: string) {
  return (dir === "/" ? "" : dir) + "/" + name;
}

/** RFC 3986 encoding per key segment (S3 canonical form). */
export function encodeKey(k: string) {
  return k
    .split("/")
    .map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase()))
    .join("/");
}

function tags(xml: string, name: string): string[] {
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g");
  const out: string[] = [];
  for (let m; (m = re.exec(xml)); ) out.push(m[1]);
  return out;
}

function tag(xml: string, name: string): string {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : "";
}

function unescapeXml(s: string) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
