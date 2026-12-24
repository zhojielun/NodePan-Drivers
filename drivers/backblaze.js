import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);

// node_modules/.pnpm/aws4fetch@1.0.20/node_modules/aws4fetch/dist/aws4fetch.esm.mjs
var encoder = new TextEncoder();
var HOST_SERVICES = {
  appstream2: "appstream",
  cloudhsmv2: "cloudhsm",
  email: "ses",
  marketplace: "aws-marketplace",
  mobile: "AWSMobileHubService",
  pinpoint: "mobiletargeting",
  queue: "sqs",
  "git-codecommit": "codecommit",
  "mturk-requester-sandbox": "mturk-requester",
  "personalize-runtime": "personalize"
};
var UNSIGNABLE_HEADERS = /* @__PURE__ */ new Set([
  "authorization",
  "content-type",
  "content-length",
  "user-agent",
  "presigned-expires",
  "expect",
  "x-amzn-trace-id",
  "range",
  "connection"
]);
var AwsClient = class {
  constructor({ accessKeyId, secretAccessKey, sessionToken, service, region, cache, retries, initRetryMs }) {
    if (accessKeyId == null) throw new TypeError("accessKeyId is a required option");
    if (secretAccessKey == null) throw new TypeError("secretAccessKey is a required option");
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.sessionToken = sessionToken;
    this.service = service;
    this.region = region;
    this.cache = cache || /* @__PURE__ */ new Map();
    this.retries = retries != null ? retries : 10;
    this.initRetryMs = initRetryMs || 50;
  }
  async sign(input, init) {
    if (input instanceof Request) {
      const { method, url, headers, body } = input;
      init = Object.assign({ method, url, headers }, init);
      if (init.body == null && headers.has("Content-Type")) {
        init.body = body != null && headers.has("X-Amz-Content-Sha256") ? body : await input.clone().arrayBuffer();
      }
      input = url;
    }
    const signer = new AwsV4Signer(Object.assign({ url: input.toString() }, init, this, init && init.aws));
    const signed = Object.assign({}, init, await signer.sign());
    delete signed.aws;
    try {
      return new Request(signed.url.toString(), signed);
    } catch (e) {
      if (e instanceof TypeError) {
        return new Request(signed.url.toString(), Object.assign({ duplex: "half" }, signed));
      }
      throw e;
    }
  }
  async fetch(input, init) {
    for (let i = 0; i <= this.retries; i++) {
      const fetched = fetch(await this.sign(input, init));
      if (i === this.retries) {
        return fetched;
      }
      const res = await fetched;
      if (res.status < 500 && res.status !== 429) {
        return res;
      }
      await new Promise((resolve) => setTimeout(resolve, Math.random() * this.initRetryMs * Math.pow(2, i)));
    }
    throw new Error("An unknown error occurred, ensure retries is not negative");
  }
};
var AwsV4Signer = class {
  constructor({ method, url, headers, body, accessKeyId, secretAccessKey, sessionToken, service, region, cache, datetime, signQuery, appendSessionToken, allHeaders, singleEncode }) {
    if (url == null) throw new TypeError("url is a required option");
    if (accessKeyId == null) throw new TypeError("accessKeyId is a required option");
    if (secretAccessKey == null) throw new TypeError("secretAccessKey is a required option");
    this.method = method || (body ? "POST" : "GET");
    this.url = new URL(url);
    this.headers = new Headers(headers || {});
    this.body = body;
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.sessionToken = sessionToken;
    let guessedService, guessedRegion;
    if (!service || !region) {
      [guessedService, guessedRegion] = guessServiceRegion(this.url, this.headers);
    }
    this.service = service || guessedService || "";
    this.region = region || guessedRegion || "us-east-1";
    this.cache = cache || /* @__PURE__ */ new Map();
    this.datetime = datetime || (/* @__PURE__ */ new Date()).toISOString().replace(/[:-]|\.\d{3}/g, "");
    this.signQuery = signQuery;
    this.appendSessionToken = appendSessionToken || this.service === "iotdevicegateway";
    this.headers.delete("Host");
    if (this.service === "s3" && !this.signQuery && !this.headers.has("X-Amz-Content-Sha256")) {
      this.headers.set("X-Amz-Content-Sha256", "UNSIGNED-PAYLOAD");
    }
    const params = this.signQuery ? this.url.searchParams : this.headers;
    params.set("X-Amz-Date", this.datetime);
    if (this.sessionToken && !this.appendSessionToken) {
      params.set("X-Amz-Security-Token", this.sessionToken);
    }
    this.signableHeaders = ["host", ...this.headers.keys()].filter((header) => allHeaders || !UNSIGNABLE_HEADERS.has(header)).sort();
    this.signedHeaders = this.signableHeaders.join(";");
    this.canonicalHeaders = this.signableHeaders.map((header) => header + ":" + (header === "host" ? this.url.host : (this.headers.get(header) || "").replace(/\s+/g, " "))).join("\n");
    this.credentialString = [this.datetime.slice(0, 8), this.region, this.service, "aws4_request"].join("/");
    if (this.signQuery) {
      if (this.service === "s3" && !params.has("X-Amz-Expires")) {
        params.set("X-Amz-Expires", "86400");
      }
      params.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256");
      params.set("X-Amz-Credential", this.accessKeyId + "/" + this.credentialString);
      params.set("X-Amz-SignedHeaders", this.signedHeaders);
    }
    if (this.service === "s3") {
      try {
        this.encodedPath = decodeURIComponent(this.url.pathname.replace(/\+/g, " "));
      } catch (e) {
        this.encodedPath = this.url.pathname;
      }
    } else {
      this.encodedPath = this.url.pathname.replace(/\/+/g, "/");
    }
    if (!singleEncode) {
      this.encodedPath = encodeURIComponent(this.encodedPath).replace(/%2F/g, "/");
    }
    this.encodedPath = encodeRfc3986(this.encodedPath);
    const seenKeys = /* @__PURE__ */ new Set();
    this.encodedSearch = [...this.url.searchParams].filter(([k]) => {
      if (!k) return false;
      if (this.service === "s3") {
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
      }
      return true;
    }).map((pair) => pair.map((p) => encodeRfc3986(encodeURIComponent(p)))).sort(([k1, v1], [k2, v2]) => k1 < k2 ? -1 : k1 > k2 ? 1 : v1 < v2 ? -1 : v1 > v2 ? 1 : 0).map((pair) => pair.join("=")).join("&");
  }
  async sign() {
    if (this.signQuery) {
      this.url.searchParams.set("X-Amz-Signature", await this.signature());
      if (this.sessionToken && this.appendSessionToken) {
        this.url.searchParams.set("X-Amz-Security-Token", this.sessionToken);
      }
    } else {
      this.headers.set("Authorization", await this.authHeader());
    }
    return {
      method: this.method,
      url: this.url,
      headers: this.headers,
      body: this.body
    };
  }
  async authHeader() {
    return [
      "AWS4-HMAC-SHA256 Credential=" + this.accessKeyId + "/" + this.credentialString,
      "SignedHeaders=" + this.signedHeaders,
      "Signature=" + await this.signature()
    ].join(", ");
  }
  async signature() {
    const date = this.datetime.slice(0, 8);
    const cacheKey = [this.secretAccessKey, date, this.region, this.service].join();
    let kCredentials = this.cache.get(cacheKey);
    if (!kCredentials) {
      const kDate = await hmac("AWS4" + this.secretAccessKey, date);
      const kRegion = await hmac(kDate, this.region);
      const kService = await hmac(kRegion, this.service);
      kCredentials = await hmac(kService, "aws4_request");
      this.cache.set(cacheKey, kCredentials);
    }
    return buf2hex(await hmac(kCredentials, await this.stringToSign()));
  }
  async stringToSign() {
    return [
      "AWS4-HMAC-SHA256",
      this.datetime,
      this.credentialString,
      buf2hex(await hash(await this.canonicalString()))
    ].join("\n");
  }
  async canonicalString() {
    return [
      this.method.toUpperCase(),
      this.encodedPath,
      this.encodedSearch,
      this.canonicalHeaders + "\n",
      this.signedHeaders,
      await this.hexBodyHash()
    ].join("\n");
  }
  async hexBodyHash() {
    let hashHeader = this.headers.get("X-Amz-Content-Sha256") || (this.service === "s3" && this.signQuery ? "UNSIGNED-PAYLOAD" : null);
    if (hashHeader == null) {
      if (this.body && typeof this.body !== "string" && !("byteLength" in this.body)) {
        throw new Error("body must be a string, ArrayBuffer or ArrayBufferView, unless you include the X-Amz-Content-Sha256 header");
      }
      hashHeader = buf2hex(await hash(this.body || ""));
    }
    return hashHeader;
  }
};
async function hmac(key, string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    typeof key === "string" ? encoder.encode(key) : key,
    { name: "HMAC", hash: { name: "SHA-256" } },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(string));
}
async function hash(content) {
  return crypto.subtle.digest("SHA-256", typeof content === "string" ? encoder.encode(content) : content);
}
var HEX_CHARS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "a", "b", "c", "d", "e", "f"];
function buf2hex(arrayBuffer) {
  const buffer = new Uint8Array(arrayBuffer);
  let out = "";
  for (let idx = 0; idx < buffer.length; idx++) {
    const n = buffer[idx];
    out += HEX_CHARS[n >>> 4 & 15];
    out += HEX_CHARS[n & 15];
  }
  return out;
}
function encodeRfc3986(urlEncodedStr) {
  return urlEncodedStr.replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
function guessServiceRegion(url, headers) {
  const { hostname, pathname } = url;
  if (hostname.endsWith(".on.aws")) {
    const match2 = hostname.match(/^[^.]{1,63}\.lambda-url\.([^.]{1,63})\.on\.aws$/);
    return match2 != null ? ["lambda", match2[1] || ""] : ["", ""];
  }
  if (hostname.endsWith(".r2.cloudflarestorage.com")) {
    return ["s3", "auto"];
  }
  if (hostname.endsWith(".backblazeb2.com")) {
    const match2 = hostname.match(/^(?:[^.]{1,63}\.)?s3\.([^.]{1,63})\.backblazeb2\.com$/);
    return match2 != null ? ["s3", match2[1] || ""] : ["", ""];
  }
  const match = hostname.replace("dualstack.", "").match(/([^.]{1,63})\.(?:([^.]{0,63})\.)?amazonaws\.com(?:\.cn)?$/);
  let service = match && match[1] || "";
  let region = match && match[2];
  if (region === "us-gov") {
    region = "us-gov-west-1";
  } else if (region === "s3" || region === "s3-accelerate") {
    region = "us-east-1";
    service = "s3";
  } else if (service === "iot") {
    if (hostname.startsWith("iot.")) {
      service = "execute-api";
    } else if (hostname.startsWith("data.jobs.iot.")) {
      service = "iot-jobs-data";
    } else {
      service = pathname === "/mqtt" ? "iotdevicegateway" : "iotdata";
    }
  } else if (service === "autoscaling") {
    const targetPrefix = (headers.get("X-Amz-Target") || "").split(".")[0];
    if (targetPrefix === "AnyScaleFrontendService") {
      service = "application-autoscaling";
    } else if (targetPrefix === "AnyScaleScalingPlannerFrontendService") {
      service = "autoscaling-plans";
    }
  } else if (region == null && service.startsWith("s3-")) {
    region = service.slice(3).replace(/^fips-|^external-1/, "");
    service = "s3";
  } else if (service.endsWith("-fips")) {
    service = service.slice(0, -5);
  } else if (region && /-\d$/.test(service) && !/-\d$/.test(region)) {
    [service, region] = [region, service];
  }
  return [HOST_SERVICES[service] || service, region || ""];
}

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
var notFound = (what = "object") => new DriverError("NOT_FOUND", `${what} not found`);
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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/s3/src/index.ts
var src_default = defineDriver({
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
      { key: "signExpiry", label: "Presigned URL lifetime (seconds)", type: "number", default: 3600 }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.endpoint || !c.bucket) throw new DriverError("INVALID_CONFIG", "endpoint and bucket are required");
    const credentials = { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region || "auto", service: "s3" };
    const aws = new AwsClient(credentials);
    const endpoint = new URL(c.endpoint.replace(/\/+$/, ""));
    const bucketBase = c.forcePathStyle !== false ? `${endpoint.origin}${endpoint.pathname.replace(/\/+$/, "")}/${c.bucket}` : `${endpoint.protocol}//${c.bucket}.${endpoint.host}${endpoint.pathname.replace(/\/+$/, "")}`;
    const base = (c.prefix ?? "").replace(/^\/+|\/+$/g, "");
    const expiry = Number(c.signExpiry) || 3600;
    const key = (path) => [base, path.replace(/^\/+/, "")].filter(Boolean).join("/");
    const dirKey = (path) => {
      const k = key(path);
      return k ? k + "/" : "";
    };
    const p = (o) => o.path ?? "/";
    const objUrl = (k, query = "") => `${bucketBase}/${encodeKey(k)}${query}`;
    async function send(url, { method = "GET", headers, body } = {}) {
      for (let attempt = 0; ; attempt++) {
        const signed = await new AwsV4Signer({ ...credentials, method, url, headers: { "x-amz-content-sha256": "UNSIGNED-PAYLOAD", ...headers } }).sign();
        const res = await ctx.fetch(signed.url.toString(), { method, headers: signed.headers, body });
        if (res.status < 500 && res.status !== 429 || attempt === 3 || body instanceof ReadableStream) return res;
        await res.body?.cancel();
        await new Promise((r) => setTimeout(r, 200 * 2 ** attempt));
      }
    }
    async function s3(url, init = {}) {
      const res = await send(url, init);
      if (!res.ok) {
        const text = await res.text();
        const msg = unescapeXml(tag(text, "Message")) || tag(text, "Code") || text.slice(0, 300) || res.statusText;
        throw errorFromStatus(res.status, msg);
      }
      return res;
    }
    async function listPage(prefix, delimiter, token, max) {
      const qs = new URLSearchParams({ "list-type": "2", prefix });
      if (delimiter) qs.set("delimiter", "/");
      if (token) qs.set("continuation-token", token);
      if (max) qs.set("max-keys", String(max));
      const xml = await (await s3(`${bucketBase}/?${qs.toString().replace(/\+/g, "%20")}`)).text();
      if (!/<ListBucketResult[\s>]/.test(xml)) throw new DriverError("UPSTREAM", "the endpoint did not answer like an S3 service: check the endpoint and path-style addressing");
      return {
        objects: tags(xml, "Contents").map((x) => ({
          key: unescapeXml(tag(x, "Key")),
          size: Number(tag(x, "Size") || 0),
          modified: seconds(tag(x, "LastModified")),
          etag: unescapeXml(tag(x, "ETag")).replace(/"/g, "")
        })),
        prefixes: tags(xml, "CommonPrefixes").map((x) => unescapeXml(tag(x, "Prefix"))),
        next: tag(xml, "IsTruncated") === "true" ? unescapeXml(tag(xml, "NextContinuationToken")) : void 0
      };
    }
    async function* walk(prefix) {
      let token;
      do {
        const r = await listPage(prefix, false, token);
        yield* r.objects;
        token = r.next;
      } while (token);
    }
    async function copyOne(from, to) {
      if (from.endsWith("/")) {
        await s3(objUrl(to), { method: "PUT", headers: { "content-length": "0" }, body: "" });
        return;
      }
      const source = `/${c.bucket}/${encodeKey(from)}`;
      const res = await s3(objUrl(to), { method: "PUT", headers: { "x-amz-copy-source": source } });
      const body = await res.text();
      if (/<Error>/.test(body)) throw new DriverError("UPSTREAM", tag(body, "Message") || "copy failed");
    }
    async function deleteKeys(keys) {
      for (let i = 0; i < keys.length; i += 1e3) {
        const batch = keys.slice(i, i + 1e3);
        const xml = `<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>${batch.map((k) => `<Object><Key>${escapeXml(k)}</Key></Object>`).join("")}</Delete>`;
        const md5 = await crypto.subtle.digest("MD5", new TextEncoder().encode(xml));
        await s3(`${bucketBase}/?delete`, {
          method: "POST",
          headers: { "content-type": "application/xml", "content-md5": btoa(String.fromCharCode(...new Uint8Array(md5))) },
          body: xml
        });
      }
    }
    async function deleteFolder(dir, keys) {
      const inward = (list) => [...list].sort((a, b) => a < b ? 1 : a > b ? -1 : 0);
      await deleteKeys(inward(keys));
      const left = await send(objUrl(dir), { method: "HEAD" });
      if (!left.ok) return;
      const folders = /* @__PURE__ */ new Set([dir]);
      for (const k of keys) for (let i = k.indexOf("/", dir.length); i > 0; i = k.indexOf("/", i + 1)) folders.add(k.slice(0, i + 1));
      await deleteKeys(inward(folders));
    }
    async function copyTree(src, dst, deleteSource, isDir) {
      if (!isDir) {
        await copyOne(key(src), key(dst));
        if (deleteSource) await deleteKeys([key(src)]);
        return;
      }
      const from = dirKey(src);
      const to = dirKey(dst);
      const moved = [];
      for await (const o of walk(from)) {
        await copyOne(o.key, to + o.key.slice(from.length));
        moved.push(o.key);
      }
      if (!moved.length) throw notFound(src);
      if (deleteSource) await deleteFolder(from, moved);
    }
    const driver = {
      async check() {
        await listPage(dirKey("/"), true, void 0, 1);
      },
      async list(dir) {
        const prefix = dirKey(p(dir));
        const out = [];
        let token;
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
            mime: res.headers.get("content-type") ?? mimeFromName(name)
          };
        }
        if (res.status !== 404 && res.status !== 403) throw errorFromStatus(res.status, res.statusText);
        if (res.status === 403) {
          const [o] = (await listPage(key(path), false, void 0, 1)).objects;
          if (o?.key === key(path)) return { name, size: o.size, isDir: false, modified: o.modified, mime: mimeFromName(name), ...version(o.etag) };
        }
        const r = await listPage(dirKey(path), false, void 0, 1);
        return r.objects.length ? { name, size: 0, isDir: true } : null;
      },
      async link(file, { disposition }) {
        const k = key(p(file));
        if (c.customHost) return { url: `${c.customHost.replace(/\/+$/, "")}/${encodeKey(k)}` };
        const u = new URL(objUrl(k));
        u.searchParams.set("X-Amz-Expires", String(expiry));
        if (disposition) u.searchParams.set("response-content-disposition", disposition);
        const signed = await aws.sign(u.toString(), { method: "GET", aws: { signQuery: true } });
        const [path, query] = signed.url.split("?");
        return { url: `${path}?${query.replace(/\+/g, "%20")}`, expiresAt: Date.now() + expiry * 1e3 - 6e4 };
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
        const keys = [];
        for await (const o of walk(dirKey(p(obj)))) keys.push(o.key);
        await deleteFolder(dirKey(p(obj)), keys);
      },
      async put(dir, file) {
        const { body } = await fileBody(file);
        await s3(objUrl(key(joinRel(p(dir), file.name))), {
          method: "PUT",
          headers: { "content-type": file.mime || mimeFromName(file.name) },
          body
        });
      },
      multipart: {
        async init(dir, name, _size, mime) {
          const res = await s3(objUrl(key(joinRel(p(dir), name)), "?uploads"), {
            method: "POST",
            headers: { "content-type": mime || mimeFromName(name) }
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
          const xml = `<CompleteMultipartUpload>${[...parts].sort((a, b) => a.partNumber - b.partNumber).map((x) => `<Part><PartNumber>${x.partNumber}</PartNumber><ETag>${escapeXml(x.etag)}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
          const res = await s3(objUrl(key(joinRel(p(dir), name)), `?uploadId=${encodeURIComponent(uploadId)}`), {
            method: "POST",
            headers: { "content-type": "application/xml" },
            body: xml
          });
          const text = await res.text();
          if (/<Error>/.test(text)) throw new DriverError("UPSTREAM", tag(text, "Message") || "complete failed");
        },
        async abort(dir, name, uploadId) {
          await s3(objUrl(key(joinRel(p(dir), name)), `?uploadId=${encodeURIComponent(uploadId)}`), { method: "DELETE" });
        }
      }
    };
    return driver;
  }
});
var seconds = (date) => Math.floor(Date.parse(date) / 1e3) * 1e3 || void 0;
var version = (etag) => etag ? { etag, hash: /^[0-9a-f]{32}$/i.test(etag) ? { md5: etag } : void 0 } : {};
function joinRel(dir, name) {
  return (dir === "/" ? "" : dir) + "/" + name;
}
function encodeKey(k) {
  return k.split("/").map((s) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase())).join("/");
}
function tags(xml, name) {
  const re = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g");
  const out = [];
  for (let m; m = re.exec(xml); ) out.push(m[1]);
  return out;
}
function tag(xml, name) {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : "";
}
function unescapeXml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
}
function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// plugins/backblaze/src/index.ts
var AUTHORIZE = "https://api.backblazeb2.com/b2api/v4/b2_authorize_account";
var TOKEN_LIFE = 12 * 36e5;
var AS_STORED = new URLSearchParams({ b2CacheControl: "private, no-store, no-transform", b2ContentType: "application/octet-stream" }).toString().replace(/\+/g, "%20");
var NO_BUCKET = /^bucket\b/i;
var invalid = (message) => new DriverError("INVALID_CONFIG", message);
function parseEndpoint(text) {
  const [, region] = /^(?:https:\/\/)?s3\.([a-z0-9-]+)\.backblazeb2\.com\/?$/i.exec(text.trim()) ?? [];
  if (!region) throw invalid('the endpoint must look like "https://s3.eu-central-003.backblazeb2.com", as shown with the bucket on the Backblaze website');
  return { url: `https://s3.${region.toLowerCase()}.backblazeb2.com`, region: region.toLowerCase() };
}
function parseDownloadUrl(text, bucket) {
  if (!text.trim()) return null;
  let url;
  try {
    url = new URL(text.includes("://") ? text.trim() : `https://${text.trim()}`);
  } catch {
    throw invalid("invalid download domain");
  }
  if (url.protocol !== "https:") throw invalid("the download domain must use https://");
  const path = url.pathname.replace(/\/+$/, "");
  if (path && decodeURIComponent(path) !== `/file/${bucket}` || url.search || url.username) throw invalid('the download domain must be entered without a path, e.g. "https://files.example.com"');
  if (/(^|\.)backblazeb2\.com$/i.test(url.hostname)) throw invalid("this is an address of Backblaze itself, where downloads are charged: enter your own domain on Cloudflare");
  return `${url.origin}/file/${encodeURIComponent(bucket)}`;
}
async function problem(res) {
  const text = await res.text().catch(() => "");
  try {
    const { code, message } = JSON.parse(text);
    return { code: String(code ?? ""), message: String(message || code || "") };
  } catch {
    return { code: "", message: "" };
  }
}
var src_default2 = defineDriver({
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
        help: "Domain on Cloudflare with a proxied (orange cloud) CNAME record to the host of the bucket's Friendly URL, e.g. `f003.backblazeb2.com`. Files are then only read through it and never directly, always by way of this server. Leave empty to read directly from Backblaze, which charges for traffic beyond its free allowance."
      }
    ]
  },
  async create(ctx) {
    const c = ctx.config;
    const endpoint = parseEndpoint(c.endpoint ?? "");
    const base = parseDownloadUrl(c.downloadUrl ?? "", c.bucket);
    const s3 = await src_default.create({
      ...ctx,
      config: { endpoint: endpoint.url, region: endpoint.region, bucket: c.bucket, accessKeyId: c.keyId, secretAccessKey: c.applicationKey, prefix: c.prefix, forcePathStyle: true, customHost: "", signExpiry: 3600 }
    });
    if (!base) return s3;
    const prefix = (c.prefix ?? "").replace(/^\/+|\/+$/g, "");
    let token;
    async function authorize() {
      const res = await ctx.fetch(AUTHORIZE, { headers: { authorization: `Basic ${btoa(`${c.keyId}:${c.applicationKey}`)}` } });
      if (!res.ok) {
        const { code, message } = await problem(res);
        throw errorFromStatus(res.status, `Backblaze refused the application key: ${message || code || `HTTP ${res.status}`}`);
      }
      const { authorizationToken } = await res.json();
      if (!authorizationToken) throw new DriverError("UPSTREAM", "Backblaze sent no token");
      return authorizationToken;
    }
    function getToken() {
      if (token && token.until > Date.now()) return token;
      const mine = { value: authorize(), until: Date.now() + TOKEN_LIFE };
      token = mine;
      mine.value.catch(() => {
        if (token === mine) token = void 0;
      });
      return mine;
    }
    async function read(key, range) {
      for (let attempt = 0; ; attempt++) {
        const used = getToken();
        const headers = { authorization: await used.value, "accept-encoding": "identity" };
        if (range) headers.range = `bytes=${range.offset}-${range.length === void 0 ? "" : range.offset + range.length - 1}`;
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
          if (token === used) token = void 0;
          continue;
        }
        if (attempt < 2 && (res.status === 429 || res.status === 503)) {
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
          continue;
        }
        const elsewhere = code === "not_found" && NO_BUCKET.test(message);
        if (!code || elsewhere) throw new DriverError("UPSTREAM", `${elsewhere ? "the download domain leads to a Backblaze host that does not have this bucket" : `the download domain answered HTTP ${res.status}, but not like Backblaze`}: its CNAME record must point to the host of the bucket's Friendly URL, e.g. f003.backblazeb2.com`);
        throw errorFromStatus(res.status, `${message} (${code})`);
      }
    }
    async function checkPath() {
      const res = await ctx.fetch(`${new URL(base).origin}/file/nodepan-check-${crypto.randomUUID()}/x`, { redirect: "manual" });
      const { code, message } = await problem(res);
      if (code === "unauthorized" || code === "bad_request" || code === "not_found" && !NO_BUCKET.test(message)) {
        throw new DriverError("UPSTREAM", "Cloudflare changes the path of requests to the download domain, so they reach another bucket or file: delete the URL rewrite (Transform Rule), or the Worker, for this domain");
      }
    }
    const driver = {
      ...s3,
      async check() {
        await s3.check?.();
        await checkPath();
        const probe = [prefix, `.nodepan-check-${crypto.randomUUID()}`].filter(Boolean).join("/");
        const res = await read(probe).catch((err) => {
          if (DriverError.from(err).code !== "NOT_FOUND") throw err;
        });
        await res?.body?.cancel();
      },
      async link(file, { range }) {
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
          range: part ? { offset: Number(part[1]), length: Number(part[2]) - Number(part[1]) + 1, total: Number(part[3]) } : void 0,
          etag: file.etag
        };
      }
    };
    return driver;
  }
});

// entry.js
src_default2.manifest.texts = { "zh": { "Backblaze B2 cloud storage. Files can be read through your own domain on Cloudflare, for which Backblaze does not charge traffic, also from private buckets.": "Backblaze B2 云存储。可以通过你在 Cloudflare 上的域名读取文件，Backblaze 不收这部分流量费，私有存储桶也能用。", "Endpoint": "接口地址 (Endpoint)", "Shown with the bucket on the Backblaze website.": "在 Backblaze 网站的存储桶信息中查看。", "Bucket": "存储桶 (Bucket)", "Of an application key. The master key does not work.": "应用密钥 (Application Key) 的 keyID，不能使用主密钥 (Master Key)。", "Key prefix": "路径前缀", "Only show objects under this prefix.": "仅显示此前缀下的对象。", "Cloudflare download domain": "Cloudflare 下载域名", "Domain on Cloudflare with a proxied (orange cloud) CNAME record to the host of the bucket's Friendly URL, e.g. `f003.backblazeb2.com`. Files are then only read through it and never directly, always by way of this server. Leave empty to read directly from Backblaze, which charges for traffic beyond its free allowance.": "在 Cloudflare 上添加一条 CNAME 记录，指向存储桶 Friendly URL 的主机名（例如 `f003.backblazeb2.com`），并开启代理（橙色云朵）。填写后只通过它读取文件，不会直连 Backblaze，下载总是由本服务器中转。留空则直接从 Backblaze 读取，超出免费额度的流量会收费。" }, "en": {} };
var entry_default = src_default2;
export {
  entry_default as default
};
/*! Bundled license information:

aws4fetch/dist/aws4fetch.esm.mjs:
  (**
   * @license MIT <https://opensource.org/licenses/MIT>
   * @copyright Michael Hart 2024
   *)
*/
