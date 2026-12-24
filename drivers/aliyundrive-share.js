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

// plugins/aliyundrive-share/src/index.ts
var API = "https://api.alipan.com";
var CANARY = "client=web,app=share,version=v2.3.1";
function limiter(perSecond) {
  const interval = 1e3 / perSecond;
  let next = 0;
  return async () => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + interval;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  };
}
var ApiError = class extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
  code;
  status;
};
var src_default = defineDriver({
  manifest: {
    name: "aliyundrive-share",
    displayName: "阿里云盘分享",
    version: "1.0.0",
    sdk: 1,
    description: "Browse an Aliyun Drive (阿里云盘) share link.",
    openlist: ["AliyundriveShare"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        required: true,
        help: "Web refresh token: log in at www.alipan.com and copy `refresh_token` from localStorage `token`."
      },
      { key: "shareId", label: "Share id", type: "string", required: true, help: "The id in `https://www.alipan.com/s/<share id>`." },
      { key: "sharePwd", label: "Share password", type: "password" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "root" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "size", "updated_at", "created_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "ASC",
        options: ["ASC", "DESC"].map((v) => ({ label: v, value: v }))
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const waitList = limiter(3.9);
    const waitLink = limiter(0.9);
    const waitOther = limiter(14.9);
    let tokenInflight = null;
    let shareInflight = null;
    let driveId = "";
    async function post(url, body, headers) {
      const res = await ctx.fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
      }
      if (!res.ok) {
        if (data?.code) throw new ApiError(data.code, res.status, `${data.code}: ${data.message ?? ""}`);
        throw errorFromStatus(res.status, res.statusText);
      }
      return data;
    }
    const toDriverError = (e) => {
      if (!(e instanceof ApiError)) return e;
      if (e.code === "AccessTokenInvalid" || e.code === "ShareLinkTokenInvalid") return new DriverError("UNAUTHORIZED", e.message);
      if (e.code.startsWith("NotFound") || e.code.startsWith("ShareLink.Cancelled") || e.code.startsWith("ShareLink.Expired"))
        return new DriverError("NOT_FOUND", e.message);
      if (e.code.startsWith("SharePwd") || e.code.startsWith("ShareLink.Forbidden")) return new DriverError("FORBIDDEN", e.message);
      if (e.code === "TooManyRequests") return new DriverError("RATE_LIMITED", e.message);
      return errorFromStatus(e.status, e.message);
    };
    async function refreshAccessToken() {
      await waitOther();
      let data;
      try {
        data = await post("https://auth.alipan.com/v2/account/token", { refresh_token: c.refreshToken, grant_type: "refresh_token" }, {});
      } catch (e) {
        throw e instanceof ApiError ? new DriverError("UNAUTHORIZED", `failed to refresh token: ${e.message}`) : e;
      }
      if (!data.access_token || !data.refresh_token) throw new DriverError("UNAUTHORIZED", "failed to refresh token: empty token");
      await ctx.state.set("access_token", data.access_token, Math.max(60, Math.min(data.expires_in ?? 7200, 7200) - 300));
      if (data.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: data.refresh_token });
      return data.access_token;
    }
    async function fetchShareToken() {
      await waitOther();
      const body = { share_id: c.shareId };
      if (c.sharePwd) body.share_pwd = c.sharePwd;
      let data;
      try {
        data = await post(`${API}/v2/share_link/get_share_token`, body, {});
      } catch (e) {
        throw toDriverError(e);
      }
      if (!data.share_token) throw new DriverError("UPSTREAM", "empty share token");
      await ctx.state.set("share_token", data.share_token, Math.max(60, (data.expires_in ?? 7200) - 300));
      return data.share_token;
    }
    async function accessToken(force = false) {
      if (!force) {
        const t = await ctx.state.get("access_token");
        if (t) return t;
      }
      tokenInflight ??= refreshAccessToken().finally(() => tokenInflight = null);
      return tokenInflight;
    }
    async function shareToken(force = false) {
      if (!force) {
        const t = await ctx.state.get("share_token");
        if (t) return t;
      }
      shareInflight ??= fetchShareToken().finally(() => shareInflight = null);
      return shareInflight;
    }
    async function request(url, body, wait, auth) {
      let retried = false;
      for (; ; ) {
        const headers = { "x-canary": CANARY, "x-share-token": await shareToken() };
        if (auth) headers.authorization = "Bearer	" + await accessToken();
        await wait();
        try {
          return await post(url, body, headers);
        } catch (e) {
          if (!retried && e instanceof ApiError && (e.code === "AccessTokenInvalid" || e.code === "ShareLinkTokenInvalid")) {
            retried = true;
            if (e.code === "AccessTokenInvalid" && auth) await accessToken(true);
            else await shareToken(true);
            continue;
          }
          throw toDriverError(e);
        }
      }
    }
    const toObj = (f) => {
      const isDir = f.type === "folder";
      return {
        id: f.file_id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: f.updated_at ? Date.parse(f.updated_at) : void 0,
        created: f.created_at ? Date.parse(f.created_at) : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: f.thumbnail || void 0,
        extra: { driveId: f.drive_id }
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function listFiles(parent) {
      const out = [];
      let marker = "";
      do {
        const r = await request(
          `${API}/adrive/v3/file/list`,
          {
            image_thumbnail_process: "image/resize,w_160/format,jpeg",
            image_url_process: "image/resize,w_1920/format,jpeg",
            limit: 200,
            order_by: c.orderBy,
            order_direction: c.orderDirection,
            parent_file_id: parent,
            share_id: c.shareId,
            video_thumbnail_process: "video/snapshot,t_1000,f_jpg,ar_auto,w_300",
            marker
          },
          waitList,
          false
        );
        out.push(...r.items ?? []);
        marker = r.next_marker ?? "";
      } while (marker);
      if (out.length && !driveId) driveId = out[0].drive_id;
      return out;
    }
    const driver = {
      async init() {
        await accessToken();
        await shareToken();
      },
      async root() {
        return { id: c.rootFolderId || "root", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        return (await listFiles(id(dir))).map(toObj);
      },
      async link(file) {
        const r = await request(
          `${API}/v2/file/get_share_link_download_url`,
          {
            drive_id: file.extra?.driveId || driveId,
            file_id: id(file),
            // Only ten minutes lifetime
            expire_sec: 600,
            share_id: c.shareId
          },
          waitLink,
          true
        );
        if (!r.download_url) throw new DriverError("UPSTREAM", "no download url");
        return { url: r.download_url, headers: { Referer: "https://www.alipan.com/" }, expiresAt: Date.now() + 54e4 };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse an Aliyun Drive (阿里云盘) share link.": "浏览阿里云盘分享链接。", "Refresh token": "刷新令牌 (Refresh token)", "Web refresh token: log in at www.alipan.com and copy `refresh_token` from localStorage `token`.": "网页版刷新令牌：登录 www.alipan.com，从 localStorage 的 `token` 中复制 `refresh_token`。", "Share id": "分享 ID", "The id in `https://www.alipan.com/s/<share id>`.": "`https://www.alipan.com/s/<分享 ID>` 中的 ID。", "Share password": "分享密码", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "name": "名称", "size": "大小", "updated_at": "更新时间", "created_at": "创建时间", "Order direction": "排序方向", "ASC": "升序", "DESC": "降序" }, "en": { "阿里云盘分享": "Aliyun Drive Share", "Browse an Aliyun Drive (阿里云盘) share link.": "Browse an Aliyun Drive share link." } };
var entry_default = src_default;
export {
  entry_default as default
};
