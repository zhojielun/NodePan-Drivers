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
async function* chunkStream(stream, size) {
  const reader = stream.getReader();
  let buf = new Uint8Array(size);
  let n = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    let off = 0;
    while (off < value.length) {
      const take = Math.min(size - n, value.length - off);
      buf.set(value.subarray(off, off + take), n);
      n += take;
      off += take;
      if (n === size) {
        yield buf;
        buf = new Uint8Array(size);
        n = 0;
      }
    }
  }
  if (n > 0) yield buf.subarray(0, n);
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
function fromBase64(s) {
  const n = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(n + "===".slice((n.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/cloudreve-v4/src/index.ts
var DEFAULT_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var META_UPLOAD_SESSION = "sys:upload_session_id";
var META_THUMB_DISABLED = "thumb:disabled";
var CODE_LOGIN_REQUIRED = 401;
var CODE_PATH_NOT_EXIST = 40016;
var CODE_CREDENTIAL_INVALID = 40020;
var CODE_OBJECT_EXISTED = 40004;
var CODE_LOCK_CONFLICT = 40073;
var PAGE_SIZE = 100;
var MAX_PART = 90 * 1024 * 1024;
var ONEDRIVE_FALLBACK_PART = 320 * 1024 * 160;
var URL_PAGE = 100;
var SESSION_TTL = 86400;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function parseJwt(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new DriverError("UNAUTHORIZED", `invalid token: expected a JWT with 3 parts, got ${parts.length}`);
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(new TextDecoder().decode(fromBase64(b64 + "=".repeat((4 - b64.length % 4) % 4))));
  } catch {
    throw new DriverError("UNAUTHORIZED", "invalid token content, ensure the token is a valid JWT");
  }
}
var src_default = defineDriver({
  manifest: {
    name: "cloudreve-v4",
    displayName: "Cloudreve V4",
    version: "1.0.0",
    sdk: 1,
    description: "Cloudreve V4 server (/api/v4).",
    openlist: ["Cloudreve V4"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "address", label: "Address", type: "url", required: true, placeholder: "https://cloudreve.example.com" },
      {
        key: "rootFolderPath",
        label: "Root folder path",
        type: "string",
        default: "cloudreve://my",
        help: "Cloudreve URI of the mount root, e.g. `cloudreve://my/Videos`. A URI ending in `@share` mounts a share without login."
      },
      { key: "username", label: "Username", type: "string", help: "Email. With a password, the driver logs in and renews tokens by itself." },
      { key: "password", label: "Password", type: "password" },
      { key: "accessToken", label: "Access token", type: "password", help: "Alternative to username/password." },
      { key: "refreshToken", label: "Refresh token", type: "password", help: "Lets the driver renew the access token. Rotated tokens are saved automatically." },
      { key: "customUa", label: "Custom UA", type: "string" },
      {
        key: "ocrApi",
        label: "OCR API",
        type: "url",
        default: "https://openlistteam-ocr-api-server.hf.space/ocr/file/json",
        help: "Used to solve the login image captcha when the site requires one."
      },
      { key: "enableFolderSize", label: "Enable folder size", type: "boolean", default: false, help: "One extra request per folder when listing." },
      { key: "enableThumb", label: "Enable thumbnails", type: "boolean", default: false, help: "One extra request per file when listing." },
      { key: "enableVersionUpload", label: "Enable version upload", type: "boolean", default: false, help: "Upload over an existing file as a new version instead of replacing it." },
      { key: "hideUploading", label: "Hide uploading files", type: "boolean", default: false },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        required: true,
        default: "name",
        options: ["name", "size", "updated_at", "created_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        required: true,
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.address ?? "").replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "address is required");
    const rootUri = (c.rootFolderPath || "cloudreve://my").replace(/\/+$/, "");
    const isShare = rootUri.endsWith("@share");
    const ua = () => c.customUa || DEFAULT_UA;
    const canLogin = () => !!(c.username && c.password);
    async function rawRequest(method, path, o = {}) {
      let u = `${address}/api/v4${path}`;
      if (o.query) u += "?" + new URLSearchParams(o.query).toString();
      const headers = { accept: "application/json, text/plain, */*", "user-agent": ua(), ...o.headers };
      if (c.accessToken && !isShare) headers.authorization = `Bearer ${c.accessToken}`;
      let body = o.body;
      if (o.json !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(o.json);
      }
      const res = await ctx.fetch(u, { method, headers, body });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
      try {
        return JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
      }
    }
    function codeError(r) {
      if (r.code === CODE_LOGIN_REQUIRED) return new DriverError("UNAUTHORIZED", r.msg || "login required");
      if (r.code === CODE_CREDENTIAL_INVALID) return new DriverError("UNAUTHORIZED", "failed to issue token");
      if (r.code === CODE_PATH_NOT_EXIST) return new DriverError("NOT_FOUND", r.msg || "path not exist");
      if (r.code === CODE_OBJECT_EXISTED) return new DriverError("ALREADY_EXISTS", r.msg || "object existed");
      return new DriverError("UPSTREAM", `${r.code}: ${r.msg}`);
    }
    async function plain(method, path, o = {}) {
      const r = await rawRequest(method, path, o);
      if (r.code !== 0) throw codeError(r);
      return r.data;
    }
    async function request(method, path, o = {}) {
      await ensureToken();
      const r = await rawRequest(method, path, o);
      if (r.code === 0 || o.raw) return o.raw ? r : r.data;
      if (r.code === CODE_LOGIN_REQUIRED && !o.noRetry && !isShare && (canLogin() || c.refreshToken)) {
        if (canLogin()) await sharedAuth(login);
        else await sharedAuth(refreshToken);
        const r2 = await rawRequest(method, path, o);
        if (r2.code === 0) return r2.data;
        throw codeError(r2);
      }
      throw codeError(r);
    }
    let inflight = null;
    const sharedAuth = (fn) => inflight ??= fn().finally(() => inflight = null);
    async function saveToken(t) {
      await ctx.saveConfig({ accessToken: t.access_token, refreshToken: t.refresh_token });
      const exp = {
        access: t.access_token,
        accessExpires: Date.parse(t.access_expires) || void 0,
        refreshExpires: Date.parse(t.refresh_expires) || void 0
      };
      await ctx.state.set("token_expiry", exp, 90 * 86400);
    }
    async function login() {
      const site = await plain("GET", "/site/config/login");
      const prep = await plain("GET", "/session/prepare", {
        query: { email: c.username }
      });
      if (!prep.password_enabled) throw new DriverError("UNAUTHORIZED", "password login is not enabled on this site");
      if (prep.webauthn_enabled) throw new DriverError("UNAUTHORIZED", "webauthn is not supported; use access/refresh tokens");
      let err;
      for (let i = 0; i < 5; i++) {
        try {
          return await doLogin(!!site.login_captcha);
        } catch (e) {
          err = e;
          if (!(e instanceof DriverError) || !e.detail.endsWith("CAPTCHA not match.")) break;
        }
      }
      throw err;
    }
    async function doLogin(needCaptcha) {
      const body = { email: c.username, password: c.password };
      if (needCaptcha) {
        const basic = await plain("GET", "/site/config/basic");
        if (basic.captcha_type !== "normal") throw new DriverError("UNAUTHORIZED", `captcha type ${basic.captcha_type} not supported; use access/refresh tokens`);
        const cap = await plain("GET", "/site/captcha");
        const prefix = "data:image/png;base64,";
        if (!cap.image?.startsWith(prefix)) throw new DriverError("UPSTREAM", "can not get captcha");
        if (!c.ocrApi) throw new DriverError("INVALID_CONFIG", "the site requires a login captcha: set an OCR API or use tokens");
        const form = new FormData();
        form.append("image", new Blob([fromBase64(cap.image.slice(prefix.length))], { type: "image/png" }), "validateCode.png");
        const ocr = await (await ctx.fetch(c.ocrApi, { method: "POST", body: form })).json().catch(() => ({}));
        if (ocr.status !== 200) throw new DriverError("UPSTREAM", `ocr error: ${ocr.msg ?? "bad response"}`);
        if (!ocr.result) throw new DriverError("UPSTREAM", "ocr error: empty result");
        body.ticket = cap.ticket;
        body.captcha = ocr.result;
      }
      const r = await rawRequest("POST", "/session/token", { json: body });
      if (r.code !== 0) throw new DriverError("UNAUTHORIZED", `login failed: ${r.msg}`);
      await saveToken(r.data.token);
    }
    async function refreshToken() {
      if (!c.refreshToken) {
        if (canLogin()) await login();
        return;
      }
      try {
        parseJwt(c.refreshToken);
      } catch (e) {
        if (canLogin()) return login();
        throw new DriverError("UNAUTHORIZED", `invalid refresh token: ${e.detail}`);
      }
      const r = await rawRequest("POST", "/session/token/refresh", { json: { refresh_token: c.refreshToken } });
      if (r.code === CODE_CREDENTIAL_INVALID) {
        if (canLogin()) return login();
        throw new DriverError("UNAUTHORIZED", "this session is no longer valid, provide new tokens");
      }
      if (r.code !== 0) throw codeError(r);
      await saveToken(r.data);
    }
    async function isTokenExpired() {
      if (isShare) return false;
      if (!c.refreshToken) return canLogin();
      if (!c.accessToken) return true;
      const exp = await ctx.state.get("token_expiry");
      const known = exp && exp.access === c.accessToken ? exp : null;
      let expires;
      if (known?.accessExpires) expires = known.accessExpires;
      else {
        let jwt;
        try {
          jwt = parseJwt(c.accessToken);
        } catch {
          return false;
        }
        expires = Number(jwt.exp) * 1e3;
      }
      if (expires >= Date.now() + 10 * 6e4) return false;
      if (known?.refreshExpires && known.refreshExpires < Date.now()) return canLogin();
      return true;
    }
    async function ensureToken() {
      if (inflight) return inflight;
      if (await isTokenExpired()) await sharedAuth(refreshToken);
    }
    const pathUri = (path) => rootUri + path.split("/").filter(Boolean).map((s) => "/" + encodeURIComponent(s)).join("");
    const uriOf = (o) => o.extra?.uri ?? pathUri(o.path ?? "/");
    const childUri = (dirUri, name) => `${dirUri}/${encodeURIComponent(name)}`;
    const toObj = (f, thumb) => {
      const isDir = f.type === 1;
      return {
        id: f.id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: Date.parse(f.updated_at) || void 0,
        created: Date.parse(f.created_at) || void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb,
        extra: { uri: f.path }
      };
    };
    async function remove(uri) {
      const body = { uris: [uri], unlink: false, skip_soft_delete: true };
      const r = await request("DELETE", "/file", { json: body, raw: true });
      if (r.code === 0) return;
      if (r.code === CODE_LOCK_CONFLICT && r.msg === "Lock conflict" && Array.isArray(r.data) && r.data.length) {
        await request("DELETE", "/file/lock", { json: { tokens: r.data.map((d) => d.token) } });
        await request("DELETE", "/file", { json: body });
        return;
      }
      throw codeError(r);
    }
    const rename = (uri, newName) => request("POST", "/file/rename", { json: { new_name: newName, uri } });
    async function withReplace(dirUri, name, create) {
      try {
        return { result: await create() };
      } catch (e) {
        if (!(e instanceof DriverError) || e.code !== "ALREADY_EXISTS") throw e;
      }
      const tmpName = `${name}.openlist_to_delete`;
      await rename(childUri(dirUri, name), tmpName);
      const replaced = { tmpUri: childUri(dirUri, tmpName), name };
      try {
        return { result: await create(), replaced };
      } catch (e) {
        await rename(replaced.tmpUri, name).catch(() => {
        });
        throw e;
      }
    }
    async function finishReplace(s, ok) {
      if (!s.replaced) return;
      if (ok) await remove(s.replaced.tmpUri);
      else await rename(s.replaced.tmpUri, s.replaced.name).catch(() => {
      });
    }
    async function createEmpty(dir, name) {
      const dirUri = uriOf(dir);
      const { replaced } = await withReplace(
        dirUri,
        name,
        () => request("POST", "/file/create", { json: { type: "file", uri: childUri(dirUri, name), error_on_conflict: true } })
      );
      if (replaced) await remove(replaced.tmpUri);
    }
    async function openSession(dir, name, size, forMultipart) {
      const dirUri = uriOf(dir);
      const listing = await request("GET", "/file", {
        query: { page_size: "10", uri: dirUri, order_by: "created_at", order_direction: "asc", page: "0" }
      });
      const body = {
        uri: childUri(dirUri, name),
        size,
        policy_id: listing.storage_policy.id,
        last_modified: Date.now(),
        mime_type: ""
      };
      if (c.enableVersionUpload) body.entity_type = "version";
      const { result: u, replaced } = await withReplace(dirUri, name, () => request("PUT", "/file/upload", { json: body }));
      const type = u.storage_policy.relay ? "local" : u.storage_policy.type;
      const session = {
        sid: u.session_id,
        uri: u.uri,
        type,
        size,
        partSize: u.chunk_size > 0 ? u.chunk_size : size,
        credential: u.credential,
        completeURL: u.completeURL,
        callbackSecret: u.callback_secret,
        url: u.upload_urls?.[0],
        replaced
      };
      const fail = async (err) => {
        await deleteSession(session);
        throw err;
      };
      if (!["local", "remote", "onedrive", "s3", "ks3"].includes(type)) {
        await fail(new DriverError("NOT_SUPPORTED", `upload to storage policy "${type}" is not supported`));
      }
      if (forMultipart && session.partSize > MAX_PART && size > MAX_PART) {
        if (type === "onedrive") session.partSize = ONEDRIVE_FALLBACK_PART;
        else
          await fail(
            new DriverError("NOT_SUPPORTED", `storage policy chunk size (${session.partSize} bytes) is too large for chunked upload; lower it to at most 90 MiB in Cloudreve`)
          );
      }
      return { session, resp: u };
    }
    async function deleteSession(s) {
      await request("DELETE", "/file/upload", { json: { id: s.sid, uri: s.uri } }).catch(() => {
      });
      await finishReplace(s, false);
    }
    async function uploadUrl(s, index) {
      let url;
      if (s.urls) url = s.urls[index];
      else {
        const page = await ctx.state.get(`up:${s.sid}:urls:${Math.floor(index / URL_PAGE)}`);
        url = page?.[index % URL_PAGE];
      }
      if (!url) throw new DriverError("UPSTREAM", `no upload url for chunk ${index + 1}`);
      return url;
    }
    async function uploadChunk(s, index, body, size, reusable) {
      const offset = index * s.partSize;
      switch (s.type) {
        case "local":
          await request("POST", `/file/upload/${s.sid}/${index}`, {
            body,
            headers: { "content-type": "application/octet-stream" },
            noRetry: !reusable
          });
          return String(index + 1);
        case "remote": {
          const res = await ctx.fetch(`${s.url}?chunk=${index}`, {
            method: "POST",
            headers: { authorization: s.credential ?? "", "user-agent": ua() },
            body
          });
          const text = await res.text();
          if (res.status !== 200) throw errorFromStatus(res.status, `slave upload failed: ${text.slice(0, 200)}`);
          let r;
          try {
            r = JSON.parse(text);
          } catch {
            throw new DriverError("UPSTREAM", `slave upload: invalid response`);
          }
          if (r.code !== 0) throw new DriverError("UPSTREAM", `slave upload: ${r.msg}`);
          return String(index + 1);
        }
        case "onedrive": {
          const res = await ctx.fetch(s.url, {
            method: "PUT",
            headers: { "content-range": `bytes ${offset}-${offset + size - 1}/${s.size}`, "user-agent": ua() },
            body
          });
          const text = await res.text();
          if (res.status !== 200 && res.status !== 201 && res.status !== 202) throw errorFromStatus(res.status, `onedrive upload failed: ${text.slice(0, 200)}`);
          return String(index + 1);
        }
        default: {
          const headers = { "user-agent": ua() };
          if (s.type === "ks3") headers["content-type"] = "application/octet-stream";
          const res = await ctx.fetch(await uploadUrl(s, index), { method: "PUT", headers, body });
          const etag = res.headers.get("etag");
          const text = await res.text();
          if (res.status !== 200) throw errorFromStatus(res.status, `${s.type} upload failed: ${text.slice(0, 200)}`);
          if (!etag) throw new DriverError("UPSTREAM", "failed to get ETag from header");
          return etag;
        }
      }
    }
    async function completeSession(s, etags) {
      if (s.type === "s3" || s.type === "ks3") {
        const xml = "<CompleteMultipartUpload>" + etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
        const res = await ctx.fetch(s.completeURL, {
          method: "POST",
          headers: { "content-type": s.type === "ks3" ? "application/octet-stream" : "application/xml", "user-agent": ua() },
          body: xml
        });
        const text = await res.text();
        if (res.status !== 200) throw errorFromStatus(res.status, `complete upload failed: ${text.slice(0, 300)}`);
        await request("GET", `/callback/${s.type}/${s.sid}/${s.callbackSecret}`);
      } else if (s.type === "onedrive") {
        await request("POST", `/callback/onedrive/${s.sid}/${s.callbackSecret}`, {
          body: "{}",
          headers: { "content-type": "application/json" }
        });
      }
      await finishReplace(s, true);
    }
    async function loadSession(uploadId) {
      const s = await ctx.state.get(`up:${uploadId}`);
      if (!s) throw new DriverError("NOT_FOUND", "upload session not found or expired");
      return s;
    }
    async function dropSessionState(s) {
      await ctx.state.delete(`up:${s.sid}`);
      if (s.type === "s3" || s.type === "ks3") {
        const pages = Math.ceil(Math.max(1, Math.ceil(s.size / s.partSize)) / URL_PAGE);
        for (let i = 0; i < pages; i++) await ctx.state.delete(`up:${s.sid}:urls:${i}`);
      }
    }
    const driver = {
      async init() {
        if (isShare) return;
        if (canLogin()) return sharedAuth(login);
        if (c.refreshToken) return sharedAuth(refreshToken);
        if (!c.accessToken) throw new DriverError("INVALID_CONFIG", "no way to authenticate: set username/password or at least an access token");
        parseJwt(c.accessToken);
      },
      async root() {
        return { name: "", size: 0, isDir: true, extra: { uri: rootUri } };
      },
      async list(dir) {
        const uri = uriOf(dir);
        const files = [];
        const query = {
          page_size: String(PAGE_SIZE),
          uri,
          order_by: c.orderBy || "name",
          order_direction: c.orderDirection || "asc",
          page: "0"
        };
        for (; ; ) {
          const r = await request("GET", "/file", { query });
          files.push(...r.files ?? []);
          const next = r.pagination?.next_token;
          if (!next || (r.files ?? []).length < PAGE_SIZE) break;
          query.next_page_token = next;
        }
        const shown = c.hideUploading ? files.filter((f) => !f.metadata || f.metadata[META_UPLOAD_SESSION] == null) : files;
        return Promise.all(
          shown.map(async (f) => {
            if (c.enableFolderSize && f.type === 1) {
              const ds = await request("GET", "/file/info", {
                query: { uri: f.path, folder_summary: "true" }
              }).catch(() => null);
              if (ds?.folder_summary && ds.folder_summary.size > 0) f.size = ds.folder_summary.size;
            }
            let thumb;
            if (c.enableThumb && f.type === 0 && (!f.metadata || !f.metadata[META_THUMB_DISABLED])) {
              const t = await request("GET", "/file/thumb", { query: { uri: f.path } }).catch(() => null);
              thumb = t?.url || void 0;
            }
            return toObj(f, thumb);
          })
        );
      },
      async get(path) {
        try {
          const f = await request("GET", "/file/info", { query: { uri: path === "/" ? rootUri : pathUri(path) } });
          const o = toObj(f);
          if (path === "/") o.name = "";
          return o;
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        const r = await request("POST", "/file/url", {
          json: { uris: [uriOf(file)], download: true }
        });
        if (!r.urls?.length) throw new DriverError("UPSTREAM", "server returns no url");
        const exp = Date.parse(r.expires);
        return { url: r.urls[0].url, headers: { Referer: address, "User-Agent": ua() }, expiresAt: Number.isFinite(exp) ? exp : void 0 };
      },
      async mkdir(parent, name) {
        await request("POST", "/file/create", { json: { type: "folder", uri: childUri(uriOf(parent), name), error_on_conflict: true } });
      },
      async rename(obj, newName) {
        await rename(uriOf(obj), newName);
      },
      async move(obj, dstDir) {
        await request("POST", "/file/move", { json: { uris: [uriOf(obj)], dst: uriOf(dstDir), copy: false } });
      },
      async copy(obj, dstDir) {
        await request("POST", "/file/move", { json: { uris: [uriOf(obj)], dst: uriOf(dstDir), copy: true } });
      },
      async remove(obj) {
        await remove(uriOf(obj));
      },
      async put(dir, file) {
        let stream = file.stream;
        let size = file.size;
        if (size < 0) {
          const b = await fileBody(file);
          size = b.size;
          stream = new Response(b.body).body;
        }
        if (size === 0) {
          await stream.cancel().catch(() => {
          });
          return createEmpty(dir, file.name);
        }
        const { session: s, resp } = await openSession(dir, file.name, size, false);
        s.urls = resp.upload_urls;
        try {
          if (s.type === "local" && s.partSize >= size) {
            const b = await sizedBody(stream, size);
            await uploadChunk(s, 0, b.body, size, false);
            await completeSession(s, []);
            return;
          }
          const etags = [];
          let index = 0;
          for await (const chunk of chunkStream(stream, s.partSize)) {
            for (let attempt = 0; ; attempt++) {
              try {
                etags.push(await uploadChunk(s, index, chunk, chunk.byteLength, true));
                break;
              } catch (e) {
                if (attempt >= 2 || e instanceof DriverError && ["UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND"].includes(e.code)) throw e;
                await sleep(1e3 * 2 ** attempt);
              }
            }
            index++;
          }
          await completeSession(s, etags);
        } catch (e) {
          await deleteSession(s);
          throw e;
        }
      },
      multipart: {
        async init(dir, name, size) {
          if (size <= 0) {
            await createEmpty(dir, name);
            const s2 = { sid: `empty-${crypto.randomUUID()}`, uri: "", type: "empty", size: 0, partSize: 1 };
            await ctx.state.set(`up:${s2.sid}`, s2, SESSION_TTL);
            return { uploadId: s2.sid, partSize: MAX_PART };
          }
          const { session: s, resp } = await openSession(dir, name, size, true);
          if ((s.type === "s3" || s.type === "ks3") && resp.upload_urls) {
            const urls = resp.upload_urls;
            for (let i = 0; i * URL_PAGE < urls.length; i++) {
              await ctx.state.set(`up:${s.sid}:urls:${i}`, urls.slice(i * URL_PAGE, (i + 1) * URL_PAGE), SESSION_TTL);
            }
          }
          await ctx.state.set(`up:${s.sid}`, s, SESSION_TTL);
          return { uploadId: s.sid, partSize: s.partSize };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const s = await loadSession(uploadId);
          if (s.type === "empty") {
            await body.cancel().catch(() => {
            });
            return { etag: String(partNumber) };
          }
          const b = await sizedBody(body, size);
          return { etag: await uploadChunk(s, partNumber - 1, b.body, size, false) };
        },
        async complete(_dir, _name, uploadId, parts) {
          const s = await loadSession(uploadId);
          if (s.type !== "empty") {
            const etags = [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => p.etag);
            await completeSession(s, etags);
          }
          await dropSessionState(s);
        },
        async abort(_dir, _name, uploadId) {
          const s = await ctx.state.get(`up:${uploadId}`);
          if (!s) return;
          if (s.type !== "empty") await deleteSession(s);
          await dropSessionState(s);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Cloudreve V4 server (/api/v4).": "Cloudreve V4 服务器（/api/v4）。", "Address": "地址", "Root folder path": "根文件夹路径", "Cloudreve URI of the mount root, e.g. `cloudreve://my/Videos`. A URI ending in `@share` mounts a share without login.": "挂载根目录的 Cloudreve URI，例如 `cloudreve://my/Videos`。以 `@share` 结尾的 URI 可免登录挂载分享。", "Username": "用户名", "Email. With a password, the driver logs in and renews tokens by itself.": "邮箱。同时填写密码后，驱动会自动登录并更新令牌。", "Password": "密码", "Access token": "访问令牌 (Access token)", "Alternative to username/password.": "可代替用户名和密码。", "Refresh token": "刷新令牌 (Refresh token)", "Lets the driver renew the access token. Rotated tokens are saved automatically.": "用于自动更新访问令牌，更新后的令牌会自动保存。", "Custom UA": "自定义 User-Agent", "OCR API": "验证码识别 API", "Used to solve the login image captcha when the site requires one.": "站点登录需要图形验证码时，用于识别验证码。", "Enable folder size": "显示文件夹大小", "One extra request per folder when listing.": "列目录时每个文件夹多一次请求。", "Enable thumbnails": "启用缩略图", "One extra request per file when listing.": "列目录时每个文件多一次请求。", "Enable version upload": "以新版本方式上传", "Upload over an existing file as a new version instead of replacing it.": "上传同名文件时保存为新版本，而不是直接替换。", "Hide uploading files": "隐藏上传中的文件", "Order by": "排序依据", "name": "名称", "size": "大小", "updated_at": "更新时间", "created_at": "创建时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
