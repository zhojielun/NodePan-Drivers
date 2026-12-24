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
var md5Hex = async (d) => toHex(await digest("MD5", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}
var hmacHex = async (algo, key, data) => toHex(await hmac(algo, key, data));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/189pc/src/crypto.ts
var enc2 = new TextEncoder();
function bytesToBigInt(b) {
  let n = 0n;
  for (const x of b) n = n << 8n | BigInt(x);
  return n;
}
function modPow(base, exp, mod) {
  let r = 1n;
  base %= mod;
  while (exp > 0n) {
    if (exp & 1n) r = r * base % mod;
    base = base * base % mod;
    exp >>= 1n;
  }
  return r;
}
async function rsaEncryptHex(spkiBase64, text) {
  const der = fromBase64(spkiBase64.replace(/-----[^-]+-----|\s+/g, ""));
  const key = await crypto.subtle.importKey("spki", der, { name: "RSA-OAEP", hash: "SHA-256" }, true, ["encrypt"]);
  const jwk = await crypto.subtle.exportKey("jwk", key);
  const nBytes = fromBase64(jwk.n);
  const n = bytesToBigInt(nBytes);
  const e = bytesToBigInt(fromBase64(jwk.e));
  let k = nBytes.length;
  if (nBytes[0] === 0) k--;
  const m = enc2.encode(text);
  if (m.length > k - 11) throw new Error("RSA message too long");
  const em = new Uint8Array(k);
  em[1] = 2;
  const ps = em.subarray(2, k - m.length - 1);
  crypto.getRandomValues(ps);
  for (let i = 0; i < ps.length; i++) {
    while (ps[i] === 0) ps[i] = crypto.getRandomValues(new Uint8Array(1))[0];
  }
  em.set(m, k - m.length);
  const c = modPow(bytesToBigInt(em), e, n);
  return c.toString(16).padStart(k * 2, "0").toUpperCase();
}
async function aesEcbEncryptHex(data, key) {
  const raw = enc2.encode(data);
  const pad = 16 - raw.length % 16;
  const buf = new Uint8Array(raw.length + pad);
  buf.set(raw);
  buf.fill(pad, raw.length);
  const k = await crypto.subtle.importKey("raw", enc2.encode(key), { name: "AES-CBC" }, false, ["encrypt"]);
  const iv = new Uint8Array(16);
  const blocks = await Promise.all(
    Array.from(
      { length: buf.length / 16 },
      (_, i) => crypto.subtle.encrypt({ name: "AES-CBC", iv }, k, buf.slice(i * 16, i * 16 + 16))
    )
  );
  const out = new Uint8Array(buf.length);
  blocks.forEach((b, i) => out.set(new Uint8Array(b, 0, 16), i * 16));
  return toHex(out).toUpperCase();
}
var S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
var K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
var Md5 = class {
  h;
  len;
  buf = new Uint8Array(64);
  bufLen = 0;
  w = new Int32Array(16);
  constructor(state) {
    this.h = Int32Array.from(state?.h ?? [1732584193, 4023233417 | 0, 2562383102 | 0, 271733878]);
    this.len = state?.len ?? 0;
    if (state?.tail) {
      const t = fromBase64(state.tail);
      this.buf.set(t);
      this.bufLen = t.length;
    }
  }
  state() {
    return { h: Array.from(this.h), len: this.len, tail: this.bufLen ? toBase64(this.buf.subarray(0, this.bufLen)) : "" };
  }
  block(b, o) {
    const w = this.w;
    for (let i = 0; i < 16; i++) w[i] = b[o + i * 4] | b[o + i * 4 + 1] << 8 | b[o + i * 4 + 2] << 16 | b[o + i * 4 + 3] << 24;
    let [a, bb, c, d] = this.h;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) f = bb & c | ~bb & d, g = i;
      else if (i < 32) f = d & bb | ~d & c, g = 5 * i + 1 & 15;
      else if (i < 48) f = bb ^ c ^ d, g = 3 * i + 5 & 15;
      else f = c ^ (bb | ~d), g = 7 * i & 15;
      const t = d;
      d = c;
      c = bb;
      const x = a + f + K[i] + w[g] | 0;
      const s = S[(i >> 4) * 4 + (i & 3)];
      bb = bb + (x << s | x >>> 32 - s) | 0;
      a = t;
    }
    this.h[0] += a;
    this.h[1] += bb;
    this.h[2] += c;
    this.h[3] += d;
  }
  update(data) {
    this.len += data.length;
    let off = 0;
    if (this.bufLen) {
      const take = Math.min(64 - this.bufLen, data.length);
      this.buf.set(data.subarray(0, take), this.bufLen);
      this.bufLen += take;
      off = take;
      if (this.bufLen < 64) return this;
      this.block(this.buf, 0);
      this.bufLen = 0;
    }
    for (; off + 64 <= data.length; off += 64) this.block(data, off);
    if (off < data.length) {
      this.buf.set(data.subarray(off));
      this.bufLen = data.length - off;
    }
    return this;
  }
  hex() {
    const bits = this.len * 8;
    const padLen = this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen;
    const pad = new Uint8Array(padLen + 8);
    pad[0] = 128;
    const dv = new DataView(pad.buffer);
    dv.setUint32(padLen, bits >>> 0, true);
    dv.setUint32(padLen + 4, Math.floor(bits / 2 ** 32) >>> 0, true);
    const len = this.len;
    this.update(pad);
    this.len = len;
    const out = new Uint8Array(16);
    const ov = new DataView(out.buffer);
    for (let i = 0; i < 4; i++) ov.setInt32(i * 4, this.h[i], true);
    return toHex(out);
  }
};

// plugins/189pc/src/index.ts
var ACCOUNT_TYPE = "02";
var APP_ID = "9317140619";
var CLIENT_TYPE = "10020";
var VERSION = "7.2.4.0";
var WEB_URL = "https://cloud.189.cn";
var AUTH_URL = "https://open.e.189.cn";
var API_URL = "https://api.cloud.189.cn";
var UPLOAD_URL = "https://upload.cloud.189.cn";
var RETURN_URL = "https://m.cloud.189.cn/zhuanti/2020/loginErrorPc/index.html";
var PC = "TELEPC";
var CHANNEL_ID = "web_cloud.189.cn";
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var JSON_ACCEPT = "application/json;charset=UTF-8";
var EMPTY_MD5 = "D41D8CD98F00B204E9800998ECF8427E";
var rand = (n) => Math.floor(Math.random() * n);
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var clientSuffix = () => ({
  clientType: PC,
  version: VERSION,
  channelId: CHANNEL_ID,
  rand: `${rand(1e5)}_${rand(1e10)}`
});
var queryEscape = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+");
var parseJson = (text) => JSON.parse(text.replace(/("\w+"\s*:\s*)(-?\d{16,})(?=\s*[,}\]])/g, '$1"$2"'));
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseTime(s) {
  if (!s) return void 0;
  const t = s.replace(/[  ]/g, " ").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?: ([+-]\d{2}))?/.exec(t);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - (m[7] ? +m[7] : 8) * 36e5;
  m = /^(\w{3}) (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)(?: ([+-]\d{2}))?/.exec(t);
  if (m) {
    const mon = MONTHS.indexOf(m[1]);
    if (mon < 0) return void 0;
    const h = +m[4] % 12 + (m[7] === "PM" ? 12 : 0);
    return Date.UTC(+m[3], mon, +m[2], h, +m[5], +m[6]) - (m[8] ? +m[8] : 8) * 36e5;
  }
  return void 0;
}
function partSize(size) {
  const DEFAULT = 10 * 1024 * 1024;
  if (size > DEFAULT * 2 * 999) return Math.max(Math.ceil(size / 1999 / DEFAULT), 5) * DEFAULT;
  if (size > DEFAULT * 999) return DEFAULT * 2;
  return DEFAULT;
}
var sortedParams = (p) => Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join("&");
function respError(d) {
  if (!d || typeof d !== "object") return null;
  const rc = d.res_code;
  if (typeof rc === "number" && rc !== 0) return { code: String(rc), msg: d.res_message ?? "" };
  if (typeof rc === "string" && rc !== "") return { code: rc, msg: d.res_message ?? "" };
  if (rc !== void 0 && rc !== null) return null;
  if (d.code && d.code !== "SUCCESS") return { code: String(d.code), msg: d.msg || d.message || "" };
  if (d.errorCode) return { code: String(d.errorCode), msg: d.errorMsg ?? "" };
  if (d.error) return { code: String(d.error), msg: d.message ?? "" };
  return null;
}
function xmlError(text) {
  const m = /<error>[\s\S]*?<code>([^<]*)<\/code>[\s\S]*?(?:<message>([^<]*)<\/message>)?/.exec(text);
  return m && m[1] && m[1] !== "SUCCESS" ? { code: m[1], msg: m[2] ?? "" } : null;
}
function toDriverError(e, status = 200) {
  const text = `${e.code}${e.msg ? `: ${e.msg}` : ""}`;
  if (/AlreadyExist/i.test(e.code)) return new DriverError("ALREADY_EXISTS", text);
  if (/NotFound|NotExist/i.test(e.code)) return new DriverError("NOT_FOUND", text);
  if (/InvalidSessionKey|InvalidOpenToken|InvalidAccessToken|InvalidSignature/i.test(e.code)) return new DriverError("UNAUTHORIZED", text);
  if (/NoSpace|Capacity/i.test(e.code)) return new DriverError("FORBIDDEN", text);
  if (status >= 400) return errorFromStatus(status, text);
  return new DriverError("UPSTREAM", text);
}
function cookieHeader(jar, url) {
  const host = new URL(url).hostname;
  return jar.filter((c) => host === c.domain || host.endsWith("." + c.domain)).map((c) => `${c.name}=${c.value}`).join("; ");
}
function storeCookies(jar, url, res) {
  const host = new URL(url).hostname;
  for (const sc of res.headers.getSetCookie()) {
    const [pair, ...attrs] = sc.split(";");
    const i = pair.indexOf("=");
    if (i <= 0) continue;
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    let domain = host;
    for (const a of attrs) {
      const [k, v] = a.split("=");
      if (k.trim().toLowerCase() === "domain" && v) domain = v.trim().replace(/^\./, "");
    }
    const idx = jar.findIndex((c) => c.name === name && c.domain === domain);
    if (idx >= 0) jar.splice(idx, 1);
    if (value) jar.push({ name, value, domain });
  }
}
var src_default = defineDriver({
  manifest: {
    name: "189pc",
    displayName: "天翼云盘客户端",
    version: "1.0.0",
    sdk: 1,
    description: "China Telecom 189 Cloud (天翼云盘) via the PC client API, personal or family space.",
    openlist: ["189CloudPC"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "username", label: "Username", type: "string", help: "Not needed when an access token or refresh token is provided" },
      { key: "password", label: "Password", type: "password", help: "Not needed when an access token or refresh token is provided" },
      { key: "validateCode", label: "Validate code", type: "string", help: "Image captcha; fill it in and save again when login asks for it" },
      { key: "smsCode", label: "SMS code", type: "string", help: "SMS code for the second device verification, fill it in and save again when login asks for it" },
      { key: "accessToken", label: "Access token", type: "password" },
      { key: "refreshToken", label: "Refresh token", type: "password", help: "To switch accounts, please clear this field" },
      { key: "deviceId", label: "Device ID", type: "password", help: "DEVICEID cookie issued after the second device verification, keep it to avoid verifying again" },
      { key: "clientSn", label: "Client SN", type: "string", help: "Device serial number captured from the official client, leave it empty if you do not have one" },
      { key: "jgOpenId", label: "JG open id", type: "string", help: "Optional push id reported by the official client" },
      { key: "userFinger", label: "User finger", type: "string", help: "Device fingerprint sent with login requests, generated and kept automatically when empty" },
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "-11", help: "-11 is the personal root; leave empty for the family root" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "filename",
        options: ["filename", "filesize", "lastOpTime"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "type",
        label: "Type",
        type: "select",
        default: "personal",
        options: [
          { label: "personal", value: "personal" },
          { label: "family", value: "family" }
        ]
      },
      { key: "familyId", label: "Family ID", type: "string", help: "Detected automatically when empty" },
      { key: "familyTransfer", label: "Family transfer", type: "boolean", default: false, help: "Upload personal files through the family cloud, then save them to the personal cloud" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const isFamily = c.type === "family";
    let familyId = c.familyId || "";
    let transferFolderId = "";
    let inflight = null;
    const fp = () => c.accessToken || c.refreshToken || c.username || "";
    const deviceParams = () => {
      const p = { returnType: "JSON" };
      if (c.clientSn) p.clientSn = c.clientSn;
      if (c.jgOpenId) p.jgOpenId = c.jgOpenId;
      return p;
    };
    async function userFinger() {
      if (!c.userFinger) await ctx.saveConfig({ userFinger: String(rand(9e9) + 1e9) });
      return c.userFinger;
    }
    async function loginHeaders(p) {
      return { REQID: p.reqId, lt: p.lt, "user-finger": await userFinger(), Referer: p.referer || AUTH_URL };
    }
    async function authFetch(jar, url, init = {}) {
      let u = url;
      for (let i = 0; i < 10; i++) {
        const headers = { "user-agent": UA, accept: JSON_ACCEPT, referer: WEB_URL, ...init.headers };
        const ck = cookieHeader(jar, u);
        if (ck) headers.cookie = ck;
        let body;
        if (init.form && i === 0) {
          headers["content-type"] = "application/x-www-form-urlencoded";
          body = new URLSearchParams(init.form).toString();
        }
        const res = await ctx.fetch(u, { method: i === 0 ? init.method ?? "GET" : "GET", headers, body, redirect: "manual" });
        storeCookies(jar, u, res);
        const loc = res.headers.get("location");
        if (res.status >= 300 && res.status < 400 && loc) {
          await res.body?.cancel();
          u = new URL(loc, u).toString();
          continue;
        }
        const text = await res.text();
        if (!res.ok) throw errorFromStatus(res.status, `login request failed: ${text.slice(0, 200)}`);
        return { url: u, text };
      }
      throw new DriverError("UPSTREAM", "too many redirects during login");
    }
    const authJson = async (jar, url, init) => {
      const { text } = await authFetch(jar, url, init);
      try {
        return parseJson(text);
      } catch {
        throw new DriverError("UPSTREAM", `unexpected login response: ${text.slice(0, 200)}`);
      }
    };
    async function saveDeviceId(jar) {
      const d = jar.find((x) => x.name === "DEVICEID")?.value;
      if (d && d !== c.deviceId) await ctx.saveConfig({ deviceId: d });
    }
    function matchParam(body, re, name) {
      const m = re.exec(body);
      if (!m) throw new DriverError("UPSTREAM", `failed to get ${name} from the login page`);
      return m[1];
    }
    async function initLoginParam() {
      if (!c.username || !c.password)
        throw new DriverError("INVALID_CONFIG", "please fill in the username and password, or provide an access token / refresh token");
      const jar = c.deviceId ? [{ name: "DEVICEID", value: c.deviceId, domain: "e.189.cn" }] : [];
      const q = new URLSearchParams({ appId: APP_ID, clientType: CLIENT_TYPE, returnURL: RETURN_URL, timeStamp: String(Date.now()) });
      const page = await authFetch(jar, `${WEB_URL}/api/portal/unifyLoginForPC.action?${q}`);
      const p = { lt: "", reqId: "", referer: "", paramId: "", captchaToken: "", rsaUsername: "", rsaPassword: "", pubKey: "", pre: "", mobile: "", cookies: jar };
      const fu = new URL(page.url);
      if (fu.searchParams.get("lt") && fu.searchParams.get("reqId")) {
        p.lt = fu.searchParams.get("lt");
        p.reqId = fu.searchParams.get("reqId");
        p.referer = page.url;
        const conf = await authJson(jar, `${AUTH_URL}/api/logbox/oauth2/appConf.do`, {
          method: "POST",
          headers: await loginHeaders(p),
          form: { version: "2.0", appKey: APP_ID }
        });
        const r = conf?.result;
        const ok = r === void 0 || r === null || r === 0 || r === "0" || r === "";
        if (!ok || !conf?.data?.paramId) throw new DriverError("UPSTREAM", `failed to get the login paramId: ${conf?.msg ?? ""}`);
        p.paramId = conf.data.paramId;
      } else {
        const body = page.text;
        p.lt = matchParam(body, /lt = "(.+?)"/, "lt");
        p.reqId = matchParam(body, /reqId = "(.+?)"/, "reqId");
        p.paramId = matchParam(body, /paramId = "(.+?)"/, "paramId");
        p.captchaToken = /'captchaToken' value='(.+?)'/.exec(body)?.[1] ?? "";
        const encryptUrl = /encryptUrl = "(.+?)"/.exec(body)?.[1] ?? "";
        p.referer = `${AUTH_URL}/api/logbox/separate/web/index.html?appId=${queryEscape(APP_ID)}&lt=${queryEscape(p.lt)}&reqId=${queryEscape(p.reqId)}` + (encryptUrl ? `&encryptUrl=${queryEscape(encryptUrl)}` : "");
      }
      const ec = await authJson(jar, `${AUTH_URL}/api/logbox/config/encryptConf.do`, { method: "POST", form: { appId: APP_ID } });
      p.pubKey = ec?.data?.pubKey ?? "";
      p.pre = ec?.data?.pre ?? "";
      if (!p.pubKey) throw new DriverError("UPSTREAM", "failed to get the login public key");
      p.rsaUsername = p.pre + await rsaEncryptHex(p.pubKey, c.username);
      p.rsaPassword = p.pre + await rsaEncryptHex(p.pubKey, c.password);
      const need = await authFetch(jar, `${AUTH_URL}/api/logbox/oauth2/needcaptcha.do`, {
        method: "POST",
        headers: await loginHeaders(p),
        form: { appKey: APP_ID, accountType: ACCOUNT_TYPE, userName: p.rsaUsername }
      });
      if (need.text === "0") return p;
      const iq = new URLSearchParams({ token: p.captchaToken, REQID: p.reqId, rnd: String(Date.now()) });
      const img = await ctx.fetch(`${AUTH_URL}/api/logbox/oauth2/picCaptcha.do?${iq}`, {
        headers: { "user-agent": UA, referer: WEB_URL, cookie: cookieHeader(jar, AUTH_URL) }
      });
      const bytes2 = new Uint8Array(await img.arrayBuffer());
      if (bytes2.length > 20) {
        await ctx.state.set("login_param", p, 600);
        throw new DriverError(
          "UNAUTHORIZED",
          `need img validate code: open data:image/png;base64,${toBase64(bytes2)} and fill it into "Validate code", then save again`
        );
      }
      return p;
    }
    async function sessionFromResp(d) {
      return {
        sessionKey: d.sessionKey,
        sessionSecret: d.sessionSecret,
        familySessionKey: d.familySessionKey,
        familySessionSecret: d.familySessionSecret,
        loginName: d.loginName ?? "",
        fp: fp()
      };
    }
    async function getSessionByRedirectURL(redirectURL) {
      const q = new URLSearchParams({ ...clientSuffix(), ...deviceParams(), redirectURL });
      const res = await ctx.fetch(`${API_URL}/getSessionForPC.action?${q}`, {
        method: "POST",
        headers: { "user-agent": UA, accept: JSON_ACCEPT, referer: WEB_URL, "X-Request-ID": crypto.randomUUID() }
      });
      const text = await res.text();
      let d;
      try {
        d = parseJson(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200));
      }
      const e = respError(d);
      if (e) throw new DriverError("UNAUTHORIZED", `get session failed: ${e.code} ${e.msg}`);
      if (!d.sessionKey) throw new DriverError("UNAUTHORIZED", "get session failed");
      await ctx.saveConfig({ accessToken: d.accessToken, refreshToken: d.refreshToken || c.refreshToken });
      return sessionFromResp(d);
    }
    async function submitSecondAuth(p, smsCode) {
      const jar = p.cookies;
      const r = await authJson(jar, `${AUTH_URL}/api/logbox/oauth2/submitForSecondAuth.do`, {
        method: "POST",
        headers: await loginHeaders(p),
        form: {
          mobile: p.mobile,
          appKey: APP_ID,
          userName: p.rsaUsername,
          epd: p.pre + await rsaEncryptHex(p.pubKey, smsCode),
          accountType: ACCOUNT_TYPE,
          returnUrl: RETURN_URL,
          isOauth2: "false",
          cb_SaveName: "1",
          state: "",
          paramId: p.paramId
        }
      });
      await saveDeviceId(jar);
      if (r?.result !== 0) throw new DriverError("UNAUTHORIZED", `second device verification failed: ${r?.msg ?? ""}`);
      if (!r.toUrl) throw new DriverError("UNAUTHORIZED", `second device verification failed, no toUrl obtained, msg: ${r.msg ?? ""}`);
      return getSessionByRedirectURL(r.toUrl);
    }
    async function login() {
      const stored = await ctx.state.get("login_param");
      if (c.smsCode && stored?.mobile) {
        const code = c.smsCode;
        await ctx.saveConfig({ smsCode: "" });
        await ctx.state.delete("login_param");
        return submitSecondAuth(stored, code);
      }
      const p = stored && c.validateCode ? stored : await initLoginParam();
      const vcode = c.validateCode;
      if (vcode) await ctx.saveConfig({ validateCode: "" });
      await ctx.state.delete("login_param");
      const jar = p.cookies;
      const r = await authJson(jar, `${AUTH_URL}/api/logbox/oauth2/loginSubmit.do`, {
        method: "POST",
        headers: await loginHeaders(p),
        form: {
          version: "v2.0",
          apToken: "",
          appKey: APP_ID,
          pageKey: "normal",
          accountType: ACCOUNT_TYPE,
          userName: p.rsaUsername,
          password: p.rsaPassword,
          epd: p.rsaPassword,
          validateCode: vcode ?? "",
          captchaToken: p.captchaToken,
          returnUrl: RETURN_URL,
          dynamicCheck: "FALSE",
          clientType: CLIENT_TYPE,
          cb_SaveName: "1",
          isOauth2: "false",
          state: "",
          paramId: p.paramId
        }
      });
      await saveDeviceId(jar);
      if (r?.result === -133) {
        p.mobile = r.mobile || p.mobile;
        if (!p.mobile) throw new DriverError("UNAUTHORIZED", "second device verification is required, but no mobile was returned");
        const sms = await authJson(jar, `${AUTH_URL}/api/logbox/oauth2/sendSmsCodeForSecondAuth.do`, {
          method: "POST",
          headers: await loginHeaders(p),
          form: { mobile: p.mobile, appKey: APP_ID }
        });
        if (sms?.result !== 0) throw new DriverError("UNAUTHORIZED", `failed to send the verification SMS: ${sms?.msg ?? ""}`);
        await ctx.state.set("login_param", p, 600);
        throw new DriverError("UNAUTHORIZED", 'second device verification is required, an SMS code has been sent, please fill it into "SMS code" and save again');
      }
      if (!r?.toUrl) throw new DriverError("UNAUTHORIZED", `login failed, no toUrl obtained, msg: ${r?.msg ?? ""}`);
      return getSessionByRedirectURL(r.toUrl);
    }
    async function refreshToken(retry) {
      if (retry >= 3) {
        if (c.refreshToken) await ctx.saveConfig({ refreshToken: "" });
        throw new DriverError("UNAUTHORIZED", "refresh token failed after maximum retries");
      }
      const res = await ctx.fetch(`${AUTH_URL}/api/oauth2/refreshToken.do`, {
        method: "POST",
        headers: { "user-agent": UA, accept: JSON_ACCEPT, referer: WEB_URL, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ clientId: APP_ID, refreshToken: c.refreshToken, grantType: "refresh_token", format: "json" }).toString()
      });
      const d = await res.json().catch(() => ({}));
      if ((d.result ?? 0) !== 0 || !d.accessToken) {
        const msg = `refresh token failed, result: ${d.result ?? res.status}${d.msg ? `, msg: ${d.msg}` : ""}`;
        if (c.refreshToken) await ctx.saveConfig({ refreshToken: "" });
        if (!c.username || !c.password) throw new DriverError("UNAUTHORIZED", msg);
        return login();
      }
      await ctx.saveConfig({ accessToken: d.accessToken, refreshToken: d.refreshToken || c.refreshToken });
      return refreshSession(retry + 1);
    }
    async function refreshSession(retry) {
      const q = new URLSearchParams({ ...clientSuffix(), ...deviceParams(), appId: APP_ID, accessToken: c.accessToken });
      const res = await ctx.fetch(`${API_URL}/getSessionForPC.action?${q}`, {
        headers: { "user-agent": UA, accept: JSON_ACCEPT, referer: WEB_URL, "X-Request-ID": crypto.randomUUID() }
      });
      const text = await res.text();
      let d = {};
      try {
        d = parseJson(text);
      } catch {
      }
      const e = respError(d) ?? (res.ok ? null : xmlError(text) ?? { code: `HTTP ${res.status}`, msg: text.slice(0, 200) });
      if (e) {
        if (e.code === "UserInvalidOpenToken") {
          if (c.refreshToken) return refreshToken(retry);
          if (c.username && c.password) return login();
        }
        throw new DriverError("UNAUTHORIZED", `refresh session failed: ${e.code} ${e.msg}`);
      }
      if (!d.sessionKey) throw new DriverError("UNAUTHORIZED", "refresh session failed");
      return sessionFromResp(d);
    }
    async function establish() {
      let s;
      if (c.smsCode || c.validateCode) s = await login();
      else if (c.accessToken) s = await refreshSession(0);
      else if (c.refreshToken) s = await refreshToken(0);
      else s = await login();
      s.fp = fp();
      await ctx.state.set("session", s);
      return s;
    }
    async function session(force = false) {
      if (!force) {
        const s = await ctx.state.get("session");
        if (s && s.fp === fp()) return s;
      }
      inflight ??= establish().finally(() => inflight = null);
      return inflight;
    }
    async function api(url, o = {}) {
      const method = o.method ?? "GET";
      for (let attempt = 0; ; attempt++) {
        const s = await session(attempt > 0);
        const key = o.family ? s.familySessionKey : s.sessionKey;
        const secret = o.family ? s.familySessionSecret : s.sessionSecret;
        const paramsData = o.params ? await aesEcbEncryptHex(sortedParams(o.params), secret.slice(0, 16)) : "";
        const u = new URL(url);
        for (const [k, v] of Object.entries(clientSuffix())) u.searchParams.set(k, v);
        if (paramsData) u.searchParams.set("params", paramsData);
        for (const [k, v] of Object.entries(o.query ?? {})) u.searchParams.set(k, v);
        const date = (/* @__PURE__ */ new Date()).toUTCString();
        const sigData = `SessionKey=${key}&Operate=${method}&RequestURI=${u.pathname}&Date=${date}` + (paramsData ? `&params=${paramsData}` : "");
        const headers = {
          "user-agent": UA,
          accept: JSON_ACCEPT,
          referer: WEB_URL,
          Date: date,
          SessionKey: key,
          "X-Request-ID": crypto.randomUUID(),
          Signature: (await hmacHex("SHA-1", secret, sigData)).toUpperCase(),
          ...o.headers
        };
        let body;
        if (o.form) {
          headers["content-type"] = "application/x-www-form-urlencoded";
          body = new URLSearchParams(o.form).toString();
        }
        const res = await ctx.fetch(u.toString(), { method, headers, body });
        const text = await res.text();
        if (attempt === 0 && (text.includes("userSessionBO is null") || text.includes("InvalidSessionKey"))) continue;
        let d;
        try {
          d = text ? parseJson(text) : {};
        } catch {
          const xe = xmlError(text);
          if (xe) throw toDriverError(xe, res.status);
          if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
          throw new DriverError("UPSTREAM", `unexpected response: ${text.slice(0, 200)}`);
        }
        const e = respError(d);
        if (e) throw toDriverError(e, res.status);
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        return d;
      }
    }
    const norm = (n) => n.replace(/\\'/g, "'");
    const fileObj = (f, parentId) => ({
      id: String(f.id),
      name: norm(f.name),
      size: Number(f.size ?? 0),
      isDir: false,
      modified: parseTime(f.lastOpTime),
      created: parseTime(f.createDate),
      mime: mimeFromName(f.name),
      thumb: f.icon?.smallUrl || void 0,
      hash: f.md5 ? { md5: f.md5.toLowerCase() } : void 0,
      extra: { rawName: f.name, parentId }
    });
    const folderObj = (f) => ({
      id: String(f.id),
      name: norm(f.name),
      size: 0,
      isDir: true,
      modified: parseTime(f.lastOpTime),
      created: parseTime(f.createDate),
      extra: { rawName: f.name }
    });
    const id = (o) => {
      if (o.id === void 0) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const rawName = (o) => o.extra?.rawName ?? o.name;
    async function listPage(folderId, family, pageNum, pageSize, orderBy, orderDirection) {
      const desc = orderDirection === "desc" ? "true" : "false";
      const query = {
        folderId,
        fileType: "0",
        mediaAttr: "0",
        iconOption: "5",
        pageNum: String(pageNum),
        pageSize: String(pageSize)
      };
      if (family) {
        Object.assign(query, {
          familyId,
          orderBy: { filename: "1", filesize: "2", lastOpTime: "3" }[orderBy] ?? "1",
          descending: desc
        });
      } else {
        Object.assign(query, { recursive: "0", orderBy, descending: desc });
      }
      const r = await api(
        `${API_URL}${family ? "/family/file" : ""}/listFiles.action`,
        { query, family }
      );
      return r.fileListAO ?? { count: 0 };
    }
    async function findFileByName(name, folderId, family) {
      for (let page = 1; ; page++) {
        const r = await listPage(folderId, family, page, 10, "filename", "asc");
        if (!r.count || !r.fileList?.length && !r.folderList?.length) throw new DriverError("NOT_FOUND", `${name} not found`);
        const f = r.fileList?.find((x) => x.name === name);
        if (f) return fileObj(f, folderId);
      }
    }
    async function createBatchTask(type, famId, targetFolderId, other, tasks) {
      const form = { type, taskInfos: JSON.stringify(tasks) };
      if (targetFolderId) form.targetFolderId = targetFolderId;
      if (famId) form.familyId = famId;
      Object.assign(form, other);
      const r = await api(`${API_URL}/batch/createBatchTask.action`, { method: "POST", form, family: famId !== "" });
      return String(r.taskId);
    }
    const checkBatchTask = (type, taskId) => api(`${API_URL}/batch/checkBatchTask.action`, { method: "POST", form: { type, taskId } });
    async function waitBatchTask(type, taskId, interval) {
      for (let i = 0; i < 300; i++) {
        const s = await checkBatchTask(type, taskId);
        if (s.taskStatus === 2) throw new DriverError("ALREADY_EXISTS", "there is a conflict with the target object");
        if (s.taskStatus === 4) return;
        await sleep(interval);
      }
      throw new DriverError("UPSTREAM", `${type} task did not finish in time`);
    }
    const taskOf = (o) => ({ fileId: id(o), fileName: rawName(o), isFolder: o.isDir ? 1 : 0 });
    async function deleteForever(famId, o) {
      const t = taskOf(o);
      await waitBatchTask("DELETE", await createBatchTask("DELETE", famId, "", {}, [t]), 1e3);
      await waitBatchTask("CLEAR_RECYCLE", await createBatchTask("CLEAR_RECYCLE", famId, "", {}, [t]), 1e3);
    }
    async function getFamilyId() {
      const r = await api(`${API_URL}/family/manage/getFamilyList.action`, {
        family: true
      });
      const infos = r.familyInfoResp ?? [];
      if (!infos.length) throw new DriverError("INVALID_CONFIG", "cannot get automatically, please input family id");
      const s = await session();
      const hit = infos.find((i) => s.loginName.includes(i.remarkName));
      return String((hit ?? infos[0]).familyId);
    }
    async function transferFolder() {
      if (!transferFolderId) {
        const f = await api(`${API_URL}/family/file/createFolder.action`, {
          method: "POST",
          query: { folderName: "FamilyTransferFolder", familyId },
          family: true
        });
        transferFolderId = String(f.id);
      }
      return transferFolderId;
    }
    const useTransfer = () => !isFamily && c.familyTransfer;
    function transferTempName(name) {
      const dot = name.lastIndexOf(".");
      const ext = dot > 0 ? name.slice(dot) : ".transfer";
      return `0${crypto.randomUUID()}${ext}`;
    }
    async function finishTransfer(uploaded, dstDir, srcName) {
      const task = taskOf(uploaded);
      const taskId = await createBatchTask("COPY", familyId, id(dstDir), { groupId: "null", copyType: "2", shareId: "null" }, [task]);
      let done = false;
      for (let i = 0; i < 300 && !done; i++) {
        const s = await checkBatchTask("COPY", taskId);
        if (s.taskStatus === 2) {
          await api(`${API_URL}/batch/manageBatchTask.action`, {
            method: "POST",
            form: { targetFolderId: id(dstDir), type: "COPY", taskId, taskInfos: JSON.stringify([{ ...task, dealWay: 3 }]) }
          });
        } else if (s.taskStatus === 4) done = true;
        if (!done) await sleep(400);
      }
      ctx.waitUntil(deleteForever(familyId, uploaded).catch(() => {
      }));
      if (!done) throw new DriverError("UPSTREAM", "family transfer did not finish in time");
      const file = await findFileByName(uploaded.name, id(dstDir), false).catch((e) => {
        if (e instanceof DriverError && e.code === "NOT_FOUND") throw new DriverError("UPSTREAM", `no transfer file obtained ${uploaded.name}`);
        throw e;
      });
      try {
        return await renameObj(file, srcName);
      } catch (e) {
        await deleteForever("", file).catch(() => {
        });
        throw e;
      }
    }
    async function renameObj(obj, newName) {
      const query = {};
      if (isFamily) query.familyId = familyId;
      let path;
      if (obj.isDir) {
        path = "/renameFolder.action";
        query.folderId = id(obj);
        query.destFolderName = newName;
      } else {
        path = "/renameFile.action";
        query.fileId = id(obj);
        query.destFileName = newName;
      }
      const r = await api(`${API_URL}${isFamily ? "/family/file" : ""}${path}`, {
        method: isFamily ? "GET" : "POST",
        query,
        family: isFamily
      });
      return obj.isDir ? folderObj(r) : { ...fileObj(r, obj.extra?.parentId), thumb: obj.thumb };
    }
    const uploadBase = (family) => `${UPLOAD_URL}${family ? "/family" : "/person"}`;
    async function initMultiUpload(dirId, name, size, family, extra = {}) {
      const params = {
        parentFolderId: dirId,
        fileName: queryEscape(name),
        fileSize: String(size),
        sliceSize: String(partSize(size)),
        ...extra
      };
      if (family) params.familyId = familyId;
      const r = await api(`${uploadBase(family)}/initMultiUpload`, { params, family });
      return r.data;
    }
    async function uploadSlice(family, uploadFileId, partNumber, data, md5) {
      for (let attempt = 1; ; attempt++) {
        try {
          const r = await api(`${uploadBase(family)}/getMultiUploadUrls`, {
            params: { uploadFileId, partInfo: `${partNumber}-${toBase64(md5)}` },
            family
          });
          const info = r.uploadUrls?.[`partNumber_${partNumber}`];
          if (!info) throw new DriverError("UPSTREAM", "uploadUrls get error");
          const u = new URL(info.requestURL);
          for (const [k, v] of Object.entries(clientSuffix())) u.searchParams.append(k, v);
          const headers = {};
          for (const kv of (info.requestHeader ?? "").split("&")) {
            const i = kv.indexOf("=");
            if (i > 0) headers[kv.slice(0, i)] = kv.slice(i + 1);
          }
          const res = await ctx.fetch(u.toString(), { method: "PUT", headers, body: data });
          const text = await res.text();
          let e = xmlError(text);
          if (!e) {
            try {
              e = respError(JSON.parse(text));
            } catch {
            }
          }
          if (e) throw toDriverError(e, res.status);
          if (res.status !== 200) throw errorFromStatus(res.status, `put fail: ${text.slice(0, 200)}`);
          return;
        } catch (err) {
          if (attempt >= 3) throw err;
          await sleep(1e3 * attempt);
        }
      }
    }
    async function commit(family, params) {
      const r = await api(
        `${uploadBase(family)}/commitMultiUploadFile`,
        { params, family }
      );
      const f = r.file;
      return fileObj({ id: String(f.userFileId), name: f.fileName, size: f.fileSize, md5: f.fileMd5, lastOpTime: f.createDate, createDate: f.createDate });
    }
    const upper = (b) => toHex(b).toUpperCase();
    async function streamUpload(dirId, name, stream, size, family, overwrite) {
      const slice = partSize(size);
      const init = await initMultiUpload(dirId, name, size, family, { lazyCheck: "1" });
      const ds = new crypto.DigestStream("MD5");
      const w = ds.getWriter();
      const hexes = [];
      let n = 0;
      for await (const chunk of chunkStream(stream, slice)) {
        n++;
        const md5 = await digest("MD5", chunk);
        hexes.push(upper(md5));
        await w.write(chunk);
        await uploadSlice(family, init.uploadFileId, n, chunk, md5);
      }
      await w.close();
      const fileMd5 = upper(new Uint8Array(await ds.digest));
      const sliceMd5 = size > slice ? (await md5Hex(hexes.join("\n"))).toUpperCase() : fileMd5;
      return commit(family, {
        uploadFileId: init.uploadFileId,
        fileMd5,
        sliceMd5,
        lazyCheck: "1",
        isLog: "0",
        opertype: overwrite ? "3" : "1"
      });
    }
    async function emptyUpload(dirId, name, family, overwrite) {
      const init = await initMultiUpload(dirId, name, 0, family, { fileMd5: EMPTY_MD5, sliceMd5: EMPTY_MD5 });
      if (init.fileDataExists !== 1) {
        const empty = new Uint8Array(0);
        await uploadSlice(family, init.uploadFileId, 1, empty, await digest("MD5", empty));
      }
      return commit(family, { uploadFileId: init.uploadFileId, isLog: "0", opertype: overwrite ? "3" : "1" });
    }
    const parseUpload = (uploadId) => {
      try {
        return JSON.parse(uploadId);
      } catch {
        throw new DriverError("INVALID_CONFIG", "invalid upload id");
      }
    };
    const driver = {
      async init() {
        await session();
        if (!familyId && (isFamily || c.familyTransfer)) familyId = await getFamilyId();
      },
      async root() {
        let rid = c.rootFolderId ?? "";
        if (isFamily && rid === "-11") rid = "";
        if (!isFamily && rid === "") rid = "-11";
        return { id: rid, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        const pageSize = 1e3;
        const dirId = id(dir);
        for (let page = 1; ; page++) {
          const r = await listPage(dirId, isFamily, page, pageSize, c.orderBy || "filename", c.orderDirection || "asc");
          if (!r.count) break;
          const folders = r.folderList ?? [];
          const files = r.fileList ?? [];
          for (const f of folders) out.push(folderObj(f));
          for (const f of files) out.push(fileObj(f, dirId));
          if (folders.length + files.length < pageSize) break;
        }
        return out;
      },
      async link(file) {
        const query = { fileId: id(file) };
        if (isFamily) query.familyId = familyId;
        else Object.assign(query, { dt: "3", flag: "1" });
        const r = await api(`${API_URL}${isFamily ? "/family/file" : ""}/getFileDownloadUrl.action`, { query, family: isFamily });
        if (!r.fileDownloadUrl) throw new DriverError("UPSTREAM", "no download url returned");
        let url = r.fileDownloadUrl.replace(/&amp;/g, "&").replace("http://", "https://");
        const res = await ctx.fetch(url, { headers: { "user-agent": UA }, redirect: "manual" });
        await res.body?.cancel();
        if (res.status === 302) url = res.headers.get("location") || url;
        return { url };
      },
      async mkdir(parent, name) {
        const query = { folderName: name, relativePath: "" };
        if (isFamily) Object.assign(query, { familyId, parentId: id(parent) });
        else query.parentFolderId = id(parent);
        const f = await api(`${API_URL}${isFamily ? "/family/file" : ""}/createFolder.action`, { method: "POST", query, family: isFamily });
        return folderObj(f);
      },
      rename: renameObj,
      async move(obj, dst) {
        const taskId = await createBatchTask("MOVE", isFamily ? familyId : "", id(dst), { targetFileName: dst.name }, [taskOf(obj)]);
        await waitBatchTask("MOVE", taskId, 400);
      },
      async copy(obj, dst) {
        const taskId = await createBatchTask("COPY", isFamily ? familyId : "", id(dst), { targetFileName: dst.name }, [taskOf(obj)]);
        await waitBatchTask("COPY", taskId, 1e3);
      },
      async remove(obj) {
        const taskId = await createBatchTask("DELETE", isFamily ? familyId : "", "", {}, [taskOf(obj)]);
        await waitBatchTask("DELETE", taskId, 200);
      },
      async put(dir, file) {
        const transfer = useTransfer();
        const family = isFamily || transfer;
        const dirId = transfer ? await transferFolder() : id(dir);
        const name = transfer ? transferTempName(file.name) : file.name;
        const overwrite = !transfer;
        const { body, size } = await fileBody(file);
        const uploaded = size === 0 ? await (async () => {
          await new Response(body).arrayBuffer();
          return emptyUpload(dirId, name, family, overwrite);
        })() : await streamUpload(dirId, name, new Response(body).body, size, family, overwrite);
        return transfer ? finishTransfer(uploaded, dir, file.name) : uploaded;
      },
      // uploadId = JSON UploadSession; whole-file MD5 state is kept in ctx.state between parts.
      multipart: {
        async init(dir, name, size) {
          if (size === 0) throw new DriverError("NOT_SUPPORTED", "use a normal upload for empty files");
          const transfer = useTransfer();
          const family = isFamily || transfer;
          const tmp = transfer ? transferTempName(name) : void 0;
          const dirId = transfer ? await transferFolder() : id(dir);
          const slice = partSize(size);
          const r = await initMultiUpload(dirId, tmp ?? name, size, family, { lazyCheck: "1" });
          const s = { u: String(r.uploadFileId), size, slice, family, tmp };
          await ctx.state.set(`mp:${s.u}`, { next: 1, md5: new Md5().state(), hexes: [] }, 86400);
          return { uploadId: JSON.stringify(s), partSize: slice };
        },
        async part(_dir, _name, uploadId, partNumber, body) {
          const s = parseUpload(uploadId);
          const key = `mp:${s.u}`;
          const st = await ctx.state.get(key);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (partNumber === st.next - 1 && st.prev) {
            st.md5 = st.prev;
            st.hexes = st.hexes.slice(0, partNumber - 1);
            st.next = partNumber;
          }
          if (partNumber !== st.next) throw new DriverError("UPSTREAM", `parts must be uploaded in order (expected ${st.next}, got ${partNumber})`);
          const data = new Uint8Array(await new Response(body).arrayBuffer());
          const md5 = await digest("MD5", data);
          await uploadSlice(s.family, s.u, partNumber, data, md5);
          const prev = st.md5;
          const h = new Md5(st.md5).update(data);
          const hexes = [...st.hexes, upper(md5)];
          await ctx.state.set(key, { next: partNumber + 1, md5: h.state(), prev, hexes }, 86400);
          return { etag: upper(md5) };
        },
        async complete(dir, name, uploadId) {
          const s = parseUpload(uploadId);
          const key = `mp:${s.u}`;
          const st = await ctx.state.get(key);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          const fileMd5 = new Md5(st.md5).hex().toUpperCase();
          const sliceMd5 = s.size > s.slice ? (await md5Hex(st.hexes.join("\n"))).toUpperCase() : fileMd5;
          const uploaded = await commit(s.family, {
            uploadFileId: s.u,
            fileMd5,
            sliceMd5,
            lazyCheck: "1",
            isLog: "0",
            opertype: s.tmp ? "1" : "3"
          });
          await ctx.state.delete(key);
          return s.tmp ? finishTransfer(uploaded, dir, name) : uploaded;
        },
        async abort(_dir, _name, uploadId) {
          await ctx.state.delete(`mp:${parseUpload(uploadId).u}`);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "China Telecom 189 Cloud (天翼云盘) via the PC client API, personal or family space.": "通过电脑客户端 API 访问天翼云盘，支持个人云和家庭云。", "Username": "用户名", "Not needed when an access token or refresh token is provided": "已填写访问令牌或刷新令牌时无需填写", "Password": "密码", "Validate code": "验证码", "Image captcha; fill it in and save again when login asks for it": "图形验证码，登录提示需要时填写并重新保存", "SMS code": "短信验证码", "SMS code for the second device verification, fill it in and save again when login asks for it": "设备二次验证的短信验证码，登录提示需要时填写并重新保存", "Access token": "访问令牌 (Access token)", "Refresh token": "刷新令牌 (Refresh token)", "To switch accounts, please clear this field": "切换账号时请清空此项", "Device ID": "设备 ID", "DEVICEID cookie issued after the second device verification, keep it to avoid verifying again": "设备二次验证后下发的 DEVICEID Cookie，保留它可避免重复验证", "Client SN": "客户端序列号", "Device serial number captured from the official client, leave it empty if you do not have one": "从官方客户端抓取的设备序列号，没有可留空", "JG open id": "极光推送 ID (JG open id)", "Optional push id reported by the official client": "可选，官方客户端上报的推送 ID", "User finger": "设备指纹", "Device fingerprint sent with login requests, generated and kept automatically when empty": "登录请求附带的设备指纹，留空则自动生成并保存", "Root folder ID": "根文件夹 ID", "-11 is the personal root; leave empty for the family root": "-11 为个人云根目录；家庭云根目录请留空", "Order by": "排序依据", "filename": "文件名", "filesize": "文件大小", "lastOpTime": "最后操作时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Type": "类型", "personal": "个人云（旧版）", "family": "家庭云", "Family ID": "家庭云 ID", "Detected automatically when empty": "留空时自动检测", "Family transfer": "通过家庭云中转", "Upload personal files through the family cloud, then save them to the personal cloud": "先通过家庭云上传，再转存到个人云" }, "en": { "天翼云盘客户端": "China Telecom Cloud (189) PC", "China Telecom 189 Cloud (天翼云盘) via the PC client API, personal or family space.": "China Telecom 189 Cloud via the PC client API, personal or family space." } };
var entry_default = src_default;
export {
  entry_default as default
};
