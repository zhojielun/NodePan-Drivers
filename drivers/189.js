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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/189/src/crypto.ts
var bytesToBig = (b) => b.length ? BigInt("0x" + toHex(b)) : 0n;
function bigToBytes(n, len) {
  const hex = n.toString(16).padStart(len * 2, "0");
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function modPow(base, exp, mod) {
  let r = 1n;
  let b = base % mod;
  while (exp > 0n) {
    if (exp & 1n) r = r * b % mod;
    b = b * b % mod;
    exp >>= 1n;
  }
  return r;
}
async function rsaEncrypt(pubKey, data) {
  const der = fromBase64(pubKey.replace(/-----[^-]+-----/g, "").replace(/\s+/g, ""));
  const key = await crypto.subtle.importKey("spki", der, { name: "RSA-OAEP", hash: "SHA-1" }, true, ["encrypt"]);
  const jwk = await crypto.subtle.exportKey("jwk", key);
  const n = bytesToBig(fromBase64(jwk.n));
  const e = bytesToBig(fromBase64(jwk.e));
  const k = Math.ceil(n.toString(16).length / 2);
  if (data.length > k - 11) throw new Error("RSA message too long");
  const em = new Uint8Array(k);
  em[1] = 2;
  const ps = em.subarray(2, k - data.length - 1);
  crypto.getRandomValues(ps);
  for (let i = 0; i < ps.length; i++) while (ps[i] === 0) ps[i] = crypto.getRandomValues(new Uint8Array(1))[0];
  em.set(data, k - data.length);
  return bigToBytes(modPow(bytesToBig(em), e, n), k);
}
async function aesEcbEncrypt(data, keyBytes) {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(keyBytes), { name: "AES-CBC" }, false, ["encrypt"]);
  const pad = 16 - data.length % 16;
  const padded = new Uint8Array(data.length + pad);
  padded.set(data);
  padded.fill(pad, data.length);
  const out = new Uint8Array(padded.length);
  const iv = new Uint8Array(16);
  for (let i = 0; i < padded.length; i += 16) {
    const c = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, padded.subarray(i, i + 16));
    out.set(new Uint8Array(c, 0, 16), i);
  }
  return out;
}
var S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
var K = Array.from({ length: 64 }, (_, i) => Math.abs(Math.sin(i + 1)) * 2 ** 32 >>> 0);
var Md5 = class {
  h;
  buf = new Uint8Array(64);
  bufLen = 0;
  len;
  m = new Int32Array(16);
  constructor(state) {
    this.h = state ? [...state.h] : [1732584193, 4023233417 | 0, 2562383102 | 0, 271733878];
    this.len = state?.len ?? 0;
    if (state?.tail) {
      for (let i = 0; i < state.tail.length / 2; i++) this.buf[i] = parseInt(state.tail.substr(i * 2, 2), 16);
      this.bufLen = state.tail.length / 2;
    }
  }
  state() {
    return { h: [...this.h], tail: toHex(this.buf.subarray(0, this.bufLen)), len: this.len };
  }
  block(b, off) {
    const m = this.m;
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      m[i] = b[j] | b[j + 1] << 8 | b[j + 2] << 16 | b[j + 3] << 24;
    }
    let [a, bb, c, d] = this.h;
    for (let i = 0; i < 64; i++) {
      let f;
      let g;
      if (i < 16) {
        f = bb & c | ~bb & d;
        g = i;
      } else if (i < 32) {
        f = d & bb | ~d & c;
        g = 5 * i + 1 & 15;
      } else if (i < 48) {
        f = bb ^ c ^ d;
        g = 3 * i + 5 & 15;
      } else {
        f = c ^ (bb | ~d);
        g = 7 * i & 15;
      }
      f = f + a + K[i] + m[g] | 0;
      a = d;
      d = c;
      c = bb;
      const s = S[(i >> 4) * 4 + (i & 3)];
      bb = bb + (f << s | f >>> 32 - s) | 0;
    }
    this.h[0] = this.h[0] + a | 0;
    this.h[1] = this.h[1] + bb | 0;
    this.h[2] = this.h[2] + c | 0;
    this.h[3] = this.h[3] + d | 0;
  }
  update(data) {
    this.len += data.length;
    let i = 0;
    if (this.bufLen) {
      const take = Math.min(64 - this.bufLen, data.length);
      this.buf.set(data.subarray(0, take), this.bufLen);
      this.bufLen += take;
      i = take;
      if (this.bufLen < 64) return this;
      this.block(this.buf, 0);
      this.bufLen = 0;
    }
    for (; i + 64 <= data.length; i += 64) this.block(data, i);
    if (i < data.length) {
      this.buf.set(data.subarray(i), 0);
      this.bufLen = data.length - i;
    }
    return this;
  }
  hex() {
    const bits = this.len * 8;
    const padLen = this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen;
    const pad = new Uint8Array(padLen + 8);
    pad[0] = 128;
    const lo = bits >>> 0;
    const hi = Math.floor(bits / 2 ** 32) >>> 0;
    for (let i = 0; i < 4; i++) {
      pad[padLen + i] = lo >>> 8 * i & 255;
      pad[padLen + 4 + i] = hi >>> 8 * i & 255;
    }
    const len = this.len;
    this.update(pad);
    this.len = len;
    const out = new Uint8Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) out[i * 4 + j] = this.h[i] >>> 8 * j & 255;
    return toHex(out);
  }
};

// plugins/189/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var WEB = "https://cloud.189.cn";
var SLICE = 10 * 1024 * 1024;
function cnTime(s) {
  if (!s) return void 0;
  const t = Date.parse(s.replace(" ", "T") + "+08:00");
  return Number.isNaN(t) ? void 0 : t;
}
var parseJson = (text) => JSON.parse(text.replace(/([:\[,]\s*)(-?\d{16,})(?=\s*[,}\]])/g, '$1"$2"'));
var queryEscape = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+");
var randomTpl = (tpl) => tpl.replace(/[xy]/g, (ch) => {
  const t = Math.floor(16 * Math.random());
  return (ch === "x" ? t : 3 & t | 8).toString(16);
});
var src_default = defineDriver({
  manifest: {
    name: "189",
    displayName: "天翼云盘",
    version: "1.0.0",
    sdk: 1,
    description: "China Telecom 189 Cloud (cloud.189.cn web API). Try the 189pc driver if this one does not work.",
    openlist: ["189Cloud"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "username", label: "Username", type: "string", required: true },
      { key: "password", label: "Password", type: "password", required: true },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        help: "Fill in the cookie if need captcha: log in at cloud.189.cn in a browser and copy the Cookie header (COOKIE_LOGIN_USER…)."
      },
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "-11" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let jar = null;
    let loginInflight = null;
    async function loadJar() {
      if (jar) return jar;
      const saved = await ctx.state.get("cookies") ?? [];
      const m = /* @__PURE__ */ new Map();
      for (const ck of saved) m.set(`${ck.d}|${ck.n}`, ck);
      if (!m.size && c.cookie) {
        for (const part of c.cookie.split(";")) {
          const i = part.indexOf("=");
          if (i > 0) {
            const n = part.slice(0, i).trim();
            m.set(`189.cn|${n}`, { n, v: part.slice(i + 1).trim(), d: "189.cn" });
          }
        }
      }
      jar = m;
      return m;
    }
    async function absorbCookies(res, url) {
      const list = res.headers.getSetCookie();
      if (!list.length) return;
      const m = await loadJar();
      const host = new URL(url).hostname;
      for (const sc of list) {
        const [pair, ...attrs] = sc.split(";");
        const i = pair.indexOf("=");
        if (i <= 0) continue;
        const n = pair.slice(0, i).trim();
        const v = pair.slice(i + 1).trim();
        let d = host;
        let expired = !v;
        for (const a of attrs) {
          const [k, val = ""] = a.split("=");
          const key = k.trim().toLowerCase();
          if (key === "domain" && val.trim()) d = val.trim().replace(/^\./, "").toLowerCase();
          if (key === "max-age" && Number(val) <= 0) expired = true;
          if (key === "expires" && Date.parse(val) < Date.now()) expired = true;
        }
        if (expired) m.delete(`${d}|${n}`);
        else m.set(`${d}|${n}`, { n, v, d });
      }
      await ctx.state.set("cookies", [...m.values()]);
    }
    async function cookieHeader(url) {
      const host = new URL(url).hostname;
      const out = [];
      for (const ck of (await loadJar()).values()) if (host === ck.d || host.endsWith("." + ck.d)) out.push(`${ck.n}=${ck.v}`);
      return out.join("; ");
    }
    async function web(url, init = {}) {
      let u = url;
      let method = init.method ?? "GET";
      let body = init.body;
      for (let hop = 0; hop < 10; hop++) {
        const headers = { "user-agent": UA, referer: `${WEB}/`, ...init.headers };
        const ck = await cookieHeader(u);
        if (ck) headers.cookie = ck;
        const res = await ctx.fetch(u, { method, headers, body, redirect: "manual" });
        await absorbCookies(res, u);
        const loc = res.headers.get("location");
        if (init.follow === false || res.status < 300 || res.status >= 400 || !loc) return { res, url: u };
        await res.body?.cancel();
        u = new URL(loc, u).toString();
        if (res.status !== 307 && res.status !== 308) {
          method = "GET";
          body = void 0;
        }
      }
      throw new DriverError("UPSTREAM", "too many redirects");
    }
    async function doLogin() {
      const first = await web(`${WEB}/api/portal/loginUrl.action?redirectURL=https%3A%2F%2Fcloud.189.cn%2Fmain.action`);
      await first.res.body?.cancel();
      if (first.url === `${WEB}/web/main`) return;
      const ru = new URL(first.url);
      const lt = ru.searchParams.get("lt") ?? "";
      const reqId = ru.searchParams.get("reqId") ?? "";
      const appId = ru.searchParams.get("appId") ?? "";
      const headers = { lt, reqid: reqId, referer: first.url, origin: "https://open.e.189.cn", "content-type": "application/x-www-form-urlencoded" };
      const form = (o) => new URLSearchParams(o).toString();
      const appConfRes = await web("https://open.e.189.cn/api/logbox/oauth2/appConf.do", {
        method: "POST",
        headers,
        body: form({ version: "2.0", appKey: appId })
      });
      const appConf = await appConfRes.res.json().catch(() => ({}));
      if (appConf.result !== "0" || !appConf.data) throw new DriverError("UNAUTHORIZED", `189 login: ${appConf.msg ?? "appConf failed"}`);
      const encRes = await web("https://open.e.189.cn/api/logbox/config/encryptConf.do", {
        method: "POST",
        headers,
        body: form({ appId })
      });
      const enc2 = await encRes.res.json().catch(() => ({}));
      if (enc2.result !== 0 || !enc2.data) throw new DriverError("UNAUTHORIZED", "189 login: get EncryptConf error");
      const te = new TextEncoder();
      const rsaHex = async (s) => enc2.data.pre + toHex(await rsaEncrypt(enc2.data.pubKey, te.encode(s)));
      const d = appConf.data;
      const loginRes = await web("https://open.e.189.cn/api/logbox/oauth2/loginSubmit.do", {
        method: "POST",
        headers,
        body: form({
          version: "v2.0",
          apToken: "",
          appKey: appId,
          accountType: d.accountType,
          userName: await rsaHex(c.username),
          epd: await rsaHex(c.password),
          captchaType: "",
          validateCode: "",
          smsValidateCode: "",
          captchaToken: "",
          returnUrl: d.returnUrl,
          mailSuffix: d.mailSuffix,
          dynamicCheck: "FALSE",
          clientType: String(d.clientType),
          cb_SaveName: "3",
          isOauth2: String(d.isOauth2),
          state: "",
          paramId: d.paramId
        })
      });
      const lr = await loginRes.res.json().catch(() => ({}));
      if (lr.result !== 0) throw new DriverError("UNAUTHORIZED", `189 login failed: ${lr.msg ?? "unknown error"} (fill in the cookie if a captcha is required)`);
      if (lr.toUrl) await (await web(lr.toUrl)).res.body?.cancel();
    }
    const login = () => loginInflight ??= doLogin().finally(() => loginInflight = null);
    function checkBody(data, status, what) {
      if (data?.errorCode) {
        const msg = `${what}: ${data.errorCode} ${data.errorMsg ?? ""}`.trim();
        if (/NotFound|NotExist/i.test(data.errorCode)) throw new DriverError("NOT_FOUND", msg);
        if (/AlreadyExist|SameName/i.test(data.errorCode)) throw new DriverError("ALREADY_EXISTS", msg);
        throw errorFromStatus(status >= 400 ? status : 502, msg);
      }
      if (data?.res_code !== void 0 && Number(data.res_code) !== 0) throw new DriverError("UPSTREAM", `${what}: ${data.res_message ?? data.res_code}`);
    }
    async function request(url, method, params = {}) {
      for (let attempt = 0; ; attempt++) {
        const u = new URL(url);
        u.searchParams.set("noCache", Math.random().toFixed(17));
        let body;
        const headers = { accept: "application/json;charset=UTF-8" };
        if (method === "GET") for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
        else {
          body = new URLSearchParams(params).toString();
          headers["content-type"] = "application/x-www-form-urlencoded";
        }
        const { res } = await web(u.toString(), { method, headers, body });
        const text = await res.text();
        let data;
        try {
          data = text ? parseJson(text) : {};
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200));
        }
        if (attempt === 0 && (data?.errorCode === "InvalidSessionKey" || res.status === 401)) {
          await login();
          continue;
        }
        const what = u.pathname.split("/").pop();
        checkBody(data, res.status, what);
        if (!res.ok) throw errorFromStatus(res.status, `${what}: ${text.slice(0, 200)}`);
        return data;
      }
    }
    const id = (o) => {
      if (o.id === void 0) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function batchTask(type, obj, target) {
      await request(`${WEB}/api/open/batch/createBatchTask.action`, "POST", {
        type,
        targetFolderId: target,
        taskInfos: JSON.stringify([{ fileId: id(obj), fileName: obj.name, isFolder: obj.isDir ? 1 : 0 }])
      });
    }
    async function sessionKey() {
      const cached = await ctx.state.get("session_key");
      if (cached) return cached;
      const r = await request(`${WEB}/v2/getUserBriefInfo.action`, "GET");
      if (!r.sessionKey) throw new DriverError("UNAUTHORIZED", "no sessionKey");
      await ctx.state.set("session_key", r.sessionKey, 1800);
      return r.sessionKey;
    }
    async function rsaKey() {
      const cached = await ctx.state.get("rsa_key");
      if (cached && cached.expire > Date.now()) return cached;
      const r = await request(`${WEB}/api/security/generateRsaKey.action`, "GET");
      const ttl = Math.floor((Number(r.expire) - Date.now()) / 1e3);
      if (ttl > 0) await ctx.state.set("rsa_key", { pubKey: r.pubKey, pkId: r.pkId, expire: Number(r.expire) }, ttl);
      return r;
    }
    async function uploadRequest(uri, form) {
      for (let attempt = 0; ; attempt++) {
        const date = String(Date.now());
        const reqId = randomTpl("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx");
        let l = randomTpl("xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx");
        l = l.slice(0, 16 + Math.floor(16 * Math.random()));
        const qs = Object.entries(form).map(([k, v]) => `${k}=${v}`).join("&");
        const te = new TextEncoder();
        const h = toHex(await aesEcbEncrypt(te.encode(qs), te.encode(l.slice(0, 16))));
        const sk = await sessionKey();
        const sigKey = await crypto.subtle.importKey("raw", te.encode(l), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
        const signature = toHex(
          await crypto.subtle.sign("HMAC", sigKey, te.encode(`SessionKey=${sk}&Operate=GET&RequestURI=${uri}&Date=${date}&params=${h}`))
        );
        const { pubKey, pkId } = await rsaKey();
        const res = await ctx.fetch(`https://upload.cloud.189.cn${uri}?params=${h}`, {
          headers: {
            "user-agent": UA,
            referer: `${WEB}/`,
            accept: "application/json;charset=UTF-8",
            SessionKey: sk,
            Signature: signature,
            "X-Request-Date": date,
            "X-Request-ID": reqId,
            EncryptionText: toBase64(await rsaEncrypt(pubKey, te.encode(l))),
            PkId: pkId
          }
        });
        const text = await res.text();
        let data = {};
        try {
          data = parseJson(text);
        } catch {
        }
        if (data.code === "SUCCESS") return data;
        if (attempt === 0 && /InvalidSessionKey|InvalidSignature/i.test(String(data.code ?? "") + text)) {
          await ctx.state.delete("session_key");
          await ctx.state.delete("rsa_key");
          continue;
        }
        throw new DriverError("UPSTREAM", `${uri}: ${data.msg ?? data.code ?? `HTTP ${res.status}`}`);
      }
    }
    async function initUpload(dir, name, size) {
      const r = await uploadRequest("/person/initMultiUpload", {
        parentFolderId: id(dir),
        fileName: queryEscape(name),
        fileSize: String(size),
        sliceSize: String(SLICE),
        lazyCheck: "1"
      });
      return String(r.data.uploadFileId);
    }
    async function uploadSlice(uploadFileId, partNumber, data) {
      const md5 = new Uint8Array(await crypto.subtle.digest("MD5", data));
      const r = await uploadRequest("/person/getMultiUploadUrls", {
        partInfo: `${partNumber}-${toBase64(md5)}`,
        uploadFileId
      });
      const part = r.uploadUrls?.[`partNumber_${partNumber}`];
      if (!part) throw new DriverError("UPSTREAM", "no upload url returned");
      const headers = {};
      for (const kv of decodeURIComponent(part.requestHeader).split("&")) {
        const i = kv.indexOf("=");
        if (i > 0) headers[kv.slice(0, i)] = kv.slice(i + 1);
      }
      const res = await ctx.fetch(part.requestURL, { method: "PUT", headers, body: data });
      if (!res.ok) throw new DriverError("UPSTREAM", `slice ${partNumber} upload failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      await res.body?.cancel();
      return toHex(md5).toUpperCase();
    }
    async function commit(uploadFileId, size, fileMd5, slices) {
      const sliceMd5 = size > SLICE && slices.length > 0 ? await md5Hex(slices.join("\n")) : fileMd5;
      await uploadRequest("/person/commitMultiUploadFile", {
        uploadFileId,
        fileMd5,
        sliceMd5,
        lazyCheck: "1",
        opertype: "3"
      });
    }
    const driver = {
      async init() {
        await login();
      },
      async root() {
        return { id: c.rootFolderId || "-11", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        for (let pageNum = 1; ; pageNum++) {
          const r = await request(
            `${WEB}/api/open/file/listFiles.action`,
            "GET",
            {
              pageSize: "60",
              pageNum: String(pageNum),
              mediaType: "0",
              folderId: id(dir),
              iconOption: "5",
              orderBy: "lastOpTime",
              descending: "true"
            }
          );
          const ao = r.fileListAO;
          const folders = ao?.folderList ?? [];
          const files = ao?.fileList ?? [];
          if (!ao || ao.count === 0 || folders.length + files.length === 0) break;
          for (const f of folders) out.push({ id: String(f.id), name: f.name, size: 0, isDir: true, modified: cnTime(f.lastOpTime) });
          for (const f of files)
            out.push({
              id: String(f.id),
              name: f.name,
              size: Number(f.size ?? 0),
              isDir: false,
              modified: cnTime(f.lastOpTime),
              mime: mimeFromName(f.name),
              thumb: f.icon?.smallUrl || void 0
            });
        }
        return out;
      },
      async link(file) {
        const r = await request(`${WEB}/api/portal/getFileInfo.action`, "GET", { fileId: id(file) });
        if (!r.downloadUrl) throw new DriverError("UPSTREAM", "no download url");
        const first = r.downloadUrl.startsWith("//") ? "https:" + r.downloadUrl : r.downloadUrl;
        const { res } = await web(first, { follow: false });
        await res.body?.cancel();
        let url = first;
        if (res.status === 302) url = res.headers.get("location") ?? first;
        url = url.replace("http://", "https://");
        return { url, expiresAt: Date.now() + 10 * 6e4 };
      },
      async mkdir(parent, name) {
        await request(`${WEB}/api/open/file/createFolder.action`, "POST", { parentFolderId: id(parent), folderName: name });
      },
      async rename(obj, newName) {
        if (obj.isDir) await request(`${WEB}/api/open/file/renameFolder.action`, "POST", { folderId: id(obj), destFolderName: newName });
        else await request(`${WEB}/api/open/file/renameFile.action`, "POST", { fileId: id(obj), destFileName: newName });
      },
      async move(obj, dst) {
        await batchTask("MOVE", obj, id(dst));
      },
      async copy(obj, dst) {
        await batchTask("COPY", obj, id(dst));
      },
      async remove(obj) {
        await batchTask("DELETE", obj, "");
      },
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        const stream = new Response(body).body;
        const uploadFileId = await initUpload(dir, file.name, size);
        const ds = new crypto.DigestStream("MD5");
        const w = ds.getWriter();
        const slices = [];
        let n = 0;
        for await (const chunk of chunkStream(stream, SLICE)) {
          await w.write(chunk);
          slices.push(await uploadSlice(uploadFileId, ++n, chunk));
        }
        await w.close();
        const fileMd5 = toHex(new Uint8Array(await ds.digest));
        if (n === 0) slices.push(fileMd5.toUpperCase());
        await commit(uploadFileId, size, fileMd5, slices);
      },
      // uploadId = upstream uploadFileId; running MD5 state lives in ctx.state.
      multipart: {
        async init(dir, name, size) {
          const uploadFileId = await initUpload(dir, name, size);
          const st = { md5: new Md5().state(), slices: [], next: 1, size };
          await ctx.state.set(`mp:${uploadFileId}`, st, 86400);
          return { uploadId: uploadFileId, partSize: SLICE };
        },
        async part(_dir, _name, uploadId, partNumber, body) {
          const st = await ctx.state.get(`mp:${uploadId}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (partNumber > st.next) throw new DriverError("UPSTREAM", `parts must be uploaded in order (expected ${st.next})`);
          const data = new Uint8Array(await new Response(body).arrayBuffer());
          const md5 = await uploadSlice(uploadId, partNumber, data);
          if (partNumber === st.next) {
            st.md5 = new Md5(st.md5).update(data).state();
            st.slices.push(md5);
            st.next++;
            await ctx.state.set(`mp:${uploadId}`, st, 86400);
          }
          return { etag: md5 };
        },
        async complete(_dir, _name, uploadId) {
          const st = await ctx.state.get(`mp:${uploadId}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          const fileMd5 = new Md5(st.md5).hex();
          await commit(uploadId, st.size, fileMd5, st.slices.length ? st.slices : [fileMd5.toUpperCase()]);
          await ctx.state.delete(`mp:${uploadId}`);
        },
        async abort(_dir, _name, uploadId) {
          await ctx.state.delete(`mp:${uploadId}`);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "China Telecom 189 Cloud (cloud.189.cn web API). Try the 189pc driver if this one does not work.": "中国电信天翼云盘（cloud.189.cn 网页版 API）。如果无法使用，请改用“天翼云盘客户端”驱动。", "Username": "用户名", "Password": "密码", "Fill in the cookie if need captcha: log in at cloud.189.cn in a browser and copy the Cookie header (COOKIE_LOGIN_USER…).": "登录需要验证码时填写：在浏览器登录 cloud.189.cn，复制 Cookie 请求头（COOKIE_LOGIN_USER…）。", "Root folder ID": "根文件夹 ID" }, "en": { "天翼云盘": "China Telecom Cloud (189)" } };
var entry_default = src_default;
export {
  entry_default as default
};
