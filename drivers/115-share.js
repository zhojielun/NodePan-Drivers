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

// plugins/115-share/src/index.ts
var UA_NT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var API_SHARE_SNAP = "https://115cdn.com/webapi/share/snap";
var API_SHARE_DOWNURL = "https://115cdn.com/webapi/share/downurl";
var API_LOGIN_CHECK = "https://passportapi.115.com/app/1.0/web/1.0/check/sso";
var API_QRCODE_LOGIN = "https://passportapi.115.com/app/1.0/%s/1.0/login/qrcode";
var NOT_LOGIN = /* @__PURE__ */ new Set([99, 990001, 40101032, 40101035, 40101037]);
var NOT_FOUND = /* @__PURE__ */ new Set([70005, 231011, 50003, 50015, 4100009, 4100026]);
function apiError(code, body) {
  const msg = `${code ? `code ${code}: ` : ""}${body.slice(0, 300)}`;
  if (NOT_LOGIN.has(code)) return new DriverError("UNAUTHORIZED", msg);
  if (NOT_FOUND.has(code)) return new DriverError("NOT_FOUND", msg);
  return new DriverError("UPSTREAM", msg);
}
function credentialFromCookie(cookie) {
  const items = cookie.split(";");
  if (items.length < 3) throw new DriverError("INVALID_CONFIG", "bad cookie: number of cookie pairs < 3");
  const map = {};
  for (const item of items) {
    const pair = item.trim().split("=");
    if (pair.length !== 2) throw new DriverError("INVALID_CONFIG", "bad cookie");
    map[pair[0].toUpperCase()] = pair[1];
  }
  const cr = { UID: map.UID ?? "", CID: map.CID ?? "", SEID: map.SEID ?? "", KID: map.KID ?? "" };
  if (!cr.UID || !cr.CID || !cr.SEID) throw new DriverError("INVALID_CONFIG", "bad cookie, miss UID, CID or SEID");
  return cr;
}
var toObj = (sf) => {
  const isDir = Number(sf.fc) === 0;
  const t = Number.parseInt(sf.t, 10);
  return {
    id: isDir ? String(sf.cid) : sf.fid,
    name: sf.n,
    size: Number(sf.s) || 0,
    isDir,
    modified: Number.isNaN(t) ? void 0 : t * 1e3,
    created: Number.isNaN(t) ? void 0 : t * 1e3,
    mime: isDir ? void 0 : mimeFromName(sf.n),
    thumb: sf.u || void 0,
    hash: sf.sha ? { sha1: sf.sha.toLowerCase() } : void 0
  };
};
var src_default = defineDriver({
  manifest: {
    name: "115-share",
    displayName: "115分享",
    version: "1.0.0",
    sdk: 1,
    description: "Browse a 115 share link with a logged-in 115 account.",
    openlist: ["115 Share"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "cookie", label: "Cookie", type: "text", secret: true, help: "one of QR code token and cookie required. Format: `UID=...;CID=...;SEID=...;KID=...`" },
      {
        key: "qrcodeToken",
        label: "QR code token",
        type: "text",
        secret: true,
        help: "one of QR code token and cookie required. The `uid` of a 115 login QR code that has already been scanned and confirmed; it is exchanged for a cookie on first use."
      },
      {
        key: "qrcodeSource",
        label: "QR code source",
        type: "select",
        default: "linux",
        options: ["linux", "web", "android", "ios", "tv", "alipaymini", "wechatmini", "qandroid"].map((v) => ({ label: v, value: v })),
        help: "select the QR code device, default linux"
      },
      { key: "pageSize", label: "Page size", type: "number", default: 1e3, help: "list api per page size of 115 driver" },
      { key: "limitRate", label: "Limit rate", type: "number", default: 2, help: "limit all api request rate (1r/[limit_rate]s)" },
      { key: "shareCode", label: "Share code", type: "string", required: true, help: "share code of 115 share link" },
      { key: "receiveCode", label: "Receive code", type: "string", required: true, help: "receive code of 115 share link" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let cookieHeader = "";
    const referer = `https://115cdn.com/s/${c.shareCode}?password=${c.receiveCode}&`;
    const interval = Number(c.limitRate) > 0 ? 1e3 / Number(c.limitRate) : 0;
    let nextAt = 0;
    async function waitLimit() {
      if (!interval) return;
      const now = Date.now();
      const at = Math.max(now, nextAt);
      nextAt = at + interval;
      if (at > now) await new Promise((r) => setTimeout(r, at - now));
    }
    async function call(url, init = {}) {
      const headers = {};
      if (init.ua) headers["user-agent"] = init.ua;
      if (init.referer) headers.referer = init.referer;
      if (cookieHeader) headers.cookie = cookieHeader;
      if (init.form) headers["content-type"] = "application/x-www-form-urlencoded";
      const res = await ctx.fetch(url, {
        method: init.method ?? "GET",
        headers,
        body: init.form ? new URLSearchParams(init.form).toString() : void 0
      });
      const text = await res.text();
      try {
        return Object.assign(JSON.parse(text), { _raw: text });
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
      }
    }
    const checkBasic = (r) => {
      if (r.state) return;
      throw apiError(Number(r.errno) || Number(r.errNo) || 0, r._raw);
    };
    async function shareSnap(cid, offset, ua) {
      const q = new URLSearchParams({
        share_code: c.shareCode,
        receive_code: c.receiveCode,
        cid,
        limit: String(Number(c.pageSize) || 20),
        asc: "0",
        offset: String(offset),
        format: "json"
      });
      const r = await call(`${API_SHARE_SNAP}?${q}`, { ua, referer });
      checkBasic(r);
      return r.data ?? { count: 0, list: [] };
    }
    async function login() {
      let cr;
      if (c.qrcodeToken) {
        const app = c.qrcodeSource || "linux";
        const r2 = await call(API_QRCODE_LOGIN.replace("%s", encodeURIComponent(app)), {
          method: "POST",
          form: { account: c.qrcodeToken, app }
        });
        if (r2.state !== 1 || !r2.data?.cookie) throw new DriverError("UNAUTHORIZED", `failed to login by qrcode: ${apiError(r2.code ?? 0, r2._raw).detail}`);
        cr = r2.data.cookie;
        await ctx.saveConfig({ cookie: `UID=${cr.UID};CID=${cr.CID};SEID=${cr.SEID};KID=${cr.KID}`, qrcodeToken: "" });
      } else if (c.cookie) {
        cr = credentialFromCookie(c.cookie.trim());
      } else {
        throw new DriverError("INVALID_CONFIG", "missing cookie or qrcode account");
      }
      cookieHeader = `UID=${cr.UID}; CID=${cr.CID}; SEID=${cr.SEID}; KID=${cr.KID}`;
      const r = await call(`${API_LOGIN_CHECK}?_=${Date.now()}`);
      if (r.state) throw apiError(r.code ?? 0, r._raw);
    }
    const driver = {
      async init() {
        await shareSnap("", 0);
        await login();
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        await waitLimit();
        const cid = dir.id ?? "0";
        const first = await shareSnap(cid, 0, UA_NT);
        const files = [...first.list ?? []];
        const total = Number(first.count) || 0;
        while (total > files.length) {
          const page = await shareSnap(cid, files.length);
          if (!page.list?.length) break;
          files.push(...page.list);
        }
        return files.map(toObj);
      },
      async link(file, args) {
        await waitLimit();
        const ua = args.userAgent || UA_NT;
        const q = new URLSearchParams({ share_code: c.shareCode, receive_code: c.receiveCode, file_id: file.id ?? "", dl: "1" });
        const r = await call(`${API_SHARE_DOWNURL}?${q}`, { ua, referer });
        checkBasic(r);
        const url = r.data?.url?.url;
        if (!url) throw new DriverError("UPSTREAM", "can not get download URL");
        return { url, headers: { "User-Agent": ua } };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse a 115 share link with a logged-in 115 account.": "使用已登录的 115 账号浏览 115 分享链接。", "one of QR code token and cookie required. Format: `UID=...;CID=...;SEID=...;KID=...`": "二维码 Token 和 Cookie 二选一必填。格式：`UID=...;CID=...;SEID=...;KID=...`", "QR code token": "二维码 Token", "one of QR code token and cookie required. The `uid` of a 115 login QR code that has already been scanned and confirmed; it is exchanged for a cookie on first use.": "二维码 Token 和 Cookie 二选一必填。填写已扫码并确认的 115 登录二维码的 `uid`，首次使用时会自动换成 Cookie。", "QR code source": "扫码设备类型", "select the QR code device, default linux": "扫码时使用的设备类型，默认为 linux", "web": "网页 (web)", "android": "安卓 (android)", "ios": "iOS (ios)", "tv": "电视 (tv)", "alipaymini": "支付宝小程序 (alipaymini)", "wechatmini": "微信小程序 (wechatmini)", "qandroid": "安卓平板 (qandroid)", "Page size": "每页数量", "list api per page size of 115 driver": "115 驱动列目录时，每页返回的数量", "Limit rate": "请求限速", "limit all api request rate (1r/[limit_rate]s)": "限制所有 API 的请求频率（每 [limit_rate] 秒 1 次）", "Share code": "分享码", "share code of 115 share link": "115 分享链接的分享码", "Receive code": "提取码", "receive code of 115 share link": "115 分享链接的提取码", "Root folder id": "根文件夹 ID" }, "en": { "115分享": "115 Share" } };
var entry_default = src_default;
export {
  entry_default as default
};
