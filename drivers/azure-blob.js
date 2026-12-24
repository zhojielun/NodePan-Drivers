import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);

// packages/sdk/src/errors.ts
var STATUS = {
  NOT_FOUND: 404,
  ALREADY_EXISTS: 409,
  NOT_SUPPORTED: 501,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  INVALID_CONFIG: 400,
  RATE_LIMITED: 429,
  UPSTREAM: 502,
  INTERNAL: 500
};
var DriverError = class _DriverError extends Error {
  code;
  status;
  constructor(code, message) {
    super(`${code}: ${message ?? code.toLowerCase().replace(/_/g, " ")}`);
    this.name = "DriverError";
    this.code = code;
    this.status = STATUS[code];
  }
  get detail() {
    return this.message.slice(this.code.length + 2);
  }
  /** Installed drivers bring their own copy of this class: errors of both count as the same. */
  static [Symbol.hasInstance](err) {
    if (Function.prototype[Symbol.hasInstance].call(this, err)) return true;
    return this === _DriverError && err instanceof Error && err.name === "DriverError" && String(err.code) in STATUS;
  }
  static from(err) {
    if (Function.prototype[Symbol.hasInstance].call(_DriverError, err)) return err;
    const msg = err instanceof Error ? err.message : String(err);
    const m = /^([A-Z_]+): ([\s\S]*)$/.exec(msg);
    if (m && m[1] in STATUS) return new _DriverError(m[1], m[2]);
    return new _DriverError("INTERNAL", msg);
  }
};
function errorFromStatus(status, message) {
  if (status === 404) return new DriverError("NOT_FOUND", message);
  if (status === 401) return new DriverError("UNAUTHORIZED", message);
  if (status === 403) return new DriverError("FORBIDDEN", message);
  if (status === 409 || status === 412) return new DriverError("ALREADY_EXISTS", message);
  if (status === 429) return new DriverError("RATE_LIMITED", message);
  return new DriverError("UPSTREAM", `HTTP ${status}: ${message}`);
}

// packages/sdk/src/utils.ts
var MIME = {
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  htm: "text/html",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
  json: "application/json",
  xml: "application/xml",
  csv: "text/csv",
  yaml: "text/yaml",
  yml: "text/yaml",
  log: "text/plain",
  ts: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  bmp: "image/bmp",
  avif: "image/avif",
  heic: "image/heic",
  mp4: "video/mp4",
  webm: "video/webm",
  mkv: "video/x-matroska",
  mov: "video/quicktime",
  m3u8: "application/vnd.apple.mpegurl",
  mp3: "audio/mpeg",
  flac: "audio/flac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  pdf: "application/pdf",
  zip: "application/zip",
  gz: "application/gzip",
  tar: "application/x-tar",
  "7z": "application/x-7z-compressed",
  rar: "application/vnd.rar",
  apk: "application/vnd.android.package-archive",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  wasm: "application/wasm"
};
function mimeFromName(name) {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return MIME[ext] ?? "application/octet-stream";
}
async function sizedBody(stream, size) {
  if (size < 0) {
    const buf = await new Response(stream).arrayBuffer();
    return { body: buf, size: buf.byteLength };
  }
  const fl = new FixedLengthStream(size);
  stream.pipeTo(fl.writable).catch(() => {
  });
  return { body: fl.readable, size };
}
var fileBody = (file) => sizedBody(file.stream, file.size);

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;
var bytes = (d) => typeof d === "string" ? enc.encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}
function fromBase64(s) {
  const n = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(n + "===".slice((n.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/azure-blob/src/xml.ts
function tags(xml, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "g");
  const out = [];
  for (let m; m = re.exec(xml); ) out.push(m[1]);
  return out;
}
function tag(xml, name) {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : "";
}
function unescapeXml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
}

// plugins/azure-blob/src/index.ts
var API_VERSION = "2023-11-03";
var SAS_VERSION = "2022-11-02";
var MAX_BATCH = 128;
var PART_SIZE = 16 * 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "azure-blob",
    displayName: "Azure Blob Storage",
    version: "1.0.0",
    sdk: 1,
    description: "Microsoft Azure Blob Storage container (Shared Key auth, SAS download links).",
    openlist: ["Azure Blob Storage"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder inside the container used as the mount root." },
      {
        key: "endpoint",
        label: "Endpoint",
        type: "string",
        required: true,
        default: "https://<accountname>.blob.core.windows.net/",
        help: "e.g. https://accountname.blob.core.windows.net/. The full endpoint URL for Azure Storage, including the unique storage account name (3 ~ 24 numbers and lowercase letters only)."
      },
      {
        key: "accessKey",
        label: "Access key",
        type: "password",
        required: true,
        help: "The access key for Azure Storage, used for authentication. [Docs](https://learn.microsoft.com/azure/storage/common/storage-account-keys-manage)"
      },
      {
        key: "containerName",
        label: "Container name",
        type: "string",
        required: true,
        help: "The name of the container in Azure Storage (created in the Azure portal). [Docs](https://learn.microsoft.com/azure/storage/blobs/blob-containers-portal)"
      },
      { key: "signUrlExpire", label: "SAS URL expiry (hours)", type: "number", default: 4, help: "The expiration time for SAS URLs, in hours." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const account = extractAccountName(c.endpoint ?? "");
    if (!/^[a-z0-9]+$/.test(account)) {
      throw new DriverError("INVALID_CONFIG", "invalid storage account name: must be chars of lowercase letters or numbers only");
    }
    const container = (c.containerName ?? "").replace(/^[/ \\]+|[/ \\]+$/g, "");
    if (!container) throw new DriverError("INVALID_CONFIG", "container name cannot be empty");
    if (!c.accessKey) throw new DriverError("INVALID_CONFIG", "access key is required");
    let endpoint = c.endpoint.trim();
    if (endpoint === account) endpoint = `https://${account}.blob.core.windows.net/`;
    const ep = new URL(endpoint);
    const origin = ep.origin;
    const epPath = ep.pathname.replace(/\/+$/, "");
    const keyBytes = fromBase64(c.accessKey.trim());
    const base = (c.rootPath ?? "").replace(/^\/+|\/+$/g, "");
    const expireHours = Number(c.signUrlExpire) || 4;
    const blobName = (path) => [base, path.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
    const dirPrefix = (path) => {
      const k = blobName(path);
      return k ? k + "/" : "";
    };
    const p = (o) => o.path ?? "/";
    const containerPath = `${epPath}/${container}`;
    const blobPath = (name) => `${containerPath}/${encodeBlob(name)}`;
    async function sign(s) {
      return toBase64(await hmac("SHA-256", keyBytes, s));
    }
    async function authHeaders(method, path, query, headers, contentLength) {
      const h = {};
      for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = v;
      h["x-ms-date"] = (/* @__PURE__ */ new Date()).toUTCString();
      h["x-ms-version"] = API_VERSION;
      const msHeaders = Object.keys(h).filter((k) => k.startsWith("x-ms-")).sort().map((k) => `${k}:${h[k].trim()}
`).join("");
      let resource = `/${account}${path || "/"}`;
      for (const k of Object.keys(query).map((x) => x.toLowerCase()).sort()) resource += `
${k}:${query[k]}`;
      const toSign = [
        method,
        h["content-encoding"] ?? "",
        h["content-language"] ?? "",
        contentLength > 0 ? String(contentLength) : "",
        h["content-md5"] ?? "",
        h["content-type"] ?? "",
        "",
        // Date (x-ms-date is used instead)
        h["if-modified-since"] ?? "",
        h["if-match"] ?? "",
        h["if-none-match"] ?? "",
        h["if-unmodified-since"] ?? "",
        h["range"] ?? ""
      ].join("\n") + "\n" + msHeaders + resource;
      h["authorization"] = `SharedKey ${account}:${await sign(toSign)}`;
      return h;
    }
    async function request(method, path, opts = {}) {
      const query = opts.query ?? {};
      const qs = Object.entries(query).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
      const headers = await authHeaders(method, path, query, opts.headers ?? {}, opts.length ?? 0);
      const res = await ctx.fetch(`${origin}${path}${qs ? "?" + qs : ""}`, { method, headers, body: opts.body });
      if (!res.ok && !opts.allow?.includes(res.status)) {
        const text = method === "HEAD" ? "" : await res.text();
        const code = tag(text, "Code");
        const msg = tag(text, "Message").split("\n")[0] || code || res.statusText;
        if (code === "ContainerAlreadyExists" || code === "BlobAlreadyExists") throw new DriverError("ALREADY_EXISTS", msg);
        if (code === "AuthenticationFailed") throw new DriverError("UNAUTHORIZED", msg);
        throw errorFromStatus(res.status, msg);
      }
      return res;
    }
    async function sasUrl(name, hours) {
      const fmt = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
      const st = fmt(new Date(Date.now() - 1e4));
      const se = fmt(new Date(Date.now() + hours * 36e5));
      const toSign = [
        "r",
        // sp
        st,
        se,
        `/blob/${account}/${container}/${name}`,
        "",
        // si
        "",
        // sip
        "",
        // spr
        SAS_VERSION,
        "b",
        // sr
        "",
        // snapshot time
        "",
        // encryption scope
        "",
        // rscc
        "",
        // rscd
        "",
        // rsce
        "",
        // rscl
        ""
        // rsct
      ].join("\n");
      const sig = await sign(toSign);
      const qs = new URLSearchParams({ sv: SAS_VERSION, st, se, sr: "b", sp: "r", sig });
      return `${origin}${blobPath(name)}?${qs}`;
    }
    function parseBlobs(xml) {
      const blobs = tags(xml, "Blob").map((b) => {
        const props = tag(b, "Properties");
        const meta = tag(b, "Metadata");
        return {
          name: readName(b),
          size: Number(tag(props, "Content-Length") || 0),
          modified: Date.parse(tag(props, "Last-Modified")) || void 0,
          created: Date.parse(tag(props, "Creation-Time")) || void 0,
          contentType: unescapeXml(tag(props, "Content-Type")),
          md5: tag(props, "Content-MD5"),
          isFolderMeta: tag(meta, "hdi_isfolder") === "true" || tag(meta, "is_directory").toLowerCase() === "true" || Number(tag(props, "Content-Length") || 0) === 0 && ["application/directory", "directory"].includes(tag(props, "Content-Type").toLowerCase())
        };
      });
      const prefixes = tags(xml, "BlobPrefix").map(readName);
      return { blobs, prefixes, next: unescapeXml(tag(xml, "NextMarker")) };
    }
    async function listPage(prefix, delimiter, marker, max) {
      const query = { comp: "list", restype: "container", prefix };
      if (delimiter) query.delimiter = "/";
      else query.include = "metadata";
      if (marker) query.marker = marker;
      if (max) query.maxresults = String(max);
      const xml = await (await request("GET", containerPath, { query })).text();
      return parseBlobs(xml);
    }
    async function flatten(prefix) {
      const out = [];
      let marker = "";
      do {
        const r = await listPage(prefix, false, marker);
        out.push(...r.blobs);
        marker = r.next;
      } while (marker);
      return out;
    }
    const isDirectory = (b) => b.name.endsWith("/") || b.isFolderMeta;
    async function mkDirMarker(name) {
      const marker = name.endsWith("/") ? name : name + "/";
      await request("PUT", blobPath(marker), {
        headers: { "x-ms-blob-type": "BlockBlob", "x-ms-meta-hdi_isfolder": "true" },
        body: new Uint8Array(0)
      });
    }
    async function copyFile(src, dst) {
      await request("PUT", blobPath(dst), {
        headers: { "x-ms-copy-source": await sasUrl(src, expireHours) },
        body: new Uint8Array(0)
      });
    }
    async function deleteBlob(name, ignoreMissing) {
      await request("DELETE", blobPath(name), { allow: ignoreMissing ? [404] : [] });
    }
    async function batchDelete(names) {
      for (let i = 0; i < names.length; i += MAX_BATCH) {
        const batch = names.slice(i, i + MAX_BATCH);
        if (batch.length === 1) {
          await deleteBlob(batch[0], true);
          continue;
        }
        const boundary = `batch_${crypto.randomUUID()}`;
        const parts = [];
        for (let j = 0; j < batch.length; j++) {
          const path = blobPath(batch[j]);
          const h = await authHeaders("DELETE", path, {}, {}, 0);
          const lines = [
            `--${boundary}`,
            "Content-Type: application/http",
            "Content-Transfer-Encoding: binary",
            `Content-ID: ${j}`,
            "",
            `DELETE ${path} HTTP/1.1`,
            ...Object.entries(h).map(([k, v]) => `${k}: ${v}`),
            "Content-Length: 0",
            ""
          ];
          parts.push(lines.join("\r\n") + "\r\n");
        }
        const body = new TextEncoder().encode(parts.join("") + `--${boundary}--\r
`);
        const res = await request("POST", containerPath, {
          query: { restype: "container", comp: "batch" },
          headers: { "content-type": `multipart/mixed; boundary=${boundary}` },
          body,
          length: body.byteLength
        });
        const text = await res.text();
        for (const m of text.matchAll(/HTTP\/1\.1 (\d{3})[^\r\n]*/g)) {
          const status = Number(m[1]);
          if (status >= 300 && status !== 404) throw errorFromStatus(status, `batch delete failed: ${m[0]}`);
        }
      }
    }
    async function deleteFolder(path) {
      const prefix = dirPrefix(path);
      const blobs = await flatten(prefix);
      const files = blobs.filter((b) => !isDirectory(b)).map((b) => b.name);
      if (files.length) await batchDelete(files);
      const byDepth = /* @__PURE__ */ new Map();
      for (const b of blobs) {
        if (!isDirectory(b)) continue;
        const depth = b.name.replace(/\/$/, "").split("/").length;
        byDepth.set(depth, [...byDepth.get(depth) ?? [], b.name]);
      }
      for (const depth of [...byDepth.keys()].sort((a, b) => b - a)) await batchDelete(byDepth.get(depth));
      const own = prefix.replace(/\/$/, "");
      const res = await request("DELETE", blobPath(own), { allow: [404] });
      if (res.status === 404) await deleteBlob(prefix, true);
    }
    async function copyTree(obj, dstPath, deleteSource) {
      if (!obj.isDir) {
        await copyFile(blobName(p(obj)), blobName(dstPath));
        if (deleteSource) await deleteBlob(blobName(p(obj)), true);
        return;
      }
      const src = dirPrefix(p(obj));
      const dst = dirPrefix(dstPath);
      const blobs = await flatten(src);
      for (const b of blobs) {
        if (b.name === src) continue;
        const target = dst + b.name.slice(src.length);
        if (isDirectory(b)) await mkDirMarker(target);
        else await copyFile(b.name, target);
      }
      if (!blobs.length || blobs.every((b) => b.name === src)) await mkDirMarker(dst);
      if (deleteSource) await deleteFolder(p(obj));
    }
    const toObj = (b, name) => ({
      name,
      size: b.size,
      isDir: false,
      modified: b.modified,
      created: b.created,
      mime: b.contentType || mimeFromName(name),
      hash: b.md5 ? { md5: toHex(fromBase64(b.md5)) } : void 0
    });
    const driver = {
      async init() {
        const res = await request("PUT", containerPath, { query: { restype: "container" }, body: new Uint8Array(0), allow: [409] });
        await res.body?.cancel();
      },
      async list(dir) {
        const prefix = dirPrefix(p(dir));
        const out = [];
        let marker = "";
        do {
          const r = await listPage(prefix, true, marker);
          for (const d of r.prefixes) out.push({ name: d.slice(prefix.length).replace(/\/$/, ""), size: 0, isDir: true });
          for (const b of r.blobs) {
            if (b.name.endsWith("/")) continue;
            out.push(toObj(b, b.name.slice(prefix.length)));
          }
          marker = r.next;
        } while (marker);
        return out.filter((o) => o.name);
      },
      async get(path) {
        if (path === "/") return { name: "", size: 0, isDir: true };
        const name = path.slice(path.lastIndexOf("/") + 1);
        const res = await request("HEAD", blobPath(blobName(path)), { allow: [404] });
        if (res.ok && res.headers.get("x-ms-meta-hdi_isfolder") !== "true") {
          const md5 = res.headers.get("content-md5");
          return {
            name,
            size: Number(res.headers.get("content-length") ?? 0),
            isDir: false,
            modified: Date.parse(res.headers.get("last-modified") ?? "") || void 0,
            created: Date.parse(res.headers.get("x-ms-creation-time") ?? "") || void 0,
            mime: res.headers.get("content-type") || mimeFromName(name),
            hash: md5 ? { md5: toHex(fromBase64(md5)) } : void 0
          };
        }
        if (res.ok) return { name, size: 0, isDir: true };
        const r = await listPage(dirPrefix(path), false, "", 1);
        return r.blobs.length ? { name, size: 0, isDir: true } : null;
      },
      async link(file) {
        return { url: await sasUrl(blobName(p(file)), expireHours), expiresAt: Date.now() + expireHours * 36e5 };
      },
      async mkdir(parent, name) {
        await mkDirMarker(blobName(joinRel(p(parent), name)));
      },
      async rename(obj, newName) {
        const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
        await copyTree(obj, joinRel(parent, newName), true);
      },
      async move(obj, dst) {
        await copyTree(obj, joinRel(p(dst), obj.name), true);
      },
      async copy(obj, dst) {
        await copyTree(obj, joinRel(p(dst), obj.name), false);
      },
      async remove(obj) {
        if (obj.isDir) await deleteFolder(p(obj));
        else await deleteBlob(blobName(p(obj)), false);
      },
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        await request("PUT", blobPath(blobName(joinRel(p(dir), file.name))), {
          headers: {
            "x-ms-blob-type": "BlockBlob",
            "x-ms-blob-content-type": file.mime || mimeFromName(file.name) || "application/octet-stream"
          },
          body,
          length: size
        });
      },
      // Put Block / Put Block List. Uncommitted blocks are garbage-collected by Azure after 7 days,
      // so there is nothing to abort. uploadId carries the content type for Put Block List.
      multipart: {
        async init(_dir, name, _size, mime) {
          return { uploadId: mime || mimeFromName(name), partSize: PART_SIZE };
        },
        async part(dir, name, _uploadId, partNumber, body, size) {
          const blockid = blockId(partNumber);
          const sized = await sizedBody(body, size);
          await request("PUT", blobPath(blobName(joinRel(p(dir), name))), {
            query: { comp: "block", blockid },
            body: sized.body,
            length: sized.size
          });
          return { etag: blockid };
        },
        async complete(dir, name, uploadId, parts) {
          const xml = `<?xml version="1.0" encoding="utf-8"?><BlockList>${[...parts].sort((a, b) => a.partNumber - b.partNumber).map((x) => `<Latest>${x.etag}</Latest>`).join("")}</BlockList>`;
          const body = new TextEncoder().encode(xml);
          await request("PUT", blobPath(blobName(joinRel(p(dir), name))), {
            query: { comp: "blocklist" },
            headers: { "content-type": "application/xml", "x-ms-blob-content-type": uploadId || "application/octet-stream" },
            body,
            length: body.byteLength
          });
        }
      }
    };
    return driver;
  }
});
function extractAccountName(endpoint) {
  return endpoint.replace(/^https?:\/\//, "").split(".")[0].toLowerCase();
}
function joinRel(dir, name) {
  return (dir === "/" ? "" : dir) + "/" + name;
}
function encodeBlob(name) {
  return name.split("/").map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase())).join("/");
}
function readName(xml) {
  const m = /<Name(\s+Encoded="true")?>([\s\S]*?)<\/Name>/.exec(xml);
  if (!m) return "";
  const v = unescapeXml(m[2]);
  return m[1] ? decodeURIComponent(v) : v;
}
function blockId(partNumber) {
  return btoa(`block-${String(partNumber).padStart(6, "0")}`);
}

// entry.js
src_default.manifest.texts = { "zh": { "Microsoft Azure Blob Storage container (Shared Key auth, SAS download links).": "Microsoft Azure Blob Storage 容器（共享密钥认证，SAS 链接下载）。", "Root path": "根路径", "Folder inside the container used as the mount root.": "容器中用作挂载根目录的文件夹。", "Endpoint": "接口地址 (Endpoint)", "e.g. https://accountname.blob.core.windows.net/. The full endpoint URL for Azure Storage, including the unique storage account name (3 ~ 24 numbers and lowercase letters only).": "例如 https://accountname.blob.core.windows.net/。Azure 存储的完整地址，包含唯一的存储账户名称（3–24 位，仅限小写字母和数字）。", "Access key": "访问密钥", "The access key for Azure Storage, used for authentication. [Docs](https://learn.microsoft.com/azure/storage/common/storage-account-keys-manage)": "Azure 存储的访问密钥，用于认证。[文档](https://learn.microsoft.com/azure/storage/common/storage-account-keys-manage)", "Container name": "容器名称", "The name of the container in Azure Storage (created in the Azure portal). [Docs](https://learn.microsoft.com/azure/storage/blobs/blob-containers-portal)": "Azure 存储中的容器名称（在 Azure 门户中创建）。[文档](https://learn.microsoft.com/azure/storage/blobs/blob-containers-portal)", "SAS URL expiry (hours)": "SAS 链接有效期（小时）", "The expiration time for SAS URLs, in hours.": "SAS 链接的有效期，单位为小时。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
