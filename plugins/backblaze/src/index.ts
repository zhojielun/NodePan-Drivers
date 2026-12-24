/**
 * Backblaze B2. Everything goes through its S3 API, except that files can be read through Cloudflare:
 * Backblaze does not charge for traffic to Cloudflare, but does for direct downloads beyond an allowance.
 *
 * Backblaze's download servers accept any domain that points to them, but no S3 signatures. A private
 * bucket needs a token of the native API there, which the application key is exchanged for.
 * https://www.backblaze.com/apidocs/b2-download-file-by-name
 */
import s3Driver, { encodeKey } from "@cf-pan/driver-s3";
import { DriverError, defineDriver, errorFromStatus, type ByteRange, type Driver, type Link } from "@cf-pan/sdk";

interface Config {
  endpoint: string;
  bucket: string;
  keyId: string;
  applicationKey: string;
  prefix: string;
  downloadUrl: string;
}

const AUTHORIZE = "https://api.backblazeb2.com/b2api/v4/b2_authorize_account";
/** Tokens are valid for 24 hours at most. */
const TOKEN_LIFE = 12 * 3600_000;
/**
 * Backblaze sends these headers when asked to. Cloudflare must not keep files of a private bucket, as it
 * would hand them to anybody, nor change them, as it does with e-mail addresses in web pages.
 */
const AS_STORED = new URLSearchParams({ b2CacheControl: "private, no-store, no-transform", b2ContentType: "application/octet-stream" }).toString().replace(/\+/g, "%20");

/** "Bucket with such name does not exist." */
const NO_BUCKET = /^bucket\b/i;

const invalid = (message: string) => new DriverError("INVALID_CONFIG", message);

function parseEndpoint(text: string) {
  const [, region] = /^(?:https:\/\/)?s3\.([a-z0-9-]+)\.backblazeb2\.com\/?$/i.exec(text.trim()) ?? [];
  if (!region) throw invalid('the endpoint must look like "https://s3.eu-central-003.backblazeb2.com", as shown with the bucket on the Backblaze website');
  return { url: `https://s3.${region.toLowerCase()}.backblazeb2.com`, region: region.toLowerCase() };
}

/** Address of the bucket on the download domain, or null if there is none. */
function parseDownloadUrl(text: string, bucket: string): string | null {
  if (!text.trim()) return null;
  let url: URL;
  try {
    url = new URL(text.includes("://") ? text.trim() : `https://${text.trim()}`);
  } catch {
    throw invalid("invalid download domain");
  }
  // The token is sent there.
  if (url.protocol !== "https:") throw invalid("the download domain must use https://");
  const path = url.pathname.replace(/\/+$/, "");
  if ((path && decodeURIComponent(path) !== `/file/${bucket}`) || url.search || url.username) throw invalid('the download domain must be entered without a path, e.g. "https://files.example.com"');
  if (/(^|\.)backblazeb2\.com$/i.test(url.hostname)) throw invalid("this is an address of Backblaze itself, where downloads are charged: enter your own domain on Cloudflare");
  return `${url.origin}/file/${encodeURIComponent(bucket)}`;
}

/** Error in an answer of the native API. */
async function problem(res: Response): Promise<{ code: string; message: string }> {
  const text = await res.text().catch(() => "");
  try {
    const { code, message } = JSON.parse(text);
    return { code: String(code ?? ""), message: String(message || code || "") };
  } catch {
    return { code: "", message: "" };
  }
}

export default defineDriver<Config>({
  manifest: {
    name: "backblaze",
    displayName: "Backblaze B2",
    version: "1.0.0",
    sdk: 1,
    description: "Backblaze B2 cloud storage. Files can be read through your own domain on Cloudflare, for which Backblaze does not charge traffic, also from private buckets.",
    tags: ["Backblaze S3"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "endpoint", label: "Endpoint", type: "url", required: true, placeholder: "https://s3.eu-central-003.backblazeb2.com", help: "Shown with the bucket on the Backblaze website." },
      { key: "bucket", label: "Bucket", type: "string", required: true },
      { key: "keyId", label: "keyID", type: "string", required: true, help: "Of an application key. The master key does not work." },
      { key: "applicationKey", label: "applicationKey", type: "password", required: true },
      { key: "prefix", label: "Key prefix", type: "string", default: "", help: "Only show objects under this prefix." },
      {
        key: "downloadUrl",
        label: "Cloudflare download domain",
        type: "url",
        default: "",
        placeholder: "https://files.example.com",
        help: "Domain on Cloudflare with a proxied (orange cloud) CNAME record to the host of the bucket's Friendly URL, e.g. `f003.backblazeb2.com`. Files are then only read through it and never directly, always by way of this server. Leave empty to read directly from Backblaze, which charges for traffic beyond its free allowance.",
      },
    ],
  },

  async create(ctx) {
    const c = ctx.config;
    const endpoint = parseEndpoint(c.endpoint ?? "");
    const base = parseDownloadUrl(c.downloadUrl ?? "", c.bucket);
    const s3 = await s3Driver.create({
      ...ctx,
      config: { endpoint: endpoint.url, region: endpoint.region, bucket: c.bucket, accessKeyId: c.keyId, secretAccessKey: c.applicationKey, prefix: c.prefix, forcePathStyle: true, customHost: "", signExpiry: 3600 },
    });
    if (!base) return s3;

    const prefix = (c.prefix ?? "").replace(/^\/+|\/+$/g, "");
    let token: { value: Promise<string>; until: number } | undefined;

    async function authorize(): Promise<string> {
      const res = await ctx.fetch(AUTHORIZE, { headers: { authorization: `Basic ${btoa(`${c.keyId}:${c.applicationKey}`)}` } });
      if (!res.ok) {
        const { code, message } = await problem(res);
        throw errorFromStatus(res.status, `Backblaze refused the application key: ${message || code || `HTTP ${res.status}`}`);
      }
      const { authorizationToken } = (await res.json()) as { authorizationToken?: string };
      if (!authorizationToken) throw new DriverError("UPSTREAM", "Backblaze sent no token");
      return authorizationToken;
    }
    /** One for all requests that need it at the same time. */
    function getToken() {
      if (token && token.until > Date.now()) return token;
      const mine = { value: authorize(), until: Date.now() + TOKEN_LIFE };
      token = mine;
      mine.value.catch(() => {
        if (token === mine) token = undefined;
      });
      return mine;
    }

    /** A file as Cloudflare gets it from Backblaze. Never falls back to a direct download. */
    async function read(key: string, range?: ByteRange): Promise<Response> {
      for (let attempt = 0; ; attempt++) {
        const used = getToken();
        const headers: Record<string, string> = { authorization: await used.value, "accept-encoding": "identity" };
        if (range) headers.range = `bytes=${range.offset}-${range.length === undefined ? "" : range.offset + range.length - 1}`;
        // Not followed: it could lead around Cloudflare, or the token to somebody else.
        const res = await ctx.fetch(`${base}/${encodeKey(key)}?${AS_STORED}`, { headers, redirect: "manual" });
        if (!res.headers.has("cf-ray")) {
          await res.body?.cancel();
          throw new DriverError("UPSTREAM", "the download domain does not go through Cloudflare, so Backblaze would charge for the traffic: turn on the proxy (orange cloud) of its DNS record");
        }
        if (res.ok) return res;
        if (res.status >= 300 && res.status < 400) {
          await res.body?.cancel();
          throw new DriverError("UPSTREAM", `the download domain redirects (HTTP ${res.status}): in Cloudflare, set SSL/TLS to "Full (strict)" and check redirect rules`);
        }
        const { code, message } = await problem(res);
        if (attempt < 2 && (code === "expired_auth_token" || code === "bad_auth_token")) {
          if (token === used) token = undefined;
          continue;
        }
        if (attempt < 2 && (res.status === 429 || res.status === 503)) {
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
          continue;
        }
        // The S3 API knows the bucket, so this is another one of Backblaze's hosts.
        const elsewhere = code === "not_found" && NO_BUCKET.test(message);
        if (!code || elsewhere) throw new DriverError("UPSTREAM", `${elsewhere ? "the download domain leads to a Backblaze host that does not have this bucket" : `the download domain answered HTTP ${res.status}, but not like Backblaze`}: its CNAME record must point to the host of the bucket's Friendly URL, e.g. f003.backblazeb2.com`);
        throw errorFromStatus(res.status, `${message} (${code})`);
      }
    }

    /** Rules in Cloudflare that add a bucket to every path, as many guides suggest, lead to wrong or missing files. */
    async function checkPath() {
      // Backblaze looks for the bucket before anything else, so no token is needed.
      const res = await ctx.fetch(`${new URL(base!).origin}/file/nodepan-check-${crypto.randomUUID()}/x`, { redirect: "manual" });
      const { code, message } = await problem(res);
      if (code === "unauthorized" || code === "bad_request" || (code === "not_found" && !NO_BUCKET.test(message))) {
        throw new DriverError("UPSTREAM", "Cloudflare changes the path of requests to the download domain, so they reach another bucket or file: delete the URL rewrite (Transform Rule), or the Worker, for this domain");
      }
    }

    const driver: Driver = {
      ...s3,

      async check() {
        await s3.check?.();
        await checkPath();
        // Only a file that does not exist tells for sure, without reading anything, that the way there works.
        const probe = [prefix, `.nodepan-check-${crypto.randomUUID()}`].filter(Boolean).join("/");
        const res = await read(probe).catch((err) => {
          if (DriverError.from(err).code !== "NOT_FOUND") throw err;
        });
        await res?.body?.cancel();
      },

      async link(file, { range }): Promise<Link> {
        const res = await read([prefix, (file.path ?? "").replace(/^\/+/, "")].filter(Boolean).join("/"), range);
        const part = res.status === 206 ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get("content-range") ?? "") : null;
        if (res.status === 206 && !part) {
          await res.body?.cancel();
          throw new DriverError("UPSTREAM", "storage sent a partial reply without a usable Content-Range");
        }
        const length = res.headers.get("content-length");
        return {
          body: res.body ?? new Blob([]).stream(),
          size: part ? Number(part[3]) : length === null ? file.size : Number(length),
          contentType: file.mime,
          range: part ? { offset: Number(part[1]), length: Number(part[2]) - Number(part[1]) + 1, total: Number(part[3]) } : undefined,
          etag: file.etag,
        };
      },
    };
    return driver;
  },
});
