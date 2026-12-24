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
function oauthTokenManager(ctx, opts) {
  const key = opts.refreshTokenKey ?? "refreshToken";
  let inflight = null;
  async function refresh() {
    const rt = ctx.config[key];
    if (!rt) throw errorFromStatus(401, "missing refresh token");
    if (opts.refresh) {
      const r = await opts.refresh(rt);
      await ctx.state.set("access_token", r.accessToken, Math.max(60, (r.expiresIn ?? 3600) - 120));
      if (r.refreshToken && r.refreshToken !== rt) await ctx.saveConfig({ [key]: r.refreshToken });
      return r.accessToken;
    }
    const body = opts.body?.(rt) ?? {
      grant_type: "refresh_token",
      refresh_token: rt,
      client_id: ctx.config.clientId,
      client_secret: ctx.config.clientSecret
    };
    const res = await ctx.fetch(opts.tokenUrl, {
      method: "POST",
      headers: { "content-type": opts.json ? "application/json" : "application/x-www-form-urlencoded" },
      body: opts.json ? JSON.stringify(body) : new URLSearchParams(body).toString()
    });
    const text = await res.text();
    if (!res.ok) throw errorFromStatus(res.status === 400 ? 401 : res.status, `token refresh failed: ${text.slice(0, 300)}`);
    const data = JSON.parse(text);
    const access = data.access_token;
    const ttl = Math.max(60, Number(data.expires_in ?? 3600) - 120);
    await ctx.state.set("access_token", access, ttl);
    if (data.refresh_token && data.refresh_token !== rt) await ctx.saveConfig({ [key]: data.refresh_token });
    return access;
  }
  return {
    async token(force = false) {
      if (!force) {
        const cached = await ctx.state.get("access_token");
        if (cached) return cached;
      }
      inflight ??= refresh().finally(() => inflight = null);
      return inflight;
    }
  };
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/google-photo/src/index.ts
var API = "https://photoslibrary.googleapis.com/v1";
var FETCH_ALL = "all";
var FETCH_ALBUMS = "albums";
var FETCH_ROOT = "root";
var FETCH_SHARE_ALBUMS = "share_albums";
var src_default = defineDriver({
  manifest: {
    name: "google-photo",
    displayName: "Google Photos",
    version: "1.0.0",
    sdk: 1,
    description: "Google Photos library (all media, albums and shared albums) through the Photos Library API.",
    openlist: ["GooglePhoto"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "root", help: "`root`, `all`, `albums`, `share_albums` or an album id." },
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      { key: "clientId", label: "Client ID", type: "string", required: true, default: "202264815644.apps.googleusercontent.com" },
      { key: "clientSecret", label: "Client secret", type: "password", required: true, default: "X4Z3ca8xfWDb1Voo-F9a7ZxJ" },
      { key: "showArchive", label: "Show archive", type: "boolean", default: false, help: "Kept for OpenList compatibility; currently has no effect (as in OpenList)." }
    ]
  },
  create(ctx) {
    const tokens = oauthTokenManager(ctx, { tokenUrl: "https://www.googleapis.com/oauth2/v4/token" });
    async function request(url, init = {}) {
      const u = new URL(url);
      for (const [k, v] of Object.entries(init.query ?? {})) u.searchParams.set(k, v);
      for (let attempt = 0; ; attempt++) {
        const res = await ctx.fetch(u.toString(), {
          method: init.method ?? "GET",
          headers: { authorization: `Bearer ${await tokens.token(attempt > 0)}`, "accept-encoding": "gzip" }
        });
        const text = await res.text();
        if (res.ok) return text ? JSON.parse(text) : {};
        let code = res.status;
        let message = text.slice(0, 300);
        try {
          const e = JSON.parse(text);
          if (e.error?.code) code = e.error.code;
          if (e.error?.message) message = e.error.message;
        } catch {
        }
        if (code === 401 && attempt === 0) continue;
        throw errorFromStatus(code, message);
      }
    }
    async function fetchItems(url, query, method) {
      const out = [];
      let pageToken = "";
      do {
        const q = { ...query };
        if (pageToken) q.pageToken = pageToken;
        const r = await request(url, { method, query: q });
        out.push(...r.mediaItems ?? [], ...r.albums ?? [], ...r.sharedAlbums ?? []);
        pageToken = r.nextPageToken ?? "";
      } while (pageToken);
      return out;
    }
    function getFiles(id) {
      switch (id) {
        case FETCH_ALL:
          return fetchItems(`${API}/mediaItems`, { fields: "mediaItems(id,baseUrl,mimeType,mediaMetadata,filename),nextPageToken", pageSize: "100" }, "GET");
        case FETCH_ALBUMS:
          return fetchItems(`${API}/albums`, { fields: "albums(id,title,coverPhotoBaseUrl),nextPageToken", pageSize: "50" }, "GET");
        case FETCH_SHARE_ALBUMS:
          return fetchItems(`${API}/sharedAlbums`, { fields: "sharedAlbums(id,title,coverPhotoBaseUrl),nextPageToken", pageSize: "50" }, "GET");
        case FETCH_ROOT:
          return Promise.resolve([FETCH_ALL, FETCH_ALBUMS, FETCH_SHARE_ALBUMS].map((v) => ({ id: v, title: v })));
        default:
          return fetchItems(
            `${API}/mediaItems:search`,
            { fields: "mediaItems(id,baseUrl,mimeType,mediaMetadata,filename),nextPageToken", pageSize: "100", albumId: id },
            "POST"
          );
      }
    }
    const toObj = (f) => {
      if (f.mediaMetadata) {
        const name = f.filename ?? "";
        return {
          id: f.id,
          name,
          size: 0,
          isDir: false,
          modified: f.mediaMetadata.creationTime ? Date.parse(f.mediaMetadata.creationTime) : void 0,
          mime: f.mimeType || mimeFromName(name),
          thumb: f.baseUrl ? f.baseUrl + "=w100-h100-c" : void 0
        };
      }
      return { id: f.id, name: f.title ?? "", size: 0, isDir: true };
    };
    const driver = {
      async init() {
        await tokens.token(true);
      },
      async root() {
        return { id: ctx.config.rootFolderId || FETCH_ROOT, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        return (await getFiles(dir.id ?? FETCH_ROOT)).map(toObj);
      },
      async link(file) {
        if (!file.id) throw new DriverError("INTERNAL", "object has no id");
        const f = await request(`${API}/mediaItems/${encodeURIComponent(file.id)}`, {
          query: { fields: "mediaMetadata,baseUrl,mimeType" }
        });
        const expiresAt = Date.now() + 55 * 6e4;
        if (f.mimeType?.includes("image/")) return { url: f.baseUrl + "=d", expiresAt };
        if (f.mimeType?.includes("video/")) return { url: f.baseUrl + "=dv", expiresAt };
        throw new DriverError("NOT_SUPPORTED", `unsupported media type ${f.mimeType ?? "unknown"}`);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Google Photos library (all media, albums and shared albums) through the Photos Library API.": "通过 Photos Library API 访问 Google Photos（所有媒体、相册和共享相册）。", "Root folder id": "根文件夹 ID", "`root`, `all`, `albums`, `share_albums` or an album id.": "`root`、`all`、`albums`、`share_albums` 或相册 ID。", "Refresh token": "刷新令牌 (Refresh token)", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Show archive": "显示归档内容", "Kept for OpenList compatibility; currently has no effect (as in OpenList).": "为兼容 OpenList 保留；目前不起作用（与 OpenList 一致）。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
