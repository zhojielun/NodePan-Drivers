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
var sha1Hex = async (d) => toHex(await digest("SHA-1", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/pikpak/src/gcid.ts
async function gcid(data) {
  const size = data.byteLength;
  let block = 262144;
  while (size / block > 512 && block < 2097152) block <<= 1;
  const digests = new Uint8Array(Math.ceil(size / block) * 20);
  for (let off = 0, i = 0; off < size; off += block, i++) {
    digests.set(await digest("SHA-1", data.subarray(off, off + block)), i * 20);
  }
  return sha1Hex(digests);
}

// plugins/pikpak/src/oss.ts
var enc2 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
async function oss(f, t, method, key, sub, body, contentType = "") {
  const u = new URL(/^https?:\/\//.test(t.endpoint) ? t.endpoint : "https://" + t.endpoint);
  const host = `${t.bucket}.${u.host}`;
  const names = Object.keys(sub).sort();
  const query = names.map((k) => sub[k] === null ? k : `${k}=${enc2(sub[k])}`).join("&");
  const resource = `/${t.bucket}/${key}` + (names.length ? "?" + names.map((k) => sub[k] === null ? k : `${k}=${sub[k]}`).join("&") : "");
  const date = (/* @__PURE__ */ new Date()).toUTCString();
  const ossHeaders = t.securityToken ? { "x-oss-security-token": t.securityToken } : {};
  const canonHeaders = Object.keys(ossHeaders).sort().map((k) => `${k}:${ossHeaders[k]}
`).join("");
  const toSign = `${method}

${contentType}
${date}
${canonHeaders}${resource}`;
  const sig = toBase64(await hmac("SHA-1", t.accessKeySecret, toSign));
  const headers = { date, authorization: `OSS ${t.accessKeyId}:${sig}`, ...ossHeaders };
  if (contentType) headers["content-type"] = contentType;
  if (t.userAgent) headers["user-agent"] = t.userAgent;
  const url = `${u.protocol}//${host}/${key.split("/").map(enc2).join("/")}${query ? "?" + query : ""}`;
  const res = await f(url, { method, headers, body });
  if (!res.ok) throw new DriverError("UPSTREAM", `OSS ${method} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
var CT = "application/octet-stream";
async function ossPutObject(f, t, key, body) {
  await (await oss(f, t, "PUT", key, {}, body, CT)).body?.cancel();
}
async function ossInitMultipart(f, t, key, sequential = false) {
  const sub = sequential ? { uploads: null, sequential: null } : { uploads: null };
  const xml = await (await oss(f, t, "POST", key, sub, null, CT)).text();
  const id = /<UploadId>([^<]+)<\/UploadId>/.exec(xml)?.[1];
  if (!id) throw new DriverError("UPSTREAM", "OSS returned no UploadId");
  return id;
}
async function ossUploadPart(f, t, key, uploadId, partNumber, body) {
  const res = await oss(f, t, "PUT", key, { partNumber: String(partNumber), uploadId }, body, CT);
  await res.body?.cancel();
  const etag = res.headers.get("etag");
  if (!etag) throw new DriverError("UPSTREAM", `OSS returned no ETag for part ${partNumber}`);
  return etag;
}
async function ossCompleteMultipart(f, t, key, uploadId, parts) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const xml = "<CompleteMultipartUpload>" + [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${esc(p.etag)}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
  await (await oss(f, t, "POST", key, { uploadId }, xml, "application/xml")).body?.cancel();
}
async function ossAbortMultipart(f, t, key, uploadId) {
  await (await oss(f, t, "DELETE", key, { uploadId }, null)).body?.cancel();
}

// plugins/pikpak/src/index.ts
var API = "https://api-drive.mypikpak.net/drive/v1";
var USER = "https://user.mypikpak.net/v1";
var OSS_UA = "aliyun-sdk-android/2.9.13(Linux/Android 14/M2004j7ac;UKQ1.231108.001)";
var BASE_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var SMALL = 10 * 1024 * 1024;
var PART_SIZE = 16 * 1024 * 1024;
var PLATFORMS = {
  android: {
    clientId: "YNxT9w7GMdWvEOKa",
    clientSecret: "dbw2OtmVEeuUvIptb1Coyg",
    clientVersion: "1.53.2",
    packageName: "com.pikcloud.pikpak",
    sdkVersion: "2.0.6.206003",
    algorithms: [
      "SOP04dGzk0TNO7t7t9ekDbAmx+eq0OI1ovEx",
      "nVBjhYiND4hZ2NCGyV5beamIr7k6ifAsAbl",
      "Ddjpt5B/Cit6EDq2a6cXgxY9lkEIOw4yC1GDF28KrA",
      "VVCogcmSNIVvgV6U+AochorydiSymi68YVNGiz",
      "u5ujk5sM62gpJOsB/1Gu/zsfgfZO",
      "dXYIiBOAHZgzSruaQ2Nhrqc2im",
      "z5jUTBSIpBN9g4qSJGlidNAutX6",
      "KJE2oveZ34du/g1tiimm"
    ]
  },
  web: {
    clientId: "YUMx5nI8ZU8Ap8pm",
    clientSecret: "dbw2OtmVEeuUvIptb1Coyg",
    clientVersion: "2.0.0",
    packageName: "mypikpak.com",
    sdkVersion: "8.0.3",
    algorithms: [
      "C9qPpZLN8ucRTaTiUMWYS9cQvWOE",
      "+r6CQVxjzJV6LCV",
      "F",
      "pFJRC",
      "9WXYIDGrwTCz2OiVlgZa90qpECPD6olt",
      "/750aCr4lm/Sly/c",
      "RB+DT/gZCrbV",
      "",
      "CyLsf7hdkIRxRm215hl",
      "7xHvLi2tOYP0Y92b",
      "ZGTXXxu8E/MIWaEDB+Sm/",
      "1UI3",
      "E7fP5Pfijd+7K+t6Tg/NhuLq0eEUVChpJSkrKxpO",
      "ihtqpG6FMt65+Xk+tWUH2",
      "NhXXU9rg4XXdzo7u5o"
    ],
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36"
  },
  pc: {
    clientId: "YvtoWO6GNHiuCl7x",
    clientSecret: "1NIH5R1IEe2pAxZE3hv3uA",
    clientVersion: "undefined",
    packageName: "mypikpak.com",
    sdkVersion: "8.0.3",
    algorithms: [
      "KHBJ07an7ROXDoK7Db",
      "G6n399rSWkl7WcQmw5rpQInurc1DkLmLJqE",
      "JZD1A3M4x+jBFN62hkr7VDhkkZxb9g3rWqRZqFAAb",
      "fQnw/AmSlbbI91Ik15gpddGgyU7U",
      "/Dv9JdPYSj3sHiWjouR95NTQff",
      "yGx2zuTjbWENZqecNI+edrQgqmZKP",
      "ljrbSzdHLwbqcRn",
      "lSHAsqCkGDGxQqqwrVu",
      "TsWXI81fD1",
      "vk7hBjawK/rOSrSWajtbMk95nfgf3"
    ],
    userAgent: "MainWindow Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) PikPak/2.6.11.4955 Chrome/100.0.4896.160 Electron/18.3.15 Safari/537.36"
  }
};
var PkError = class extends DriverError {
  constructor(pkCode, error, desc) {
    super(
      pkCode === 4122 || pkCode === 4121 || pkCode === 16 || pkCode === 9 ? "UNAUTHORIZED" : pkCode === 10 ? "RATE_LIMITED" : error.includes("not_found") ? "NOT_FOUND" : "UPSTREAM",
      pkCode === 10 && desc ? desc : `error_code=${pkCode} error=${error} ${desc}`.trim()
    );
    this.pkCode = pkCode;
  }
  pkCode;
};
var action = (method, url) => method + ":" + (/:\/\/[^/]+((\/[^/\s?#]+)*)/.exec(url)?.[1] ?? "");
var parseTime = (s) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isNaN(t) ? void 0 : t;
};
function normalizeUploadEndpoint(endpoint, bucket) {
  let u;
  try {
    u = new URL(endpoint.includes("://") ? endpoint : "https://" + endpoint);
  } catch {
    return endpoint;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:" || u.username || u.password || u.port || u.pathname !== "" && u.pathname !== "/" || u.search || u.hash) {
    return endpoint;
  }
  let host = u.hostname.toLowerCase().replace(/\.$/, "");
  if (bucket && host.startsWith(bucket.toLowerCase() + ".")) host = host.slice(bucket.length + 1);
  if (host !== "mypikpak.com" && host !== "mypikpak.net") {
    const i = host.indexOf(".");
    const gateway = i < 0 ? host : host.slice(0, i);
    const domain = i < 0 ? "" : host.slice(i + 1);
    if (!gateway.startsWith("upload-") || gateway === "upload-" || domain !== "mypikpak.com" && domain !== "mypikpak.net") return endpoint;
  }
  return "https://mypikpak.com";
}
var src_default = defineDriver({
  manifest: {
    name: "pikpak",
    displayName: "PikPak",
    version: "1.0.0",
    sdk: 1,
    description: "PikPak cloud drive.",
    openlist: ["PikPak"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "" },
      { key: "username", label: "Username", type: "string", help: "Needed when no refresh token is given (and to re-login when it expires)." },
      { key: "password", label: "Password", type: "password" },
      {
        key: "platform",
        label: "Platform",
        type: "select",
        required: true,
        default: "web",
        options: [
          { label: "android", value: "android" },
          { label: "web", value: "web" },
          { label: "pc", value: "pc" }
        ]
      },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        default: "",
        help: "Recommended: password login often requires a browser captcha. Copy it from a logged-in mypikpak.com session; it is updated automatically."
      },
      { key: "captchaToken", label: "Captcha token", type: "password", default: "", help: "Captcha token obtained after passing the verification page (used for password login)." },
      { key: "deviceId", label: "Device id", type: "string", default: "", help: "Generated and saved automatically when empty." },
      { key: "disableMediaLink", label: "Disable media link", type: "boolean", default: true },
      {
        key: "skipVerification",
        label: "Skip verification",
        type: "boolean",
        default: false,
        help: "ignore the human verification URL returned by the captcha API instead of failing; enabling this may trigger PikPak risk control"
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const pf = PLATFORMS[c.platform] ?? PLATFORMS.web;
    let deviceId = "";
    let uaDevice = "";
    let uaSign = "";
    let identity = "";
    let inflight = null;
    function userAgent(userId) {
      if (c.platform !== "android") return pf.userAgent;
      const app = pf.packageName;
      return `ANDROID-${app}/${pf.clientVersion} protocolVersion/200 accesstype/ clientid/${pf.clientId} clientversion/${pf.clientVersion} action_type/ networktype/WIFI sessionid/ deviceid/${uaDevice} providername/NONE devicesign/${uaSign} refresh_token/ sdkversion/${pf.sdkVersion} datetime/${Date.now()} usrno/${userId} appname/android-${app} session_origin/ grant_type/ appid/ clientip/ devicename/Xiaomi_M2004j7ac osversion/13 platformversion/10 accessmode/ devicemodel/M2004J7AC `;
    }
    const currentCaptcha = async () => await ctx.state.get("captcha_token") ?? (c.refreshToken ? "" : c.captchaToken ?? "");
    async function request(url, method, r = {}, auth = null, retried = false) {
      const s = auth ?? await session();
      const headers = {
        "user-agent": userAgent(s?.userId ?? ""),
        "x-device-id": deviceId,
        "x-captcha-token": await currentCaptcha()
      };
      if (s?.access) headers.authorization = "Bearer " + s.access;
      let body;
      if (r.body !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(r.body);
      }
      const qs = r.query ? "?" + new URLSearchParams(r.query).toString() : "";
      const res = await ctx.fetch(url + qs, { method, headers, body });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
      }
      const code = Number(data?.error_code ?? 0) || 0;
      if (code !== 0) {
        const err = new PkError(code, String(data.error ?? ""), String(data.error_description ?? ""));
        const internal = url.includes("/v1/auth/") || url.includes("/v1/shield/captcha/");
        if (retried || internal || !s) throw err;
        if (code === 4122 || code === 4121 || code === 16) {
          return request(url, method, r, await relogin(s), true);
        }
        if (code === 9) {
          await captchaAtLogin(action(method, url), s.userId, s);
          return request(url, method, r, s, true);
        }
        throw err;
      }
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
      return data;
    }
    async function captchaSign() {
      const timestamp = String(Date.now());
      let str = pf.clientId + pf.clientVersion + pf.packageName + deviceId + timestamp;
      for (const a of pf.algorithms) str = await md5Hex(str + a);
      return { timestamp, sign: "1." + str };
    }
    async function refreshCaptcha(act, meta, auth) {
      const r = await request(
        USER + "/shield/captcha/init",
        "POST",
        {
          query: { client_id: pf.clientId },
          body: {
            action: act,
            captcha_token: await currentCaptcha(),
            client_id: pf.clientId,
            device_id: deviceId,
            meta,
            redirect_uri: "xlaccsdk01://xbase.cloud/callback?state=harbor"
          }
        },
        auth ?? { id: "", access: "", userId: "", rt: "", exp: 0 }
      );
      if (r.url && !c.skipVerification) {
        throw new DriverError("UNAUTHORIZED", `need verify: open ${r.url} , then put the captcha token into "Captcha token" (or use a refresh token)`);
      }
      await ctx.state.set("captcha_token", r.captcha_token ?? "", r.expires_in && r.expires_in > 60 ? r.expires_in : void 0);
    }
    async function captchaAtLogin(act, userId, auth) {
      const { timestamp, sign } = await captchaSign();
      await refreshCaptcha(act, { client_version: pf.clientVersion, package_name: pf.packageName, user_id: userId, timestamp, captcha_sign: sign }, auth);
    }
    async function captchaInLogin(act, username) {
      const len = new TextEncoder().encode(username).length;
      const meta = /\w+([-+.]\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*/.test(username) ? { email: username } : len >= 11 && len <= 18 ? { phone_number: username } : { username };
      const { timestamp, sign } = await captchaSign();
      await refreshCaptcha(act, { ...meta, client_version: pf.clientVersion, package_name: pf.packageName, timestamp, captcha_sign: sign }, null);
    }
    async function authCall(url, body, ua) {
      const res = await ctx.fetch(`${url}?client_id=${encodeURIComponent(pf.clientId)}`, {
        method: "POST",
        headers: { "user-agent": ua, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw errorFromStatus(res.status, text.slice(0, 300));
      }
      const code = Number(data.error_code ?? 0) || 0;
      if (code !== 0) throw new PkError(code, String(data.error ?? ""), String(data.error_description ?? ""));
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
      return data;
    }
    async function login() {
      if (!c.username || !c.password) throw new DriverError("INVALID_CONFIG", "username or password is empty");
      const url = USER + "/auth/signin";
      await captchaInLogin(action("POST", url), c.username);
      const r = await authCall(
        url,
        { captcha_token: await currentCaptcha(), client_id: pf.clientId, client_secret: pf.clientSecret, username: c.username, password: c.password },
        BASE_UA
      );
      if (!r.access_token || !r.refresh_token) throw new DriverError("UNAUTHORIZED", "login failed: server returned empty tokens");
      return r;
    }
    async function refreshToken(rt) {
      try {
        const r = await authCall(USER + "/auth/token", { client_id: pf.clientId, client_secret: pf.clientSecret, grant_type: "refresh_token", refresh_token: rt }, "");
        if (!r.access_token || !r.refresh_token) throw new DriverError("UNAUTHORIZED", "refresh failed: server returned empty tokens");
        return r;
      } catch (e) {
        if (e instanceof PkError && e.pkCode === 4126) {
          if (!c.username || !c.password) throw new DriverError("UNAUTHORIZED", "refresh_token invalid, please re-provide refresh_token");
          return login();
        }
        throw e;
      }
    }
    async function loadSession() {
      const s = await ctx.state.get("session");
      if (!s || s.id !== identity) return null;
      if (c.refreshToken && c.refreshToken !== s.rt && c.refreshToken !== s.prevRt) return null;
      return s;
    }
    function relogin(prev) {
      inflight ??= (async () => {
        const rt = prev?.rt || c.refreshToken;
        const t = rt ? await refreshToken(rt) : await login();
        const s = {
          id: identity,
          access: t.access_token,
          userId: t.sub ?? "",
          rt: t.refresh_token,
          prevRt: prev?.rt ?? c.refreshToken,
          exp: Date.now() + Math.max(60, (t.expires_in || 3600) - 120) * 1e3
        };
        await ctx.state.set("session", s);
        if (s.rt !== c.refreshToken) await ctx.saveConfig({ refreshToken: s.rt });
        return s;
      })().finally(() => inflight = null);
      return inflight;
    }
    async function session() {
      const s = await loadSession();
      return s && s.exp > Date.now() ? s : relogin(s);
    }
    const toObj = (f) => {
      const isDir = f.kind === "drive#folder";
      return {
        id: f.id,
        name: f.name,
        size: Number(f.size) || 0,
        isDir,
        modified: parseTime(f.modified_time),
        created: parseTime(f.created_time),
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: f.thumbnail_link || void 0,
        hash: f.hash ? { gcid: f.hash } : void 0
      };
    };
    const id = (o) => o.id ?? "";
    async function createTask(dir, name, size, hash) {
      const r = await request(API + "/files", "POST", {
        body: {
          kind: "drive#file",
          name,
          size,
          hash: hash.toUpperCase(),
          upload_type: "UPLOAD_TYPE_RESUMABLE",
          objProvider: { provider: "UPLOAD_TYPE_UNKNOWN" },
          parent_id: id(dir),
          folder_type: "NORMAL"
        }
      });
      if (!r.resumable) return null;
      const p = r.resumable.params;
      return {
        key: p.key,
        target: {
          endpoint: normalizeUploadEndpoint(p.endpoint, p.bucket),
          bucket: p.bucket,
          accessKeyId: p.access_key_id,
          accessKeySecret: p.access_key_secret,
          securityToken: p.security_token,
          userAgent: OSS_UA
        }
      };
    }
    const driver = {
      async init() {
        if (!c.refreshToken && (!c.username || !c.password)) throw new DriverError("INVALID_CONFIG", "provide a refresh token or username and password");
        const userSeed = await md5Hex((c.username ?? "") + (c.password ?? ""));
        deviceId = c.deviceId || (c.username ? userSeed : crypto.randomUUID().replace(/-/g, ""));
        if (deviceId !== c.deviceId) await ctx.saveConfig({ deviceId });
        uaDevice = userSeed;
        uaSign = `div101.${uaDevice}${await md5Hex(await sha1Hex(uaDevice + pf.packageName + "1appkey"))}`;
        identity = await md5Hex([c.platform, c.username ?? "", c.password ?? "", deviceId].join("\n"));
        const s = await session();
        if (!await ctx.state.get("captcha_token")) await captchaAtLogin(action("GET", API + "/files"), s.userId, s);
      },
      async root() {
        return { id: c.rootFolderId ?? "", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let pageToken = "";
        do {
          const r = await request(API + "/files", "GET", {
            query: {
              parent_id: id(dir),
              thumbnail_size: "SIZE_LARGE",
              with_audit: "true",
              limit: "100",
              filters: `{"phase":{"eq":"PHASE_TYPE_COMPLETE"},"trashed":{"eq":false}}`,
              page_token: pageToken
            }
          });
          for (const f of r.files ?? []) out.push(toObj(f));
          pageToken = r.next_page_token ?? "";
        } while (pageToken);
        return out;
      },
      async link(file) {
        const f = await request(`${API}/files/${encodeURIComponent(id(file))}`, "GET", {
          query: { _magic: "2021", usage: c.disableMediaLink ? "FETCH" : "CACHE", thumbnail_size: "SIZE_LARGE" }
        });
        let url = f.web_content_link ?? "";
        if (!c.disableMediaLink && f.medias?.[0]?.link?.url) url = f.medias[0].link.url;
        if (!url) throw new DriverError("UPSTREAM", "no download link returned");
        return { url };
      },
      async mkdir(parent, name) {
        await request(API + "/files", "POST", { body: { kind: "drive#folder", parent_id: id(parent), name } });
      },
      async rename(obj, newName) {
        await request(`${API}/files/${encodeURIComponent(id(obj))}`, "PATCH", { body: { name: newName } });
      },
      async move(obj, dst) {
        await request(API + "/files:batchMove", "POST", { body: { ids: [id(obj)], to: { parent_id: id(dst) } } });
      },
      async copy(obj, dst) {
        await request(API + "/files:batchCopy", "POST", { body: { ids: [id(obj)], to: { parent_id: id(dst) } } });
      },
      async remove(obj) {
        await request(API + "/files:batchTrash", "POST", { body: { ids: [id(obj)] } });
      },
      async put(dir, file) {
        if (file.size < 0 || file.size <= SMALL) {
          const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
          if (data.byteLength <= SMALL) {
            const t3 = await createTask(dir, file.name, data.byteLength, await gcid(data));
            if (t3) await ossPutObject(ctx.fetch, t3.target, t3.key, data);
            return;
          }
          const t2 = await createTask(dir, file.name, data.byteLength, "");
          if (t2) await uploadMultipart(t2.target, t2.key, new Response(data).body);
          return;
        }
        const t = await createTask(dir, file.name, file.size, "");
        if (!t) return void await file.stream.cancel();
        await uploadMultipart(t.target, t.key, file.stream);
      },
      // uploadId = key of an MpState record in ctx.state (keeps the OSS STS credentials server-side).
      multipart: {
        async init(dir, name, size) {
          const t = await createTask(dir, name, size, "");
          const st = t ? { target: t.target, key: t.key, uploadId: await ossInitMultipart(ctx.fetch, t.target, t.key) } : { target: null, key: "", uploadId: "" };
          const key = crypto.randomUUID();
          await ctx.state.set(`mp:${key}`, st, 86400);
          return { uploadId: key, partSize: PART_SIZE };
        },
        async part(_dir, _name, key, partNumber, body, size) {
          const st = await ctx.state.get(`mp:${key}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (!st.target) {
            await body.cancel();
            return { etag: String(partNumber) };
          }
          const { body: sized } = await sizedBody(body, size);
          return { etag: await ossUploadPart(ctx.fetch, st.target, st.key, st.uploadId, partNumber, sized) };
        },
        async complete(_dir, _name, key, parts) {
          const st = await ctx.state.get(`mp:${key}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (st.target) await ossCompleteMultipart(ctx.fetch, st.target, st.key, st.uploadId, parts);
          await ctx.state.delete(`mp:${key}`);
        },
        async abort(_dir, _name, key) {
          const st = await ctx.state.get(`mp:${key}`);
          if (st?.target) await ossAbortMultipart(ctx.fetch, st.target, st.key, st.uploadId).catch(() => {
          });
          await ctx.state.delete(`mp:${key}`);
        }
      }
    };
    async function uploadMultipart(target, key, stream) {
      const uploadId = await ossInitMultipart(ctx.fetch, target, key);
      try {
        const parts = [];
        for await (const chunk of chunkStream(stream, PART_SIZE)) {
          const partNumber = parts.length + 1;
          parts.push({ partNumber, etag: await ossUploadPart(ctx.fetch, target, key, uploadId, partNumber, chunk) });
        }
        await ossCompleteMultipart(ctx.fetch, target, key, uploadId, parts);
      } catch (e) {
        await ossAbortMultipart(ctx.fetch, target, key, uploadId).catch(() => {
        });
        throw e;
      }
    }
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "PikPak cloud drive.": "PikPak 云盘。", "Root folder id": "根文件夹 ID", "Username": "用户名", "Needed when no refresh token is given (and to re-login when it expires).": "没有刷新令牌时需要填写（令牌过期后也用于重新登录）。", "Password": "密码", "Platform": "平台", "android": "安卓 (android)", "web": "网页 (web)", "pc": "电脑端 (pc)", "Refresh token": "刷新令牌 (Refresh token)", "Recommended: password login often requires a browser captcha. Copy it from a logged-in mypikpak.com session; it is updated automatically.": "推荐填写：密码登录通常需要在浏览器中完成验证。从已登录的 mypikpak.com 复制，之后会自动更新。", "Captcha token": "验证码令牌 (Captcha token)", "Captcha token obtained after passing the verification page (used for password login).": "通过验证页面后获得的验证码令牌（用于密码登录）。", "Device id": "设备 ID", "Generated and saved automatically when empty.": "留空则自动生成并保存。", "Disable media link": "不使用媒体链接", "Skip verification": "跳过人机验证", "ignore the human verification URL returned by the captcha API instead of failing; enabling this may trigger PikPak risk control": "忽略验证码 API 返回的人机验证链接而不报错；启用后可能触发 PikPak 风控" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
