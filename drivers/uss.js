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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/uss/src/index.ts
var API = "https://v0.api.upyun.com";
var LIST_EOF = "g2gCZAAEbmV4dGQAA2VvZg";
var PART_SIZE = 20 * 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "uss",
    displayName: "又拍云 USS",
    version: "1.0.0",
    sdk: 1,
    description: "UpYun cloud storage (USS) via the REST API, with anti-theft-chain signed download links.",
    openlist: ["USS"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      { key: "bucket", label: "Bucket", type: "string", required: true, help: "Storage service name." },
      { key: "endpoint", label: "Endpoint", type: "string", required: true, help: "Download domain bound to the service, e.g. `https://xxx.test.upcdn.net` (https is assumed without a scheme)." },
      { key: "operatorName", label: "Operator name", type: "string", required: true },
      { key: "operatorPassword", label: "Operator password", type: "password", required: true },
      { key: "antiTheftChainToken", label: "Anti-theft chain token", type: "password", default: "", help: "Token anti-leech key. The operator password is used when empty." },
      { key: "signUrlExpire", label: "Sign URL expire (hours)", type: "number", default: 4 }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.bucket || !c.operatorName || !c.operatorPassword) throw new DriverError("INVALID_CONFIG", "bucket, operator name and password are required");
    const root = (c.rootPath ?? "").replace(/^\/+|\/+$/g, "");
    const expireHours = Number(c.signUrlExpire) || 4;
    let pwdMd5;
    const p = (o) => o.path ?? "/";
    const getKey = (path, dir) => {
      const k = [root, path.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
      return dir && k ? k + "/" : k;
    };
    const uri = (key) => escapePath(`/${c.bucket}/${key}`);
    async function call(method, key, headers = {}, body, allow = []) {
      const u = uri(key);
      const date = (/* @__PURE__ */ new Date()).toUTCString();
      pwdMd5 ??= md5Hex(c.operatorPassword);
      const sig = toBase64(await hmac("SHA-1", await pwdMd5, [method, u, date].join("&")));
      const res = await ctx.fetch(API + u, {
        method,
        headers: { ...headers, Date: date, Authorization: `UPYUN ${c.operatorName}:${sig}` },
        body
      });
      if (!res.ok && !allow.includes(res.status)) {
        const text = method === "HEAD" ? "" : await res.text();
        let msg = text.slice(0, 300) || res.statusText;
        try {
          const j = JSON.parse(text);
          if (j.msg) msg = `${j.msg}${j.code ? ` (${j.code})` : ""}`;
        } catch {
        }
        throw errorFromStatus(res.status, msg);
      }
      return res;
    }
    async function listKey(key) {
      const out = [];
      let iter = "";
      for (; ; ) {
        const headers = { Accept: "application/json", "X-List-Limit": "1000" };
        if (iter) headers["X-List-Iter"] = iter;
        const r = await (await call("GET", key, headers)).json();
        for (const f of r.files ?? []) {
          const isDir = f.type === "folder";
          out.push({
            name: f.name,
            size: isDir ? 0 : Number(f.length) || 0,
            isDir,
            modified: f.last_modified ? f.last_modified * 1e3 : void 0,
            mime: isDir ? void 0 : f.type || mimeFromName(f.name)
          });
        }
        iter = r.iter ?? "";
        if (!r.files?.length || !iter || iter === LIST_EOF) break;
      }
      return out;
    }
    async function removeKey(path, isDir) {
      if (isDir) {
        for (const child of await listKey(getKey(path, true))) await removeKey(`${path}/${child.name}`, child.isDir);
      }
      await call("DELETE", getKey(path, isDir), {}, void 0, [404]);
    }
    const target = (src, dstPath) => ({
      dest: getKey(dstPath, src.isDir),
      source: uri(getKey(p(src), src.isDir))
    });
    const empty = () => new Uint8Array(0);
    const driver = {
      async list(dir) {
        return listKey(getKey(p(dir), true));
      },
      async get(path) {
        if (path === "/") return { name: "", size: 0, isDir: true };
        const res = await call("HEAD", getKey(path, false), {}, void 0, [404]);
        if (res.status === 404) return null;
        const name = path.slice(path.lastIndexOf("/") + 1);
        const isDir = res.headers.get("x-upyun-file-type") === "folder";
        const date = Number(res.headers.get("x-upyun-file-date") ?? 0);
        return {
          name,
          size: isDir ? 0 : Number(res.headers.get("x-upyun-file-size") ?? 0),
          isDir,
          modified: date ? date * 1e3 : void 0,
          mime: isDir ? void 0 : mimeFromName(name)
        };
      },
      async link(file) {
        const key = getKey(p(file), false);
        let host = c.endpoint.replace(/\/+$/, "");
        if (!host.includes("://")) host = "https://" + host;
        const expireAt = Math.floor(Date.now() / 1e3) + expireHours * 3600;
        const upd = encodeURIComponent(file.name).replace(/%20/g, "+");
        const token = c.antiTheftChainToken || c.operatorPassword;
        const upt = (await md5Hex([token, String(expireAt), `/${key}`].join("&"))).slice(12, 20) + expireAt;
        return { url: `${host}${escapePath("/" + key)}?_upd=${upd}&_upt=${upt}`, expiresAt: expireAt * 1e3 };
      },
      async mkdir(parent, name) {
        await call("POST", getKey(`${p(parent)}/${name}`, true), { folder: "true", "x-upyun-folder": "true" }, empty());
      },
      async rename(obj, newName) {
        const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
        const t = target(obj, `${parent}/${newName}`);
        await call("PUT", t.dest, { "X-Upyun-Move-Source": t.source }, empty());
      },
      async move(obj, dst) {
        const t = target(obj, `${p(dst)}/${obj.name}`);
        await call("PUT", t.dest, { "X-Upyun-Move-Source": t.source }, empty());
      },
      async copy(obj, dst) {
        const t = target(obj, `${p(dst)}/${obj.name}`);
        await call("PUT", t.dest, { "X-Upyun-Copy-Source": t.source }, empty());
      },
      async remove(obj) {
        await removeKey(p(obj), obj.isDir);
      },
      async put(dir, file) {
        const { body } = await fileBody(file);
        await call("PUT", getKey(`${p(dir)}/${file.name}`, false), { "Content-Type": file.mime || mimeFromName(file.name) }, body);
      },
      // uploadId = "<uuid>"; part ids are 0-based upstream.
      multipart: {
        async init(dir, name, size, mime) {
          const res = await call(
            "PUT",
            getKey(`${p(dir)}/${name}`, false),
            {
              "X-Upyun-Multi-Stage": "initiate",
              "X-Upyun-Multi-Type": mime || mimeFromName(name),
              "X-Upyun-Multi-Length": String(size),
              "X-Upyun-Multi-Part-Size": String(PART_SIZE)
            },
            empty()
          );
          const uuid = res.headers.get("x-upyun-multi-uuid");
          if (!uuid) throw new DriverError("UPSTREAM", "no X-Upyun-Multi-Uuid in response");
          return { uploadId: uuid, partSize: PART_SIZE };
        },
        async part(dir, name, uploadId, partNumber, body, size) {
          await call(
            "PUT",
            getKey(`${p(dir)}/${name}`, false),
            { "X-Upyun-Multi-Stage": "upload", "X-Upyun-Multi-Uuid": uploadId, "X-Upyun-Part-Id": String(partNumber - 1) },
            (await sizedBody(body, size)).body
          );
          return { etag: String(partNumber) };
        },
        async complete(dir, name, uploadId) {
          await call("PUT", getKey(`${p(dir)}/${name}`, false), { "X-Upyun-Multi-Stage": "complete", "X-Upyun-Multi-Uuid": uploadId }, empty());
        }
      }
    };
    return driver;
  }
});
function escapePath(path) {
  return path.split("/").map(
    (s) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase()).replace(/%(24|26|2B|2C|3A|3B|3D|40)/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  ).join("/");
}

// entry.js
src_default.manifest.texts = { "zh": { "UpYun cloud storage (USS) via the REST API, with anti-theft-chain signed download links.": "通过 REST API 访问又拍云存储（USS），支持防盗链签名下载链接。", "Root path": "根路径", "Bucket": "存储桶 (Bucket)", "Storage service name.": "存储服务名称。", "Endpoint": "接口地址 (Endpoint)", "Download domain bound to the service, e.g. `https://xxx.test.upcdn.net` (https is assumed without a scheme).": "绑定到该服务的下载域名，例如 `https://xxx.test.upcdn.net`（不写协议则默认为 https）。", "Operator name": "操作员名称", "Operator password": "操作员密码", "Anti-theft chain token": "防盗链令牌", "Token anti-leech key. The operator password is used when empty.": "防盗链令牌密钥。留空则使用操作员密码。", "Sign URL expire (hours)": "签名链接有效期（小时）" }, "en": { "又拍云 USS": "UpYun USS" } };
var entry_default = src_default;
export {
  entry_default as default
};
