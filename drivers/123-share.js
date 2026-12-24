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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/123-share/src/web.ts
var WEB_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) openlist-client";
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(data) {
  let c = 4294967295;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
var enc2 = new TextEncoder();
var TABLE = "adefghlmyijnopkqrstubcvwsz";
function signPath(path, os, version) {
  const random = String(Math.round(1e7 * Math.random()));
  const nowMs = Date.now();
  const timestamp = String(Math.floor(nowMs / 1e3));
  const d = new Date(nowMs + 8 * 36e5);
  const pad = (n) => String(n).padStart(2, "0");
  const nowStr = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  const mapped = [...nowStr].map((ch) => TABLE[ch.charCodeAt(0) - 48]).join("");
  const timeSign = String(crc32(enc2.encode(mapped)));
  const data = [timestamp, random, path, os, version, timeSign].join("|");
  const dataSign = String(crc32(enc2.encode(data)));
  return [timeSign, [timestamp, random, dataSign].join("-")];
}
function getApi(rawUrl, query) {
  const u = new URL(rawUrl);
  for (const [k2, v2] of Object.entries(query ?? {})) u.searchParams.set(k2, v2);
  const [k, v] = signPath(u.pathname, "web", "3");
  u.searchParams.append(k, v);
  return u.toString();
}
function thumb(f) {
  if (!f.DownloadUrl) return void 0;
  let du;
  try {
    du = new URL(f.DownloadUrl);
  } catch {
    return void 0;
  }
  du.pathname = du.pathname.replace(/_24_24$/, "") + "_70_70";
  du.searchParams.set("w", "70");
  du.searchParams.set("h", "70");
  if (!du.searchParams.has("type")) {
    const base = f.FileName.slice(f.FileName.lastIndexOf("/") + 1);
    du.searchParams.set("type", base.replace(/^\./, ""));
  }
  if (!du.searchParams.has("trade_key")) du.searchParams.set("trade_key", "123pan-thumbnail");
  return du.toString();
}
function toObj(f) {
  const isDir = f.Type === 1;
  const t = f.UpdateAt ? Date.parse(f.UpdateAt) : NaN;
  return {
    id: String(f.FileId),
    name: f.FileName,
    size: f.Size ?? 0,
    isDir,
    modified: Number.isNaN(t) ? void 0 : t,
    created: Number.isNaN(t) ? void 0 : t,
    mime: isDir ? void 0 : mimeFromName(f.FileName),
    thumb: thumb(f),
    hash: f.Etag ? { md5: f.Etag } : void 0,
    extra: { file: f }
  };
}
function fileOf(o) {
  const f = o.extra?.file;
  if (!f) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no 123pan metadata`);
  return f;
}
async function resolveDownload(f, downloadUrl) {
  let ou;
  try {
    ou = new URL(downloadUrl);
  } catch {
    throw new DriverError("UPSTREAM", "invalid download url from 123pan");
  }
  let target = ou.toString();
  const nu = ou.searchParams.get("params");
  if (nu) {
    let decoded = "";
    try {
      decoded = atob(nu);
    } catch {
    }
    try {
      target = new URL(decoded).toString();
    } catch {
      throw new DriverError("UPSTREAM", "invalid download url from 123pan");
    }
  }
  const res = await f(target, { redirect: "manual", headers: { Referer: "https://yun.123pan.com/" } });
  let url = target;
  if (res.status === 302) {
    url = res.headers.get("location") ?? "";
    await res.body?.cancel();
  } else if (res.status < 300) {
    const body = await res.json().catch(() => ({}));
    url = body.data?.redirect_url ?? "";
  } else {
    await res.body?.cancel();
  }
  if (!url) throw new DriverError("UPSTREAM", "123pan returned no download url");
  return { url, headers: { Referer: `${ou.protocol}//${ou.host}/` } };
}
function rateLimiter(intervalMs) {
  let next = 0;
  return async () => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + intervalMs;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  };
}

// plugins/123-share/src/index.ts
var MAIN_API = "https://yun.123pan.com/b/api";
var FILE_LIST = MAIN_API + "/share/get";
var DOWNLOAD_INFO = MAIN_API + "/share/download/info";
var src_default = defineDriver({
  manifest: {
    name: "123-share",
    displayName: "123云盘分享",
    version: "1.0.0",
    sdk: 1,
    description: "Browse a 123Pan share link.",
    openlist: ["123PanShare"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "shareKey", label: "Share key", type: "string", required: true, help: "The part after `/s/` in the share link." },
      { key: "sharePwd", label: "Share password", type: "password" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      { key: "accessToken", label: "Access token", type: "password", help: "Optional 123Pan web token, for shares that need a login." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const listLimit = rateLimiter(700);
    async function request(url, method, opts = {}) {
      const res = await ctx.fetch(getApi(url, opts.query), {
        method,
        headers: {
          origin: "https://yun.123pan.com",
          referer: "https://yun.123pan.com/",
          authorization: "Bearer " + (c.accessToken ?? ""),
          "user-agent": WEB_UA,
          platform: "web",
          "app-version": "3",
          ...opts.body !== void 0 ? { "content-type": "application/json" } : {}
        },
        body: opts.body !== void 0 ? JSON.stringify(opts.body) : void 0
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
      }
      const code = Number(data.code ?? 0);
      if (code !== 0) {
        const msg = data.message || `code ${code}`;
        if (code === 401) throw new DriverError("UNAUTHORIZED", msg);
        if (code === 429) throw new DriverError("RATE_LIMITED", msg);
        throw new DriverError("UPSTREAM", msg);
      }
      return data;
    }
    const driver = {
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        for (let page = 1; ; page++) {
          await listLimit();
          const r = await request(FILE_LIST, "GET", {
            query: {
              limit: "100",
              next: "0",
              orderBy: "file_id",
              orderDirection: "desc",
              parentFileId: dir.id ?? "0",
              Page: String(page),
              shareKey: c.shareKey,
              SharePwd: c.sharePwd ?? ""
            }
          });
          const list = r.data?.InfoList ?? [];
          for (const f of list) out.push(toObj(f));
          if (!list.length || r.data.Next === "-1") break;
        }
        return out;
      },
      async link(file) {
        const f = fileOf(file);
        const r = await request(DOWNLOAD_INFO, "POST", {
          body: {
            shareKey: c.shareKey,
            SharePwd: c.sharePwd ?? "",
            etag: f.Etag,
            fileId: f.FileId,
            s3keyFlag: f.S3KeyFlag,
            size: f.Size
          }
        });
        return resolveDownload(ctx.fetch, r.data?.DownloadURL ?? "");
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse a 123Pan share link.": "浏览 123 云盘分享链接。", "Share key": "分享链接 ID", "The part after `/s/` in the share link.": "分享链接中 `/s/` 后面的部分。", "Share password": "分享密码", "Root folder id": "根文件夹 ID", "Access token": "访问令牌 (Access token)", "Optional 123Pan web token, for shares that need a login.": "可选，123 云盘网页版令牌，用于需要登录才能查看的分享。" }, "en": { "123云盘分享": "123Pan Share" } };
var entry_default = src_default;
export {
  entry_default as default
};
