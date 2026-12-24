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
function fromHex(hex) {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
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
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/bunny-storage/src/index.ts
var DEFAULT_ENDPOINT = "storage.bunnycdn.com";
var DEFAULT_PLACEHOLDER = ".openlist";
var src_default = defineDriver({
  manifest: {
    name: "bunny-storage",
    displayName: "Bunny Storage",
    version: "1.0.0",
    sdk: 1,
    description: "bunny.net Edge Storage zone, with optional Pull Zone (CDN) links and token authentication.",
    openlist: ["Bunny Storage"],
    capabilities: { mkdir: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      { key: "storageZoneName", label: "Storage zone name", type: "string", required: true },
      { key: "accessKey", label: "Access key", type: "password", required: true, help: "Storage zone password (FTP & API access → Password)." },
      { key: "endpoint", label: "Endpoint", type: "string", required: true, default: DEFAULT_ENDPOINT, help: "Region endpoint, e.g. `storage.bunnycdn.com`, `ny.storage.bunnycdn.com`, `sg.storage.bunnycdn.com`." },
      { key: "cdnBaseUrl", label: "CDN base URL", type: "url", help: "Pull Zone URL linked to this storage zone, e.g. `https://example.b-cdn.net`. Without it, downloads are proxied through the storage API." },
      { key: "cdnTokenKey", label: "CDN token key", type: "password", help: "Pull Zone token authentication key. Leave empty if token authentication is disabled." },
      {
        key: "cdnTokenMethod",
        label: "CDN token method",
        type: "select",
        default: "sha256",
        options: [
          { label: "sha256", value: "sha256" },
          { label: "hmac_sha256", value: "hmac_sha256" }
        ]
      },
      { key: "cdnTokenIncludeIp", label: "CDN token includes IP", type: "boolean", default: false, help: "Bind signed CDN URLs to the client IP." },
      { key: "signUrlExpire", label: "Sign URL expire (hours)", type: "number", default: 4 },
      { key: "placeholder", label: "Placeholder", type: "string", default: DEFAULT_PLACEHOLDER, help: "File created to keep empty directories; hidden from listings." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.storageZoneName || !c.accessKey) throw new DriverError("INVALID_CONFIG", "storage zone name and access key are required");
    const endpoint = normalizeBaseURL(c.endpoint || DEFAULT_ENDPOINT, "endpoint");
    const cdnBase = c.cdnBaseUrl ? normalizeBaseURL(c.cdnBaseUrl, "cdn_base_url") : void 0;
    const zone = c.storageZoneName.replace(/^\/+|\/+$/g, "");
    const root = cleanPath(c.rootPath || "/");
    const placeholder = c.placeholder || DEFAULT_PLACEHOLDER;
    const expireHours = Number(c.signUrlExpire) > 0 ? Number(c.signUrlExpire) : 4;
    const full = (path) => cleanPath(root + "/" + path);
    const p = (o) => o.path ?? "/";
    function storageURL(path, dir) {
      const clean = cleanPath(path);
      if (clean === "/") return `${endpoint.origin}${endpoint.path}/${encodeSeg(zone)}/`;
      let u = `${endpoint.origin}${endpoint.path}/${encodeSeg(zone)}${encodePath(clean)}`;
      if (dir) u += "/";
      return u;
    }
    async function call(method, url, init = {}) {
      const res = await ctx.fetch(url, { method, body: init.body, headers: { AccessKey: c.accessKey, ...init.headers } });
      if (res.ok) return res;
      let message = (await res.text()).trim();
      try {
        const errs = JSON.parse(message);
        if (Array.isArray(errs) && errs[0]?.Message) message = errs[0].Message;
      } catch {
      }
      throw errorFromStatus(res.status, `bunny storage request failed: ${message.slice(0, 300) || res.statusText}`);
    }
    async function listAt(path, showPlaceholder) {
      const items = await (await call("GET", storageURL(path, true), { headers: { accept: "application/json" } })).json();
      const out = [];
      for (const i of items ?? []) {
        if (!i.ObjectName) continue;
        if (!showPlaceholder && !i.IsDirectory && i.ObjectName === placeholder) continue;
        out.push({
          id: i.Guid,
          name: i.ObjectName,
          size: i.IsDirectory ? 0 : i.Length,
          isDir: i.IsDirectory,
          modified: parseBunnyTime(i.LastChanged),
          created: parseBunnyTime(i.DateCreated),
          mime: i.IsDirectory ? void 0 : mimeFromName(i.ObjectName)
        });
      }
      return out;
    }
    async function putBytes(path, body, size, contentType) {
      const headers = { "content-type": contentType || "application/octet-stream" };
      if (size >= 0) headers["content-length"] = String(size);
      await call("PUT", storageURL(path, false), { body, headers });
    }
    function cdnURL(path) {
      const base = cdnBase.path;
      const clean = cleanPath(path);
      return clean === "/" ? `${cdnBase.origin}${base}/` : `${cdnBase.origin}${base}${encodePath(clean)}`;
    }
    async function signCDNURL(rawURL, clientIP) {
      const expires = String(Math.floor(Date.now() / 1e3) + expireHours * 3600);
      const u = new URL(rawURL);
      const keys = [...new Set([...u.searchParams].map(([k]) => k))].filter((k) => k !== "token" && k !== "expires").sort();
      for (const k of keys) {
        if (u.searchParams.getAll(k).length > 1) throw new DriverError("INVALID_CONFIG", `duplicate query parameter "${k}" is not supported`);
      }
      const parameterData = keys.map((k) => `${k}=${u.searchParams.get(k)}`).join("&");
      let signaturePath;
      try {
        signaturePath = decodeURIComponent(u.pathname);
      } catch {
        signaturePath = u.pathname;
      }
      const ip = c.cdnTokenIncludeIp ? clientIP : "";
      let token;
      if ((c.cdnTokenMethod || "sha256").toLowerCase().trim() === "hmac_sha256") {
        token = "HS256-" + toBase64(await hmac("SHA-256", c.cdnTokenKey, signaturePath + expires + parameterData + ip), true);
      } else {
        token = toBase64(fromHex(await sha256Hex(c.cdnTokenKey + signaturePath + expires + parameterData + ip)), true);
      }
      u.searchParams.set("token", token);
      u.searchParams.set("expires", expires);
      return u.toString();
    }
    const driver = {
      async list(dir) {
        return listAt(full(p(dir)), false);
      },
      async get(path) {
        if (cleanPath(path) === "/") return { name: "", size: 0, isDir: true };
        const abs = full(path);
        const i = abs.lastIndexOf("/");
        const parent = i <= 0 ? "/" : abs.slice(0, i);
        const name = abs.slice(i + 1);
        try {
          return (await listAt(parent, true)).find((o) => o.name === name) ?? null;
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file, args) {
        if (file.isDir) throw new DriverError("NOT_FOUND", "not a file");
        if (cdnBase) {
          const url = cdnURL(full(p(file)));
          return { url: c.cdnTokenKey ? await signCDNURL(url, args.ip ?? "") : url };
        }
        return { url: storageURL(full(p(file)), false), headers: { AccessKey: c.accessKey } };
      },
      async mkdir(parent, name) {
        await putBytes(full(`${p(parent)}/${name}/${placeholder}`), new Uint8Array(0), 0, "application/octet-stream");
      },
      async remove(obj) {
        await call("DELETE", storageURL(full(p(obj)), obj.isDir));
      },
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        await putBytes(full(`${p(dir)}/${file.name}`), body, size, file.mime || "");
      }
    };
    return driver;
  }
});
function normalizeBaseURL(raw, what) {
  let s = raw.trim();
  if (!s.includes("://")) s = "https://" + s;
  try {
    const u = new URL(s);
    if (!u.host) throw new Error();
    return { origin: u.origin, path: u.pathname.replace(/\/+$/, "") };
  } catch {
    throw new DriverError("INVALID_CONFIG", `invalid ${what}`);
  }
}
function cleanPath(p) {
  const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
var encodeSeg = (s) => encodeURIComponent(s);
var encodePath = (p) => p.split("/").map(encodeSeg).join("/");
function parseBunnyTime(v) {
  if (!v) return void 0;
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : v + "Z");
  return Number.isNaN(t) ? void 0 : t;
}

// entry.js
src_default.manifest.texts = { "zh": { "bunny.net Edge Storage zone, with optional Pull Zone (CDN) links and token authentication.": "bunny.net 边缘存储区，可选用 Pull Zone（CDN）链接和令牌认证。", "Root path": "根路径", "Storage zone name": "存储区名称", "Access key": "访问密钥", "Storage zone password (FTP & API access → Password).": "存储区密码（FTP & API access → Password）。", "Endpoint": "接口地址 (Endpoint)", "Region endpoint, e.g. `storage.bunnycdn.com`, `ny.storage.bunnycdn.com`, `sg.storage.bunnycdn.com`.": "区域地址，例如 `storage.bunnycdn.com`、`ny.storage.bunnycdn.com`、`sg.storage.bunnycdn.com`。", "CDN base URL": "CDN 地址", "Pull Zone URL linked to this storage zone, e.g. `https://example.b-cdn.net`. Without it, downloads are proxied through the storage API.": "关联到此存储区的 Pull Zone 地址，例如 `https://example.b-cdn.net`。不填则通过存储 API 中转下载。", "CDN token key": "CDN 令牌密钥", "Pull Zone token authentication key. Leave empty if token authentication is disabled.": "Pull Zone 令牌认证密钥。未启用令牌认证时留空。", "CDN token method": "CDN 令牌算法", "CDN token includes IP": "CDN 令牌绑定 IP", "Bind signed CDN URLs to the client IP.": "将签名的 CDN 链接绑定到客户端 IP。", "Sign URL expire (hours)": "签名链接有效期（小时）", "Placeholder": "占位文件名", "File created to keep empty directories; hidden from listings.": "用于保留空文件夹的占位文件，不会显示在列表中。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
