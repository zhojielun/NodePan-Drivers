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
function fromBase64(s) {
  const n = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(n + "===".slice((n.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/doubao-new/src/auth.ts
var enc2 = new TextEncoder();
var b64url = (b) => toBase64(typeof b === "string" ? enc2.encode(b) : b, true);
function getCookie(cookie, name) {
  for (const part of cookie.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}
function setCookie(cookie, name, value) {
  const parts = cookie.split(";").map((p) => p.trim()).filter(Boolean);
  let found = false;
  const out = parts.map((p) => {
    const i = p.indexOf("=");
    if (i >= 0 && p.slice(0, i).trim() === name) {
      found = true;
      return `${name}=${value}`;
    }
    return p;
  });
  if (!found) out.push(`${name}=${value}`);
  return out.join("; ");
}
function trimTokenScheme(token) {
  const t = token.trim();
  const i = t.indexOf(" ");
  if (i > 0) {
    const scheme = t.slice(0, i).trim().toLowerCase();
    if (scheme === "bearer" || scheme === "dpop") return t.slice(i + 1).trim();
  }
  return t;
}
function parseJWTPayload(token) {
  const parts = trimTokenScheme(token).split(".");
  if (parts.length < 2) return null;
  try {
    return JSON.parse(new TextDecoder().decode(fromBase64(parts[1])));
  } catch {
    return null;
  }
}
function jwtNeedsRefresh(token, aheadSec) {
  if (!token) return true;
  const p = parseJWTPayload(token);
  if (!p) return true;
  if (!p.exp || p.exp <= 0) return false;
  return p.exp <= Math.floor(Date.now() / 1e3) + aheadSec;
}
var pad32 = (b) => {
  if (b.length >= 32) return b.subarray(b.length - 32);
  const out = new Uint8Array(32);
  out.set(b, 32 - b.length);
  return out;
};
async function importJwk(jwk) {
  if (jwk.kty && jwk.kty !== "EC") throw new Error("unsupported JWK kty");
  if (jwk.crv && jwk.crv !== "P-256") throw new Error("unsupported JWK curve");
  if (!jwk.d || !jwk.x || !jwk.y) throw new Error("incomplete JWK");
  const x = b64url(pad32(fromBase64(jwk.x)));
  const y = b64url(pad32(fromBase64(jwk.y)));
  const d = b64url(pad32(fromBase64(jwk.d)));
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d, ext: true },
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  return { privateKey, x, y };
}
function parseKeyJwk(raw) {
  const v = JSON.parse(raw);
  if (v.d && v.x && v.y) return v;
  const inner = v.privateKey ?? v.keyPair ?? v.jwk;
  if (!inner) throw new Error("missing private key JWK");
  return inner;
}
async function parseEncryptedDPoPKeyPair(raw, secret) {
  let ciphertext = raw.trim();
  if (!ciphertext) throw new Error("empty encrypted key pair");
  if (ciphertext.startsWith("{")) {
    const p = JSON.parse(ciphertext);
    ciphertext = (p.data?.trim() || p.ciphertext?.trim() || p.encrypted?.trim()) ?? "";
    if (!ciphertext) throw new Error("missing encrypted dpop payload");
  }
  let decoded;
  try {
    decoded = fromBase64(decodeURIComponent(ciphertext).replace(/\s+/g, ""));
  } catch {
    throw new Error("invalid base64 in encrypted key pair");
  }
  if (decoded.length <= 12) throw new Error("encrypted dpop payload too short");
  const base = await crypto.subtle.importKey("raw", enc2.encode(secret), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: enc2.encode("fixed-salt"), iterations: 1e5 },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decoded.subarray(0, 12) }, key, decoded.subarray(12));
  return importJwk(parseKeyJwk(new TextDecoder().decode(plain)));
}
async function generateDPoPKey() {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = await crypto.subtle.exportKey("jwk", kp.publicKey);
  return { privateKey: kp.privateKey, x: pub.x, y: pub.y };
}
async function generateDPoPToken(key, htm = "", htu = "", expiresIn = 15) {
  const iat = Math.floor(Date.now() / 1e3);
  const header = { alg: "ES256", jwk: { crv: "P-256", kty: "EC", x: key.x, y: key.y }, typ: "dpop+jwt" };
  const payload = { exp: iat + expiresIn, htm, htu, iat, jti: crypto.randomUUID(), nonce: crypto.randomUUID() };
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key.privateKey, enc2.encode(input));
  return `${input}.${b64url(new Uint8Array(sig))}`;
}
function normalizeDPoPURL(raw) {
  const i = raw.indexOf("#");
  return i < 0 ? raw : raw.slice(0, i);
}

// plugins/doubao-new/src/index.ts
var BASE = "https://my.feishu.cn";
var STREAM = "https://internal-api-drive-stream.feishu.cn";
var DOUBAO = "https://www.doubao.com";
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var OBJ_TYPES = ["124", "0", "12", "30", "123", "22"];
var AUTH_AHEAD = 120;
var DPOP_AHEAD = 5;
var MAX_MERGE_BLOCKS = 20;
var MAX_MERGE_BYTES = 16 * 1024 * 1024;
var commonHeaders = (accept = "*/*") => ({
  accept,
  origin: DOUBAO,
  referer: DOUBAO + "/",
  "user-agent": UA
});
function adler32(data) {
  let a = 1;
  let b = 0;
  const NMAX = 5552;
  for (let i = 0; i < data.length; ) {
    const end = Math.min(i + NMAX, data.length);
    for (; i < end; i++) {
      a += data[i];
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  return String((b << 16 | a) >>> 0);
}
var src_default = defineDriver({
  manifest: {
    name: "doubao-new",
    displayName: "豆包 (新版)",
    version: "1.0.0",
    sdk: 1,
    description: "Doubao cloud drive (Feishu-backed aispace) via the web API with DPoP auth.",
    openlist: ["DoubaoNew"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "", help: "Folder node token; empty = drive root." },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        required: true,
        help: "Web cookie from www.doubao.com (DevTools → Application → Cookies). Must contain LARK_SUITE_ACCESS_TOKEN and LARK_SUITE_DPOP; include feishu_dpop_keypair for automatic DPoP signing."
      },
      { key: "appId", label: "App ID", type: "string", required: true, default: "497858", help: "Doubao App ID" },
      { key: "dpopKeySecret", label: "DPoP key secret", type: "password", help: "Secret used to decrypt feishu_dpop_keypair (generates DPoP proofs per request)." },
      { key: "authClientId", label: "Auth client ID", type: "string", help: "Doubao biz auth client_id (needed to renew the access token)." },
      { key: "authClientType", label: "Auth client type", type: "string", help: "Doubao biz auth client_type" },
      { key: "authScope", label: "Auth scope", type: "string", help: "Doubao biz auth scope" },
      { key: "authSdkSource", label: "Auth SDK source", type: "string", help: "Doubao biz auth account_sdk_source" },
      { key: "authSdkVersion", label: "Auth SDK version", type: "string", help: "Doubao biz auth sdk_version" },
      { key: "shareLink", label: "Use share link", type: "boolean", default: false, help: "Make files link-shared and download with an anonymous token (requires all auth fields)." },
      { key: "ignoreJwtCheck", label: "Ignore JWT check", type: "boolean", default: false, help: "Skip the static DPoP expiry check (for clock skew)." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const cookieVal = (name) => getCookie((c.cookie ?? "").trim(), name).trim();
    let keyPromise = null;
    function dpopKey() {
      keyPromise ??= (async () => {
        const raw = cookieVal("feishu_dpop_keypair");
        if (!raw || !c.dpopKeySecret) return null;
        try {
          return await parseEncryptedDPoPKeyPair(raw, c.dpopKeySecret);
        } catch (e) {
          ctx.log.warn(`doubao-new: cannot decrypt feishu_dpop_keypair: ${e instanceof Error ? e.message : String(e)}`);
          return null;
        }
      })();
      return keyPromise;
    }
    const authFieldsComplete = () => !!(c.dpopKeySecret && c.authClientId && c.authClientType && c.authScope && c.authSdkSource && c.authSdkVersion);
    const currentAuth = () => trimTokenScheme(cookieVal("LARK_SUITE_ACCESS_TOKEN"));
    const authHeader = () => {
      const a = currentAuth();
      return a ? `DPoP ${a}` : "";
    };
    async function dpopFor(method, url) {
      const key = await dpopKey();
      if (key) return generateDPoPToken(key, method.toUpperCase(), normalizeDPoPURL(url));
      const stat = cookieVal("LARK_SUITE_DPOP");
      if (!stat) return "";
      if (!c.ignoreJwtCheck) {
        const p = parseJWTPayload(stat);
        if (p?.exp && p.exp > 0 && p.exp <= Math.floor(Date.now() / 1e3) + DPOP_AHEAD)
          throw new DriverError("UNAUTHORIZED", "static DPoP token expired; set the DPoP key secret (and keep feishu_dpop_keypair in the cookie) for automatic signing");
      }
      return stat;
    }
    async function bizAuth(dpop, isPublic) {
      const u = new URL(DOUBAO + (isPublic ? "/passport/anonymity_user/biz_auth/" : "/passport/user/biz_auth/"));
      u.searchParams.set("aid", c.appId);
      u.searchParams.set("account_sdk_source", c.authSdkSource);
      u.searchParams.set("sdk_version", c.authSdkVersion);
      const headers = {
        ...commonHeaders("application/json, text/javascript"),
        "content-type": "application/x-www-form-urlencoded"
      };
      if (!isPublic) {
        if (c.cookie) {
          headers.cookie = c.cookie.trim();
          const csrf = cookieVal("passport_csrf_token");
          if (csrf) headers["x-tt-passport-csrf-token"] = csrf;
        }
        const old = authHeader();
        if (old) headers.authorization = old;
      }
      if (dpop) headers.dpop = dpop;
      const body = new URLSearchParams({ client_id: c.authClientId, client_type: c.authClientType, scope: c.authScope, d_pop: dpop });
      const res = await ctx.fetch(u.toString(), { method: "POST", headers, body: body.toString() });
      const d = await res.json().catch(() => ({}));
      if (d.message !== "success" || !d.data?.access_token)
        throw new DriverError("UNAUTHORIZED", `biz auth failed: ${d.message ?? `HTTP ${res.status}`} ${d.data?.description ?? ""}`.trim());
      return d.data.access_token;
    }
    let refreshing = null;
    async function authorizationFor(method, url, force = false) {
      if (!force && !jwtNeedsRefresh(currentAuth(), AUTH_AHEAD)) return authHeader();
      if (!(c.cookie ?? "").trim() || !authFieldsComplete() || !await dpopKey()) return authHeader();
      refreshing ??= (async () => {
        try {
          const proof = await dpopFor(method, url);
          if (!proof) return authHeader();
          const token = trimTokenScheme(await bizAuth(proof, false));
          await ctx.saveConfig({ cookie: setCookie(c.cookie.trim(), "LARK_SUITE_ACCESS_TOKEN", token) });
          return `DPoP ${token}`;
        } catch (e) {
          const old = authHeader();
          if (old) return old;
          throw e;
        }
      })().finally(() => refreshing = null);
      return refreshing;
    }
    const canRenew = () => authFieldsComplete() && !!cookieVal("feishu_dpop_keypair");
    async function authHeaders(method, url, force) {
      const h = {};
      const auth = await authorizationFor(method, url, force);
      if (auth) h.authorization = auth;
      const dpop = await dpopFor(method, url);
      if (dpop) h.dpop = dpop;
      return h;
    }
    async function publicAuth() {
      const cached = await ctx.state.get("public_auth");
      if (cached && !jwtNeedsRefresh(cached.auth, AUTH_AHEAD)) return { dpop: cached.dpop, auth: `DPoP ${cached.auth}` };
      if (!authFieldsComplete()) throw new DriverError("INVALID_CONFIG", "share link mode needs every auth field filled in");
      const proof = await generateDPoPToken(await generateDPoPKey());
      const auth = await bizAuth(proof, true);
      const exp = parseJWTPayload(auth)?.exp;
      const ttl = exp ? Math.max(60, exp - Math.floor(Date.now() / 1e3) - AUTH_AHEAD) : 86400;
      await ctx.state.set("public_auth", { dpop: proof, auth }, ttl);
      return { dpop: proof, auth: `DPoP ${auth}` };
    }
    function checkBody(res, text, what) {
      let d;
      try {
        d = JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, `${what}: ${text.slice(0, 200) || res.statusText}`);
      }
      if (d.code && d.code !== 0) {
        const msg = `${what}: API error (code: ${d.code}): ${d.msg || d.message || ""}`;
        if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 429) throw errorFromStatus(res.status, msg);
        throw new DriverError("UPSTREAM", msg);
      }
      return d;
    }
    const isCsrfError = (res, text) => !!text && (text.toLowerCase().includes("csrf token error") || res.status === 403);
    const csrfFromResponse = (res) => {
      for (const sc of res.headers.getSetCookie()) {
        const v = getCookie(sc.split(";")[0], "_csrf_token");
        if (v) return v;
      }
      return "";
    };
    async function send(o) {
      const htu = o.htu ?? o.url;
      let csrf = "";
      for (let attempt = 0; ; attempt++) {
        const force = attempt > 0 && !csrf;
        const headers = { ...o.headers, ...await authHeaders(o.method, htu, force) };
        if (csrf) {
          headers["x-csrftoken"] = csrf;
          headers.cookie = `_csrf_token=${csrf}`;
        }
        const res = await ctx.fetch(o.url, { method: o.method, headers, body: o.body });
        const text = await res.text();
        if (attempt === 0 && o.csrf && isCsrfError(res, text)) {
          csrf = csrfFromResponse(res);
          if (csrf) continue;
        }
        if (attempt === 0 && res.status === 401 && canRenew()) continue;
        if (o.raw) {
          let data = {};
          try {
            data = JSON.parse(text);
          } catch {
            throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200) || res.statusText);
          }
          return { res, text, data };
        }
        return { res, text, data: checkBody(res, text, new URL(o.url).pathname) };
      }
    }
    async function api(method, path, opts = {}) {
      const url = BASE + path + (opts.query ? `?${opts.query}` : "");
      const headers = { ...commonHeaders(opts.accept), ...opts.headers };
      let body;
      if (opts.json !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(opts.json);
      } else if (opts.form) {
        headers["content-type"] = "application/x-www-form-urlencoded";
        body = opts.form.toString();
      }
      return (await send({ method, url, htu: BASE + path, headers, body, csrf: opts.csrf })).data;
    }
    const toObj = (n) => {
      const isDir = n.type === 0;
      const size = Number.parseInt(n.extra?.size ?? "", 10);
      return {
        id: n.node_token,
        name: n.name,
        size: Number.isFinite(size) ? size : 0,
        isDir,
        modified: n.edit_time ? n.edit_time * 1e3 : void 0,
        created: n.create_time ? n.create_time * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(n.name),
        extra: { objToken: n.obj_token, objType: n.type, nodeType: n.node_type, url: n.url }
      };
    };
    const need = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const objToken = (o) => o.extra?.objToken || "";
    const uploadQuery = () => new URLSearchParams({ shouldBypassScsDialog: "true", doubao_storage: "imagex_other", doubao_app_id: c.appId });
    const uploadHeaders = (command) => ({ "x-command": command, "rpc-persist-doubao-pan": "true", "cache-control": "no-cache", pragma: "no-cache" });
    async function waitTask(taskId) {
      let lastErr;
      for (let attempt = 0; attempt < 120; attempt++) {
        if (attempt > 0) await new Promise((r) => setTimeout(r, 1e3));
        try {
          const d = await api("GET", "/space/api/explorer/v2/task/", { query: new URLSearchParams({ task_id: taskId }), accept: "application/json, text/plain, */*" });
          if (d.data?.is_fail) throw new DriverError("UPSTREAM", `remove task failed: ${taskId}`);
          if (d.data?.is_finish) return;
        } catch (e) {
          if (e instanceof DriverError && e.detail.startsWith("remove task failed")) throw e;
          lastErr = e;
        }
      }
      throw lastErr ?? new DriverError("UPSTREAM", `remove task timed out: ${taskId}`);
    }
    async function uploadBlockV3(uploadId, seq, checksum, data) {
      const q = new URLSearchParams({
        shouldBypassScsDialog: "true",
        upload_id: uploadId,
        seq: String(seq),
        size: String(data.length),
        checksum,
        mount_point: "explorer",
        doubao_storage: "imagex_other",
        doubao_app_id: c.appId
      });
      const url = `${STREAM}/space/api/box/stream/upload/v3/block/?${q}`;
      const fd = new FormData();
      fd.append("upload_id", uploadId);
      fd.append("size", String(data.length));
      fd.append("file", new Blob([data], { type: "application/octet-stream" }), "blob");
      await send({
        method: "POST",
        url,
        headers: { ...commonHeaders(), "rpc-persist-doubao-pan": "true", "x-block-seq": String(seq), "x-block-checksum": checksum },
        body: fd
      });
    }
    async function mergeBlocks(uploadId, blockSize, group) {
      const q = new URLSearchParams({ shouldBypassScsDialog: "true", upload_id: uploadId, mount_point: "explorer", doubao_storage: "imagex_other", doubao_app_id: c.appId });
      const url = `${STREAM}/space/api/box/stream/upload/merge_block/?${q}`;
      const reqId = toHex(crypto.getRandomValues(new Uint8Array(16)));
      const { res, data } = await send({
        method: "POST",
        url,
        raw: true,
        headers: {
          ...commonHeaders("application/json, text/plain, */*"),
          "rpc-persist-doubao-pan": "true",
          "content-type": "application/octet-stream",
          "x-block-list-checksum": group.map((g) => g.checksum).join(","),
          "x-seq-list": group.map((g) => g.seq).join(","),
          "x-block-origin-size": String(blockSize),
          "x-command": "space.api.box.stream.upload.merge_block",
          "x-csrftoken": "",
          "x-request-id": reqId
        },
        body: new Blob(group.map((g) => g.data))
      });
      if (data.code && data.code !== 0) {
        if (res.status === 400 && data.code === 2) {
          for (const g of group) await uploadBlockV3(uploadId, g.seq, g.checksum, g.data);
          return;
        }
        throw new DriverError("UPSTREAM", `merge blocks: API error (code: ${data.code}): ${data.msg || data.message || ""}`);
      }
      const ok = new Set(data.data?.success_seq_list ?? []);
      for (const g of group) if (!ok.has(g.seq)) throw new DriverError("UPSTREAM", `merge blocks missing seq ${g.seq}`);
    }
    async function readBlocks(stream, size, blockSize, known) {
      const blocks = [];
      if (known) {
        for (let off = 0; off < known.length; off += blockSize) blocks.push(known.subarray(off, off + blockSize));
      } else {
        for await (const chunk of chunkStream(stream, blockSize)) blocks.push(chunk);
      }
      const total = blocks.reduce((n, b) => n + b.length, 0);
      if (total !== size) throw new DriverError("UPSTREAM", `upload stream ended early (${total}/${size} bytes)`);
      return blocks;
    }
    const driver = {
      async init() {
        if (!currentAuth()) throw new DriverError("INVALID_CONFIG", "cookie has no LARK_SUITE_ACCESS_TOKEN");
        await dpopKey();
      },
      async root() {
        return { id: c.rootFolderId || "", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const parent = dir.id ?? "";
        const out = [];
        let lastLabel = "";
        for (let page = 0; page < 100; page++) {
          const q = new URLSearchParams();
          for (const t of OBJ_TYPES) q.append("obj_type", t);
          q.set("length", "50");
          q.set("rank", "0");
          q.set("asc", "0");
          q.set("min_length", "40");
          q.set("thumbnail_width", "1028");
          q.set("thumbnail_height", "1028");
          q.set("thumbnail_policy", "4");
          if (parent) q.set("token", parent);
          if (lastLabel) q.set("last_label", lastLabel);
          const d = (await api("GET", "/space/api/explorer/doubao/children/list/", { query: q })).data ?? {};
          const nodes = d.entities?.nodes ?? {};
          const list = d.node_list?.length ? d.node_list.map((t) => nodes[t]).filter(Boolean) : Object.values(nodes);
          for (const n of list) {
            if (!n.node_token || !n.obj_token) continue;
            if (n.type === 0 && n.node_token === parent) continue;
            out.push(toObj(n));
          }
          if (!d.has_more || !d.last_label || d.last_label === lastLabel) break;
          lastLabel = d.last_label;
        }
        return out;
      },
      async link(file) {
        if (file.isDir) throw new DriverError("NOT_SUPPORTED", "link is directory");
        const token = objToken(file);
        if (!token) throw new DriverError("INTERNAL", "missing obj_token");
        const base = `${STREAM}/space/api/box/stream/download/all/${token}/`;
        let auth;
        let dpop;
        if (c.shareLink) {
          await api("POST", "/space/api/suite/permission/public/update.v5/", {
            json: { external_access_entity: 1, link_share_entity: 4, token, type: file.extra?.objType ?? 0 },
            accept: "application/json, text/plain, */*",
            csrf: true
          });
          ({ dpop, auth } = await publicAuth());
        } else {
          auth = await authorizationFor("GET", base);
          dpop = await dpopFor("GET", base);
        }
        if (!auth || !dpop) throw new DriverError("UNAUTHORIZED", "missing authorization or dpop");
        const q = new URLSearchParams({ authorization: auth, dpop });
        return {
          url: `${base}?${q}`,
          headers: { referer: DOUBAO + "/", "user-agent": UA },
          // A signed DPoP proof is only valid for 15 seconds.
          expiresAt: Date.now() + 15e3
        };
      },
      async mkdir(parent, name) {
        const form = new URLSearchParams({ name, source: "0" });
        if (parent.id) form.set("parent_token", parent.id);
        const d = (await api("POST", "/space/api/explorer/v2/create/folder/", { form, csrf: true })).data ?? {};
        const nodes = d.entities?.nodes ?? {};
        let node = d.node_list?.length ? nodes[d.node_list[0]] : void 0;
        if (!node?.token) node = Object.values(nodes)[0] ?? node;
        if (!node || !node.token && !node.obj_token && !node.node_token) throw new DriverError("UPSTREAM", "create folder failed: empty response");
        node.node_token ||= node.token || node.obj_token;
        node.obj_token ||= node.token;
        return toObj({ ...node, type: 0, name: node.name || name });
      },
      async rename(obj, newName) {
        if (obj.isDir) {
          await api("POST", "/space/api/explorer/v2/rename/", { form: new URLSearchParams({ token: need(obj), name: newName }), csrf: true });
        } else {
          await api("POST", "/space/api/box/file/update_info/", { json: { file_token: objToken(obj) || need(obj), name: newName } });
        }
      },
      async move(obj, dstDir) {
        const form = new URLSearchParams({ src_token: need(obj) });
        if (dstDir.id) form.set("dest_token", dstDir.id);
        await api("POST", "/space/api/explorer/v2/move/", { form, csrf: true });
      },
      async remove(obj) {
        const d = await api("POST", "/space/api/explorer/v3/remove/", {
          json: { tokens: [need(obj)], apply: 1 },
          accept: "application/json, text/plain, */*",
          csrf: true
        });
        if (d.data?.task_id) await waitTask(d.data.task_id);
      },
      async put(dir, file) {
        let known = null;
        let size = file.size;
        if (size < 0) {
          known = new Uint8Array(await new Response(file.stream).arrayBuffer());
          size = known.length;
        }
        if (size <= 0) throw new DriverError("NOT_SUPPORTED", "Doubao does not accept empty files");
        const prep = (await api("POST", "/space/api/box/upload/prepare/", {
          query: uploadQuery(),
          headers: uploadHeaders("space.api.box.upload.prepare"),
          json: { mount_point: "explorer", mount_node_token: dir.id ?? "", name: file.name, size, size_checker: true }
        })).data;
        const blockSize = Number(prep?.block_size ?? 0);
        if (!(blockSize > 0) || !prep.upload_id) throw new DriverError("UPSTREAM", "invalid upload prepare response");
        const uploadId = prep.upload_id;
        const data = await readBlocks(file.stream, size, blockSize, known);
        const blocks = [];
        for (let seq = 0; seq < data.length; seq++) {
          const hash = toBase64(await digest("SHA-256", data[seq]));
          blocks.push({ hash, seq, size: data[seq].length, checksum: adler32(data[seq]), isUploaded: true });
        }
        const needed = (await api("POST", "/space/api/box/upload/blocks/", {
          query: uploadQuery(),
          headers: uploadHeaders("space.api.box.upload.blocks"),
          json: { blocks, upload_id: uploadId, mount_point: "explorer" }
        })).data?.needed_upload_blocks ?? [];
        needed.sort((a, b) => a.seq - b.seq);
        let group = [];
        let groupBytes = 0;
        for (const item of needed) {
          const blk = blocks[item.seq];
          if (!blk) throw new DriverError("UPSTREAM", `missing block meta for seq ${item.seq}`);
          if (!(item.size > 0) || item.size !== blk.size) throw new DriverError("UPSTREAM", `invalid block size from needed list: seq=${item.seq} size=${item.size}`);
          if (item.checksum !== blk.checksum) throw new DriverError("UPSTREAM", `block checksum mismatch: seq=${item.seq}`);
          if (group.length && (group.length >= MAX_MERGE_BLOCKS || groupBytes + blk.size > MAX_MERGE_BYTES)) {
            await mergeBlocks(uploadId, blockSize, group);
            group = [];
            groupBytes = 0;
          }
          group.push({ seq: item.seq, checksum: item.checksum, data: data[item.seq] });
          groupBytes += blk.size;
        }
        if (group.length) await mergeBlocks(uploadId, blockSize, group);
        const fin = (await api("POST", "/space/api/box/upload/finish/", {
          query: uploadQuery(),
          headers: { ...uploadHeaders("space.api.box.upload.finish"), "biz-scene": "file_upload", "biz-ua-type": "Web" },
          json: { upload_id: uploadId, num_blocks: prep.num_blocks && prep.num_blocks > 0 ? prep.num_blocks : blocks.length, mount_point: "explorer", push_open_history_record: 1 }
        })).data;
        const now = Date.now();
        return {
          id: fin?.extra?.node_token || fin?.file_token || "",
          name: file.name,
          size,
          isDir: false,
          modified: now,
          created: now,
          mime: mimeFromName(file.name),
          extra: { objToken: fin?.file_token }
        };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Doubao cloud drive (Feishu-backed aispace) via the web API with DPoP auth.": "通过网页版 API 和 DPoP 认证访问豆包云盘（基于飞书的 aispace）。", "Root folder ID": "根文件夹 ID", "Folder node token; empty = drive root.": "文件夹节点令牌；留空表示云盘根目录。", "Web cookie from www.doubao.com (DevTools → Application → Cookies). Must contain LARK_SUITE_ACCESS_TOKEN and LARK_SUITE_DPOP; include feishu_dpop_keypair for automatic DPoP signing.": "www.doubao.com 的网页 Cookie（开发者工具 → 应用 → Cookie）。必须包含 LARK_SUITE_ACCESS_TOKEN 和 LARK_SUITE_DPOP；包含 feishu_dpop_keypair 时可自动进行 DPoP 签名。", "App ID": "应用 ID", "Doubao App ID": "豆包应用 ID", "DPoP key secret": "DPoP 密钥口令", "Secret used to decrypt feishu_dpop_keypair (generates DPoP proofs per request).": "用于解密 feishu_dpop_keypair 的口令（为每个请求生成 DPoP 证明）。", "Auth client ID": "授权 client_id", "Doubao biz auth client_id (needed to renew the access token).": "豆包业务授权的 client_id（更新访问令牌时需要）。", "Auth client type": "授权 client_type", "Doubao biz auth client_type": "豆包业务授权的 client_type", "Auth scope": "授权范围 (scope)", "Doubao biz auth scope": "豆包业务授权的 scope", "Auth SDK source": "授权 SDK 来源", "Doubao biz auth account_sdk_source": "豆包业务授权的 account_sdk_source", "Auth SDK version": "授权 SDK 版本", "Doubao biz auth sdk_version": "豆包业务授权的 sdk_version", "Use share link": "使用分享链接下载", "Make files link-shared and download with an anonymous token (requires all auth fields).": "将文件设为链接分享，并用匿名令牌下载（需要填写所有授权字段）。", "Ignore JWT check": "忽略 JWT 检查", "Skip the static DPoP expiry check (for clock skew).": "跳过静态 DPoP 的过期检查（用于时钟不准的情况）。" }, "en": { "豆包 (新版)": "Doubao (new)" } };
var entry_default = src_default;
export {
  entry_default as default
};
