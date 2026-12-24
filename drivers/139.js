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
function fromHex(hex) {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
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
var sha1Hex = async (d) => toHex(await digest("SHA-1", d));
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/139/src/crypto.ts
var enc2 = new TextEncoder();
var dec = new TextDecoder();
var utf8 = (s) => enc2.encode(s);
var fromUtf8 = (b) => dec.decode(b);
var b64 = (s) => toBase64(utf8(s));
var ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
function randomString(n) {
  const r = crypto.getRandomValues(new Uint8Array(n));
  let s = "";
  for (const x of r) s += ALNUM[x % ALNUM.length];
  return s;
}
async function calSign(body, ts, rand) {
  const sorted = encodeURIComponent(body).split("").sort().join("");
  const res = await md5Hex(b64(sorted)) + await md5Hex(`${ts}:${rand}`);
  return (await md5Hex(res)).toUpperCase();
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
var aesKey = (raw, usages) => crypto.subtle.importKey("raw", raw, { name: "AES-CBC" }, false, usages);
async function aesCbcEncrypt(plain, key, iv) {
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, await aesKey(key, ["encrypt"]), plain));
}
async function aesCbcDecrypt(ct, key, iv) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, await aesKey(key, ["decrypt"]), ct));
}
async function aesEcbDecrypt(ct, keyRaw) {
  if (ct.length === 0 || ct.length % 16 !== 0) throw new Error("AES ECB decrypt: ciphertext is not a multiple of the block size");
  const key = await aesKey(keyRaw, ["encrypt", "decrypt"]);
  const zero = new Uint8Array(16);
  const last = ct.subarray(ct.length - 16);
  const pad = new Uint8Array(16).map((_, i) => 16 ^ last[i]);
  const forged = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: zero }, key, pad)).subarray(0, 16);
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: zero }, key, concat(ct, forged)));
  for (let i = p.length - 1; i >= 16; i--) p[i] ^= ct[i - 16];
  const n = p[p.length - 1];
  if (n === 0 || n > 16 || n > p.length) throw new Error("pkcs7: invalid padding");
  return p.subarray(0, p.length - n);
}
async function encryptPayload(json, key) {
  const iv = crypto.getRandomValues(new Uint8Array(16));
  return toBase64(concat(iv, await aesCbcEncrypt(utf8(json), key, iv)));
}
async function decryptPayload(text, key) {
  if (text.startsWith("{")) return text;
  const raw = fromBase64(text.trim());
  if (raw.length < 16) throw new Error(`decoded response is too short to be encrypted (${raw.length} bytes)`);
  return fromUtf8(await aesCbcDecrypt(raw.slice(16), key, raw.slice(0, 16)));
}
var bytesToBig = (b) => {
  let n = 0n;
  for (const x of b) n = n << 8n | BigInt(x);
  return n;
};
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
async function rsaEncryptPkcs1(spkiB64, data) {
  const key = await crypto.subtle.importKey("spki", fromBase64(spkiB64), { name: "RSA-OAEP", hash: "SHA-1" }, true, ["encrypt"]);
  const jwk = await crypto.subtle.exportKey("jwk", key);
  const nBytes = fromBase64(jwk.n);
  const n = bytesToBig(nBytes);
  const e = bytesToBig(fromBase64(jwk.e));
  const k = nBytes[0] === 0 ? nBytes.length - 1 : nBytes.length;
  if (data.length > k - 11) throw new Error("RSA: message too long");
  const ps = new Uint8Array(k - 3 - data.length);
  for (let i = 0; i < ps.length; i++) {
    let v = 0;
    while (v === 0) v = crypto.getRandomValues(new Uint8Array(1))[0];
    ps[i] = v;
  }
  const em = concat(new Uint8Array([0, 2]), ps, new Uint8Array([0]), data);
  let c = modPow(bytesToBig(em), e, n);
  const out = new Uint8Array(k);
  for (let i = k - 1; i >= 0; i--) {
    out[i] = Number(c & 0xffn);
    c >>= 8n;
  }
  return toBase64(out);
}
function quoteToAscii(s) {
  const esc = { 7: "\\a", 8: "\\b", 12: "\\f", 10: "\\n", 13: "\\r", 9: "\\t", 11: "\\v", 34: '\\"', 92: "\\\\" };
  let out = "";
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (esc[cp]) out += esc[cp];
    else if (cp >= 32 && cp < 127) out += ch;
    else if (cp < 32 || cp === 127) out += "\\x" + cp.toString(16).padStart(2, "0");
    else if (cp < 65536) out += "\\u" + cp.toString(16).padStart(4, "0");
    else out += "\\U" + cp.toString(16).padStart(8, "0");
  }
  return out;
}
function cnTime(t) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(t ?? "");
  if (!m) return void 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 8 * 36e5;
}
function cnNow() {
  return new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 19).replace("T", " ");
}
function pathClean(p) {
  if (!p) return ".";
  const rooted = p.startsWith("/");
  const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (out.length && out[out.length - 1] !== "..") out.pop();
      else if (!rooted) out.push("..");
    } else out.push(seg);
  }
  const r = (rooted ? "/" : "") + out.join("/");
  return r || (rooted ? "/" : ".");
}
function pathJoin(...els) {
  const nz = els.filter(Boolean);
  return nz.length ? pathClean(nz.join("/")) : "";
}
function pathBase(p) {
  if (!p) return ".";
  p = p.replace(/\/+$/, "");
  if (!p) return "/";
  return p.slice(p.lastIndexOf("/") + 1);
}

// plugins/139/src/login.ts
var KEY_HEX_1 = "73634235495062495331515373756c734e7253306c673d3d";
var KEY_HEX_2 = "7150714477323633586746674c337538";
var MAIL_PUBLIC_KEY = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAnsOHTFtwW5rq/8gGhPlM5Z3RPdeN/d+FYIHb5JmcfBOCozXuT8c+0anvxtkjzghixwNlnmBuhN8OYfS789YuH/qReQbHC7OdlisLildNWPHRNUYcPa0W3lXSG3+81CXK7FDXPvXo5ubw2GqVbIsccMarI1dyfXdi4ITiCXvmM9wYBdUs9yXtoorhlpyYUI2GV8HNsQjWK9P5QZHT3ox5Qy+mjRmvv6RUFJLPOMkOS/pGZ0DwC1ypFZBxstW0/ftVupdOmGWvW7J2/e3dq3A/UvIkC4YUY/diL1wighJx1G9MiRROISjNMvNyUDSTqPJy516+l3sgHEbc067QIJx2NQIDAQAB";
var MAIL_PASSWORD_URL = "https://mail.10086.cn/Login/Login.ashx";
var MAIL_SMS_URL = "https://mail.10086.cn/s";
function parseCookies(raw) {
  const out = [];
  for (const part of (raw || "").split(";")) {
    const p = part.trim();
    const i = p.indexOf("=");
    if (i <= 0) continue;
    out.push([p.slice(0, i).trim(), p.slice(i + 1).trim()]);
  }
  return out;
}
function mergeCookies(existing, res) {
  const jar = parseCookies(existing);
  for (const sc of res.headers.getSetCookie()) {
    const [pair] = sc.split(";");
    const i = pair.indexOf("=");
    if (i <= 0) continue;
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    const hit = jar.find((c) => c[0] === name);
    if (hit) hit[1] = value;
    else jar.push([name, value]);
  }
  return jar.map(([k, v]) => `${k}=${v}`).join(";");
}
var cookieValue = (raw, ...names) => parseCookies(raw).find((c) => names.includes(c[0]))?.[1] ?? "";
function hasCookiePair(raw) {
  return parseCookies(raw).some(([k, v]) => k !== "" && v !== "");
}
function parseMailResp(body) {
  try {
    const j = JSON.parse(body);
    const r = { code: j?.code ?? "", summary: j?.summary ?? "", loginSuccessUrl: j?.var?.loginSuccessUrl ?? "" };
    if (r.code || r.summary || r.loginSuccessUrl) return r;
  } catch {
  }
  const grab = (k) => new RegExp(`['"]?${k}['"]?\\s*:\\s*['"]([^'"]+)`).exec(body)?.[1] ?? "";
  return { code: grab("code"), summary: grab("summary"), loginSuccessUrl: grab("loginSuccessUrl") };
}
function smsScene(risk) {
  return { PML401010062: 2, MW0016: 4, S025: 1, S035: 1 }[risk];
}
var xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&#34;").replace(/'/g, "&#39;").replace(/\t/g, "&#x9;").replace(/\n/g, "&#xA;").replace(/\r/g, "&#xD;");
var xmlField = (name, value) => `<string name="${xmlEscape(name)}">${xmlEscape(value)}</string>`;
var mailXmlHeaders = (cookie) => ({
  Cookie: cookie,
  "Content-Type": "application/xml; charset=utf-8",
  "User-Agent": "okhttp/4.12.0"
});
var sidFromUrl = (u) => {
  try {
    return new URL(u, "https://mail.10086.cn/").searchParams.get("sid") ?? "";
  } catch {
    return "";
  }
};
async function encryptedRequest(f, url, body, headers, keyHex) {
  const key = fromHex(keyHex);
  const res = await f(url, { method: "POST", headers, body: await encryptPayload(JSON.stringify(body), key) });
  const text = await res.text();
  if (res.status !== 200) throw new DriverError("UPSTREAM", `encrypted request failed: HTTP ${res.status} ${text.slice(0, 200)}`);
  try {
    return await decryptPayload(text, key);
  } catch (e) {
    throw new DriverError("UPSTREAM", `encrypted response could not be decrypted: ${e.message}`);
  }
}
function mailLogin(ctx) {
  const c = ctx.config;
  const f = ctx.fetch;
  let cookies = (c.mailCookies || "").trim();
  const username = () => (c.username || "").trim();
  async function sendSms(risk) {
    const scene = smsScene(risk);
    if (scene === void 0) throw new DriverError("UNAUTHORIZED", `139 Mail risk control does not support SMS verification: ${risk}`);
    const loginName = await rsaEncryptPkcs1(MAIL_PUBLIC_KEY, new TextEncoder().encode(username()));
    const body = "<object>" + [
      ["loginName", loginName],
      ["fv", "4"],
      ["clientId", "1003"],
      ["eMode", "1"],
      ["loginFailureUrl", ""],
      ["loginSuccessUrl", ""],
      ["verifyCode", ""],
      ["version", "1.0"],
      ["scene", String(scene)]
    ].map(([k, v]) => xmlField(k, v)).join("") + "</object>";
    const res = await f(`${MAIL_SMS_URL}?func=${encodeURIComponent("login:sendSmsCodeByScene")}&cguid=${Date.now()}`, {
      method: "POST",
      headers: mailXmlHeaders(cookies),
      body
    });
    cookies = mergeCookies(cookies, res);
    const r = parseMailResp(await res.text());
    if (r.code === "S_OK") return;
    if (r.code === "PML401010021" || r.code === "PML401010022")
      throw new DriverError("UNAUTHORIZED", `139 Mail requires picture verification before SMS can be sent: ${r.code}`);
    if (r.code === "PML404010001") throw new DriverError("RATE_LIMITED", "139 Mail SMS verification code was requested too frequently");
    if (r.code === "PML401010002") throw new DriverError("UNAUTHORIZED", "139 Mail rejected the SMS verification parameters");
    throw new DriverError("UNAUTHORIZED", `send 139 Mail SMS verification code failed: code=${r.code} summary=${r.summary}`);
  }
  async function verifySms(risk) {
    const loginName = await rsaEncryptPkcs1(MAIL_PUBLIC_KEY, new TextEncoder().encode(username()));
    const fields = [
      ["clientId", "1003"],
      ["version", "4"],
      ["loginType", "0"],
      ["authType", "2"],
      ["loginName", loginName],
      ["eMode", "1"],
      ["loginPassword", await sha1Hex("fetion.com.cn:" + c.smsCode)],
      ["createAutoLoginSecretKey", "1"],
      ["verifyCode", ""],
      ["verifyAgentId", ""],
      ["reqFrom", "3"],
      ["needWCookie", "1"]
    ];
    if (risk === "MW0016") fields.push(["pwdType", "1"]);
    const res = await f(`${MAIL_SMS_URL}?func=${encodeURIComponent("/login/inlogin.action")}&cguid=${Date.now()}`, {
      method: "POST",
      headers: mailXmlHeaders(cookies),
      body: "<object>" + fields.map(([k, v]) => xmlField(k, v)).join("") + "</object>"
    });
    cookies = mergeCookies(cookies, res);
    const r = parseMailResp(await res.text());
    if (r.code !== "S_OK") throw new DriverError("UNAUTHORIZED", `verify 139 Mail SMS code failed: code=${r.code} summary=${r.summary}`);
    const sid = r.loginSuccessUrl && sidFromUrl(r.loginSuccessUrl) || cookieValue(cookies, "Os_SSo_Sid", "sid");
    if (!sid) throw new DriverError("UNAUTHORIZED", "139 Mail SMS verification succeeded but did not return sid");
    return sid;
  }
  async function step1() {
    const cguid = String(Date.now());
    const form = new URLSearchParams({
      UserName: username(),
      passOld: "",
      auto: "on",
      Password: await sha1Hex(`fetion.com.cn:${c.password}`),
      webIndexPagePwdLogin: "1",
      pwdType: "1",
      clientId: "1003",
      authType: "2"
    });
    const res = await f(MAIL_PASSWORD_URL, {
      method: "POST",
      redirect: "manual",
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
        "accept-language": "zh-CN,zh;q=0.9,zh-TW;q=0.8,en-US;q=0.7,en;q=0.6,en-GB;q=0.5",
        "cache-control": "max-age=0",
        "content-type": "application/x-www-form-urlencoded",
        dnt: "1",
        origin: "https://mail.10086.cn",
        priority: "u=0, i",
        referer: `https://mail.10086.cn/default.html?&s=1&v=0&u=${b64(username())}&m=1&ec=S001&resource=indexLogin&clientid=1003&auto=on&cguid=${cguid}&mtime=45`,
        "sec-ch-ua": '"Microsoft Edge";v="141", "Not?A_Brand";v="8", "Chromium";v="141"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
        "sec-fetch-dest": "document",
        "sec-fetch-mode": "navigate",
        "sec-fetch-site": "same-origin",
        "sec-fetch-user": "?1",
        "upgrade-insecure-requests": "1",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
        Cookie: cookies
      },
      body: form.toString()
    });
    await res.body?.cancel();
    const responseCookies = mergeCookies("", res);
    cookies = mergeCookies(cookies, res);
    let sid = "";
    const location = res.headers.get("location") ?? "";
    if (location) {
      let risk = "";
      try {
        risk = new URL(location, MAIL_PASSWORD_URL).searchParams.get("ec") ?? "";
      } catch {
      }
      if (risk) {
        if (smsScene(risk) === void 0) throw new DriverError("UNAUTHORIZED", `139 Mail risk control triggered: ${risk}`);
        if (!(c.smsCode || "").trim()) {
          await sendSms(risk);
          await ctx.saveConfig({ mailCookies: cookies });
          throw new DriverError("UNAUTHORIZED", "139 Mail SMS verification code sent; fill the SMS code field and save the storage again");
        }
        return { sid: await verifySms(risk), smsUsed: true };
      }
      sid = sidFromUrl(location);
    }
    sid ||= cookieValue(responseCookies, "Os_SSo_Sid", "sid");
    if (!sid) throw new DriverError("UNAUTHORIZED", "failed to extract sid from 139 Mail login response");
    return { sid, smsUsed: false };
  }
  async function step2(sid) {
    const rmkey = cookieValue(cookies, "RMKEY");
    if (!rmkey) throw new DriverError("UNAUTHORIZED", "RMKEY not found in mail cookies");
    const res = await f(
      `https://smsrebuild1.mail.10086.cn/setting/s?func=${encodeURIComponent("umc:getArtifact")}&sid=${sid}&cguid=${Date.now()}`,
      { method: "POST", headers: { Cookie: `RMKEY=${rmkey}`, "Content-Type": "text/xml; charset=utf-8", "User-Agent": "okhttp/4.12.0" } }
    );
    let artifact = "";
    try {
      artifact = JSON.parse(await res.text())?.var?.artifact ?? "";
    } catch {
    }
    if (!artifact) throw new DriverError("UNAUTHORIZED", "failed to extract artifact from 139 Mail exchange response");
    return String(artifact);
  }
  async function step3(dycpwd) {
    const layer1 = await encryptedRequest(
      f,
      "https://user-njs.yun.139.com/user/thirdlogin",
      {
        clientkey_decrypt: "l3TryM&Q+X7@dzwk)qP",
        clienttype: "886",
        cpid: "507",
        dycpwd,
        extInfo: { ifOpenAccount: "0" },
        loginMode: "0",
        msisdn: username(),
        pintype: "13",
        secinfo: (await sha1Hex(`fetion.com.cn:${dycpwd}`)).toUpperCase(),
        version: "20250901"
      },
      {
        "hcy-cool-flag": "1",
        "x-huawei-channelSrc": "10246600",
        "x-sdk-channelSrc": "",
        "x-MM-Source": "0",
        "x-UserAgent": "android|23116PN5BC|android15|1.2.6|||1440x3200|10246600",
        "x-DeviceInfo": "4|127.0.0.1|5|1.2.6|Xiaomi|23116PN5BC||02-00-00-00-00-00|android 15|1440x3200|android|||",
        "Content-Type": "text/plain;charset=UTF-8",
        "User-Agent": "okhttp/3.12.2"
      },
      KEY_HEX_1
    );
    let hexInner = "";
    try {
      hexInner = String(JSON.parse(layer1)?.data ?? "");
    } catch {
    }
    if (!hexInner) throw new DriverError("UNAUTHORIZED", "139 SSO login: missing data field in response");
    let final;
    try {
      final = JSON.parse(new TextDecoder().decode(await aesEcbDecrypt(fromHex(hexInner), fromHex(KEY_HEX_2))));
    } catch (e) {
      throw new DriverError("UNAUTHORIZED", `139 SSO login: layer-2 decrypt failed: ${e.message}`);
    }
    if (!final.authToken) throw new DriverError("UNAUTHORIZED", "139 SSO login: no authToken in response");
    if (!final.account || !final.userDomainId) throw new DriverError("UNAUTHORIZED", "139 SSO login: no account or userDomainId in response");
    return { authorization: b64(`pc:${final.account}:${final.authToken}`), userDomainId: String(final.userDomainId) };
  }
  async function save(r, extra = {}) {
    await ctx.saveConfig({ authorization: r.authorization, userDomainId: r.userDomainId, mailCookies: cookies, ...extra });
  }
  return {
    async loginWithPassword() {
      if (!username() || !c.password) throw new DriverError("UNAUTHORIZED", "username or password is empty");
      const { sid, smsUsed } = await step1();
      const r = await step3(await step2(sid));
      await save(r, smsUsed ? { smsCode: "" } : {});
    },
    /** Fast login using Os_SSo_Sid + RMKEY from the mail cookies. Returns false on any failure. */
    async tryFastLogin() {
      const sid = cookieValue(cookies, "Os_SSo_Sid");
      if (!sid || !cookieValue(cookies, "RMKEY")) return false;
      try {
        const r = await step3(await step2(sid));
        await save(r);
        return true;
      } catch (e) {
        ctx.log.warn("139: fast login with mail cookies failed:", e.message);
        return false;
      }
    }
  };
}

// plugins/139/src/index.ts
var MB = 1024 * 1024;
var GB = 1024 * MB;
var MAX_PART = 90 * MB;
var MAX_BUFFER = 64 * MB;
var SHARE_KEY_HEX = toHexStr("PVGDwmcvfs1uV3d1");
var DEFAULT_LINK_TTL = 14 * 6e4;
function toHexStr(s) {
  return Array.from(utf8(s), (x) => x.toString(16).padStart(2, "0")).join("");
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function linkExpiresAt(u) {
  try {
    const q = new URL(u).searchParams;
    const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(q.get("X-Amz-Date") ?? "");
    const secs = Number(q.get("X-Amz-Expires"));
    if (m && Number.isInteger(secs) && secs > 0) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) + secs * 1e3 - 6e4;
  } catch {
  }
  return Date.now() + DEFAULT_LINK_TTL;
}
var SHARES_PREFIX = "shares:";
var encodeShareRef = (r) => [r.LinkID, r.Password, r.NodeID].map(encodeURIComponent).join("|");
function decodeShareRefs(id) {
  if (id.startsWith(SHARES_PREFIX)) {
    try {
      const refs = JSON.parse(fromUtf8(fromBase64(id.slice(SHARES_PREFIX.length))));
      return Array.isArray(refs) && refs.length ? refs : null;
    } catch {
      return null;
    }
  }
  const parts = id.split("|");
  if (parts.length < 3) return null;
  try {
    const [LinkID, Password] = parts.slice(0, 2).map(decodeURIComponent);
    const NodeID = decodeURIComponent(parts.slice(2).join("|"));
    return LinkID ? [{ LinkID, Password, NodeID }] : null;
  } catch {
    return null;
  }
}
var encodeShareRefs = (refs) => refs.length === 1 ? encodeShareRef(refs[0]) : SHARES_PREFIX + toBase64(utf8(JSON.stringify(refs)), true);
var src_default = defineDriver({
  manifest: {
    name: "139",
    displayName: "中国移动云盘",
    version: "1.0.0",
    sdk: 1,
    description: "China Mobile 139 Cloud (personal, family, group and share links).",
    openlist: ["139Yun"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "authorization",
        label: "Authorization",
        type: "text",
        secret: true,
        help: "Authorization header value from yun.139.com (without the `Basic ` prefix); can be used alone. If empty, username + password is used; mail cookies are optional."
      },
      { key: "username", label: "Username", type: "string", help: "139 Mail account (phone number). Used with the password when Authorization is empty." },
      { key: "password", label: "Password", type: "password", help: "139 Mail password. Used with the username when Authorization is empty." },
      {
        key: "smsCode",
        label: "SMS code",
        type: "password",
        help: "Fill this only after the mount reports that a 139 Mail SMS verification code was sent, then save again."
      },
      {
        key: "mailCookies",
        label: "Mail cookies",
        type: "text",
        secret: true,
        help: "Optional cookies from mail.10086.cn. Created/updated automatically by password/SMS login; cookies containing Os_SSo_Sid and RMKEY can also be used alone for fast login."
      },
      { key: "rootFolderId", label: "Root folder ID", type: "string", help: "Leave empty for the default root of the selected type." },
      {
        key: "type",
        label: "Type",
        type: "select",
        default: "personal_new",
        options: ["personal_new", "family", "group", "personal", "share"].map((v) => ({ label: v, value: v }))
      },
      { key: "linkId", label: "Link ID", type: "text", help: "Share mode: multiple shares separated by commas or new lines. Use link_id#password for password-protected shares." },
      { key: "cloudId", label: "Cloud ID", type: "string", help: "Family / group cloud id." },
      { key: "userDomainId", label: "User domain ID", type: "string", help: "ud_id in Cookie (needed for family/group copy; filled automatically by password login)." },
      { key: "customUploadPartSize", label: "Upload part size", type: "number", default: 0, help: "Bytes, 0 for auto" },
      { key: "reportRealSize", label: "Report real size", type: "boolean", default: true, help: "Report the real file size during (legacy) upload" },
      { key: "useLargeThumbnail", label: "Use large thumbnail", type: "boolean", default: false, help: "Use large thumbnails for images" },
      {
        key: "useOldStreamUpload",
        label: "Use old stream upload",
        type: "boolean",
        default: false,
        help: "Family/group: use the legacy stream upload (no rapid upload, no buffering)."
      },
      {
        key: "clientType",
        label: "Client type",
        type: "select",
        default: "web",
        options: [
          { label: "web", value: "web" },
          { label: "pc", value: "pc" }
        ],
        help: "Client type reported to the personal cloud API. web (9) allows files up to 50 GB; pc (13) up to 500 GB."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const T = c.type || "personal_new";
    const isFamily = T === "family";
    const isGroup = T === "group";
    const isShare = T === "share";
    const hosts = { personal: "", group: "", family: "" };
    let providerRoot = "";
    let rootId = "";
    let lastAuthCheck = 0;
    const auth = () => (c.authorization || "").trim();
    const account = () => {
      try {
        return fromUtf8(fromBase64(auth())).split(":")[1] ?? "";
      } catch {
        return "";
      }
    };
    const accountInfo = () => ({ account: account(), accountType: 1 });
    const login = () => mailLogin(ctx);
    async function loginAfterFailure(cause) {
      try {
        await login().loginWithPassword();
      } catch (e) {
        throw new DriverError("UNAUTHORIZED", `${cause}; password login failed: ${DriverError.from(e).detail}`);
      }
    }
    async function refreshToken() {
      lastAuthCheck = Date.now();
      let decoded;
      try {
        decoded = fromUtf8(fromBase64(auth()));
      } catch {
        return loginAfterFailure("authorization decode failed");
      }
      const splits = decoded.split(":");
      if (splits.length < 3) return loginAfterFailure("authorization is invalid, splits < 3");
      const strs = splits[2].split("|");
      if (strs.length < 4) return loginAfterFailure("authorization is invalid, strs < 4");
      if (!/^-?\d+$/.test(strs[3])) return loginAfterFailure("authorization expiration is invalid");
      const left = Number(strs[3]) - Date.now();
      if (left > 15 * 24 * 36e5) return;
      if (left < 0) return loginAfterFailure("authorization has expired");
      const res = await ctx.fetch("https://aas.caiyun.feixin.10086.cn:443/tellin/authTokenRefresh.do", {
        method: "POST",
        headers: { "content-type": "text/plain; charset=utf-8" },
        body: `<root><token>${splits[2]}</token><account>${splits[1]}</account><clienttype>656</clienttype></root>`
      });
      const xml = await res.text();
      const tag = (t) => new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(xml)?.[1] ?? "";
      if (!res.ok || tag("return") !== "0") return loginAfterFailure(`token refresh failed, desc: ${tag("desc")}`);
      await ctx.saveConfig({ authorization: b64(`${splits[0]}:${splits[1]}:${tag("token")}`) });
    }
    async function ensureAuth() {
      if (auth() && Date.now() - lastAuthCheck > 12 * 36e5) await refreshToken();
    }
    async function validateAndInitCredentials() {
      const a = auth();
      if (a) {
        if (a.toLowerCase().startsWith("basic ")) throw new DriverError("INVALID_CONFIG", "authorization should not include the Basic prefix");
        return;
      }
      const cookies = (c.mailCookies || "").trim();
      if (cookies && !hasCookiePair(cookies)) throw new DriverError("INVALID_CONFIG", "mail cookies format is invalid");
      const hasUser = !!(c.username || "").trim();
      const hasPass = !!(c.password || "").trim();
      if (hasUser !== hasPass) throw new DriverError("INVALID_CONFIG", "username and password must be provided together");
      if (!hasUser && !cookies) throw new DriverError("INVALID_CONFIG", "authorization is empty and credentials are not provided");
      const l = login();
      if (cookies && await l.tryFastLogin()) return;
      if (!hasUser) throw new DriverError("UNAUTHORIZED", "fast login with cookies failed, and cannot fall back to password login (missing username/password)");
      await l.loginWithPassword();
    }
    const baseHeaders = async (body) => {
      const rand = randomString(16);
      const ts = cnNow();
      const sign = await calSign(body, ts, rand);
      return { rand, ts, sign };
    };
    function checkBase(res, text, url, okIfResultCode0 = false) {
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
      let j;
      try {
        j = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `invalid response from ${new URL(url).pathname}: ${text.slice(0, 200)}`);
      }
      if (!j?.success) {
        if (okIfResultCode0 && j?.result?.resultCode === "0") return j;
        throw new DriverError("UPSTREAM", `${new URL(url).pathname}: ${j?.message || j?.code || "request failed"}`);
      }
      return j;
    }
    async function request(url, data, okIfResultCode0 = false) {
      await ensureAuth();
      const body = JSON.stringify(data);
      const { rand, ts, sign } = await baseHeaders(body);
      const res = await ctx.fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Content-Type": "application/json",
          "CMS-DEVICE": "default",
          Authorization: "Basic " + auth(),
          "mcloud-channel": "1000101",
          "mcloud-client": "10701",
          "mcloud-sign": `${ts},${rand},${sign}`,
          "mcloud-version": "7.14.0",
          Origin: "https://yun.139.com",
          Referer: "https://yun.139.com/w/",
          "x-DeviceInfo": "||9|7.14.0|chrome|120.0.0.0|||windows 10||zh-CN|||",
          "x-huawei-channelSrc": "10000034",
          "x-inner-ntwk": "2",
          "x-m4c-caller": "PC",
          "x-m4c-src": "10002",
          "x-SvcType": isFamily ? "2" : "1",
          "Inner-Hcy-Router-Https": "1"
        },
        body
      });
      return checkBase(res, await res.text(), url, okIfResultCode0);
    }
    const post = (pathname, data) => request("https://yun.139.com" + pathname, data);
    const isboPost = (pathname, data) => request("https://group.yun.139.com/hcy/mutual/adapter" + pathname, data, true);
    async function newRequest(url, data) {
      await ensureAuth();
      const body = JSON.stringify(data);
      const { rand, ts, sign } = await baseHeaders(body);
      const res = await ctx.fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Content-Type": "application/json",
          Authorization: "Basic " + auth(),
          Caller: "web",
          "Cms-Device": "default",
          "Mcloud-Channel": "1000101",
          "Mcloud-Client": "10701",
          "Mcloud-Route": "001",
          "Mcloud-Sign": `${ts},${rand},${sign}`,
          "Mcloud-Version": "7.14.0",
          "x-DeviceInfo": "||9|7.14.0|chrome|120.0.0.0|||windows 10||zh-CN|||",
          "x-huawei-channelSrc": "10000034",
          "x-inner-ntwk": "2",
          "x-m4c-caller": "PC",
          "x-m4c-src": "10002",
          "x-SvcType": isFamily ? "2" : "1",
          "X-Yun-Api-Version": "v1",
          "X-Yun-App-Channel": "10000034",
          "X-Yun-Channel-Source": "10000034",
          "X-Yun-Client-Info": `||${c.clientType === "pc" ? "13" : "9"}|7.14.0|chrome|120.0.0.0|||windows 10||zh-CN|||dW5kZWZpbmVk||`,
          "X-Yun-Module-Type": "100",
          "X-Yun-Svc-Type": "1"
        },
        body
      });
      return checkBase(res, await res.text(), url);
    }
    const personalPost = (pathname, data) => newRequest(hosts.personal + pathname, data);
    const newPost = (pathname, data) => newRequest((isFamily || isGroup ? hosts.group : hosts.personal) + pathname, data);
    async function andAlbumRequest(pathname, body) {
      await ensureAuth();
      const text = await encryptedRequest(
        ctx.fetch,
        hosts.family + "/andAlbum/openApi" + pathname,
        body,
        {
          authorization: "Basic " + auth(),
          "x-svctype": "2",
          "hcy-cool-flag": "1",
          "api-version": "v2",
          "x-huawei-channelsrc": "10246600",
          "x-sdk-channelsrc": "",
          "x-mm-source": "0",
          "x-deviceinfo": "1|127.0.0.1|1|12.3.2|Xiaomi|23116PN5BC||02-00-00-00-00-00|android 15|1440x3200|android|zh||||032|0|",
          "content-type": "application/json; charset=utf-8",
          "user-agent": "okhttp/4.11.0"
        },
        KEY_HEX_1
      );
      let j;
      try {
        j = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `andAlbum ${pathname}: invalid response`);
      }
      const rc = j?.result?.resultCode;
      if (rc !== void 0 && rc !== "0") throw new DriverError("UPSTREAM", `andAlbum ${pathname} failed: ${j?.result?.resultDesc ?? rc}`);
      return j;
    }
    async function sharePost(pathname, data) {
      const a = auth();
      const headers = {
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
        Accept: "application/json, text/plain, */*",
        "Content-Type": "application/json;charset=UTF-8",
        "X-Deviceinfo": "||9|12.27.0|firefox|140.0|||linux unknown|1920X526|zh-CN|||",
        "hcy-cool-flag": "1",
        "CMS-DEVICE": "default",
        "x-m4c-caller": "PC",
        "X-Yun-Api-Version": "v1",
        Origin: "https://yun.139.com",
        Referer: "https://yun.139.com/"
      };
      if (a) headers.Authorization = a.toLowerCase().startsWith("basic ") ? a : "Basic " + a;
      const text = await encryptedRequest(ctx.fetch, "https://share-kd-njs.yun.139.com/yun-share" + pathname, data, headers, SHARE_KEY_HEX);
      let j;
      try {
        j = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `share ${pathname}: invalid response`);
      }
      if (j?.success === false) throw new DriverError("UPSTREAM", `share: ${j.message || j.code || "request failed"}`);
      return j;
    }
    const apiPath = (o) => o.extra?.apiPath ?? "";
    const id = (o) => {
      if (o.id === void 0) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const dirPath = (o) => {
      const p = apiPath(o);
      if (!p) return isFamily ? "root:/" + id(o) : id(o);
      return pathJoin(p, id(o));
    };
    const folder = (fid, name, modified, created, path) => ({
      id: fid,
      name,
      size: 0,
      isDir: true,
      modified,
      created,
      extra: path !== void 0 ? { apiPath: path } : void 0
    });
    const file = (fid, name, size, o) => ({
      id: fid,
      name,
      size,
      isDir: false,
      modified: o.modified,
      created: o.created,
      mime: mimeFromName(name),
      thumb: o.thumb || void 0,
      hash: o.md5 ? { md5: o.md5.toLowerCase() } : void 0,
      extra: o.path !== void 0 ? { apiPath: o.path } : void 0
    });
    const iso = (t) => {
      const v = t ? Date.parse(t) : NaN;
      return Number.isNaN(v) ? void 0 : v;
    };
    async function personalNewList(fileId) {
      const out = [];
      let cursor = "";
      do {
        const r = await personalPost("/file/list", {
          imageThumbnailStyleList: ["Small", "Large"],
          orderBy: "updated_at",
          orderDirection: "DESC",
          pageInfo: { pageCursor: cursor, pageSize: 100 },
          parentFileId: fileId
        });
        cursor = r.data?.nextPageCursor ?? "";
        for (const it of r.data?.items ?? []) {
          if (it.type === "folder") {
            out.push(folder(it.fileId, it.name, iso(it.updatedAt), iso(it.createdAt)));
            continue;
          }
          const thumbs = it.thumbnailUrls ?? [];
          let thumb = c.useLargeThumbnail ? thumbs.find((t) => t.style?.includes("Large"))?.url ?? "" : "";
          if (!thumb && thumbs.length) thumb = thumbs[thumbs.length - 1].url;
          out.push(file(it.fileId, it.name, Number(it.size ?? 0), { modified: iso(it.updatedAt), created: iso(it.createdAt), thumb }));
        }
      } while (cursor);
      return out;
    }
    async function personalList(catalogID) {
      const out = [];
      const limit = 100;
      for (let start = 0; ; start += limit) {
        const r = await post("/orchestration/personalCloud/catalog/v1.0/getDisk", {
          catalogID,
          sortDirection: 1,
          startNumber: start + 1,
          endNumber: start + limit,
          filterType: 0,
          catalogSortType: 0,
          contentSortType: 0,
          commonAccountInfo: accountInfo()
        });
        const g = r.data?.getDiskResult ?? {};
        for (const ca of g.catalogList ?? []) out.push(folder(ca.catalogID, ca.catalogName, cnTime(ca.updateTime), cnTime(ca.createTime)));
        for (const co of g.contentList ?? [])
          out.push(file(co.contentID, co.contentName, Number(co.contentSize ?? 0), { modified: cnTime(co.updateTime), thumb: co.thumbnailURL, md5: co.digest }));
        if (start + limit >= Number(g.nodeCount ?? 0)) break;
      }
      return out;
    }
    const newJson = (data) => ({
      ...data,
      catalogType: 3,
      cloudID: c.cloudId,
      cloudType: 1,
      commonAccountInfo: accountInfo()
    });
    async function familyList(catalogID) {
      const out = [];
      for (let pageNum = 1; ; pageNum++) {
        const r = await post(
          "/orchestration/familyCloud-rebuild/content/v1.2/queryContentList",
          newJson({
            // The family root is queried with an empty catalogID.
            catalogID: catalogID === providerRoot ? "" : catalogID,
            contentSortType: 0,
            pageInfo: { pageNum, pageSize: 100 },
            sortDirection: 1
          })
        );
        const d = r.data ?? {};
        const path = d.path ?? "";
        const cats = d.cloudCatalogList ?? [];
        const cons = d.cloudContentList ?? [];
        for (const ca of cats) out.push(folder(ca.catalogID, ca.catalogName, cnTime(ca.lastUpdateTime), cnTime(ca.createTime), path));
        for (const co of cons)
          out.push(
            file(co.contentID, co.contentName, Number(co.contentSize ?? 0), {
              modified: cnTime(co.lastUpdateTime),
              created: cnTime(co.createTime),
              thumb: co.thumbnailURL,
              path
            })
          );
        if (!Number(d.totalCount ?? 0) || !cats.length && !cons.length) break;
      }
      return out;
    }
    async function groupList(catalogID) {
      const out = [];
      for (let pageNum = 1; ; pageNum += 100) {
        const r = await post(
          "/orchestration/group-rebuild/content/v1.0/queryGroupContentList",
          newJson({
            groupID: c.cloudId,
            catalogID: pathBase(catalogID),
            contentSortType: 0,
            sortDirection: 1,
            startNumber: pageNum,
            endNumber: pageNum + 99,
            path: pathJoin(rootId, catalogID)
          })
        );
        const g = r.data?.getGroupContentResult ?? {};
        const parent = g.parentCatalogID ?? "";
        for (const ca of g.catalogList ?? []) out.push(folder(ca.catalogID, ca.catalogName, cnTime(ca.updateTime), cnTime(ca.createTime), ca.path ?? ""));
        for (const co of g.contentList ?? [])
          out.push(
            file(co.contentID, co.contentName, Number(co.contentSize ?? 0), {
              modified: cnTime(co.updateTime),
              created: cnTime(co.createTime),
              thumb: co.thumbnailURL,
              path: parent
            })
          );
        if (pageNum + 99 > Number(g.nodeCount ?? 0)) break;
      }
      return out;
    }
    function shareEntries() {
      return (c.linkId || "").split(/[\n\r,;]/).map((p) => p.trim()).filter(Boolean).map((p) => {
        const i = p.indexOf("#");
        return i >= 0 ? { LinkID: p.slice(0, i).trim(), Password: p.slice(i + 1).trim() } : { LinkID: p, Password: "" };
      }).filter((e) => e.LinkID);
    }
    const shareRootRefs = () => shareEntries().map((e) => ({ ...e, NodeID: "root" }));
    async function shareListRef(ref, pCaID) {
      const node = ref.NodeID || "root";
      const r = await sharePost("/richlifeApp/devapp/IOutLink/getOutLinkInfoV6", {
        getOutLinkInfoReq: { account: account(), linkID: ref.LinkID, passwd: ref.Password, pCaID: pCaID || node }
      });
      const out = [];
      for (const ca of r.data?.caLst ?? [])
        out.push(folder(encodeShareRef({ LinkID: ref.LinkID, Password: ref.Password, NodeID: ca.caId }), ca.caName, cnTime(ca.udTime)));
      for (const co of r.data?.coLst ?? [])
        out.push(file(encodeShareRef({ LinkID: ref.LinkID, Password: ref.Password, NodeID: co.coId }), co.coName, Number(co.coSize ?? 0), { modified: cnTime(co.udTime) }));
      return out;
    }
    async function shareMerged(refs) {
      const files = [];
      const idx = /* @__PURE__ */ new Map();
      let firstErr;
      for (const ref of refs) {
        let items;
        try {
          items = await shareListRef(ref, ref.NodeID);
        } catch (e) {
          firstErr ??= e;
          continue;
        }
        for (const it of items) {
          const i = idx.get(it.name);
          if (i === void 0) {
            idx.set(it.name, files.length);
            files.push(it);
            continue;
          }
          if (!files[i].isDir || !it.isDir) continue;
          const a = decodeShareRefs(id(files[i]));
          const b = decodeShareRefs(id(it));
          if (!a || !b) continue;
          files[i] = folder(encodeShareRefs([...a, ...b]), it.name, it.modified);
        }
      }
      if (!files.length && firstErr) throw firstErr;
      return files;
    }
    async function shareLink(ref, coID) {
      const info = await sharePost("/richlifeApp/devapp/IOutLink/getContentInfoFromOutLink", {
        getContentInfoFromOutLinkReq: { contentId: coID, linkID: ref.LinkID, passwd: ref.Password, account: account() }
      });
      const present = info.data?.contentInfo?.presentURL ?? "";
      if (!account()) {
        if (present) return present;
        throw new DriverError("UNAUTHORIZED", "139 share download requires account authentication");
      }
      const dl = await sharePost("/richlifeApp/devapp/IOutLink/dlFromOutLinkV3", {
        dlFromOutLinkReqV3: { account: account(), linkID: ref.LinkID, passwd: ref.Password, coIDLst: { item: [coID] } }
      });
      const u = dl.data?.extInfo?.cdnDownloadUrl || dl.data?.redrUrl || dl.data?.downloadURL;
      if (!u) throw new DriverError("UPSTREAM", "failed to get share link");
      return u;
    }
    async function listDir(dir) {
      switch (T) {
        case "personal_new":
          return personalNewList(id(dir));
        case "personal":
          return personalList(id(dir));
        case "family":
          return familyList(id(dir));
        case "group":
          return groupList(id(dir));
        case "share": {
          const did = id(dir);
          if (did === "root") return shareMerged(shareRootRefs());
          const refs = decodeShareRefs(did);
          if (refs) return shareMerged(refs);
          return shareListRef({ LinkID: c.linkId, Password: "", NodeID: did }, did);
        }
      }
    }
    function noShare(op) {
      if (isShare) throw new DriverError("NOT_SUPPORTED", `${op} is not supported for share links`);
    }
    async function rename(obj, newName) {
      noShare("rename");
      const oid = id(obj);
      switch (T) {
        case "personal_new":
          await personalPost("/file/update", { fileId: oid, name: newName, description: "" });
          return;
        case "personal":
          if (obj.isDir)
            await post("/orchestration/personalCloud/catalog/v1.0/updateCatalogInfo", { catalogID: oid, catalogName: newName, commonAccountInfo: accountInfo() });
          else await post("/orchestration/personalCloud/content/v1.0/updateContentInfo", { contentID: oid, contentName: newName, commonAccountInfo: accountInfo() });
          return;
        case "group":
          if (obj.isDir)
            await post("/orchestration/group-rebuild/catalog/v1.0/modifyGroupCatalog", {
              groupID: c.cloudId,
              modifyCatalogID: oid,
              modifyCatalogName: newName,
              path: apiPath(obj),
              commonAccountInfo: accountInfo()
            });
          else
            await post("/orchestration/group-rebuild/content/v1.0/modifyGroupContent", {
              groupID: c.cloudId,
              contentID: oid,
              contentName: newName,
              path: apiPath(obj),
              commonAccountInfo: accountInfo()
            });
          return;
        case "family":
          if (obj.isDir)
            await andAlbumRequest("/modifyCloudDocV2", {
              catalogType: 3,
              cloudID: c.cloudId,
              commonAccountInfo: { account: account(), accountType: "1" },
              docLibName: newName,
              docLibraryID: oid,
              path: dirPath(obj)
            });
          else
            await post("/orchestration/familyCloud-rebuild/photoContent/v1.0/modifyContentInfo", {
              contentID: oid,
              contentName: newName,
              commonAccountInfo: accountInfo(),
              path: apiPath(obj)
            });
          return;
      }
    }
    async function remove(obj) {
      noShare("remove");
      const oid = id(obj);
      switch (T) {
        case "personal_new":
          await personalPost("/recyclebin/batchTrash", { fileIds: [oid] });
          return;
        case "group":
          await post("/orchestration/group-rebuild/task/v1.0/createBatchOprTask", {
            taskType: 2,
            srcGroupID: c.cloudId,
            // Group deletes must use full paths.
            contentList: obj.isDir ? [] : [pathJoin(apiPath(obj), oid)],
            catalogList: obj.isDir ? [apiPath(obj)] : [],
            commonAccountInfo: accountInfo()
          });
          return;
        case "personal":
        case "family": {
          const catalogs = obj.isDir ? [oid] : [];
          const contents = obj.isDir ? [] : [oid];
          if (isFamily)
            await post("/orchestration/familyCloud-rebuild/batchOprTask/v1.0/createBatchOprTask", {
              catalogList: catalogs,
              contentList: contents,
              commonAccountInfo: accountInfo(),
              sourceCloudID: c.cloudId,
              sourceCatalogType: 1002,
              taskType: 2,
              path: apiPath(obj)
            });
          else
            await post("/orchestration/personalCloud/batchOprTask/v1.0/createBatchOprTask", {
              createBatchOprTaskReq: {
                taskType: 2,
                actionType: 201,
                taskInfo: { newCatalogID: "", contentInfoList: contents, catalogInfoList: catalogs },
                commonAccountInfo: accountInfo()
              }
            });
          return;
        }
      }
    }
    async function removeSameName(files, name) {
      const old = files.find((f) => f.name === name);
      if (!old) return;
      await rename(old, name + randomString(4));
      await remove(old);
    }
    function partSizeFor(size) {
      if (c.customUploadPartSize > 0) return c.customUploadPartSize;
      return size / GB > 30 ? 512 * MB : 100 * MB;
    }
    const usesNewUpload = () => T === "personal_new" || (isGroup || isFamily) && !c.useOldStreamUpload;
    async function putPart(url, body) {
      const res = await ctx.fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream", Origin: "https://yun.139.com", Referer: "https://yun.139.com/" },
        body
      });
      const raw = await res.text();
      if (res.status === 200) return "ok";
      if (res.status === 403) {
        const code = /<Code>([^<]*)<\/Code>/.exec(raw)?.[1];
        const msg = /<Message>([^<]*)<\/Message>/.exec(raw)?.[1];
        if (code === "RequestExpired" || code === "AccessDenied" && msg === "Request has expired") return "expired";
      }
      throw new DriverError("UPSTREAM", `part upload failed: HTTP ${res.status} ${raw.slice(0, 200)}`);
    }
    async function putNew(dir, f) {
      if (f.size > MAX_BUFFER) throw new DriverError("NOT_SUPPORTED", `this upload API needs the whole file in memory; files over ${MAX_BUFFER / MB} MiB are not supported`);
      const buf = new Uint8Array(await new Response(f.stream).arrayBuffer());
      const size = buf.byteLength;
      if (size > MAX_BUFFER) throw new DriverError("NOT_SUPPORTED", `files over ${MAX_BUFFER / MB} MiB are not supported by this upload API`);
      const hash = await sha256Hex(buf);
      const partSize = partSizeFor(size);
      const count = size > partSize ? Math.ceil(size / partSize) : 1;
      const parts = Array.from({ length: count }, (_, i) => ({
        partNumber: i + 1,
        partSize: Math.min(size - i * partSize, partSize),
        parallelHashCtx: { partOffset: i * partSize }
      }));
      const first = parts.slice(0, 100);
      const grouped = isGroup || isFamily;
      const prefix = grouped ? "/dynamic/file" : "/file";
      const data = {
        contentHash: hash,
        contentHashAlgorithm: "SHA256",
        contentType: "application/octet-stream",
        parallelUpload: false,
        partInfos: first,
        size,
        parentFileId: id(dir),
        name: f.name,
        type: "file",
        fileRenameMode: "auto_rename"
      };
      if (grouped) {
        if (!c.cloudId) throw new DriverError("INVALID_CONFIG", "cloud id is required for group/family upload");
        Object.assign(data, { groupId: c.cloudId, groupType: isGroup ? 2 : 1, catalogType: 3, seqNo: randomString(32) });
      }
      const resp = await newPost(`${prefix}/create`, data);
      const d = resp.data ?? {};
      if (d.exist) return;
      if (d.partInfos) {
        const fetchUrls = async (batch) => {
          const r = await newPost(`${prefix}/getUploadUrl`, {
            fileId: d.fileId,
            uploadId: d.uploadId,
            partInfos: batch,
            commonAccountInfo: accountInfo()
          });
          return r.data?.partInfos ?? [];
        };
        const match = (batch, urls) => {
          if (urls.length !== batch.length) throw new DriverError("UPSTREAM", `139 returned ${urls.length} upload URLs for ${batch.length} parts`);
          urls.sort((a, b) => a.partNumber - b.partNumber);
          batch.forEach((p, i) => {
            if (urls[i].partNumber !== p.partNumber || !urls[i].uploadUrl)
              throw new DriverError("UPSTREAM", `139 did not return a valid upload URL for part ${p.partNumber}`);
          });
          return urls;
        };
        const uploadBatch = async (batch, urls) => {
          urls = match(batch, urls);
          for (let i = 0; i < batch.length; i++) {
            const p = batch[i];
            const chunk = buf.subarray(p.parallelHashCtx.partOffset, p.parallelHashCtx.partOffset + p.partSize);
            let renewed = false;
            for (let attempt = 1; ; attempt++) {
              try {
                if (await putPart(urls[i].uploadUrl, chunk) === "ok") break;
                if (renewed) throw new DriverError("UPSTREAM", `upload URL for part ${p.partNumber} expired again`);
                const fresh = match(batch.slice(i), await fetchUrls(batch.slice(i)));
                urls.splice(i, fresh.length, ...fresh);
                renewed = true;
              } catch (e) {
                if (attempt >= 3) throw e;
                await sleep(1e3 * 2 ** (attempt - 1));
              }
            }
          }
        };
        await uploadBatch(first, d.partInfos);
        for (let i = first.length; i < parts.length; i += 100) {
          const batch = parts.slice(i, i + 100);
          await uploadBatch(batch, await fetchUrls(batch));
        }
        const done = { contentHash: hash, contentHashAlgorithm: "SHA256", fileId: d.fileId, uploadId: d.uploadId };
        if (grouped) done.groupId = c.cloudId;
        await newPost(`${prefix}/complete`, done);
      }
      if (d.fileName && d.fileName !== f.name) {
        await sleep(500);
        const files = await listDir(dir);
        await removeSameName(files, f.name);
        const created = files.find((x) => x.name === d.fileName);
        if (created) await rename(created, f.name);
      }
    }
    async function legacyInit(dir, name, size) {
      await removeSameName(await listDir(dir), name);
      const reportSize = c.reportRealSize !== false ? size : 0;
      let pathname = "/orchestration/personalCloud/uploadAndDownload/v1.0/pcUploadFileRequest";
      let data = {
        manualRename: 2,
        operation: 0,
        fileCount: 1,
        totalSize: reportSize,
        uploadContentList: [{ contentName: name, contentSize: reportSize }],
        parentCatalogID: id(dir),
        newCatalogName: "",
        commonAccountInfo: accountInfo()
      };
      if (isFamily || isGroup) {
        const uploadPath = isGroup && id(dir) === rootId ? "0" : dirPath(dir);
        data = newJson({
          fileCount: 1,
          manualRename: 2,
          operation: 0,
          path: uploadPath,
          seqNo: randomString(32),
          totalSize: reportSize,
          uploadContentList: [{ contentName: name, contentSize: reportSize }]
        });
        pathname = "/orchestration/familyCloud-rebuild/content/v1.0/getFileUploadURL";
      }
      const r = await post(pathname, data);
      const res = r.data?.result ?? {};
      if (res.resultCode !== "0")
        throw new DriverError("UPSTREAM", `get file upload url failed with result code: ${res.resultCode}, message: ${res.resultDesc ?? ""}`);
      const up = r.data?.uploadResult ?? {};
      if (!up.redirectionUrl) throw new DriverError("UPSTREAM", "no upload url returned");
      return { url: up.redirectionUrl, task: up.uploadTaskID, size, partSize: partSizeFor(size) };
    }
    async function legacyPart(u, name, start, body, len) {
      const res = await ctx.fetch(u.url, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;name=" + quoteToAscii(name),
          contentSize: String(u.size),
          range: `bytes=${start}-${start + len - 1}`,
          uploadtaskID: u.task,
          rangeType: "0"
        },
        body
      });
      const text = await res.text();
      if (res.status !== 200) throw new DriverError("UPSTREAM", `unexpected status code: ${res.status}, body: ${text.slice(0, 200)}`);
      const code = /<resultCode>\s*(-?\d+)\s*<\/resultCode>/.exec(text)?.[1];
      if (code === void 0) throw new DriverError("UPSTREAM", `error parsing upload response: ${text.slice(0, 200)}`);
      if (code !== "0") throw new DriverError("UPSTREAM", `upload failed with result code: ${code}, message: ${/<msg>([^<]*)<\/msg>/.exec(text)?.[1] ?? ""}`);
    }
    const encodeLegacy = (u) => toBase64(utf8(JSON.stringify(u)), true);
    const decodeLegacy = (s) => {
      try {
        return JSON.parse(fromUtf8(fromBase64(s)));
      } catch {
        throw new DriverError("INVALID_CONFIG", "invalid upload id");
      }
    };
    const driver = {
      async init() {
        if (!isShare) await validateAndInitCredentials();
        if (auth()) {
          await refreshToken();
          const body = { userInfo: { userType: 1, accountType: 1, accountName: account() }, modAddrType: 1 };
          const r = await request("https://user-njs.yun.139.com/user/route/qryRoutePolicy", body);
          for (const p of r.data?.routePolicyList ?? []) {
            if (p.modName === "personal") hosts.personal = p.httpsUrl;
            else if (p.modName === "group") hosts.group = p.httpsUrl;
            else if (p.modName === "family") hosts.family = p.httpsUrl;
          }
          if (!hosts.personal) throw new DriverError("UPSTREAM", "PersonalCloudHost is empty");
          if ((isGroup || isFamily) && (!hosts.group || !hosts.family)) throw new DriverError("UPSTREAM", "GroupCloudHost/FamilyCloudHost is empty");
        }
        switch (T) {
          case "personal_new":
            rootId = c.rootFolderId || "/";
            break;
          case "personal":
            rootId = c.rootFolderId || "root";
            break;
          case "group":
            rootId = c.rootFolderId || c.cloudId;
            await groupList(rootId);
            break;
          case "share":
            rootId = c.rootFolderId || "root";
            if (!shareEntries().length) throw new DriverError("INVALID_CONFIG", "link_id is empty");
            break;
          case "family": {
            const r = await post("/orchestration/familyCloud-rebuild/content/v1.2/queryContentList", {
              catalogID: "",
              catalogType: 3,
              cloudID: c.cloudId,
              cloudType: 1,
              commonAccountInfo: accountInfo(),
              contentSortType: 0,
              pageInfo: { pageNum: 1, pageSize: 1 },
              sortDirection: 1
            });
            const strip = (s) => s.trim().replace(/^root:\//, "").replace(/^root:/, "");
            const p = r.data?.path || r.data?.cloudCatalogList?.[0]?.path || "";
            providerRoot = p ? strip(p) : "";
            if (!providerRoot) throw new DriverError("UPSTREAM", "failed to get family root path");
            rootId = c.rootFolderId || providerRoot;
            if (!c.rootFolderId) await ctx.saveConfig({ rootFolderId: providerRoot });
            break;
          }
          default:
            throw new DriverError("INVALID_CONFIG", `unknown type ${T}`);
        }
      },
      async root() {
        return { id: rootId, name: "", size: 0, isDir: true, extra: { apiPath: "" } };
      },
      list: listDir,
      async link(f) {
        if (f.isDir) throw new DriverError("NOT_FOUND", "not a file");
        const fid = id(f);
        let url = "";
        switch (T) {
          case "personal_new": {
            const r = await personalPost("/file/getDownloadUrl", { fileId: fid });
            url = r.data?.cdnUrl && r.data?.cdnSwitch === true ? r.data.cdnUrl : r.data?.url ?? "";
            break;
          }
          case "personal": {
            const r = await post("/orchestration/personalCloud/uploadAndDownload/v1.0/downloadRequest", {
              appName: "",
              contentID: fid,
              commonAccountInfo: accountInfo()
            });
            url = r.data?.downloadURL ?? "";
            break;
          }
          case "family": {
            const r = await post("/orchestration/familyCloud-rebuild/content/v1.0/getFileDownLoadURL", newJson({ contentID: fid, path: apiPath(f) }));
            url = r.data?.downloadURL ?? "";
            break;
          }
          case "group": {
            const r = await post(
              "/orchestration/group-rebuild/groupManage/v1.0/getGroupFileDownLoadURL",
              newJson({ contentID: fid, groupID: c.cloudId, path: apiPath(f) })
            );
            url = r.data?.downloadURL ?? "";
            break;
          }
          case "share": {
            const refs = decodeShareRefs(fid);
            if (refs?.length) url = await shareLink(refs[0], refs[0].NodeID);
            else {
              const e = shareEntries()[0];
              url = await shareLink({ LinkID: e?.LinkID ?? c.linkId, Password: e?.Password ?? "", NodeID: "root" }, fid);
            }
            break;
          }
        }
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        return { url, expiresAt: linkExpiresAt(url) };
      },
      async mkdir(parent, name) {
        noShare("mkdir");
        switch (T) {
          case "personal_new":
            await personalPost("/file/create", { parentFileId: id(parent), name, description: "", type: "folder", fileRenameMode: "force_rename" });
            return;
          case "personal":
            await post("/orchestration/personalCloud/catalog/v1.0/createCatalogExt", {
              createCatalogExtReq: { parentCatalogID: id(parent), newCatalogName: name, commonAccountInfo: accountInfo() }
            });
            return;
          case "family":
            await post("/orchestration/familyCloud-rebuild/cloudCatalog/v1.0/createCloudDoc", {
              cloudID: c.cloudId,
              commonAccountInfo: accountInfo(),
              docLibName: name,
              path: dirPath(parent)
            });
            return;
          case "group":
            await post("/orchestration/group-rebuild/catalog/v1.0/createGroupCatalog", {
              catalogName: name,
              commonAccountInfo: accountInfo(),
              groupID: c.cloudId,
              parentFileId: id(parent),
              path: dirPath(parent)
            });
            return;
        }
      },
      rename,
      async move(obj, dst) {
        noShare("move");
        const oid = id(obj);
        switch (T) {
          case "personal_new":
            await personalPost("/file/batchMove", { fileIds: [oid], toParentFileId: id(dst) });
            return;
          case "group":
            await post("/orchestration/group-rebuild/task/v1.0/createBatchOprTask", {
              taskType: 3,
              srcType: 2,
              srcGroupID: c.cloudId,
              destType: 2,
              destGroupID: c.cloudId,
              destPath: apiPath(dst),
              contentList: obj.isDir ? [] : [oid],
              catalogList: obj.isDir ? [oid] : [],
              commonAccountInfo: accountInfo()
            });
            return;
          case "personal":
            await post("/orchestration/personalCloud/batchOprTask/v1.0/createBatchOprTask", {
              createBatchOprTaskReq: {
                taskType: 3,
                actionType: "304",
                taskInfo: { contentInfoList: obj.isDir ? [] : [oid], catalogInfoList: obj.isDir ? [oid] : [], newCatalogID: id(dst) },
                commonAccountInfo: accountInfo()
              }
            });
            return;
          case "family": {
            const r = await isboPost("/isbo/openApi/createBatchOprTask", {
              catalogList: obj.isDir ? [dirPath(obj)] : [],
              accountInfo: { accountName: account(), accountType: "1" },
              contentList: obj.isDir ? [] : [dirPath(obj)],
              destCatalogID: id(dst),
              destGroupID: c.cloudId,
              destPath: dirPath(dst),
              destType: 0,
              srcGroupID: c.cloudId,
              srcType: 0,
              taskType: 3
            });
            if (r?.result?.resultCode !== "0") throw new DriverError("UPSTREAM", `failed to move in family cloud: ${r?.result?.resultDesc ?? ""}`);
            return;
          }
        }
      },
      async copy(obj, dst) {
        noShare("copy");
        const oid = id(obj);
        switch (T) {
          case "personal_new":
            await personalPost("/file/batchCopy", { fileIds: [oid], toParentFileId: id(dst) });
            return;
          case "personal":
            await post("/orchestration/personalCloud/batchOprTask/v1.0/createBatchOprTask", {
              createBatchOprTaskReq: {
                taskType: 3,
                actionType: 309,
                taskInfo: { contentInfoList: obj.isDir ? [] : [oid], catalogInfoList: obj.isDir ? [oid] : [], newCatalogID: id(dst) },
                commonAccountInfo: accountInfo()
              }
            });
            return;
          case "group": {
            const src = pathJoin("root:/", apiPath(obj), oid);
            await andAlbumRequest("/copyContentCatalog", {
              commonAccountInfo: { accountType: "1", accountUserId: c.userDomainId },
              destCatalogID: pathJoin("root:/", apiPath(dst), id(dst)),
              destCloudID: c.cloudId,
              sourceCatalogIDs: obj.isDir ? [src] : [],
              sourceCloudID: c.cloudId,
              sourceContentIDs: obj.isDir ? [] : [src]
            });
            return;
          }
          case "family":
            await andAlbumRequest("/copyContentCatalog", {
              commonAccountInfo: { accountType: "1", accountUserId: c.userDomainId },
              destCatalogID: id(dst),
              destCloudID: c.cloudId,
              sourceCatalogIDs: obj.isDir ? [oid] : [],
              sourceCloudID: c.cloudId,
              sourceContentIDs: obj.isDir ? [] : [oid]
            });
            return;
        }
      },
      remove,
      async put(dir, f) {
        noShare("upload");
        if (usesNewUpload()) return putNew(dir, f);
        const { body, size } = await fileBody(f);
        const u = await legacyInit(dir, f.name, size);
        if (size <= u.partSize) {
          await legacyPart(u, f.name, 0, body, size);
          return;
        }
        let off = 0;
        for await (const chunk of chunkStream(new Response(body).body, u.partSize)) {
          await legacyPart(u, f.name, off, chunk, chunk.byteLength);
          off += chunk.byteLength;
        }
      },
      // Legacy range-upload API; uploadId = base64url(JSON LegacyUpload).
      multipart: {
        async init(dir, name, size) {
          noShare("upload");
          if (T === "personal_new") throw new DriverError("NOT_SUPPORTED", "personal_new uploads need the whole-file SHA-256 up front; files above the request limit cannot be uploaded");
          const u = await legacyInit(dir, name, size);
          u.partSize = Math.min(u.partSize, MAX_PART);
          return { uploadId: encodeLegacy(u), partSize: u.partSize };
        },
        async part(_dir, name, uploadId, partNumber, body, size) {
          const u = decodeLegacy(uploadId);
          const sized = await sizedBody(body, size);
          await legacyPart(u, name, (partNumber - 1) * u.partSize, sized.body, sized.size);
          return { etag: String(partNumber) };
        },
        async complete() {
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "China Mobile 139 Cloud (personal, family, group and share links).": "中国移动云盘（个人云、家庭云、共享群和分享链接）。", "Authorization": "Authorization 请求头", "Authorization header value from yun.139.com (without the `Basic ` prefix); can be used alone. If empty, username + password is used; mail cookies are optional.": "yun.139.com 的 Authorization 请求头的值（不含 `Basic ` 前缀），可单独使用。留空则使用用户名和密码登录，邮箱 Cookie 可选。", "Username": "用户名", "139 Mail account (phone number). Used with the password when Authorization is empty.": "139 邮箱账号（手机号）。Authorization 为空时与密码配合使用。", "Password": "密码", "139 Mail password. Used with the username when Authorization is empty.": "139 邮箱密码。Authorization 为空时与用户名配合使用。", "SMS code": "短信验证码", "Fill this only after the mount reports that a 139 Mail SMS verification code was sent, then save again.": "仅当挂载提示已发送 139 邮箱短信验证码后再填写，然后重新保存。", "Mail cookies": "邮箱 Cookie", "Optional cookies from mail.10086.cn. Created/updated automatically by password/SMS login; cookies containing Os_SSo_Sid and RMKEY can also be used alone for fast login.": "可选，mail.10086.cn 的 Cookie。使用密码或短信登录后会自动生成和更新；包含 Os_SSo_Sid 和 RMKEY 的 Cookie 也可单独用于快速登录。", "Root folder ID": "根文件夹 ID", "Leave empty for the default root of the selected type.": "留空则使用所选类型的默认根目录。", "Type": "类型", "personal_new": "个人云（新版）", "family": "家庭云", "group": "共享群", "personal": "个人云（旧版）", "share": "分享链接", "Link ID": "分享链接 ID", "Share mode: multiple shares separated by commas or new lines. Use link_id#password for password-protected shares.": "分享模式：多个分享用逗号或换行分隔。带密码的分享写作 link_id#密码。", "Cloud ID": "云空间 ID", "Family / group cloud id.": "家庭云或共享群的 ID。", "User domain ID": "用户域 ID", "ud_id in Cookie (needed for family/group copy; filled automatically by password login).": "Cookie 中的 ud_id（家庭云 / 共享群复制文件时需要，密码登录后自动填写）。", "Upload part size": "上传分片大小", "Bytes, 0 for auto": "单位为字节，0 表示自动", "Report real size": "上报真实大小", "Report the real file size during (legacy) upload": "（旧版）上传时上报文件的真实大小", "Use large thumbnail": "使用大缩略图", "Use large thumbnails for images": "图片使用大尺寸缩略图", "Use old stream upload": "使用旧版流式上传", "Family/group: use the legacy stream upload (no rapid upload, no buffering).": "家庭云 / 共享群：使用旧版流式上传（不秒传，不缓存）。", "Client type": "客户端类型", "Client type reported to the personal cloud API. web (9) allows files up to 50 GB; pc (13) up to 500 GB.": "向个人云 API 上报的客户端类型。web (9) 单文件最大 50 GB，pc (13) 最大 500 GB。", "web": "网页 (web)", "pc": "电脑端 (pc)" }, "en": { "中国移动云盘": "China Mobile Cloud (139)" } };
var entry_default = src_default;
export {
  entry_default as default
};
