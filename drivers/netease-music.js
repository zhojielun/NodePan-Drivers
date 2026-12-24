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
var notFound = (what = "object") => new DriverError("NOT_FOUND", `${what} not found`);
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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/netease-music/src/crypto.ts
var enc2 = new TextEncoder();
var LINUXAPI_KEY = "rFgB&h#%2?^eDg:Q";
var IV = "0102030405060708";
var PRESET_KEY = "0CoJUm6Qyw8W8jud";
var RSA_E = 65537n;
var RSA_N = BigInt(
  "0xE0B509F6259DF8642DBC35662901477DF22677EC152B5FF68ACE615BB7B725152B3AB17A876AEA8A5AA76D2E417629EC4EE341F56135FCCF695280104E0312ECBDA92557C93870114AF6C9D05C4F7F0C3685B7A46BEE255932575CCE10B424D813CFE4875D3E82047B97DDEF52741D546B8E289DC6935B3ECE0462DB0A22B8E7"
);
var STD_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function goJson(v) {
  return JSON.stringify(
    v,
    (_k, val) => val && typeof val === "object" && !Array.isArray(val) ? Object.fromEntries(Object.keys(val).sort().map((k) => [k, val[k]])) : val
  );
}
var aesKey = (key, mode) => crypto.subtle.importKey("raw", enc2.encode(key), { name: mode }, false, ["encrypt"]);
async function aesCbc(data, key, iv) {
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: enc2.encode(iv) }, await aesKey(key, "AES-CBC"), data));
}
async function aesEcb(data, key) {
  const k = await aesKey(key, "AES-CBC");
  const pad = 16 - data.length % 16;
  const src = new Uint8Array(data.length + pad);
  src.set(data);
  src.fill(pad, data.length);
  const out = new Uint8Array(src.length);
  const zero = new Uint8Array(16);
  for (let i = 0; i < src.length; i += 16) {
    const block = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: zero }, k, src.slice(i, i + 16)));
    out.set(block.subarray(0, 16), i);
  }
  return out;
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
function rsaEncrypt(key) {
  const m = BigInt("0x" + toHex(enc2.encode(key)));
  const h = modPow(m, RSA_E, RSA_N).toString(16);
  return h.length % 2 ? "0" + h : h;
}
async function weapi(data) {
  const rnd = crypto.getRandomValues(new Uint8Array(16));
  const secret = Array.from(rnd, (b) => STD_CHARS[b % 62]).join("");
  const reversed = [...secret].reverse().join("");
  const first = toBase64(await aesCbc(enc2.encode(goJson(data)), PRESET_KEY, IV));
  return {
    params: toBase64(await aesCbc(enc2.encode(first), reversed, IV)),
    encSecKey: rsaEncrypt(secret)
  };
}
async function linuxapi(data) {
  return { eparams: toHex(await aesEcb(enc2.encode(goJson(data)), LINUXAPI_KEY)).toUpperCase() };
}

// plugins/netease-music/src/tags.ts
var latin1 = { decode: (b) => String.fromCharCode(...b) };
var utf8 = new TextDecoder("utf-8");
var utf16le = new TextDecoder("utf-16le");
var utf16be = { decode: (b) => utf16le.decode(b.slice(0, b.length & ~1).map((_, i, a) => a[i ^ 1])) };
function decodeText(b) {
  if (b.length === 0) return "";
  const body = b.subarray(1);
  let s;
  switch (b[0]) {
    case 1:
      s = body[0] === 254 && body[1] === 255 ? utf16be.decode(body.subarray(2)) : utf16le.decode(body[0] === 255 ? body.subarray(2) : body);
      break;
    case 2:
      s = utf16be.decode(body);
      break;
    case 3:
      s = utf8.decode(body);
      break;
    default:
      s = latin1.decode(body);
  }
  return s.replace(/\0[\s\S]*$/, "").trim();
}
var syncsafe = (b, o) => (b[o] & 127) << 21 | (b[o + 1] & 127) << 14 | (b[o + 2] & 127) << 7 | b[o + 3] & 127;
var be32 = (b, o) => (b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3]) >>> 0;
var le32 = (b, o) => (b[o] | b[o + 1] << 8 | b[o + 2] << 16 | b[o + 3] << 24) >>> 0;
function id3v2(b) {
  if (b.length < 10 || latin1.decode(b.subarray(0, 3)) !== "ID3") return null;
  const ver = b[3];
  const end = Math.min(b.length, 10 + syncsafe(b, 6));
  let o = 10;
  if (b[5] & 64 && ver >= 3) o += ver === 4 ? syncsafe(b, o) : be32(b, o) + 4;
  const ids = ver === 2 ? { TT2: "title", TP1: "artist", TAL: "album" } : { TIT2: "title", TPE1: "artist", TALB: "album" };
  const out = { title: "", artist: "", album: "" };
  const idLen = ver === 2 ? 3 : 4;
  const hdr = ver === 2 ? 6 : 10;
  while (o + hdr <= end) {
    const id = latin1.decode(b.subarray(o, o + idLen));
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const size = ver === 2 ? b[o + 3] << 16 | b[o + 4] << 8 | b[o + 5] : ver === 4 ? syncsafe(b, o + 4) : be32(b, o + 4);
    const key = ids[id];
    if (key) out[key] = decodeText(b.subarray(o + hdr, Math.min(end, o + hdr + size)));
    o += hdr + size;
  }
  return out;
}
function id3v1(b) {
  if (b.length < 128) return null;
  const t = b.subarray(b.length - 128);
  if (latin1.decode(t.subarray(0, 3)) !== "TAG") return null;
  const f = (s) => latin1.decode(t.subarray(s, s + 30)).replace(/\0[\s\S]*$/, "").trim();
  return { title: f(3), artist: f(33), album: f(63) };
}
function flac(b) {
  if (b.length < 4 || latin1.decode(b.subarray(0, 4)) !== "fLaC") return null;
  let o = 4;
  for (; ; ) {
    if (o + 4 > b.length) return null;
    const last = b[o] & 128;
    const type = b[o] & 127;
    const len = b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3];
    o += 4;
    if (type === 4) {
      const out = { title: "", artist: "", album: "" };
      let p = o + 4 + le32(b, o);
      const n = le32(b, p);
      p += 4;
      for (let i = 0; i < n && p + 4 <= o + len; i++) {
        const l = le32(b, p);
        const [k, ...v] = utf8.decode(b.subarray(p + 4, p + 4 + l)).split("=");
        const key = k.toLowerCase();
        if ((key === "title" || key === "artist" || key === "album") && !out[key]) out[key] = v.join("=");
        p += 4 + l;
      }
      return out;
    }
    if (last) return null;
    o += len;
  }
}
function readTags(b) {
  try {
    return id3v2(b) ?? flac(b) ?? id3v1(b);
  } catch {
    return null;
  }
}

// plugins/netease-music/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var LINUX_UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36";
var API_RE = /\/\w*api\//g;
var NOS_BUCKET = "jd-musicrep-privatecloud-audio-public";
function getCookie(cookie, name) {
  return new RegExp(name + "=([^(;|$)]+)").exec(cookie)?.[1] ?? "";
}
var lrcName = (fileName) => fileName.split(".")[0] + ".lrc";
var src_default = defineDriver({
  manifest: {
    name: "netease-music",
    displayName: "网易云音乐",
    version: "1.0.0",
    sdk: 1,
    description: "NetEase Cloud Music (网易云音乐) personal cloud disk (音乐云盘).",
    openlist: ["NeteaseMusic"],
    capabilities: { remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "cookie",
        label: "Cookie",
        type: "text",
        secret: true,
        required: true,
        help: "Cookie of a logged-in music.163.com browser session; must contain `MUSIC_U` and `__csrf`."
      },
      { key: "songLimit", label: "Song limit", type: "number", default: 200, help: "only get 200 songs by default" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    async function request(url, method, opt = {}) {
      const headers = { "user-agent": UA, ...opt.headers };
      const cookies = [c.cookie, ...Object.entries(opt.cookies ?? {}).map(([k, v]) => `${k}=${v}`)].filter(Boolean);
      headers.cookie = cookies.join("; ");
      if (url.includes("music.163.com")) headers.referer = "https://music.163.com";
      let data = opt.data ?? {};
      if (opt.crypto === "weapi") {
        data = await weapi(data);
        url = url.replace(API_RE, "/weapi/");
      } else if (opt.crypto === "linuxapi") {
        data = await linuxapi({ url: url.replace(API_RE, "/api/"), method, params: data });
        headers["user-agent"] = LINUX_UA;
        url = "https://music.163.com/api/linux/forward";
      }
      let body;
      if (method === "POST") {
        if (opt.body !== void 0) body = opt.body;
        else {
          body = new URLSearchParams(data).toString();
          headers["content-type"] = "application/x-www-form-urlencoded";
        }
      }
      const res = await ctx.fetch(url, { method, headers, body });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
      }
      if (typeof json?.code === "number" && json.code !== 200) {
        const msg = `${json.code}: ${json.message || json.msg || "request failed"}`;
        if (json.code === 301) throw new DriverError("UNAUTHORIZED", msg);
        if (json.code === 404) throw new DriverError("NOT_FOUND", msg);
        if (json.code === 405) throw new DriverError("RATE_LIMITED", msg);
        throw new DriverError("UPSTREAM", msg);
      }
      return json;
    }
    async function songs() {
      const r = await request("https://music.163.com/weapi/v1/cloud/get", "POST", {
        crypto: "weapi",
        data: { limit: String(Math.trunc(Number(c.songLimit) || 200)), offset: "0" },
        cookies: { os: "pc" }
      });
      return r.data ?? [];
    }
    const songObj = (f) => ({
      id: String(f.songId),
      name: f.fileName,
      size: f.fileSize,
      isDir: false,
      modified: f.addTime,
      mime: mimeFromName(f.fileName),
      thumb: f.simpleSong?.al?.picUrl || void 0
    });
    async function lyric(songId) {
      const r = await request("https://music.163.com/api/song/lyric?_nmclfl=1", "POST", {
        data: { id: songId, tv: "-1", lv: "-1", rv: "-1", kv: "-1" },
        cookies: { os: "ios" }
      });
      return String(r.lrc?.lyric ?? "");
    }
    async function allocToken(md5, filename, ext, bucket = "") {
      const r = await request("https://music.163.com/weapi/nos/token/alloc", "POST", {
        crypto: "weapi",
        data: { bucket, local: "false", type: "audio", nos_product: "3", filename, md5, ext }
      });
      return { resourceId: String(r.result?.resourceId ?? ""), objectKey: String(r.result?.objectKey ?? ""), token: String(r.result?.token ?? "") };
    }
    const driver = {
      async init() {
        if (!getCookie(c.cookie, "__csrf") || !getCookie(c.cookie, "MUSIC_U")) {
          throw new DriverError("INVALID_CONFIG", "cookie must contain __csrf and MUSIC_U");
        }
      },
      async root() {
        return { id: "", name: "", size: 0, isDir: true };
      },
      async list() {
        return (await songs()).map(songObj);
      },
      async get(path) {
        const fragments = path.split("/");
        if (fragments.length !== 2 || !fragments[1]) return null;
        const name = fragments[1];
        const list = await songs();
        if (name.endsWith(".lrc")) {
          const song2 = list.find((f) => lrcName(f.fileName) === name);
          if (!song2) return null;
          const text = await lyric(String(song2.songId));
          return {
            id: String(song2.songId),
            name,
            size: new TextEncoder().encode(text).length,
            isDir: false,
            mime: "text/plain",
            extra: { lyric: text }
          };
        }
        const song = list.find((f) => f.fileName === name);
        return song ? songObj(song) : null;
      },
      async link(file) {
        if (!file.id) throw notFound("song");
        if (typeof file.extra?.lyric === "string") {
          const bytes2 = new TextEncoder().encode(file.extra.lyric);
          return { body: new Response(bytes2).body, size: bytes2.length, contentType: "text/plain; charset=utf-8" };
        }
        const r = await request("https://music.163.com/api/song/enhance/player/url", "POST", {
          crypto: "linuxapi",
          data: { ids: `[${file.id}]`, br: "999000" },
          cookies: { os: "pc" }
        });
        const url = r.data?.[0]?.url;
        if (!url) throw notFound("song url");
        return { url };
      },
      async remove(obj) {
        await request("https://music.163.com/weapi/cloud/del", "POST", {
          crypto: "weapi",
          data: { songIds: `[${obj.id}]` }
        });
      },
      async put(_dir, file) {
        const buf = new Uint8Array(await new Response(file.stream).arrayBuffer());
        const md5 = await md5Hex(buf);
        const size = String(buf.length);
        const filename = file.name;
        const ext = (file.mime || mimeFromName(file.name)).endsWith("flac") ? "flac" : "mp3";
        const tags = readTags(buf);
        const meta = {
          name: tags?.title || filename,
          artist: tags?.artist || "未知艺术家",
          album: tags?.album || "未知专辑"
        };
        const check = await request("https://interface.music.163.com/api/cloud/upload/check", "POST", {
          crypto: "weapi",
          data: { ext: "", songId: "0", version: "1", bitrate: "999000", length: size, md5 },
          cookies: { os: "pc", appver: "2.9.7" }
        });
        const songId = String(check.songId ?? "");
        const token = await allocToken(md5, filename, ext);
        if (check.needUpload) {
          const upToken = await allocToken(md5, filename, ext, NOS_BUCKET);
          const hosts = await request(`https://wanproxy.127.net/lbs?version=1.0&bucketname=${NOS_BUCKET}`, "GET");
          const host = hosts.upload?.[0];
          if (!host) throw new DriverError("UPSTREAM", "no NOS upload host");
          const objectKey = upToken.objectKey.replace(/\//g, "%2F");
          await request(`${host}/${NOS_BUCKET}/${objectKey}?offset=0&complete=true&version=1.0`, "POST", {
            body: buf,
            headers: { "x-nos-token": upToken.token, "content-type": "audio/mpeg", "content-md5": md5 }
          });
        }
        const info = await request("https://music.163.com/api/upload/cloud/info/v2", "POST", {
          crypto: "weapi",
          data: {
            md5,
            filename,
            song: meta.name,
            album: meta.album,
            artist: meta.artist,
            songid: songId,
            resourceId: token.resourceId,
            bitrate: "999000"
          }
        });
        await request("https://interface.music.163.com/api/cloud/pub/v2", "POST", {
          crypto: "weapi",
          data: { songid: String(info.songId ?? "") }
        });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "NetEase Cloud Music (网易云音乐) personal cloud disk (音乐云盘).": "网易云音乐的个人音乐云盘。", "Cookie of a logged-in music.163.com browser session; must contain `MUSIC_U` and `__csrf`.": "已登录 music.163.com 的浏览器 Cookie，必须包含 `MUSIC_U` 和 `__csrf`。", "Song limit": "歌曲数量上限", "only get 200 songs by default": "默认只获取 200 首歌曲" }, "en": { "网易云音乐": "NetEase Cloud Music", "NetEase Cloud Music (网易云音乐) personal cloud disk (音乐云盘).": "NetEase Cloud Music personal cloud disk." } };
var entry_default = src_default;
export {
  entry_default as default
};
