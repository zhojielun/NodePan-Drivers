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
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/mega/src/aes.ts
var ENC = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
var DEC = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
var SBOX = new Uint8Array(256);
var SINV = new Uint8Array(256);
(function precompute() {
  const d = new Uint8Array(256);
  const th = new Uint8Array(256);
  for (let i = 0; i < 256; i++) th[(d[i] = i << 1 ^ (i >> 7) * 283) ^ i] = i;
  let x2 = 0;
  for (let x = 0, xInv = 0; !SBOX[x]; x ^= x2 || 1, xInv = th[xInv] || 1) {
    let s = xInv ^ xInv << 1 ^ xInv << 2 ^ xInv << 3 ^ xInv << 4;
    s = s >> 8 ^ s & 255 ^ 99;
    SBOX[x] = s;
    SINV[s] = x;
    x2 = d[x];
    const x4 = d[x2];
    const x8 = d[x4];
    let tDec = x8 * 16843009 ^ x4 * 65537 ^ x2 * 257 ^ x * 16843008;
    let tEnc = d[s] * 257 ^ s * 16843008;
    for (let i = 0; i < 4; i++) {
      ENC[i][x] = tEnc = tEnc << 24 ^ tEnc >>> 8;
      DEC[i][s] = tDec = tDec << 24 ^ tDec >>> 8;
    }
  }
})();
function toWords(b) {
  const out = [];
  for (let i = 0; i < b.length; i += 4) out.push((b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0);
  return out;
}
function fromWords(w) {
  const out = new Uint8Array(w.length * 4);
  for (let i = 0; i < w.length; i++) {
    out[i * 4] = w[i] >>> 24;
    out[i * 4 + 1] = w[i] >>> 16 & 255;
    out[i * 4 + 2] = w[i] >>> 8 & 255;
    out[i * 4 + 3] = w[i] & 255;
  }
  return out;
}
var Aes = class {
  ek;
  dk = [];
  constructor(key) {
    if (key.length !== 16 && key.length !== 24 && key.length !== 32) throw new Error("bad AES key length");
    const k = toWords(key);
    const n = k.length;
    const ek = k.slice();
    let rcon = 1;
    let i = n;
    for (; i < 4 * n + 28; i++) {
      let t = ek[i - 1];
      if (i % n === 0 || n === 8 && i % n === 4) {
        t = SBOX[t >>> 24] << 24 ^ SBOX[t >> 16 & 255] << 16 ^ SBOX[t >> 8 & 255] << 8 ^ SBOX[t & 255];
        if (i % n === 0) {
          t = t << 8 ^ t >>> 24 ^ rcon << 24;
          rcon = rcon << 1 ^ (rcon >> 7) * 283;
        }
      }
      ek[i] = ek[i - n] ^ t;
    }
    for (let j = 0; i; j++, i--) {
      const t = ek[j & 3 ? i : i - 4];
      this.dk[j] = i <= 4 || j < 4 ? t : DEC[0][SBOX[t >>> 24]] ^ DEC[1][SBOX[t >> 16 & 255]] ^ DEC[2][SBOX[t >> 8 & 255]] ^ DEC[3][SBOX[t & 255]];
    }
    this.ek = ek;
  }
  crypt(input, dec2) {
    const key = dec2 ? this.dk : this.ek;
    const T = dec2 ? DEC : ENC;
    const S = dec2 ? SINV : SBOX;
    let a = input[0] ^ key[0];
    let b = input[dec2 ? 3 : 1] ^ key[1];
    let c = input[2] ^ key[2];
    let d = input[dec2 ? 1 : 3] ^ key[3];
    const rounds = key.length / 4 - 2;
    let k = 4;
    for (let r = 0; r < rounds; r++) {
      const a2 = T[0][a >>> 24] ^ T[1][b >> 16 & 255] ^ T[2][c >> 8 & 255] ^ T[3][d & 255] ^ key[k];
      const b2 = T[0][b >>> 24] ^ T[1][c >> 16 & 255] ^ T[2][d >> 8 & 255] ^ T[3][a & 255] ^ key[k + 1];
      const c2 = T[0][c >>> 24] ^ T[1][d >> 16 & 255] ^ T[2][a >> 8 & 255] ^ T[3][b & 255] ^ key[k + 2];
      d = T[0][d >>> 24] ^ T[1][a >> 16 & 255] ^ T[2][b >> 8 & 255] ^ T[3][c & 255] ^ key[k + 3];
      k += 4;
      a = a2;
      b = b2;
      c = c2;
    }
    const out = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      out[dec2 ? 3 & -i : i] = (S[a >>> 24] << 24 ^ S[b >> 16 & 255] << 16 ^ S[c >> 8 & 255] << 8 ^ S[d & 255] ^ key[k++]) >>> 0;
      const t = a;
      a = b;
      b = c;
      c = d;
      d = t;
    }
    return out;
  }
  /** Encrypt one block given as 4 big-endian words. */
  encryptWords(w) {
    return this.crypt(w, false);
  }
  decryptWords(w) {
    return this.crypt(w, true);
  }
  /** ECB over a buffer whose length is a multiple of 16. */
  ecbEncrypt(b) {
    return this.ecb(b, false);
  }
  ecbDecrypt(b) {
    return this.ecb(b, true);
  }
  ecb(b, dec2) {
    const w = toWords(b);
    const out = [];
    for (let i = 0; i + 4 <= w.length; i += 4) out.push(...this.crypt(w.slice(i, i + 4), dec2));
    return fromWords(out);
  }
  /** CBC with an all-zero IV and no padding (input length multiple of 16). */
  cbcEncrypt(b) {
    const w = toWords(b);
    let prev = [0, 0, 0, 0];
    const out = [];
    for (let i = 0; i + 4 <= w.length; i += 4) {
      prev = this.crypt([w[i] ^ prev[0], w[i + 1] ^ prev[1], w[i + 2] ^ prev[2], w[i + 3] ^ prev[3]], false);
      out.push(...prev);
    }
    return fromWords(out);
  }
  cbcDecrypt(b) {
    const w = toWords(b);
    let prev = [0, 0, 0, 0];
    const out = [];
    for (let i = 0; i + 4 <= w.length; i += 4) {
      const blk = w.slice(i, i + 4);
      const p = this.crypt(blk, true);
      out.push(p[0] ^ prev[0], p[1] ^ prev[1], p[2] ^ prev[2], p[3] ^ prev[3]);
      prev = blk;
    }
    return fromWords(out.map((x) => x >>> 0));
  }
};

// plugins/mega/src/crypto.ts
var enc2 = new TextEncoder();
var dec = new TextDecoder();
var b64 = (b) => toBase64(b, true);
var unb64 = (s) => fromBase64(s);
function padNull(b, q) {
  const out = new Uint8Array(Math.ceil(b.length / q) * q);
  out.set(b);
  return out;
}
function passwordKey(password) {
  const a = toWords(padNull(enc2.encode(password), 4));
  const ciphers = [];
  for (let j = 0; j < a.length; j += 4) {
    ciphers.push(new Aes(fromWords([a[j] ?? 0, a[j + 1] ?? 0, a[j + 2] ?? 0, a[j + 3] ?? 0])));
  }
  let pkey = [2479122403, 2108737444, 3518906241, 22203222];
  for (let i = 65536; i > 0; i--) for (const c of ciphers) pkey = c.encryptWords(pkey);
  return fromWords(pkey);
}
function stringHash(s, key) {
  const a = toWords(padNull(enc2.encode(s), 4));
  let h = [0, 0, 0, 0];
  a.forEach((v, i) => h[i & 3] ^= v);
  const c = new Aes(key);
  for (let i = 16384; i > 0; i--) h = c.encryptWords(h);
  return b64(fromWords([h[0], h[2]]));
}
async function pbkdf2(password, salt) {
  const k = await crypto.subtle.importKey("raw", enc2.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-512" }, k, 256));
}
function bigFrom(b) {
  let s = "0x0";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return BigInt(s);
}
function bigBytes(n) {
  let h = n.toString(16);
  if (h.length & 1) h = "0" + h;
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
  return out;
}
function modPow(b, e, m) {
  let r = 1n;
  b %= m;
  while (e > 0n) {
    if (e & 1n) r = r * b % m;
    b = b * b % m;
    e >>= 1n;
  }
  return r;
}
function mpi(b, off) {
  const len = b[off] * 256 + b[off + 1] + 7 >> 3;
  return [bigFrom(b.subarray(off + 2, off + 2 + len)), off + 2 + len];
}
function decryptSessionId(privk, csid, master) {
  const pk = new Aes(master).ecbDecrypt(unb64(privk));
  const [p, o1] = mpi(pk, 0);
  const [q, o2] = mpi(pk, o1);
  const [d] = mpi(pk, o2);
  const [m] = mpi(unb64(csid), 0);
  const m1 = modPow(m, d % (p - 1n), p);
  const m2 = modPow(m, d % (q - 1n), q);
  const qInv = modPow(q, p - 2n, p);
  const h = ((m1 - m2) % p + p) % p;
  const r = m2 + h * qInv % p * q;
  return b64(bigBytes(r).subarray(0, 43));
}
function decryptAttr(key, data) {
  const raw = unb64(data);
  if (raw.length % 16) return null;
  const buf = new Aes(key).cbcDecrypt(raw);
  if (dec.decode(buf.subarray(0, 4)) !== "MEGA") return null;
  let s = dec.decode(buf.subarray(4)).replace(/\0+$/, "");
  const m = /{".*"}/s.exec(s);
  if (m) s = m[0];
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
function encryptAttr(key, attr) {
  const body = enc2.encode("MEGA" + JSON.stringify(attr));
  return b64(new Aes(key).cbcEncrypt(padNull(body, 16)));
}
function randomWords(n) {
  return [...crypto.getRandomValues(new Uint32Array(n))];
}
function randString(n) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return [...crypto.getRandomValues(new Uint8Array(n))].map((x) => abc[x % abc.length]).join("");
}
async function totp(secret) {
  const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let val = 0;
  const key = [];
  for (const ch of secret.toUpperCase().replace(/[\s=-]/g, "")) {
    const i = alpha.indexOf(ch);
    if (i < 0) throw new Error("invalid 2FA secret");
    val = val << 5 | i;
    bits += 5;
    if (bits >= 8) {
      key.push(val >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  const counter = Math.floor(Date.now() / 3e4);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setUint32(0, Math.floor(counter / 2 ** 32));
  new DataView(msg.buffer).setUint32(4, counter >>> 0);
  const h = await hmac("SHA-1", new Uint8Array(key), msg);
  const o = h[19] & 15;
  const code = ((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6;
  return String(code).padStart(6, "0");
}
async function solveHashcash(header, deadline) {
  const parts = header.split(":");
  if (parts.length !== 4 || parts[0] !== "1") return null;
  const easiness = Number(parts[1]);
  if (!Number.isInteger(easiness) || easiness < 0 || easiness > 255) return null;
  const token = parts[3];
  const threshold = ((easiness & 63) << 1) + 1 << (easiness >> 6) * 7 + 3 >>> 0;
  const tok = padNull(unb64(token), 16);
  const SLOT = 48;
  const REPS = 262144;
  const buf = new Uint8Array(4 + REPS * SLOT);
  for (let i = 0; i < REPS; i++) buf.set(tok, 4 + i * SLOT);
  for (; ; ) {
    for (let j = 0; j < 4; j++) {
      buf[j] = buf[j] + 1 & 255;
      if (buf[j] !== 0) break;
      if (j === 3) return null;
    }
    const h = new DataView(await crypto.subtle.digest("SHA-256", buf));
    if (h.getUint32(0) <= threshold) return `1:${token}:${b64(buf.subarray(0, 4))}`;
    if (Date.now() > deadline) return null;
  }
}

// plugins/mega/src/index.ts
var API = "https://g.api.mega.co.nz";
var TREE_TTL = 6e4;
var FILE = 0;
var FOLDER = 1;
var ROOT = 2;
var TRASH = 4;
var ERRORS = {
  [-1]: ["UPSTREAM", "internal error"],
  [-2]: ["UPSTREAM", "invalid arguments"],
  [-3]: ["UPSTREAM", "try again"],
  [-4]: ["RATE_LIMITED", "rate limit reached"],
  [-5]: ["UPSTREAM", "upload failed"],
  [-6]: ["RATE_LIMITED", "too many concurrent IP addresses"],
  [-7]: ["UPSTREAM", "out of range"],
  [-8]: ["UPSTREAM", "upload URL expired"],
  [-9]: ["NOT_FOUND", "object not found"],
  [-10]: ["UPSTREAM", "circular linkage"],
  [-11]: ["FORBIDDEN", "access violation"],
  [-12]: ["ALREADY_EXISTS", "already exists"],
  [-13]: ["UPSTREAM", "incomplete resource"],
  [-14]: ["UPSTREAM", "decryption failed"],
  [-15]: ["UNAUTHORIZED", "invalid or expired session"],
  [-16]: ["FORBIDDEN", "user blocked"],
  [-17]: ["FORBIDDEN", "over quota"],
  [-18]: ["RATE_LIMITED", "temporarily unavailable"],
  [-19]: ["RATE_LIMITED", "too many connections"],
  [-24]: ["FORBIDDEN", "not enough quota"],
  [-26]: ["UNAUTHORIZED", "multi-factor authentication required"]
};
var MegaError = class extends DriverError {
  constructor(errno) {
    const [code, msg] = ERRORS[errno] ?? ["UPSTREAM", "unknown error"];
    super(code, `mega error ${errno}: ${msg}`);
    this.errno = errno;
  }
  errno;
};
function chunkSizes(size) {
  const out = [];
  let p = 0;
  for (let i = 1; size > 0; i++) {
    const c = Math.min(i <= 8 ? i * 131072 : 1048576, size);
    out.push({ pos: p, size: c });
    p += c;
    size -= c;
  }
  return out;
}
function ctrBlock(nonce, pos) {
  const ctr = new Uint8Array(16);
  ctr.set(nonce.subarray(0, 8));
  const blk = Math.floor(pos / 16);
  const v = new DataView(ctr.buffer);
  v.setUint32(8, Math.floor(blk / 2 ** 32));
  v.setUint32(12, blk >>> 0);
  return ctr;
}
async function ctrXor(key, nonce, pos, data) {
  const skip = pos % 16;
  const input = new Uint8Array(skip + data.length);
  input.set(data, skip);
  const out = await crypto.subtle.encrypt({ name: "AES-CTR", counter: ctrBlock(nonce, pos - skip), length: 64 }, key, input);
  return new Uint8Array(out, skip);
}
async function readExact(r, n, carry) {
  const out = new Uint8Array(n);
  let got = 0;
  while (got < n) {
    if (!carry.buf.length) {
      const { done, value } = await r.read();
      if (done) break;
      carry.buf = value;
    }
    const take = Math.min(n - got, carry.buf.length);
    out.set(carry.buf.subarray(0, take), got);
    carry.buf = carry.buf.subarray(take);
    got += take;
  }
  return got === n ? out : out.slice(0, got);
}
var src_default = defineDriver({
  manifest: {
    name: "mega",
    displayName: "MEGA",
    version: "1.0.0",
    sdk: 1,
    description: "MEGA (mega.nz) cloud storage. End-to-end encrypted, so downloads are decrypted and proxied by the Worker.",
    openlist: ["Mega_nz"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "email", label: "Email", type: "string", required: true },
      { key: "password", label: "Password", type: "password", required: true },
      {
        key: "twoFACode",
        label: "2FA code",
        type: "string",
        help: "2FA 6-digit code, filling in the 2FA code alone will not support reloading driver"
      },
      { key: "twoFASecret", label: "2FA secret", type: "password", help: "2FA secret (base32). Lets the driver log in again by itself." },
      { key: "moveToTrash", label: "Move to trash", type: "boolean", default: true, help: "move to trash when deleting files" }
    ]
  },
  create(ctx) {
    const cfg = ctx.config;
    let session = null;
    let loggingIn = null;
    let tree = null;
    let loadingTree = null;
    async function rawApi(cmd, sid) {
      let url = `${API}/cs?id=${Math.floor(Math.random() * 1e9)}`;
      if (sid) url += `&sid=${encodeURIComponent(sid)}`;
      const body = JSON.stringify([cmd]);
      let delay = 200;
      for (let attempt = 0; ; attempt++) {
        let res = await ctx.fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body });
        if (res.status === 402) {
          const challenge = res.headers.get("x-hashcash");
          const cash = challenge ? await solveHashcash(challenge, Date.now() + 2e4) : null;
          if (!cash) throw new DriverError("RATE_LIMITED", "MEGA requested a hashcash proof of work that could not be solved in time");
          res = await ctx.fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-hashcash": cash }, body });
        }
        if (!res.ok) {
          if (attempt < 3 && res.status >= 500) {
            await new Promise((r) => setTimeout(r, delay));
            delay *= 2;
            continue;
          }
          throw new DriverError(res.status === 402 || res.status === 429 ? "RATE_LIMITED" : "UPSTREAM", `MEGA API HTTP ${res.status}`);
        }
        const data = await res.json();
        const v = Array.isArray(data) ? data[0] : data;
        if (typeof v === "number" && v < 0) {
          if (v === -3 && attempt < 5) {
            await new Promise((r) => setTimeout(r, delay));
            delay *= 2;
            continue;
          }
          throw new MegaError(v);
        }
        if (v && typeof v === "object" && typeof v.e === "number" && v.e < 0) {
          throw new MegaError(v.e);
        }
        return v;
      }
    }
    async function login() {
      const email = cfg.email.trim().toLowerCase();
      const pre = await rawApi({ a: "us0", user: email });
      const version = Number(pre?.v ?? 0);
      if (version !== 1 && version !== 2) throw new DriverError("UNAUTHORIZED", `unsupported MEGA account version ${version}`);
      let mfa = cfg.twoFACode?.trim() || void 0;
      if (cfg.twoFASecret) {
        try {
          mfa = await totp(cfg.twoFASecret);
        } catch {
          throw new DriverError("INVALID_CONFIG", "invalid 2FA secret");
        }
      }
      let passkey;
      const msg = { a: "us", user: email };
      if (version === 1) {
        passkey = passwordKey(cfg.password);
        msg.uh = stringHash(email, passkey);
      } else {
        if (!pre.s) throw new DriverError("UPSTREAM", "prelogin: no salt returned");
        const dk = await pbkdf2(cfg.password, unb64(pre.s));
        passkey = dk.subarray(0, 16);
        msg.uh = b64(dk.subarray(16));
        msg.sek = b64(crypto.getRandomValues(new Uint8Array(16)));
      }
      if (mfa) msg.mfa = mfa;
      let res;
      try {
        res = await rawApi(msg);
      } catch (e) {
        if (e instanceof MegaError && (e.errno === -9 || e.errno === -2)) throw new DriverError("UNAUTHORIZED", "MEGA login failed: wrong email or password");
        throw e;
      }
      if (!res?.csid || !res.privk || !res.k) throw new DriverError("UNAUTHORIZED", "MEGA login failed: unexpected response");
      const master = new Aes(passkey).ecbDecrypt(unb64(res.k).subarray(0, 16));
      const sid = decryptSessionId(res.privk, res.csid, master);
      const s = { sid, k: b64(master) };
      await ctx.state.set("session", s);
      return s;
    }
    async function getSession(force = false) {
      if (!force) {
        if (session) return session;
        const saved = await ctx.state.get("session");
        if (saved?.sid) return session = saved;
      }
      loggingIn ??= login().finally(() => loggingIn = null);
      return session = await loggingIn;
    }
    async function api(cmd) {
      const s = await getSession();
      try {
        return await rawApi(cmd, s.sid);
      } catch (e) {
        if (!(e instanceof MegaError && e.errno === -15)) throw e;
        await ctx.state.delete("session");
        session = null;
        return rawApi(cmd, (await getSession(true)).sid);
      }
    }
    const masterAes = async () => new Aes(unb64((await getSession()).k));
    async function loadTree() {
      const res = await api({ a: "f", c: 1 });
      const master = await masterAes();
      const shareKeys = /* @__PURE__ */ new Map();
      for (const sk of res.ok ?? []) shareKeys.set(sk.h, master.ecbDecrypt(unb64(sk.k)));
      const t = { at: Date.now(), nodes: /* @__PURE__ */ new Map(), children: /* @__PURE__ */ new Map(), root: "", trash: "" };
      for (const itm of res.f ?? []) {
        const node = { h: itm.h, p: itm.p ?? "", t: itm.t, name: "", size: itm.s ?? 0, ts: itm.ts ?? 0 };
        if (itm.t === FILE || itm.t === FOLDER) {
          const parts = (itm.k ?? "").split(":");
          if (parts.length < 2) continue;
          const user = parts[0];
          const itemKey = unb64(parts[1].split("/")[0]);
          let compkey;
          try {
            if (user === itm.u) compkey = master.ecbDecrypt(itemKey);
            else if (itm.su && itm.sk) {
              const sk = master.ecbDecrypt(unb64(itm.sk));
              shareKeys.set(itm.h, sk);
              compkey = new Aes(sk).ecbDecrypt(itemKey);
            } else {
              const sk = shareKeys.get(user);
              if (!sk) continue;
              compkey = new Aes(sk).ecbDecrypt(itemKey);
            }
          } catch {
            continue;
          }
          let key;
          if (itm.t === FILE) {
            if (compkey.length < 32) continue;
            const w = toWords(compkey);
            key = fromWords([w[0] ^ w[4], w[1] ^ w[5], w[2] ^ w[6], w[3] ^ w[7]]);
          } else key = compkey.subarray(0, 16);
          const attr = decryptAttr(key, itm.a ?? "");
          node.name = attr?.n ?? "BAD ATTRIBUTE";
          node.attr = attr ?? void 0;
          node.key = compkey;
        } else if (itm.t === ROOT) t.root = itm.h;
        else if (itm.t === TRASH) t.trash = itm.h;
        t.nodes.set(node.h, node);
        if (node.p) {
          const list = t.children.get(node.p);
          if (list) list.push(node);
          else t.children.set(node.p, [node]);
        }
      }
      if (!t.root) throw new DriverError("UPSTREAM", "MEGA returned no root node");
      return t;
    }
    async function getTree() {
      if (tree && Date.now() - tree.at < TREE_TTL) return tree;
      loadingTree ??= loadTree().finally(() => loadingTree = null);
      return tree = await loadingTree;
    }
    const invalidate = () => {
      tree = null;
    };
    const toObj = (n) => ({
      id: n.h,
      name: n.name,
      size: n.t === FILE ? n.size : 0,
      isDir: n.t !== FILE,
      modified: n.ts * 1e3,
      created: n.ts * 1e3,
      mime: n.t === FILE ? mimeFromName(n.name) : void 0,
      extra: n.key ? { k: b64(n.key), attr: n.attr ?? {} } : void 0
    });
    async function keyOf(o) {
      const k = o.extra?.k;
      if (k) return { compkey: unb64(k), attr: o.extra?.attr ?? {} };
      const n = (await getTree()).nodes.get(o.id);
      if (!n?.key) throw new DriverError("NOT_FOUND", "node key not found");
      return { compkey: n.key, attr: n.attr ?? {} };
    }
    async function moveNode(h, to) {
      await api({ a: "m", n: h, t: to, i: randString(10) });
    }
    async function removeNode(h) {
      if (cfg.moveToTrash !== false) {
        const t = await getTree();
        if (!t.trash) throw new DriverError("UPSTREAM", "MEGA trash folder not found");
        await moveNode(h, t.trash);
      } else await api({ a: "d", n: h, i: randString(10) });
    }
    const driver = {
      async init() {
        await getTree();
      },
      async root() {
        const t = await getTree();
        return { id: t.root, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const t = await getTree();
        const byName = /* @__PURE__ */ new Map();
        for (const n of t.children.get(dir.id) ?? []) {
          if (n.t !== FILE && n.t !== FOLDER) continue;
          const prev = byName.get(n.name);
          if (!prev || n.ts > prev.ts) byName.set(n.name, n);
        }
        return [...byName.values()].map(toObj);
      },
      async link(file, args) {
        const { compkey } = await keyOf(file);
        const w = toWords(compkey);
        const key = await crypto.subtle.importKey(
          "raw",
          fromWords([w[0] ^ w[4], w[1] ^ w[5], w[2] ^ w[6], w[3] ^ w[7]]),
          "AES-CTR",
          false,
          ["encrypt"]
        );
        const nonce = fromWords([w[4], w[5]]);
        const g = await api({ a: "g", g: 1, n: file.id, ssl: 2 });
        if (!g?.g) throw new DriverError("UPSTREAM", "MEGA returned no download URL");
        const total = Number(g.s ?? file.size);
        const offset = Math.min(args.range?.offset ?? 0, total);
        const length = args.range?.length !== void 0 ? Math.min(args.range.length, total - offset) : total - offset;
        const range = args.range ? { offset, length, total } : void 0;
        if (length <= 0) return { body: new Response(new Uint8Array(0)).body, size: 0, range, contentType: mimeFromName(file.name) };
        const res = await ctx.fetch(`${g.g.replace(/^http:/, "https:")}/${offset}-${offset + length - 1}`);
        if (!res.ok || !res.body) throw new DriverError(res.status === 509 ? "FORBIDDEN" : "UPSTREAM", `MEGA download HTTP ${res.status}`);
        let pos = offset;
        const body = res.body.pipeThrough(
          new TransformStream({
            async transform(chunk, ctrl) {
              ctrl.enqueue(await ctrXor(key, nonce, pos, chunk));
              pos += chunk.length;
            }
          })
        );
        return { body, size: length, range, contentType: mimeFromName(file.name) };
      },
      async mkdir(parent, name) {
        const ukey = fromWords(randomWords(4));
        const master = await masterAes();
        const res = await api({
          a: "p",
          t: parent.id,
          n: [{ h: "xxxxxxxx", t: FOLDER, a: encryptAttr(ukey, { n: name }), k: b64(master.ecbEncrypt(ukey)) }],
          i: randString(10)
        });
        invalidate();
        const f = res?.f?.[0];
        return f ? { id: f.h, name, size: 0, isDir: true, modified: f.ts * 1e3, extra: { k: b64(ukey), attr: { n: name } } } : void 0;
      },
      async rename(obj, newName) {
        const { compkey, attr } = await keyOf(obj);
        let key = compkey;
        if (!obj.isDir) {
          const w = toWords(compkey);
          key = fromWords([w[0] ^ w[4], w[1] ^ w[5], w[2] ^ w[6], w[3] ^ w[7]]);
        }
        const master = await masterAes();
        await api({
          a: "a",
          attr: encryptAttr(key.subarray(0, 16), { ...attr, n: newName }),
          key: b64(master.ecbEncrypt(compkey)),
          n: obj.id,
          i: randString(10)
        });
        invalidate();
      },
      async move(obj, dstDir) {
        await moveNode(obj.id, dstDir.id);
        invalidate();
      },
      async remove(obj) {
        await removeNode(obj.id);
        invalidate();
      },
      async put(dir, file) {
        let stream = file.stream;
        let size = file.size;
        if (size < 0) {
          const buf = await new Response(stream).arrayBuffer();
          size = buf.byteLength;
          stream = new Response(buf).body;
        }
        const up = await api({ a: "u", s: size, ssl: 2 });
        if (!up?.p) throw new DriverError("UPSTREAM", "MEGA returned no upload URL");
        const uploadUrl = up.p.replace(/^http:/, "https:");
        const ukey = randomWords(6);
        const kbytes = fromWords(ukey.slice(0, 4));
        const nonce = fromWords([ukey[4], ukey[5]]);
        const macIv = fromWords([ukey[4], ukey[5], ukey[4], ukey[5]]);
        const ctrKey = await crypto.subtle.importKey("raw", kbytes, "AES-CTR", false, ["encrypt"]);
        const cbcKey = await crypto.subtle.importKey("raw", kbytes, "AES-CBC", false, ["encrypt"]);
        const fileAes = new Aes(kbytes);
        const chunks = chunkSizes(size);
        if (!chunks.length) chunks.push({ pos: 0, size: 0 });
        const reader = stream.getReader();
        const carry = { buf: new Uint8Array(0) };
        let metaMac = [0, 0, 0, 0];
        let handle = "";
        try {
          for (const c of chunks) {
            const plain = await readExact(reader, c.size, carry);
            if (plain.length !== c.size) throw new DriverError("UPSTREAM", "upload stream ended early");
            let chunkMac = [0, 0, 0, 0];
            if (c.size) {
              const padded = new Uint8Array(Math.ceil(c.size / 16) * 16);
              padded.set(plain);
              const cbc = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: macIv }, cbcKey, padded));
              chunkMac = toWords(cbc.subarray(padded.length - 16, padded.length));
            }
            metaMac = fileAes.encryptWords(metaMac.map((x, i) => x ^ chunkMac[i]));
            const enc3 = c.size ? await ctrXor(ctrKey, nonce, c.pos, plain) : new Uint8Array(0);
            let res;
            for (let attempt = 0; attempt < 3; attempt++) {
              res = await ctx.fetch(`${uploadUrl}/${c.pos}`, { method: "POST", body: enc3 });
              if (res.ok) break;
              await res.body?.cancel();
            }
            if (!res?.ok) throw new DriverError("UPSTREAM", `MEGA upload HTTP ${res?.status}`);
            const text = await res.text();
            if (/^-\d+$/.test(text.trim())) throw new MegaError(Number(text.trim()));
            if (text) handle = text;
          }
        } finally {
          reader.releaseLock();
        }
        if (!handle) throw new DriverError("UPSTREAM", "MEGA upload returned no completion handle");
        const mac = [metaMac[0] ^ metaMac[1], metaMac[2] ^ metaMac[3]];
        const key = [ukey[0] ^ ukey[4], ukey[1] ^ ukey[5], ukey[2] ^ mac[0], ukey[3] ^ mac[1], ukey[4], ukey[5], mac[0], mac[1]];
        const master = await masterAes();
        const dup = (await getTree()).children.get(dir.id)?.filter((n) => n.t === FILE && n.name === file.name) ?? [];
        await api({
          a: "p",
          t: dir.id,
          n: [{ h: handle, t: FILE, a: encryptAttr(kbytes, { n: file.name }), k: b64(master.ecbEncrypt(fromWords(key))) }]
        });
        for (const d of dup) await removeNode(d.h);
        invalidate();
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "MEGA (mega.nz) cloud storage. End-to-end encrypted, so downloads are decrypted and proxied by the Worker.": "MEGA（mega.nz）云存储。端到端加密，下载时由服务器解密并中转。", "Email": "邮箱", "Password": "密码", "2FA code": "两步验证码", "2FA 6-digit code, filling in the 2FA code alone will not support reloading driver": "6 位两步验证码。只填写验证码时，驱动无法自动重新登录", "2FA secret": "两步验证密钥", "2FA secret (base32). Lets the driver log in again by itself.": "两步验证密钥（base32），填写后驱动可自动重新登录。", "Move to trash": "移到回收站", "move to trash when deleting files": "删除文件时移到回收站" }, "en": { "MEGA (mega.nz) cloud storage. End-to-end encrypted, so downloads are decrypted and proxied by the Worker.": "MEGA (mega.nz) cloud storage. End-to-end encrypted, so downloads are decrypted and proxied by the server." } };
var entry_default = src_default;
export {
  entry_default as default
};
