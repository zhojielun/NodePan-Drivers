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
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/115/src/ec115.ts
var REMOTE_PUB_KEY = new Uint8Array([
  87,
  162,
  146,
  87,
  205,
  35,
  32,
  229,
  214,
  209,
  67,
  50,
  47,
  164,
  187,
  138,
  60,
  249,
  211,
  204,
  98,
  62,
  245,
  237,
  172,
  98,
  183,
  103,
  138,
  137,
  201,
  26,
  131,
  186,
  128,
  13,
  97,
  41,
  245,
  34,
  208,
  52,
  200,
  149,
  221,
  36,
  101,
  36,
  58,
  221,
  194,
  80,
  149,
  59,
  238,
  186
]);
var P224_BASE_LEN = 28;
var CRC_SALT = "^j>WD3Kr?J2gLFjD4W2y@";
var P = 0xffffffffffffffffffffffffffffffff000000000000000000000001n;
var N = 0xffffffffffffffffffffffffffff16a2e0b8f03e13dd29455c5c2a3dn;
var GX = 0xb70e0cbd6bb4bf7f321390b94a03c1d356c21122343280d6115c1d21n;
var GY = 0xbd376388b5f723fb4c22dfe6cd4375a05a07476444d5819985007e34n;
var mod = (a) => {
  const r = a % P;
  return r < 0n ? r + P : r;
};
function inv(a) {
  let [t, newT, r, newR] = [0n, 1n, P, mod(a)];
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  return mod(t);
}
function double([x, y, z]) {
  if (z === 0n || y === 0n) return [0n, 1n, 0n];
  const zz = mod(z * z);
  const m = mod(3n * (x - zz) * (x + zz));
  const yy = mod(y * y);
  const s = mod(4n * x * yy);
  const x3 = mod(m * m - 2n * s);
  const y3 = mod(m * (s - x3) - 8n * yy * yy);
  const z3 = mod(2n * y * z);
  return [x3, y3, z3];
}
function add(p1, p2) {
  if (p1[2] === 0n) return p2;
  if (p2[2] === 0n) return p1;
  const [x1, y1, z1] = p1;
  const [x2, y2, z2] = p2;
  const z1z1 = mod(z1 * z1);
  const z2z2 = mod(z2 * z2);
  const u1 = mod(x1 * z2z2);
  const u2 = mod(x2 * z1z1);
  const s1 = mod(y1 * z2 * z2z2);
  const s2 = mod(y2 * z1 * z1z1);
  if (u1 === u2) return s1 === s2 ? double(p1) : [0n, 1n, 0n];
  const h = mod(u2 - u1);
  const r = mod(s2 - s1);
  const hh = mod(h * h);
  const hhh = mod(h * hh);
  const v = mod(u1 * hh);
  const x3 = mod(r * r - hhh - 2n * v);
  const y3 = mod(r * (v - x3) - s1 * hhh);
  const z3 = mod(z1 * z2 * h);
  return [x3, y3, z3];
}
function scalarMult(k, x, y) {
  let acc = [0n, 1n, 0n];
  const base = [x, y, 1n];
  for (let i = BigInt(k.toString(2).length) - 1n; i >= 0n; i--) {
    acc = double(acc);
    if (k >> i & 1n) acc = add(acc, base);
  }
  const zi = inv(acc[2]);
  const zi2 = mod(zi * zi);
  return [mod(acc[0] * zi2), mod(acc[1] * zi2 * zi)];
}
var bytesToBig = (b) => {
  let n = 0n;
  for (const x of b) n = n << 8n | BigInt(x);
  return n;
};
function fillBytes(n, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  return out;
}
var CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(data) {
  let c = 4294967295;
  for (const b of data) c = CRC_TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
function lz4UncompressBlock(src, maxLen) {
  const dst = new Uint8Array(maxLen);
  let si = 0;
  let di = 0;
  const fail = () => {
    throw new Error("lz4: invalid source or destination buffer too short");
  };
  while (si < src.length) {
    const token = src[si++];
    let lit = token >> 4;
    if (lit === 15) {
      for (; ; ) {
        if (si >= src.length) fail();
        const b = src[si++];
        lit += b;
        if (b !== 255) break;
      }
    }
    if (si + lit > src.length || di + lit > dst.length) fail();
    dst.set(src.subarray(si, si + lit), di);
    si += lit;
    di += lit;
    if (si >= src.length) break;
    if (si + 2 > src.length) fail();
    const offset = src[si] | src[si + 1] << 8;
    si += 2;
    if (offset === 0 || offset > di) fail();
    let len = token & 15;
    if (len === 15) {
      for (; ; ) {
        if (si >= src.length) fail();
        const b = src[si++];
        len += b;
        if (b !== 255) break;
      }
    }
    len += 4;
    if (di + len > dst.length) fail();
    for (let k = 0; k < len; k++, di++) dst[di] = dst[di - offset];
  }
  return dst.subarray(0, di);
}
var PAD_BLOCK = new Uint8Array(16).fill(16);
var EcdhCipher = class _EcdhCipher {
  constructor(key, iv, pubKey) {
    this.key = key;
    this.iv = iv;
    this.pubKey = pubKey;
  }
  key;
  iv;
  pubKey;
  static async create() {
    let d = 0n;
    while (d === 0n || d >= N) d = bytesToBig(crypto.getRandomValues(new Uint8Array(P224_BASE_LEN)));
    const [px, py] = scalarMult(d, GX, GY);
    const pub = new Uint8Array(P224_BASE_LEN + 2);
    pub[0] = P224_BASE_LEN + 1;
    pub[1] = py & 1n ? 3 : 2;
    pub.set(fillBytes(px, P224_BASE_LEN), 2);
    const [sx] = scalarMult(d, bytesToBig(REMOTE_PUB_KEY.subarray(0, P224_BASE_LEN)), bytesToBig(REMOTE_PUB_KEY.subarray(P224_BASE_LEN)));
    let secret = fillBytes(sx, P224_BASE_LEN);
    while (secret.length > 0 && secret[0] === 0) secret = secret.subarray(1);
    const key = await crypto.subtle.importKey("raw", secret.slice(0, 16), "AES-CBC", false, ["encrypt", "decrypt"]);
    return new _EcdhCipher(key, secret.slice(secret.length - 16), pub);
  }
  /** AES-CBC with PKCS#7 padding. */
  async encrypt(plain) {
    return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: this.iv }, this.key, plain));
  }
  /** AES-CBC decryption without padding, then LZ4 block decompression. */
  async decrypt(cipherText) {
    const ct = cipherText.subarray(0, cipherText.length - cipherText.length % 16);
    if (ct.length === 0) throw new Error("empty cipher text");
    const last = ct.subarray(ct.length - 16);
    const x = new Uint8Array(16);
    for (let i = 0; i < 16; i++) x[i] = PAD_BLOCK[i] ^ last[i];
    const extra = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: new Uint8Array(16) }, this.key, x)).subarray(0, 16);
    const full = new Uint8Array(ct.length + 16);
    full.set(ct);
    full.set(extra, ct.length);
    const block = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: this.iv }, this.key, full));
    const length = block[0] + (block[1] << 8);
    if (length + 2 > block.length) throw new Error("bad lz4 block length");
    return lz4UncompressBlock(block.subarray(2, length + 2), 8192);
  }
  encodeToken(timestamp) {
    const [r1, r2] = crypto.getRandomValues(new Uint8Array(2));
    const time = new Uint8Array(4);
    new DataView(time.buffer).setUint32(0, timestamp >>> 0);
    const tmp = [];
    for (let i = 0; i < 15; i++) tmp.push(this.pubKey[i] ^ r1);
    tmp.push(r1, 115 ^ r1, r1, r1, r1);
    for (let i = 0; i < 4; i++) tmp.push(r1 ^ time[3 - i]);
    for (let i = 15; i < this.pubKey.length; i++) tmp.push(this.pubKey[i] ^ r2);
    tmp.push(r2, 1 ^ r2, r2, r2, r2);
    const salt = new TextEncoder().encode(CRC_SALT);
    const withSalt = new Uint8Array(salt.length + tmp.length);
    withSalt.set(salt);
    withSalt.set(tmp, salt.length);
    const crc = crc32(withSalt);
    tmp.push(crc & 255, crc >>> 8 & 255, crc >>> 16 & 255, crc >>> 24 & 255);
    return btoa(String.fromCharCode(...tmp));
  }
};

// plugins/115/src/m115.ts
var N2 = BigInt(
  "0x8686980c0f5a24c4b9d43020cd2c22703ff3f450756529058b1cf88f09b8602136477198a6e2683149659bd122c33592fdb5ad47944ad1ea4d36c6b172aad6338c3bb6ac6227502d010993ac967d1aef00f0c8e038de2e4d3bc2ec368af2e9f10a6f1eda4f7262f136420c07c331b871bf139f74f3010e3c4fe57df3afb71683"
);
var E = 0x10001n;
var KEY_LENGTH = 128;
var XOR_KEY_SEED = new Uint8Array([
  240,
  229,
  105,
  174,
  191,
  220,
  191,
  138,
  26,
  69,
  232,
  190,
  125,
  166,
  115,
  184,
  222,
  143,
  231,
  196,
  69,
  218,
  134,
  196,
  155,
  100,
  139,
  20,
  106,
  180,
  241,
  170,
  56,
  1,
  53,
  158,
  38,
  105,
  44,
  134,
  0,
  107,
  79,
  165,
  54,
  52,
  98,
  166,
  42,
  150,
  104,
  24,
  242,
  74,
  253,
  189,
  107,
  151,
  143,
  77,
  143,
  137,
  19,
  183,
  108,
  142,
  147,
  237,
  14,
  13,
  72,
  62,
  215,
  47,
  136,
  216,
  254,
  254,
  126,
  134,
  80,
  149,
  79,
  209,
  235,
  131,
  38,
  52,
  219,
  102,
  123,
  156,
  126,
  157,
  122,
  129,
  50,
  234,
  182,
  51,
  222,
  58,
  169,
  89,
  52,
  102,
  59,
  170,
  186,
  129,
  96,
  72,
  185,
  213,
  129,
  156,
  248,
  108,
  132,
  119,
  255,
  84,
  120,
  38,
  95,
  190,
  232,
  30,
  54,
  159,
  52,
  128,
  92,
  69,
  44,
  155,
  118,
  213,
  27,
  143,
  204,
  195,
  184,
  245
]);
var XOR_CLIENT_KEY = new Uint8Array([120, 6, 173, 76, 51, 134, 93, 24, 76, 1, 63, 70]);
function modPow(base, exp, mod2) {
  let result = 1n;
  base %= mod2;
  while (exp > 0n) {
    if (exp & 1n) result = result * base % mod2;
    base = base * base % mod2;
    exp >>= 1n;
  }
  return result;
}
var bytesToBig2 = (b) => {
  let n = 0n;
  for (const x of b) n = n << 8n | BigInt(x);
  return n;
};
function bigToBytes(n) {
  if (n === 0n) return new Uint8Array(0);
  let hex = n.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
function concat(parts) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
function rsaEncryptSlice(input) {
  const padSize = KEY_LENGTH - input.length - 3;
  const pad = crypto.getRandomValues(new Uint8Array(padSize));
  const buf = new Uint8Array(KEY_LENGTH);
  buf[0] = 0;
  buf[1] = 2;
  for (let i = 0; i < padSize; i++) buf[2 + i] = pad[i] % 255 + 1;
  buf[padSize + 2] = 0;
  buf.set(input, padSize + 3);
  const ret = bigToBytes(modPow(bytesToBig2(buf), E, N2));
  const out = new Uint8Array(KEY_LENGTH);
  out.set(ret, KEY_LENGTH - ret.length);
  return out;
}
function rsaEncrypt(input) {
  const parts = [];
  for (let off = 0; off < input.length; off += KEY_LENGTH - 11) parts.push(rsaEncryptSlice(input.subarray(off, off + KEY_LENGTH - 11)));
  return concat(parts);
}
function rsaDecrypt(input) {
  const parts = [];
  for (let off = 0; off < input.length; off += KEY_LENGTH) {
    const ret = bigToBytes(modPow(bytesToBig2(input.subarray(off, off + KEY_LENGTH)), E, N2));
    for (let i = 1; i < ret.length; i++) {
      if (ret[i] === 0) {
        parts.push(ret.subarray(i + 1));
        break;
      }
    }
  }
  return concat(parts);
}
function xorDeriveKey(seed, size) {
  const key = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    key[i] = seed[i] + XOR_KEY_SEED[size * i] & 255;
    key[i] ^= XOR_KEY_SEED[size * (size - i - 1)];
  }
  return key;
}
function xorTransform(data, key) {
  const mod2 = data.length % 4;
  for (let i = 0; i < mod2; i++) data[i] ^= key[i % key.length];
  for (let i = mod2; i < data.length; i++) data[i] ^= key[(i - mod2) % key.length];
}
var generateKey = () => crypto.getRandomValues(new Uint8Array(16));
function encode(input, key) {
  const buf = new Uint8Array(16 + input.length);
  buf.set(key, 0);
  buf.set(input, 16);
  const data = buf.subarray(16);
  xorTransform(data, xorDeriveKey(key, 4));
  data.reverse();
  xorTransform(data, XOR_CLIENT_KEY);
  return toBase64(rsaEncrypt(buf));
}
function decode(input, key) {
  const data = rsaDecrypt(fromBase64(input));
  const output = data.slice(16);
  xorTransform(output, xorDeriveKey(data.subarray(0, 16), 12));
  output.reverse();
  xorTransform(output, xorDeriveKey(key, 4));
  return output;
}

// plugins/115/src/oss.ts
var encodeKey = (k) => k.split("/").map(encodeURIComponent).join("/");
async function ossRequest(f, opts) {
  const host = opts.endpoint.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const scheme = /^http:\/\//i.test(opts.endpoint) ? "http" : "https";
  const date = (/* @__PURE__ */ new Date()).toUTCString();
  const headers = { date, "x-oss-security-token": opts.creds.securityToken };
  for (const [k, v] of Object.entries(opts.headers ?? {})) headers[k.toLowerCase()] = v;
  const contentType = headers["content-type"] ?? "";
  const contentMd5 = headers["content-md5"] ?? "";
  const ossHeaders = Object.keys(headers).filter((k) => k.startsWith("x-oss-")).sort().map((k) => `${k}:${headers[k]}
`).join("");
  const subKeys = Object.keys(opts.sub ?? {}).sort();
  const subStr = subKeys.map((k) => opts.sub[k] === "" ? k : `${k}=${opts.sub[k]}`).join("&");
  const resource = `/${opts.bucket}/${opts.object}${subStr ? "?" + subStr : ""}`;
  const toSign = `${opts.method}
${contentMd5}
${contentType}
${date}
${ossHeaders}${resource}`;
  const signature = toBase64(await hmac("SHA-1", opts.creds.accessKeySecret, toSign));
  headers.authorization = `OSS ${opts.creds.accessKeyId}:${signature}`;
  const query = subKeys.map((k) => opts.sub[k] === "" ? encodeURIComponent(k) : `${encodeURIComponent(k)}=${encodeURIComponent(opts.sub[k])}`).join("&");
  const url = `${scheme}://${opts.bucket}.${host}/${encodeKey(opts.object)}${query ? "?" + query : ""}`;
  const res = await f(url, { method: opts.method, headers, body: opts.body });
  if (res.status >= 300 || res.status === 203) {
    const text = await res.text();
    const code = /<Code>([^<]*)<\/Code>/.exec(text)?.[1] ?? "";
    const msg = /<Message>([^<]*)<\/Message>/.exec(text)?.[1] ?? text.slice(0, 300);
    throw new DriverError("UPSTREAM", `OSS ${opts.method} failed: HTTP ${res.status} ${code} ${msg}`.trim());
  }
  return res;
}

// plugins/115/src/index.ts
var API_GET_VERSION = "https://appversion.115.com/1/web/1.0/api/chrome";
var API_LOGIN_CHECK = "https://passportapi.115.com/app/1.0/web/1.0/check/sso";
var API_QRCODE_LOGIN = "https://passportapi.115.com/app/1.0/%s/1.0/login/qrcode";
var API_DIR_ADD = "https://webapi.115.com/files/add";
var API_FILE_DELETE = "https://webapi.115.com/rb/delete";
var API_FILE_MOVE = "https://webapi.115.com/files/move";
var API_FILE_COPY = "https://webapi.115.com/files/copy";
var API_FILE_RENAME = "https://webapi.115.com/files/batch_rename";
var API_FILE_LISTS = ["https://webapi.115.com/files", "http://web.api.115.com/files"];
var API_DOWNLOAD = "https://proapi.115.com/app/chrome/downurl";
var API_UPLOAD_INFO = "https://proapi.115.com/app/uploadinfo";
var API_UPLOAD_INIT = "https://uplb.115.com/4.0/initupload.php";
var API_OSS_TOKEN = "https://uplb.115.com/3.0/gettoken.php";
var OSS_ENDPOINT = "cn-shenzhen.oss.aliyuncs.com";
var OSS_USER_AGENT = "aliyun-sdk-android/2.9.1";
var MD5_SALT = "Qclm8MGWUv59TnrR0XPg";
var DEFAULT_APP_VER = "35.6.0.3";
var MAX_DIR_PAGE_LIMIT = 1150;
var PRE_HASH_SIZE = 128 * 1024;
var NOT_LOGIN = /* @__PURE__ */ new Set([99, 990001, 40101032, 40101035, 40101037]);
var NOT_FOUND = /* @__PURE__ */ new Set([70005, 231011, 50003, 50015]);
var EXISTS = /* @__PURE__ */ new Set([20004, 21003]);
function apiError(code, body) {
  const msg = `${code ? `code ${code}: ` : ""}${body.slice(0, 300)}`;
  if (NOT_LOGIN.has(code)) return new DriverError("UNAUTHORIZED", msg);
  if (NOT_FOUND.has(code)) return new DriverError("NOT_FOUND", msg);
  if (EXISTS.has(code)) return new DriverError("ALREADY_EXISTS", msg);
  return new DriverError("UPSTREAM", msg);
}
function credentialFromCookie(cookie) {
  const items = cookie.split(";");
  if (items.length < 3) throw new DriverError("INVALID_CONFIG", "bad cookie: number of cookie pairs < 3");
  const map = {};
  for (const item of items) {
    const pair = item.trim().split("=");
    if (pair.length !== 2) throw new DriverError("INVALID_CONFIG", "bad cookie");
    map[pair[0].toUpperCase()] = pair[1];
  }
  const cr = { UID: map.UID ?? "", CID: map.CID ?? "", SEID: map.SEID ?? "", KID: map.KID ?? "" };
  if (!cr.UID || !cr.CID || !cr.SEID) throw new DriverError("INVALID_CONFIG", "bad cookie, miss UID, CID or SEID");
  return cr;
}
function parseUpdateTime(t, isDir) {
  if (!t) return void 0;
  if (/^\d+$/.test(t)) return Number(t) * 1e3;
  if (isDir) return void 0;
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(t);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 8 * 36e5 : void 0;
}
function toObj(fi) {
  const isDir = !fi.fid;
  const tp = Number(fi.tp);
  return {
    id: isDir ? String(fi.cid) : fi.fid,
    name: fi.n,
    size: Number(fi.s) || 0,
    isDir,
    modified: parseUpdateTime(fi.t, isDir),
    created: tp > 0 ? tp * 1e3 : void 0,
    mime: isDir ? void 0 : mimeFromName(fi.n),
    thumb: !isDir && fi.u || void 0,
    hash: fi.sha ? { sha1: fi.sha.toLowerCase() } : void 0,
    extra: { pickCode: fi.pc ?? "" }
  };
}
var src_default = defineDriver({
  manifest: {
    name: "115",
    displayName: "115网盘",
    version: "1.0.0",
    sdk: 1,
    description: "115 Cloud through its web API, logged in with a cookie or a scanned QR code.",
    openlist: ["115 Cloud"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "cookie", label: "Cookie", type: "text", secret: true, help: "one of QR code token and cookie required. Format: `UID=...;CID=...;SEID=...;KID=...`" },
      {
        key: "qrcodeToken",
        label: "QR code token",
        type: "text",
        secret: true,
        help: "one of QR code token and cookie required. The `uid` of a 115 login QR code that has already been scanned and confirmed; it is exchanged for a cookie on first use."
      },
      {
        key: "qrcodeSource",
        label: "QR code source",
        type: "select",
        default: "linux",
        options: ["linux", "web", "android", "ios", "tv", "alipaymini", "wechatmini", "qandroid"].map((v) => ({ label: v, value: v })),
        help: "select the QR code device, default linux"
      },
      { key: "pageSize", label: "Page size", type: "number", default: 1e3, help: "list api per page size of 115 driver" },
      { key: "limitRate", label: "Limit rate", type: "number", default: 2, help: "limit all api request rate ([limit]r/1s)" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let cookieHeader = "";
    let appVer = DEFAULT_APP_VER;
    let userId = 0;
    let upload = null;
    const ua = () => `Mozilla/5.0 115Browser/${appVer}`;
    const interval = Number(c.limitRate) > 0 ? 1e3 / Number(c.limitRate) : 0;
    let nextAt = 0;
    async function waitLimit() {
      if (!interval) return;
      const now = Date.now();
      const at = Math.max(now, nextAt);
      nextAt = at + interval;
      if (at > now) await new Promise((r) => setTimeout(r, at - now));
    }
    async function raw(url, init = {}) {
      const headers = { "user-agent": ua(), ...init.headers };
      if (cookieHeader) headers.cookie = cookieHeader;
      if (init.form || init.body) headers["content-type"] = "application/x-www-form-urlencoded";
      return ctx.fetch(url, {
        method: init.method ?? (init.form || init.body ? "POST" : "GET"),
        headers,
        body: init.form ? new URLSearchParams(init.form).toString() : init.body
      });
    }
    async function call(url, init = {}) {
      const res = await raw(url, init);
      const text = await res.text();
      try {
        return Object.assign(JSON.parse(text), { _raw: text, _res: res });
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
      }
    }
    async function basic(url, init = {}) {
      const r = await call(url, init);
      if (!r.state) throw apiError(Number(r.errno) || Number(r.errNo) || 0, r._raw);
      return r;
    }
    async function initAppVer() {
      const cached = await ctx.state.get("app_ver");
      if (cached) {
        appVer = cached;
        return;
      }
      try {
        const r = await (await ctx.fetch(API_GET_VERSION)).json();
        if (!r.error && r.data?.win?.version_code) appVer = r.data.win.version_code;
      } catch {
        ctx.log.warn("[115] get app version failed, using default");
      }
      await ctx.state.set("app_ver", appVer, 86400);
    }
    async function login() {
      let cr;
      if (c.qrcodeToken) {
        const app = c.qrcodeSource || "linux";
        const r2 = await call(API_QRCODE_LOGIN.replace("%s", encodeURIComponent(app)), { form: { account: c.qrcodeToken, app } });
        if (r2.state !== 1 || !r2.data?.cookie) throw new DriverError("UNAUTHORIZED", `failed to login by qrcode: ${apiError(Number(r2.code) || 0, r2._raw).detail}`);
        cr = r2.data.cookie;
        await ctx.saveConfig({ cookie: `UID=${cr.UID};CID=${cr.CID};SEID=${cr.SEID};KID=${cr.KID}`, qrcodeToken: "" });
      } else if (c.cookie) {
        cr = credentialFromCookie(c.cookie.trim());
      } else {
        throw new DriverError("INVALID_CONFIG", "missing cookie or qrcode account");
      }
      cookieHeader = `UID=${cr.UID}; CID=${cr.CID}; SEID=${cr.SEID}; KID=${cr.KID}`;
      const r = await call(`${API_LOGIN_CHECK}?_=${Date.now()}`);
      if (r.state) throw apiError(Number(r.code) || 0, r._raw);
      userId = Number(r.data?.user_id) || 0;
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function uploadAvailable() {
      if (upload && userId) return upload;
      const r = await basic(API_UPLOAD_INFO, { method: "POST" });
      userId = Number(r.user_id) || userId;
      upload = { userKey: String(r.userkey ?? ""), sizeLimit: Number(r.size_limit) || 0 };
      return upload;
    }
    async function rapidUpload(buf, fileName, dirId, preId, fileId) {
      const cipher = await EcdhCipher.create();
      const { userKey } = await uploadAvailable();
      const uid = String(userId);
      const target = "U_1_" + dirId;
      const fileSize = String(buf.byteLength);
      const sig = (await sha1Hex(userKey + await sha1Hex(uid + fileId + target + "0") + "000000")).toUpperCase();
      const uidMd5 = await md5Hex(uid);
      let signKey = "";
      let signVal = "";
      let decryptRetry = 0;
      for (; ; ) {
        const t = String(Date.now());
        const form = {
          appid: "0",
          appversion: appVer,
          userid: uid,
          filename: fileName,
          filesize: fileSize,
          fileid: fileId,
          target,
          sig,
          t,
          token: await md5Hex(MD5_SALT + fileId + fileSize + signKey + signVal + uid + t + uidMd5 + appVer)
        };
        if (signKey && signVal) {
          form.sign_key = signKey;
          form.sign_val = signVal;
        }
        const encoded = new URLSearchParams(Object.keys(form).sort().map((k) => [k, form[k]])).toString();
        const encrypted = await cipher.encrypt(new TextEncoder().encode(encoded));
        const res = await raw(`${API_UPLOAD_INIT}?k_ec=${encodeURIComponent(cipher.encodeToken(Number(t)))}`, { method: "POST", body: encrypted });
        const body = new Uint8Array(await res.arrayBuffer());
        let decrypted;
        try {
          decrypted = await cipher.decrypt(body);
        } catch {
          if (++decryptRetry < 3) continue;
          throw new DriverError("UPSTREAM", `initupload: cannot decrypt response (HTTP ${res.status})`);
        }
        const text = new TextDecoder().decode(decrypted);
        let result;
        try {
          result = JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", `initupload: bad response ${text.slice(0, 200)}`);
        }
        const code = Number(result.statuscode) || 0;
        if (code !== 0 && code !== 701) throw apiError(code, String(result.statusmsg ?? text));
        if (Number(result.status) === 7) {
          signKey = String(result.sign_key ?? "");
          const [start, end] = String(result.sign_check ?? "").split("-").map(Number);
          if (!(end >= start)) throw new DriverError("UPSTREAM", "initupload: bad sign_check");
          signVal = (await sha1Hex(buf.subarray(start, end + 1))).toUpperCase();
          continue;
        }
        return result;
      }
    }
    const driver = {
      async init() {
        await initAppVer();
        await login();
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        await waitLimit();
        const dirId = id(dir);
        const limit = Math.min(Number(c.pageSize) > 0 ? Number(c.pageSize) : 56, MAX_DIR_PAGE_LIMIT);
        const out = [];
        let offset = 0;
        for (let i = 0; ; i++) {
          const q = new URLSearchParams({
            aid: "1",
            cid: dirId,
            o: "user_ptime",
            asc: "1",
            offset: String(offset),
            show_dir: "1",
            limit: String(limit),
            snap: "0",
            natsort: "0",
            record_open_time: "1",
            format: "json",
            fc_mix: "0"
          });
          const r = await basic(`${API_FILE_LISTS[i % API_FILE_LISTS.length]}?${q}`);
          if (String(r.cid) !== dirId) break;
          for (const fi of r.data ?? []) out.push(toObj(fi));
          offset = Number(r.offset) + limit;
          if (offset >= Number(r.count)) break;
        }
        return out;
      },
      async link(file) {
        await waitLimit();
        const pickCode = String(file.extra?.pickCode ?? "");
        if (!pickCode) throw new DriverError("NOT_FOUND", "empty pickcode");
        const key = generateKey();
        const data = encode(new TextEncoder().encode(JSON.stringify({ pickcode: pickCode })), key);
        const r = await basic(`${API_DOWNLOAD}?t=${Math.floor(Date.now() / 1e3)}`, { form: { data } });
        if (typeof r.data !== "string") throw new DriverError("UPSTREAM", "unexpected downurl response");
        const info = JSON.parse(new TextDecoder().decode(decode(r.data, key)));
        const first = Object.values(info)[0];
        if (!first) throw new DriverError("UPSTREAM", "unexpected error");
        if (Number(first.file_size) < 0 || !first.url || !first.url.url) throw new DriverError("UPSTREAM", "can not get download URL");
        const cookies = [cookieHeader, ...r._res.headers.getSetCookie().map((s) => s.split(";")[0].trim())].filter(Boolean);
        return { url: first.url.url, headers: { "User-Agent": ua(), Cookie: cookies.join("; ") } };
      },
      async mkdir(parent, name) {
        await waitLimit();
        await basic(API_DIR_ADD, { form: { pid: id(parent), cname: name } });
      },
      async move(obj, dst) {
        await waitLimit();
        await basic(API_FILE_MOVE, { form: { pid: id(dst), "fid[0]": id(obj) } });
      },
      async rename(obj, newName) {
        await waitLimit();
        const fid = id(obj);
        await basic(API_FILE_RENAME, { form: { fid, file_name: newName, [`files_new_name[${fid}]`]: newName } });
      },
      async copy(obj, dst) {
        await waitLimit();
        await basic(API_FILE_COPY, { form: { pid: id(dst), "fid[0]": id(obj) } });
      },
      async remove(obj) {
        await waitLimit();
        await basic(API_FILE_DELETE, { form: { "fid[0]": id(obj) } });
      },
      async put(dir, file) {
        await waitLimit();
        const dirId = id(dir);
        const { sizeLimit } = await uploadAvailable();
        const ab = await new Response(file.stream).arrayBuffer();
        const buf = new Uint8Array(ab);
        if (sizeLimit && buf.byteLength > sizeLimit) throw new DriverError("FORBIDDEN", "upload reach the limit");
        const preHash = (await sha1Hex(buf.subarray(0, Math.min(PRE_HASH_SIZE, buf.byteLength)))).toUpperCase();
        const fullHash = (await sha1Hex(ab)).toUpperCase();
        const init = await rapidUpload(buf, file.name, dirId, preHash, fullHash);
        const status = Number(init.status);
        if (status === 2) return;
        if (status !== 1) throw new DriverError("UPSTREAM", "unexpected error");
        const tok = await call(API_OSS_TOKEN);
        if (String(tok.StatusCode) !== "200") throw new DriverError("UPSTREAM", `get oss token failed: ${tok._raw.slice(0, 200)}`);
        const res = await ossRequest(ctx.fetch, {
          endpoint: OSS_ENDPOINT,
          bucket: String(init.bucket),
          object: String(init.object),
          method: "PUT",
          creds: { accessKeyId: tok.AccessKeyID, accessKeySecret: tok.AccessKeySecret, securityToken: tok.SecurityToken },
          headers: {
            "content-type": "application/octet-stream",
            "x-oss-callback": toBase64(new TextEncoder().encode(String(init.callback?.callback ?? ""))),
            "x-oss-callback-var": toBase64(new TextEncoder().encode(String(init.callback?.callback_var ?? ""))),
            "user-agent": OSS_USER_AGENT
          },
          body: buf
        });
        const text = await res.text();
        let result;
        try {
          result = JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", `upload callback: ${text.slice(0, 200)}`);
        }
        if (!result.state) throw apiError(Number(result.errno) || Number(result.errNo) || 0, text);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "115 Cloud through its web API, logged in with a cookie or a scanned QR code.": "通过网页版 API 访问 115 网盘，使用 Cookie 或扫码登录。", "one of QR code token and cookie required. Format: `UID=...;CID=...;SEID=...;KID=...`": "二维码 Token 和 Cookie 二选一必填。格式：`UID=...;CID=...;SEID=...;KID=...`", "QR code token": "二维码 Token", "one of QR code token and cookie required. The `uid` of a 115 login QR code that has already been scanned and confirmed; it is exchanged for a cookie on first use.": "二维码 Token 和 Cookie 二选一必填。填写已扫码并确认的 115 登录二维码的 `uid`，首次使用时会自动换成 Cookie。", "QR code source": "扫码设备类型", "select the QR code device, default linux": "扫码时使用的设备类型，默认为 linux", "web": "网页 (web)", "android": "安卓 (android)", "ios": "iOS (ios)", "tv": "电视 (tv)", "alipaymini": "支付宝小程序 (alipaymini)", "wechatmini": "微信小程序 (wechatmini)", "qandroid": "安卓平板 (qandroid)", "Page size": "每页数量", "list api per page size of 115 driver": "115 驱动列目录时，每页返回的数量", "Limit rate": "请求限速", "limit all api request rate ([limit]r/1s)": "限制所有 API 的请求频率（每秒 [limit] 次）", "Root folder id": "根文件夹 ID" }, "en": { "115网盘": "115 Cloud" } };
var entry_default = src_default;
export {
  entry_default as default
};
