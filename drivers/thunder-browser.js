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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));
var sha1Hex = async (d) => toHex(await digest("SHA-1", d));
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/thunder-browser/src/gcid.ts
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

// plugins/thunder-browser/src/s3.ts
var REGION = "xunlei";
var enc2 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
function trimLeftCutset(s, cutset) {
  let i = 0;
  while (i < s.length && cutset.includes(s[i])) i++;
  return s.slice(i);
}
function baseUrl(p) {
  const ep = trimLeftCutset(p.endpoint, p.bucket + ".");
  const u = new URL(/^https?:\/\//.test(ep) ? ep : "https://" + ep);
  u.hostname = `${p.bucket}.${u.hostname}`;
  u.pathname = "/" + p.key.split("/").map(enc2).join("/");
  return u;
}
async function s3(f, p, method, query, body, extra = {}) {
  const u = baseUrl(p);
  const qs = Object.keys(query).sort().map((k) => `${enc2(k)}=${enc2(query[k])}`).join("&");
  const now = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = now.slice(0, 8);
  const payload = await sha256Hex(body ?? new Uint8Array(0));
  const headers = {
    host: u.host,
    "x-amz-content-sha256": payload,
    "x-amz-date": now,
    ...p.security_token ? { "x-amz-security-token": p.security_token } : {},
    ...extra
  };
  const names = Object.keys(headers).map((h) => h.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const canonical = [method, u.pathname, qs, names.map((n) => `${n}:${lower[n]}
`).join(""), names.join(";"), payload].join("\n");
  const scope = `${day}/${REGION}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", now, scope, await sha256Hex(canonical)].join("\n");
  let key = await hmac("SHA-256", "AWS4" + p.access_key_secret, day);
  for (const part of [REGION, "s3", "aws4_request"]) key = await hmac("SHA-256", key, part);
  const sig = toHex(await hmac("SHA-256", key, toSign));
  const { host: _host, ...send } = headers;
  send.authorization = `AWS4-HMAC-SHA256 Credential=${p.access_key_id}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`;
  const res = await f(`${u.origin}${u.pathname}${qs ? "?" + qs : ""}`, { method, headers: send, body });
  if (!res.ok) throw new DriverError("UPSTREAM", `upload storage ${method} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
async function s3PutObject(f, p, body) {
  const res = await s3(f, p, "PUT", {}, body);
  await res.body?.cancel();
}
async function s3CreateMultipart(f, p) {
  const xml = await (await s3(f, p, "POST", { uploads: "" }, null)).text();
  const id = /<UploadId>([^<]+)<\/UploadId>/.exec(xml)?.[1];
  if (!id) throw new DriverError("UPSTREAM", "upload storage returned no UploadId");
  return id;
}
async function s3UploadPart(f, p, uploadId, partNumber, body) {
  const res = await s3(f, p, "PUT", { partNumber: String(partNumber), uploadId }, body);
  await res.body?.cancel();
  return res.headers.get("etag") ?? "";
}
async function s3CompleteMultipart(f, p, uploadId, parts) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const xml = `<CompleteMultipartUpload xmlns="http://s3.amazonaws.com/doc/2006-03-01/">` + [...parts].sort((a, b) => a.partNumber - b.partNumber).map((x) => `<Part><ETag>${esc(x.etag)}</ETag><PartNumber>${x.partNumber}</PartNumber></Part>`).join("") + `</CompleteMultipartUpload>`;
  const body = new TextEncoder().encode(xml);
  const res = await s3(f, p, "POST", { uploadId }, body, { "content-type": "application/xml" });
  const text = await res.text();
  if (/<Error>/.test(text)) throw new DriverError("UPSTREAM", `complete multipart upload failed: ${text.slice(0, 300)}`);
}
async function s3AbortMultipart(f, p, uploadId) {
  const res = await s3(f, p, "DELETE", { uploadId }, null);
  await res.body?.cancel();
}

// plugins/thunder-browser/src/core.ts
var FOLDER = "drive#folder";
var FILE = "drive#file";
var RESUMABLE = "UPLOAD_TYPE_RESUMABLE";
var LIST_FILTERS = `{"phase":{"eq":"PHASE_TYPE_COMPLETE"},"trashed":{"eq":false}}`;
var SMALL = 16 * 1024 * 1024;
var PART_SIZE = 16 * 1024 * 1024;
var XlError = class extends DriverError {
  constructor(xlCode, xlError, desc) {
    super(mapCode(xlCode, xlError), `error_code=${xlCode} error=${xlError} ${desc}`.trim());
    this.xlCode = xlCode;
    this.xlError = xlError;
  }
  xlCode;
  xlError;
};
function mapCode(code, error) {
  if (code === 4122 || code === 4121 || code === 16 || code === 9) return "UNAUTHORIZED";
  if (code === 10) return "RATE_LIMITED";
  if (error.includes("not_found")) return "NOT_FOUND";
  if (error.includes("already_exist")) return "ALREADY_EXISTS";
  return "UPSTREAM";
}
function action(method, url) {
  return method + ":" + (/:\/\/[^/]+((\/[^/\s?#]+)*)/.exec(url)?.[1] ?? "");
}
async function deviceSign(deviceId, packageName, appId, appKey) {
  return `div101.${deviceId}${await md5Hex(await sha1Hex(deviceId + packageName + appId + appKey))}`;
}
var parseTime = (s) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isNaN(t) ? void 0 : t;
};
function configFields(p) {
  const f = [
    { key: "rootFolderId", label: "Root folder id", type: "string", default: "" },
    {
      key: "loginType",
      label: "Login type",
      type: "select",
      default: "user",
      options: [
        { label: "Username / password", value: "user" },
        { label: "Refresh token", value: "refresh_token" }
      ]
    },
    { key: "username", label: "Username", type: "string", help: "Required when login type is user (phone / email / account)." },
    { key: "password", label: "Password", type: "password", help: "Required when login type is user." },
    { key: "refreshToken", label: "Refresh token", type: "password", help: "Required when login type is refresh_token. Saved automatically after every login/refresh." }
  ];
  if (p.variant === "browser") f.push({ key: "safePassword", label: "Safe password", type: "password", help: "Super safe box (超级保险箱) password; leave empty if unused." });
  f.push(
    {
      key: "signType",
      label: "Sign type",
      type: "select",
      default: "algorithms",
      options: [
        { label: "algorithms", value: "algorithms" },
        { label: "captcha_sign", value: "captcha_sign" }
      ]
    },
    { key: "algorithms", label: "Algorithms", type: "text", default: p.algorithms.join(","), help: "Comma separated salts used to compute captcha_sign (sign type algorithms)." },
    { key: "captchaSign", label: "Captcha sign", type: "string", help: "Fixed captcha_sign (sign type captcha_sign)." },
    { key: "timestamp", label: "Timestamp", type: "string", help: "Timestamp that belongs to the fixed captcha_sign." },
    { key: "captchaToken", label: "Captcha token", type: "password", help: "Optional initial captcha token (e.g. after passing a verification page)." }
  );
  if (p.coreLogin) {
    f.push({
      key: "creditKey",
      label: "Credit key",
      type: "password",
      help: "Credit key (信任密钥) returned when a login needs verification: open the review URL from the error, verify, then paste the creditkey here and save."
    });
  }
  f.push(
    { key: "deviceId", label: "Device id", type: "string", default: "", help: "Generated and saved automatically when empty." },
    { key: "clientId", label: "Client id", type: "string", required: true, default: p.clientId },
    { key: "clientSecret", label: "Client secret", type: "password", required: true, default: p.clientSecret },
    { key: "clientVersion", label: "Client version", type: "string", required: true, default: p.clientVersion },
    { key: "packageName", label: "Package name", type: "string", required: true, default: p.packageName },
    { key: "userAgent", label: "User agent", type: "string", default: p.userAgent, help: p.userAgent ? void 0 : "Leave empty to build one from the device id." },
    { key: "downloadUserAgent", label: "Download user agent", type: "string", default: p.downloadUserAgent },
    { key: "useVideoUrl", label: "Use video url", type: "boolean", default: p.useVideoUrlDefault, help: "Prefer the transcoded video link over the download link." }
  );
  if (p.variant === "thunder") f.push({ key: "space", label: "Space", type: "string", default: "", help: "device id for remote device" });
  if (p.variant === "browser") {
    f.push({
      key: "removeWay",
      label: "Remove way",
      type: "select",
      required: true,
      default: "trash",
      options: [
        { label: "trash", value: "trash" },
        { label: "delete", value: "delete" }
      ]
    });
  }
  return f;
}
function xunleiPlugin(p) {
  const FILES = p.apiUrl + "/files";
  return {
    manifest: {
      name: p.name,
      displayName: p.displayName,
      version: "1.0.0",
      sdk: 1,
      description: p.description,
      openlist: p.openlist,
      capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
      defaultDownloadMode: "proxy",
      config: configFields(p)
    },
    create(ctx) {
      const c = ctx.config;
      const browser = p.variant === "browser";
      let deviceId = "";
      let xSign = "";
      let identity = "";
      let inflight = null;
      const clientId = () => c.clientId || p.clientId;
      const clientSecret = () => c.clientSecret || p.clientSecret;
      const clientVersion = () => c.clientVersion || p.clientVersion;
      const packageName = () => c.packageName || p.packageName;
      const downloadUA = () => c.downloadUserAgent || p.downloadUserAgent;
      function userAgent(userId) {
        if (c.userAgent) return c.userAgent;
        if (p.variant === "thunderx") {
          return `ANDROID-${p.packageName}/${p.clientVersion} protocolVersion/200 accesstype/ clientid/${p.clientId} clientversion/${p.clientVersion} action_type/ networktype/WIFI sessionid/ deviceid/${deviceId} providername/NONE devicesign/${xSign} refresh_token/ sdkversion/${p.sdkVersion} datetime/${Date.now()} usrno/${userId} appname/${p.packageName} session_origin/ grant_type/ appid/ clientip/ devicename/Xiaomi_M2004j7ac osversion/13 platformversion/10 accessmode/ devicemodel/M2004J7AC `;
        }
        if (browser) {
          return `ANDROID-${packageName()}/${clientVersion()} networkType/WIFI appid/${p.appId} deviceName/Xiaomi_M2004j7ac deviceModel/M2004J7AC OSVersion/13 protocolVersion/301 platformversion/10 sdkVersion/${p.sdkVersion} Oauth2Client/0.9 (Linux 4_9_337-perf-sn-uotan-gd9d488809c3d) (JAVA 0) `;
        }
        return p.userAgent;
      }
      function buildUrl(url, r) {
        let u = url;
        for (const [k, v] of Object.entries(r.path ?? {})) u = u.replace(`{${k}}`, encodeURIComponent(v));
        if (r.query) {
          const qs = new URLSearchParams();
          for (const [k, v] of Object.entries(r.query)) for (const x of Array.isArray(v) ? v : [v]) qs.append(k, x);
          const s = qs.toString();
          if (s) u += "?" + s;
        }
        return u;
      }
      async function raw(url, method, r, userId = "") {
        const headers = {
          "user-agent": userAgent(userId),
          accept: "application/json;charset=UTF-8",
          "x-device-id": deviceId,
          "x-client-id": clientId(),
          "x-client-version": clientVersion(),
          ...r.headers
        };
        let body;
        if (r.body !== void 0) {
          headers["content-type"] = "application/json";
          body = typeof r.body === "string" ? r.body : JSON.stringify(r.body);
        }
        const res = await ctx.fetch(buildUrl(url, r), { method, headers, body });
        const text = await res.text();
        let data;
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
          throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
        }
        if (data && typeof data === "object") {
          const code = Number(data.error_code ?? 0) || 0;
          const error = typeof data.error === "string" ? data.error : "";
          const desc = typeof data.error_description === "string" ? data.error_description : "";
          const isError = !(p.coreLogin && error === "success") && (code !== 0 || error !== "" || desc !== "");
          if (isError) {
            if (p.coreLogin && error === "review_panel") throw await reviewError(data);
            throw new XlError(code, error, desc);
          }
        }
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        return data;
      }
      async function reviewError(data) {
        const sign = await deviceSign(deviceId, packageName(), p.appId, p.appKey);
        const review = { creditkey: data.creditkey ?? "", reviewurl: (data.reviewurl ?? "") + "&deviceid=" + sign, deviceid: sign, devicesign: sign };
        return new DriverError(
          "UNAUTHORIZED",
          `This login requires verification. Open reviewurl, complete the verification, then put creditkey into "Credit key" and save: ${JSON.stringify(review)}`
        );
      }
      async function captchaSign() {
        if (c.signType === "captcha_sign") return { timestamp: c.timestamp, sign: c.captchaSign };
        const algorithms = (c.algorithms || p.algorithms.join(",")).split(",");
        const timestamp = String(Date.now());
        let str = clientId() + clientVersion() + packageName() + deviceId + timestamp;
        for (const a of algorithms) str = await md5Hex(str + a);
        return { timestamp, sign: "1." + str };
      }
      const currentCaptcha = async () => await ctx.state.get("captcha_token") ?? c.captchaToken?.trim() ?? "";
      async function refreshCaptcha(act, meta) {
        const r = await raw(p.xluserUrl + "/shield/captcha/init", "POST", {
          body: { action: act, captcha_token: await currentCaptcha(), client_id: clientId(), device_id: deviceId, meta, redirect_uri: p.redirectUri }
        });
        if (r.url) throw new DriverError("UNAUTHORIZED", `need verify: open ${r.url} , then put the resulting captcha token into "Captcha token"`);
        if (!r.captcha_token) throw new DriverError("UPSTREAM", "empty captchaToken");
        await ctx.state.set("captcha_token", r.captcha_token, r.expires_in && r.expires_in > 60 ? r.expires_in : void 0);
      }
      async function captchaAtLogin(act, userId) {
        const { timestamp, sign } = await captchaSign();
        await refreshCaptcha(act, { client_version: clientVersion(), package_name: packageName(), user_id: userId, timestamp, captcha_sign: sign });
      }
      async function captchaInLogin(act, username) {
        const len = new TextEncoder().encode(username).length;
        const meta = /\w+([-+.]\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*/.test(username) ? { email: username } : len >= 11 && len <= 18 ? { phone_number: username } : { username };
        await refreshCaptcha(act, meta);
      }
      async function refreshToken(rt) {
        const r = await raw(p.xluserUrl + "/auth/token", "POST", {
          body: { grant_type: "refresh_token", refresh_token: rt, client_id: clientId(), client_secret: clientSecret() }
        });
        if (!r.refresh_token) throw new DriverError("UNAUTHORIZED", "refresh token is empty");
        return r;
      }
      async function login() {
        if (!c.username || !c.password) throw new DriverError("INVALID_CONFIG", "username and password are required for login type user");
        if (!p.coreLogin) {
          const url2 = p.xluserUrl + "/auth/signin";
          await captchaInLogin(action("POST", url2), c.username);
          return raw(url2, "POST", {
            body: { captcha_token: await currentCaptcha(), client_id: clientId(), client_secret: clientSecret(), username: c.username, password: c.password }
          });
        }
        const cl = p.coreLogin;
        const core = await raw(cl.url, "POST", {
          headers: { "user-agent": cl.userAgent },
          body: {
            protocolVersion: "301",
            sequenceNo: cl.sequenceNo,
            platformVersion: "10",
            isCompressed: "0",
            appid: p.appId,
            clientVersion: cl.clientVersion ?? clientVersion(),
            peerID: "00000000000000000000000000000000",
            appName: cl.appName,
            sdkVersion: cl.sdkVersion,
            devicesign: await deviceSign(deviceId, packageName(), p.appId, p.appKey),
            netWorkType: "WIFI",
            providerName: "NONE",
            deviceModel: "M2004J7AC",
            deviceName: "Xiaomi_M2004j7ac",
            OSVersion: "12",
            creditkey: c.creditKey ?? "",
            hl: "zh-CN",
            userName: c.username,
            passWord: c.password,
            verifyKey: "",
            verifyCode: "",
            isMd5Pwd: "0"
          }
        });
        if (!core.sessionID) throw new DriverError("UNAUTHORIZED", "login failed: empty session id");
        const url = p.xluserUrl + "/auth/signin/token";
        await captchaInLogin(action("POST", url), c.username);
        const t = await raw(url, "POST", {
          body: { client_id: clientId(), client_secret: clientSecret(), provider: "access_end_point_token", signin_token: core.sessionID }
        });
        if (c.creditKey) await ctx.saveConfig({ creditKey: "" });
        return t;
      }
      async function loadSession() {
        const s = await ctx.state.get("session");
        if (!s || s.id !== identity) return null;
        if (c.loginType === "refresh_token" && c.refreshToken && c.refreshToken !== s.rt && c.refreshToken !== s.prevRt) return null;
        return s;
      }
      async function saveSession(t, prev) {
        if (!t.access_token) throw new DriverError("UNAUTHORIZED", "login failed: empty access token");
        const s = {
          id: identity,
          type: t.token_type || "Bearer",
          access: t.access_token,
          userId: t.user_id || t.sub || "",
          rt: t.refresh_token,
          prevRt: prev?.rt ?? c.refreshToken,
          exp: Date.now() + Math.max(60, (t.expires_in || 3600) - 120) * 1e3
        };
        await ctx.state.set("session", s);
        if (t.refresh_token && t.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: t.refresh_token });
        if (browser && c.safePassword) await ctx.state.delete("space_token");
        return s;
      }
      function relogin(prev) {
        inflight ??= (async () => {
          const rt = prev?.rt || c.refreshToken;
          if (rt) {
            try {
              return await saveSession(await refreshToken(rt), prev);
            } catch (e) {
              if (c.loginType === "refresh_token") throw e;
            }
          }
          if (c.loginType === "refresh_token") throw new DriverError("INVALID_CONFIG", "refresh token is required for login type refresh_token");
          return saveSession(await login(), prev);
        })().finally(() => inflight = null);
        return inflight;
      }
      async function session() {
        const s = await loadSession();
        return s && s.exp > Date.now() ? s : relogin(s);
      }
      async function spaceToken(s) {
        if (!browser || !c.safePassword) return "";
        const cached = await ctx.state.get("space_token");
        if (cached) return cached;
        return fetchSpaceToken(s);
      }
      async function fetchSpaceToken(s) {
        const r = await raw(
          p.xluserUrl + "/password/check",
          "POST",
          {
            headers: { authorization: `${s.type} ${s.access}`, "x-captcha-token": await currentCaptcha() },
            body: { scene: "box", password: await md5Hex(c.safePassword) }
          },
          s.userId
        );
        if (!r.token) throw new DriverError("UNAUTHORIZED", "SafePassword is incorrect");
        await ctx.state.set("space_token", r.token, 3600);
        return r.token;
      }
      async function api(url, method, r = {}, retried = false) {
        const s = await session();
        const headers = { authorization: `${s.type} ${s.access}`, "x-captcha-token": await currentCaptcha() };
        if (browser) headers["x-space-authorization"] = await spaceToken(s);
        try {
          return await raw(url, method, { ...r, headers: { ...headers, ...r.headers } }, s.userId);
        } catch (e) {
          if (!(e instanceof XlError) || retried) throw e;
          const code = e.xlCode;
          if (code === 4122 || code === 4121 || code === 10 || code === 16) {
            await relogin(s);
          } else if (code === 9 && !browser) {
            await captchaAtLogin(action(method, url), s.userId);
          } else if (browser && e.xlError === "space_token_invalid") {
            await fetchSpaceToken(s);
          } else if (browser && e.xlError === "captcha_invalid") {
            await captchaAtLogin(action(method, url), s.userId);
          } else {
            throw e;
          }
          return api(url, method, r, true);
        }
      }
      const space = (o) => browser ? String(o.extra?.space ?? "") : c.space ?? "";
      const id = (o) => o.id ?? "";
      function toObj(f) {
        const isDir = f.kind === FOLDER;
        return {
          id: f.id,
          name: f.name,
          size: Number(f.size) || 0,
          isDir,
          modified: parseTime(f.modified_time),
          created: parseTime(f.created_time),
          mime: isDir ? void 0 : mimeFromName(f.name),
          thumb: f.thumbnail_link || void 0,
          hash: f.hash ? { gcid: f.hash } : void 0,
          extra: browser ? { space: f.space ?? "" } : void 0
        };
      }
      function listQuery(dir, pageToken) {
        if (browser) {
          return {
            parent_id: id(dir),
            page_token: pageToken,
            space: space(dir),
            filters: `{"trashed":{"eq":false}}`,
            with: "url",
            with_audit: "true",
            thumbnail_size: "SIZE_LARGE"
          };
        }
        const q = {
          space: p.variant === "thunder" ? c.space ?? "" : "",
          __type: "drive",
          refresh: "true",
          __sync: "true",
          parent_id: id(dir),
          page_token: pageToken,
          with_audit: "true",
          limit: "100",
          filters: LIST_FILTERS
        };
        if (p.variant === "thunder" && c.space) q.with = ["withCategoryDiskMountPath", "withCategoryDriveCachePath", "withCategoryHistoryDownloadPath", "withReadOnlyFS"];
        return q;
      }
      async function createTask(dir, name, size, hash) {
        const body = { kind: FILE, parent_id: id(dir), name, size, hash, upload_type: RESUMABLE };
        if (p.variant !== "thunderx") body.space = space(dir);
        return api(FILES, "POST", { body });
      }
      const resumable = (t) => t.upload_type === RESUMABLE && t.resumable ? t.resumable.params : null;
      async function uploadStream(params, stream) {
        const uploadId = await s3CreateMultipart(ctx.fetch, params);
        try {
          const parts = [];
          for await (const chunk of chunkStream(stream, PART_SIZE)) {
            const partNumber = parts.length + 1;
            parts.push({ partNumber, etag: await s3UploadPart(ctx.fetch, params, uploadId, partNumber, chunk) });
          }
          await s3CompleteMultipart(ctx.fetch, params, uploadId, parts);
        } catch (e) {
          await s3AbortMultipart(ctx.fetch, params, uploadId).catch(() => {
          });
          throw e;
        }
      }
      const driver = {
        async init() {
          if (c.loginType === "refresh_token" ? !c.refreshToken : !c.username || !c.password) {
            throw new DriverError("INVALID_CONFIG", c.loginType === "refresh_token" ? "refresh token is required" : "username and password are required");
          }
          const seed = c.loginType === "refresh_token" ? c.refreshToken : c.username + c.password;
          deviceId = p.variant === "thunderx" ? c.deviceId?.length === 32 ? c.deviceId : await md5Hex(seed) : c.deviceId || await md5Hex(seed);
          if (deviceId !== c.deviceId) await ctx.saveConfig({ deviceId });
          if (p.variant === "thunderx") xSign = await deviceSign(deviceId, p.packageName, "1", "appkey");
          const sign = c.signType === "captcha_sign" ? c.captchaSign + c.timestamp : c.algorithms;
          identity = await md5Hex(
            [c.loginType, c.loginType === "user" ? c.username + c.password : "", sign, deviceId, clientId(), clientSecret(), clientVersion(), packageName()].join("\n")
          );
          const s = await session();
          if (browser && c.safePassword) await spaceToken(s);
        },
        async root() {
          return { id: c.rootFolderId ?? "", name: "", size: 0, isDir: true, extra: browser ? { space: "" } : void 0 };
        },
        async list(dir) {
          const out = [];
          let pageToken = "";
          do {
            const r = await api(FILES, "GET", { query: listQuery(dir, pageToken) });
            for (const f of r.files ?? []) {
              if (browser && f.folder_type === "DEFAULT_ROOT" && !f.id && !f.space && id(dir) !== "") continue;
              out.push(toObj(f));
            }
            pageToken = r.next_page_token ?? "";
          } while (pageToken);
          return out;
        },
        async link(file) {
          const query = browser ? { _magic: "2021", space: space(file), thumbnail_size: "SIZE_LARGE", with: "url" } : p.variant === "thunder" ? { space: c.space ?? "" } : {};
          const f = await api(FILES + "/{fileID}", "GET", { path: { fileID: id(file) }, query });
          let url = f.web_content_link ?? "";
          if (c.useVideoUrl) {
            const media = f.medias?.find((m) => m.link?.url);
            if (media?.link?.url) url = media.link.url;
          }
          if (!url) throw new DriverError("UPSTREAM", "no download link returned");
          return { url, headers: { "User-Agent": downloadUA() } };
        },
        async mkdir(parent, name) {
          const body = { kind: FOLDER, name, parent_id: id(parent) };
          if (p.variant !== "thunderx") body.space = space(parent);
          await api(FILES, "POST", { body });
        },
        async rename(obj, newName) {
          const r = { path: { fileID: id(obj) }, body: { name: newName } };
          if (p.variant === "thunder") r.body = { name: newName, space: c.space ?? "" };
          if (browser) r.query = { space: space(obj) };
          await api(FILES + "/{fileID}", "PATCH", r);
        },
        async move(obj, dst) {
          await api(FILES + ":batchMove", "POST", batchReq(obj, dst));
        },
        async copy(obj, dst) {
          await api(FILES + ":batchCopy", "POST", batchReq(obj, dst));
        },
        async remove(obj) {
          if (!browser) {
            await api(FILES + "/{fileID}/trash", "PATCH", { path: { fileID: id(obj) }, query: p.variant === "thunder" ? { space: c.space ?? "" } : void 0, body: "{}" });
            return;
          }
          const sp = space(obj);
          const body = { ids: [id(obj)], space: sp };
          if (sp === "") {
            await api(FILES + "/{fileID}/trash", "PATCH", { path: { fileID: id(obj) }, body: "{}" });
          } else if (sp === "SPACE_BROWSER_SAFE" || sp === "SPACE_SAFE" || c.removeWay === "delete") {
            await api(FILES + ":batchDelete", "POST", { body });
          } else {
            await api(FILES + ":batchTrash", "POST", { body });
          }
        },
        async put(dir, file) {
          if (file.size < 0 || file.size <= SMALL) {
            const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
            if (data.byteLength <= SMALL) {
              const params3 = resumable(await createTask(dir, file.name, data.byteLength, await gcid(data)));
              if (params3) await s3PutObject(ctx.fetch, params3, data);
              return;
            }
            const params2 = resumable(await createTask(dir, file.name, data.byteLength, ""));
            if (params2) await uploadStream(params2, new Response(data).body);
            return;
          }
          const params = resumable(await createTask(dir, file.name, file.size, ""));
          if (!params) {
            await file.stream.cancel();
            return;
          }
          await uploadStream(params, file.stream);
        },
        // uploadId = key of an MpState record in ctx.state (keeps the storage credentials server-side).
        multipart: {
          async init(dir, name, size) {
            const params = resumable(await createTask(dir, name, size, ""));
            const key = crypto.randomUUID();
            const st = { params, uploadId: params ? await s3CreateMultipart(ctx.fetch, params) : "" };
            await ctx.state.set(`mp:${key}`, st, 86400);
            return { uploadId: key, partSize: PART_SIZE };
          },
          async part(_dir, _name, key, partNumber, body) {
            const st = await ctx.state.get(`mp:${key}`);
            if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
            if (!st.params) {
              await body.cancel();
              return { etag: String(partNumber) };
            }
            const data = new Uint8Array(await new Response(body).arrayBuffer());
            return { etag: await s3UploadPart(ctx.fetch, st.params, st.uploadId, partNumber, data) };
          },
          async complete(_dir, _name, key, parts) {
            const st = await ctx.state.get(`mp:${key}`);
            if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
            if (st.params) await s3CompleteMultipart(ctx.fetch, st.params, st.uploadId, parts);
            await ctx.state.delete(`mp:${key}`);
          },
          async abort(_dir, _name, key) {
            const st = await ctx.state.get(`mp:${key}`);
            if (st?.params) await s3AbortMultipart(ctx.fetch, st.params, st.uploadId).catch(() => {
            });
            await ctx.state.delete(`mp:${key}`);
          }
        }
      };
      function batchReq(obj, dst) {
        if (browser) {
          return {
            query: { _from: space(obj) },
            body: { to: { parent_id: id(dst), space: space(dst) }, space: space(obj), ids: [id(obj)] }
          };
        }
        const body = { to: { parent_id: id(dst) }, ids: [id(obj)] };
        if (p.variant === "thunder") body.space = c.space ?? "";
        return { body };
      }
      return driver;
    }
  };
}

// plugins/thunder-browser/src/index.ts
var src_default = defineDriver(
  xunleiPlugin({
    variant: "browser",
    name: "thunder-browser",
    displayName: "迅雷浏览器",
    description: "Xunlei browser cloud drive (x-api-pan.xunlei.com), including the super safe box.",
    openlist: ["ThunderBrowser", "ThunderBrowserExpert"],
    apiUrl: "https://x-api-pan.xunlei.com/drive/v1",
    xluserUrl: "https://xluser-ssl.xunlei.com/v1",
    algorithms: [
      "Cw4kArmKJ/aOiFTxnQ0ES+D4mbbrIUsFn",
      "HIGg0Qfbpm5ThZ/RJfjoao4YwgT9/M",
      "u/PUD",
      "OlAm8tPkOF1qO5bXxRN2iFttuDldrg",
      "FFIiM6sFhWhU7tIMVUKOF7CUv/KzgwwV8FE",
      "yN",
      "4m5mglrIHksI6wYdq",
      "LXEfS7",
      "T+p+C+F2yjgsUtiXWU/cMNYEtJI4pq7GofW",
      "14BrGIEMXkbvFvZ49nDUfVCRcHYFOJ1BP1Y",
      "kWIH3Row",
      "RAmRTKNCjucPWC"
    ],
    clientId: "ZUBzD9J_XPXfn7f7",
    clientSecret: "yESVmHecEe6F0aou69vl-g",
    clientVersion: "1.40.0.7208",
    packageName: "com.xunlei.browser",
    userAgent: "",
    downloadUserAgent: "AndroidDownloadManager/13 (Linux; U; Android 13; M2004J7AC Build/SP1A.210812.016)",
    sdkVersion: "509300",
    appId: "22062",
    appKey: "a5d7416858147a4ab99573872ffccef8",
    redirectUri: "xlaccsdk01://xunlei.com/callback?state=harbor",
    coreLogin: {
      url: "https://xluser-ssl.xunlei.com/xluser.core.login/v3/login",
      userAgent: "android-ok-http-client/xl-acc-sdk/version-5.0.9.509300",
      sequenceNo: "1000010",
      appName: "ANDROID-com.xunlei.browser",
      sdkVersion: "509300"
    },
    useVideoUrlDefault: false
  })
);

// entry.js
src_default.manifest.texts = { "zh": { "Xunlei browser cloud drive (x-api-pan.xunlei.com), including the super safe box.": "迅雷浏览器云盘（x-api-pan.xunlei.com），包括超级保险箱。", "Root folder id": "根文件夹 ID", "Login type": "登录方式", "Username / password": "用户名 / 密码", "Refresh token": "刷新令牌 (Refresh token)", "Username": "用户名", "Required when login type is user (phone / email / account).": "登录方式为用户名 / 密码时必填（手机号 / 邮箱 / 账号）。", "Password": "密码", "Required when login type is user.": "登录方式为用户名 / 密码时必填。", "Required when login type is refresh_token. Saved automatically after every login/refresh.": "登录方式为 refresh_token 时必填。每次登录或更新后自动保存。", "Safe password": "保险箱密码", "Super safe box (超级保险箱) password; leave empty if unused.": "超级保险箱密码；未使用则留空。", "Sign type": "签名方式", "algorithms": "算法 (algorithms)", "captcha_sign": "固定签名 (captcha_sign)", "Algorithms": "签名算法盐值", "Comma separated salts used to compute captcha_sign (sign type algorithms).": "用于计算 captcha_sign 的盐值，用逗号分隔（签名方式为 algorithms）。", "Captcha sign": "固定签名 (Captcha sign)", "Fixed captcha_sign (sign type captcha_sign).": "固定的 captcha_sign（签名方式为 captcha_sign）。", "Timestamp": "时间戳", "Timestamp that belongs to the fixed captcha_sign.": "与固定 captcha_sign 对应的时间戳。", "Captcha token": "验证码令牌 (Captcha token)", "Optional initial captcha token (e.g. after passing a verification page).": "可选，初始验证码令牌（例如通过验证页面后获得）。", "Credit key": "信任密钥 (Credit key)", "Credit key (信任密钥) returned when a login needs verification: open the review URL from the error, verify, then paste the creditkey here and save.": "登录需要验证时返回的信任密钥：打开错误信息中的验证网址，完成验证后将 creditkey 粘贴到这里并保存。", "Device id": "设备 ID", "Generated and saved automatically when empty.": "留空则自动生成并保存。", "Client id": "客户端 ID", "Client secret": "客户端密钥", "Client version": "客户端版本", "Package name": "包名", "User agent": "User-Agent", "Leave empty to build one from the device id.": "留空则根据设备 ID 生成。", "Download user agent": "下载 User-Agent", "Use video url": "使用视频链接", "Prefer the transcoded video link over the download link.": "优先使用转码视频链接，而不是下载链接。", "Remove way": "删除方式", "trash": "移到回收站", "delete": "彻底删除" }, "en": { "迅雷浏览器": "Thunder Browser", "Super safe box (超级保险箱) password; leave empty if unused.": "Super safe box password; leave empty if unused.", "Credit key (信任密钥) returned when a login needs verification: open the review URL from the error, verify, then paste the creditkey here and save.": "Credit key returned when a login needs verification: open the review URL from the error, verify, then paste the creditkey here and save." } };
var entry_default = src_default;
export {
  entry_default as default
};
