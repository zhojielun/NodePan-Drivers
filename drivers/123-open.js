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
var bytes = (d) => typeof d === "string" ? enc.encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/123-open/src/index.ts
var API = "https://open-api.123pan.com";
var ACCESS_TOKEN = API + "/api/v1/access_token";
var ep = (path, qps) => ({ url: API + path, qps });
var USER_INFO = ep("/api/v1/user/info", 1);
var FILE_LIST = ep("/api/v2/file/list", 3);
var DOWNLOAD_INFO = ep("/api/v1/file/download_info", 5);
var DIRECT_LINK = ep("/api/v1/direct-link/url", 5);
var MKDIR = ep("/upload/v1/file/mkdir", 2);
var MOVE = ep("/api/v1/file/move", 1);
var RENAME = ep("/api/v1/file/name", 1);
var TRASH = ep("/api/v1/file/trash", 2);
var UPLOAD_CREATE = ep("/upload/v2/file/create", 2);
var UPLOAD_COMPLETE = ep("/upload/v2/file/upload_complete", 0);
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function parseTime(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(s ?? "");
  if (!m) return void 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 8 * 36e5;
}
var toObj = (f) => {
  const isDir = f.type === 1;
  return {
    id: String(f.fileId),
    name: f.filename,
    size: f.size ?? 0,
    isDir,
    modified: parseTime(f.updateAt),
    created: parseTime(f.createAt),
    mime: isDir ? void 0 : mimeFromName(f.filename),
    hash: f.etag ? { md5: f.etag } : void 0,
    extra: { etag: f.etag }
  };
};
var src_default = defineDriver({
  manifest: {
    name: "123-open",
    displayName: "123云盘开放平台",
    version: "1.0.0",
    sdk: 1,
    description: "123Pan through the official open platform API.",
    openlist: ["123 Open"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "clientId", label: "ClientID", type: "string", help: "Apply at [123pan developer](https://www.123pan.com/developer)." },
      { key: "clientSecret", label: "ClientSecret", type: "password" },
      { key: "accessToken", label: "AccessToken", type: "password", help: "Fixed access token, used only when neither the online API nor client credentials are configured." },
      { key: "refreshToken", label: "RefreshToken", type: "password", help: "Refresh token for the online API (from the OpenList token page)." },
      { key: "useOnlineApi", label: "Use online API", type: "boolean", default: true },
      { key: "apiUrlAddress", label: "Online API address", type: "url", default: "https://api.oplist.org/123cloud/renewapi" },
      { key: "uploadThread", label: "UploadThread", type: "number", default: 3, help: "the threads of upload" },
      { key: "directLink", label: "DirectLink", type: "boolean", default: false, help: "use direct link when download file" },
      { key: "directLinkPrivateKey", label: "DirectLinkPrivateKey", type: "password", help: "private key for direct link, if URL authentication is enabled" },
      { key: "directLinkValidDuration", label: "DirectLinkValidDuration", type: "number", default: 30, help: "minutes, if URL authentication is enabled" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const onlineMode = () => !!(c.useOnlineApi !== false && c.refreshToken && c.apiUrlAddress);
    const proactive = () => onlineMode() || !!(c.clientId && c.clientSecret);
    let inflight = null;
    async function flushAccessToken() {
      if (onlineMode()) {
        const u = new URL(c.apiUrlAddress);
        u.searchParams.set("refresh_ui", c.refreshToken);
        u.searchParams.set("server_use", "true");
        u.searchParams.set("driver_txt", "123cloud_oa");
        const res = await ctx.fetch(u.toString());
        const r = await res.json().catch(() => ({}));
        if (!r.access_token || !r.refresh_token) {
          const msg = r.error_description || r.text || r.message || r.error || "empty access_token or refresh_token returned from official API";
          throw new DriverError("UNAUTHORIZED", `failed to refresh token: ${msg}`);
        }
        const expiresIn = Number(r.expires_in);
        if (!(expiresIn > 0)) throw new DriverError("UNAUTHORIZED", "invalid expires_in from official API");
        await ctx.state.set("access_token", r.access_token, Math.max(60, expiresIn - 300));
        if (r.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: r.refresh_token });
        return r.access_token;
      }
      if (c.clientId && c.clientSecret) {
        const res = await ctx.fetch(ACCESS_TOKEN, {
          method: "POST",
          headers: { platform: "open_platform", "content-type": "application/json" },
          body: JSON.stringify({ clientID: c.clientId, clientSecret: c.clientSecret })
        });
        const r = await res.json().catch(() => ({}));
        if (r.code !== 0) throw new DriverError("UNAUTHORIZED", `get access token failed: ${r.message ?? `HTTP ${res.status}`}`);
        const exp = r.data?.expiredAt ? Date.parse(r.data.expiredAt) : NaN;
        if (!r.data?.accessToken || Number.isNaN(exp)) throw new DriverError("UNAUTHORIZED", "invalid token payload from developer API");
        await ctx.state.set("access_token", r.data.accessToken, Math.max(60, Math.floor((exp - Date.now()) / 1e3) - 300));
        return r.data.accessToken;
      }
      throw new DriverError("UNAUTHORIZED", "no valid authentication method available");
    }
    async function getAccessToken(force) {
      if (!proactive()) {
        if (force || !c.accessToken) throw new DriverError("UNAUTHORIZED", "access token expired and no refresh method is configured");
        return c.accessToken;
      }
      if (!force) {
        const cached = await ctx.state.get("access_token");
        if (cached) return cached;
      }
      inflight ??= flushAccessToken().finally(() => inflight = null);
      return inflight;
    }
    const windows = /* @__PURE__ */ new Map();
    async function acquire(e) {
      if (e.qps <= 0) return;
      for (; ; ) {
        const now = Date.now();
        const w = (windows.get(e.url) ?? []).filter((t) => now - t < 1e3);
        if (w.length < e.qps) {
          w.push(now);
          windows.set(e.url, w);
          return;
        }
        windows.set(e.url, w);
        await sleep(1e3 - (now - w[0]) + 5);
      }
    }
    async function request(e, method, opts = {}) {
      let refreshed = false;
      for (let attempt = 0; ; attempt++) {
        const token = await getAccessToken(false);
        let url = e.url;
        if (opts.query) url += "?" + new URLSearchParams(opts.query).toString();
        await acquire(e);
        const res = await ctx.fetch(url, {
          method,
          headers: { authorization: "Bearer " + token, platform: "open_platform", "content-type": "application/json" },
          body: opts.body !== void 0 ? JSON.stringify(opts.body) : void 0
        });
        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
        }
        const code = Number(data.code);
        if (code === 0) return data;
        if (code === 401 && !refreshed) {
          refreshed = true;
          await getAccessToken(true);
          continue;
        }
        if (code === 429 && attempt < 5) {
          await sleep(500);
          continue;
        }
        const msg = data.message || `code ${code}`;
        if (code === 401) throw new DriverError("UNAUTHORIZED", msg);
        if (code === 429) throw new DriverError("RATE_LIMITED", msg);
        throw new DriverError("UPSTREAM", msg);
      }
    }
    async function getUid() {
      const cached = await ctx.state.get("uid");
      if (cached) return cached;
      const r = await request(USER_INFO, "GET");
      await ctx.state.set("uid", r.data.uid);
      return r.data.uid;
    }
    async function signUrl(origin, privateKey, uid, validMinutes) {
      const ts = Math.floor(Date.now() / 1e3) + validMinutes * 60;
      const rand = crypto.randomUUID().replace(/-/g, "");
      const u = new URL(origin);
      let path = u.pathname;
      try {
        path = decodeURIComponent(path);
      } catch {
      }
      const sum = await md5Hex(`${path}-${ts}-${rand}-${uid}-${privateKey}`);
      u.searchParams.append("auth_key", `${ts}-${rand}-${uid}-${sum}`);
      return u.toString();
    }
    const num = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return Number(o.id);
    };
    const create = (parentFileId, filename, etag, size) => request(UPLOAD_CREATE, "POST", {
      body: { parentFileId, filename, etag: etag.toLowerCase(), size, duplicate: 2, containDir: false }
    }).then((r) => r.data);
    async function uploadSlices(name, buf, cr) {
      const server = cr.servers?.[0];
      const chunk = Number(cr.sliceSize);
      if (!server || !(chunk > 0)) throw new DriverError("UPSTREAM", "upload create returned no upload server");
      const total = buf.byteLength;
      const count = Math.ceil(total / chunk);
      const threadsCfg = Number(c.uploadThread);
      const threads = Math.max(1, Math.min(count, threadsCfg >= 1 && threadsCfg <= 32 ? threadsCfg : 3));
      const sendSlice = async (partNumber) => {
        const part = buf.subarray((partNumber - 1) * chunk, Math.min(partNumber * chunk, total));
        const sliceMD5 = await md5Hex(part);
        let lastErr;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (attempt > 0) await sleep(1e3 * 2 ** (attempt - 1));
          const form = new FormData();
          form.append("preuploadID", cr.preuploadID);
          form.append("sliceNo", String(partNumber));
          form.append("sliceMD5", sliceMD5);
          form.append("slice", new Blob([part]), `${name}.part${partNumber}`);
          const res = await ctx.fetch(server + "/upload/v2/file/slice", {
            method: "POST",
            headers: { authorization: "Bearer " + await getAccessToken(false), platform: "open_platform" },
            body: form
          });
          const text = await res.text();
          if (res.status !== 200) {
            lastErr = new DriverError("UPSTREAM", `slice ${partNumber} upload failed, status code: ${res.status}`);
            continue;
          }
          let r = {};
          try {
            r = JSON.parse(text);
          } catch {
          }
          if (r.code === 0) return;
          lastErr = new DriverError("UPSTREAM", `slice ${partNumber} upload failed: ${r.message ?? text.slice(0, 200)}`);
        }
        throw lastErr;
      };
      const queue = Array.from({ length: count }, (_, i) => i + 1);
      await Promise.all(
        Array.from({ length: threads }, async () => {
          for (let n = queue.shift(); n !== void 0; n = queue.shift()) await sendSlice(n);
        })
      );
    }
    const driver = {
      async init() {
        await getAccessToken(false);
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let lastFileId = 0;
        while (lastFileId !== -1) {
          const r = await request(FILE_LIST, "GET", {
            query: {
              parentFileId: String(num(dir)),
              limit: "100",
              lastFileId: String(lastFileId),
              trashed: "false",
              searchMode: "",
              searchData: ""
            }
          });
          for (const f of r.data?.fileList ?? []) if (!f.trashed) out.push(toObj(f));
          lastFileId = Number(r.data?.lastFileId ?? -1);
        }
        return out;
      },
      async link(file) {
        const fileId = String(num(file));
        if (c.directLink) {
          const r2 = await request(DIRECT_LINK, "GET", { query: { fileID: fileId } });
          if (!c.directLinkPrivateKey) return { url: r2.data.url, expiresAt: Date.now() + 365 * 24 * 36e5 };
          const minutes = Number(c.directLinkValidDuration) || 0;
          const url = await signUrl(r2.data.url, c.directLinkPrivateKey, await getUid(), minutes);
          return { url, expiresAt: Date.now() + minutes * 6e4 };
        }
        const r = await request(DOWNLOAD_INFO, "GET", { query: { fileId } });
        return { url: r.data.downloadUrl };
      },
      async mkdir(parent, name) {
        await request(MKDIR, "POST", { body: { parentID: String(num(parent)), name } });
      },
      async move(obj, dst) {
        await request(MOVE, "POST", { body: { fileIDs: [num(obj)], toParentFileID: num(dst) } });
      },
      async rename(obj, newName) {
        await request(RENAME, "PUT", { body: { fileId: num(obj), fileName: newName } });
      },
      async copy(obj, dst) {
        const etag = String(obj.extra?.etag ?? "");
        if (obj.isDir || !etag) throw new DriverError("NOT_SUPPORTED", "only files already known to 123pan by MD5 can be copied");
        const r = await create(num(dst), obj.name, etag, obj.size);
        if (!r.reuse) throw new DriverError("NOT_SUPPORTED", "copy is only possible through instant upload (秒传)");
      },
      async remove(obj) {
        await request(TRASH, "POST", { body: { fileIDs: [num(obj)] } });
      },
      async put(dir, file) {
        const ab = await new Response(file.stream).arrayBuffer();
        const buf = new Uint8Array(ab);
        const etag = await md5Hex(ab);
        const parent = num(dir);
        const done = (fileId) => ({
          id: String(fileId),
          name: file.name,
          size: buf.byteLength,
          isDir: false,
          hash: { md5: etag },
          extra: { etag }
        });
        const cr = await create(parent, file.name, etag, buf.byteLength);
        if (cr.reuse && cr.fileID) return done(cr.fileID);
        await uploadSlices(file.name, buf, cr);
        for (let i = 0; i < 60; i++) {
          const r = await request(UPLOAD_COMPLETE, "POST", {
            body: { preuploadID: cr.preuploadID }
          }).catch(() => null);
          if (r?.data?.completed && r.data.fileID) return done(r.data.fileID);
          await sleep(1e3);
        }
        throw new DriverError("UPSTREAM", "upload complete timeout");
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "123Pan through the official open platform API.": "通过官方开放平台 API 访问 123 云盘。", "ClientID": "客户端 ID (ClientID)", "Apply at [123pan developer](https://www.123pan.com/developer).": "在 [123 云盘开放平台](https://www.123pan.com/developer) 申请。", "ClientSecret": "客户端密钥 (ClientSecret)", "AccessToken": "访问令牌 (AccessToken)", "Fixed access token, used only when neither the online API nor client credentials are configured.": "固定的访问令牌，仅在未配置在线 API 和客户端凭据时使用。", "RefreshToken": "刷新令牌 (RefreshToken)", "Refresh token for the online API (from the OpenList token page).": "在线 API 使用的刷新令牌（从 OpenList 令牌页面获取）。", "Use online API": "使用在线 API", "Online API address": "在线 API 地址", "UploadThread": "上传线程数", "the threads of upload": "上传使用的线程数", "DirectLink": "使用直链", "use direct link when download file": "下载文件时使用直链", "DirectLinkPrivateKey": "直链私钥", "private key for direct link, if URL authentication is enabled": "直链私钥，启用了 URL 鉴权时填写", "DirectLinkValidDuration": "直链有效时长", "minutes, if URL authentication is enabled": "单位：分钟，启用了 URL 鉴权时有效", "Root folder id": "根文件夹 ID" }, "en": { "123云盘开放平台": "123Pan Open Platform" } };
var entry_default = src_default;
export {
  entry_default as default
};
