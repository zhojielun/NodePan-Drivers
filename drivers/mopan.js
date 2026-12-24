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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/mopan/src/crypto.ts
var ZERO_IV = new Uint8Array(16);
var importAes = (key) => crypto.subtle.importKey("raw", key, "AES-CBC", false, ["encrypt", "decrypt"]);
async function encryptBlock(k, block) {
  return new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: ZERO_IV }, k, block)).subarray(0, 16);
}
async function aesEcbEncrypt(key, data) {
  const k = await importAes(key);
  const pad = 16 - data.length % 16;
  const padded = new Uint8Array(data.length + pad);
  padded.set(data);
  padded.fill(pad, data.length);
  const out = new Uint8Array(padded.length);
  for (let i = 0; i < padded.length; i += 16) out.set(await encryptBlock(k, padded.slice(i, i + 16)), i);
  return out;
}
async function aesEcbDecrypt(key, data) {
  if (data.length === 0 || data.length % 16) throw new Error("invalid ciphertext length");
  const k = await importAes(key);
  const last = data.subarray(data.length - 16);
  const padBlock = new Uint8Array(16);
  for (let i = 0; i < 16; i++) padBlock[i] = 16 ^ last[i];
  const ct = new Uint8Array(data.length + 16);
  ct.set(data);
  ct.set(await encryptBlock(k, padBlock), data.length);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: ZERO_IV }, k, ct));
  for (let i = 16; i < pt.length; i++) pt[i] ^= data[i - 16];
  const n = pt[pt.length - 1];
  return pt.subarray(0, pt.length - (n >= 1 && n <= 16 ? n : 0));
}
function bytesToBig(b) {
  let r = 0n;
  for (const x of b) r = r << 8n | BigInt(x);
  return r;
}
function bigToBytes(n, len) {
  const out = new Uint8Array(len);
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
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
var keyCache = /* @__PURE__ */ new Map();
function publicKey(spkiB64) {
  let p = keyCache.get(spkiB64);
  if (!p) {
    p = (async () => {
      const k = await crypto.subtle.importKey("spki", fromBase64(spkiB64), { name: "RSA-OAEP", hash: "SHA-256" }, true, ["encrypt"]);
      const jwk = await crypto.subtle.exportKey("jwk", k);
      const nb = fromBase64(jwk.n);
      return { n: bytesToBig(nb), e: bytesToBig(fromBase64(jwk.e)), len: nb[0] === 0 ? nb.length - 1 : nb.length };
    })();
    keyCache.set(spkiB64, p);
  }
  return p;
}
async function rsaEncryptPkcs1(spkiB64, msg) {
  const { n, e, len } = await publicKey(spkiB64);
  if (msg.length > len - 11) throw new Error("message too long for RSA key");
  const em = new Uint8Array(len);
  em[1] = 2;
  const ps = em.subarray(2, len - msg.length - 1);
  crypto.getRandomValues(ps);
  for (let i = 0; i < ps.length; i++) while (ps[i] === 0) ps[i] = crypto.getRandomValues(new Uint8Array(1))[0];
  em.set(msg, len - msg.length);
  return bigToBytes(modPow(bytesToBig(em), e, n), len);
}

// plugins/mopan/src/index.ts
var PROXY = "https://mopan.sc.189.cn/mopanproxy";
var FAMILY = `${PROXY}/family`;
var AUTH = `${PROXY}/auth`;
var PUBLIC_KEY_V2 = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAgRb5UBbJFi3DFnxMxqqWZ0waO5a+dXLih6g47tT8H0ie+uYT3L7nte63Cm04KX7HRovmN6zHI60m/gg6gukvqYqUtf3R2tP0i8T3KtWSZFjGqcDFLF2yvj3ntZUwU0/O3wZT3CbxOz2YoA6YXzc0MlAjc8tu/YpBxN5CsO9auiaVSODiCNiUCFqEGBiHvQiRsX08bTOfSaTPw3SEavO24tknjAUahP/++uz2JOgLTN+zY0nmhRZD3ArrPM84dtrldByc7g2kCwxSU3OsCpYuBZ8Po/Q/09p+Xpz2YP9dBGNnFR3sHIQcNA2Fj/nyNLRNw7FnWAcRwOvQhl8hNqC40wIDAQAB";
var PUBLIC_KEY_V1 = "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzDzuXrkkYjcb0N2/oiZXxNNaYM0PKPZE0aXeCJWo/VBSFE3+Q/1m5u1hI7y6U6OP8Kj5w6BStHU4lqs3/OOWG8GYKqGD6pz+b8Vp6m22lk8/7lL9375w2siAz+xSWwovAIKTfbMRwUsmJWoGI2vxrwok6jJoWacP6GcsI335cD7fNsHSOFYTb7SCjKWvAowsHhAWu7W8oP7bB3HE3Xth6Wy/gbZl/4Hp9rJU8w44/1Hc6O+uzfw4ZNtE0E4cIsK40XifW5SSokpCQkIlPNKHRuzjIuGQRbCjvl682M/DixSouc4whOcOB6Rf102p2XaKvrmmT1OXCA4dFkRa5rjApQIDAQAB";
var DEVICE_KEYS = [
  "deviceNo",
  "mp_remoteType",
  "mp_remoteChannel",
  "mp_version",
  "mp_version_code",
  "mp_deviceSerialNum",
  "mp_manufcaturer",
  "mp_model",
  "mp_os",
  "mp_osVersion",
  "mp_osVersion2"
];
var defaultDevice = () => ({
  deviceNo: "1104a897925070c638d",
  mp_remoteType: "3",
  mp_remoteChannel: "100",
  mp_version: "1.1.202",
  mp_version_code: 145,
  mp_deviceSerialNum: crypto.randomUUID().replace(/-/g, ""),
  mp_manufcaturer: "Windows端",
  mp_model: "",
  mp_os: "windows",
  mp_osVersion: "31",
  mp_osVersion2: "12"
});
function stableStringify(v) {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v).sort().filter((k) => v[k] !== void 0).map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(",")}}`;
  return JSON.stringify(v);
}
function parseTime(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s ?? "");
  if (!m) return void 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 8 * 36e5;
}
function versionGte(a, b) {
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0;
  }
  return true;
}
var MoError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
  code;
};
var src_default = defineDriver({
  manifest: {
    name: "mopan",
    displayName: "魔盘",
    version: "1.0.0",
    sdk: 1,
    description: "MoPan (mopan.sc.189.cn). Warning: the service may store your password in clear text.",
    openlist: ["MoPan"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "phone", label: "Phone", type: "string", required: true },
      { key: "password", label: "Password", type: "password", required: true },
      {
        key: "smsCode",
        label: "SMS code",
        type: "string",
        help: "input 'send' send sms; save, then enter the received code and save again"
      },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "", help: 'Empty = the "/文件" folder' },
      { key: "cloudId", label: "Cloud id", type: "string", help: "Shared cloud space id; empty = personal space" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "filename",
        options: ["filename", "filesize", "lastOpTime"].map((v) => ({ label: v, value: v }))
      },
      { key: "orderDirection", label: "Order direction", type: "select", default: "asc", options: ["asc", "desc"].map((v) => ({ label: v, value: v })) },
      { key: "deviceInfo", label: "Device info", type: "text", help: "JSON device info; generated automatically when empty" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let device = defaultDevice();
    let rootId = c.rootFolderId;
    let relogging = null;
    const share = (j) => c.cloudId ? { ...j, source: 2, cloudId: c.cloudId } : j;
    async function rawRequest(url, data, auth) {
      const key = crypto.randomUUID().slice(0, 16);
      const keyBytes = new TextEncoder().encode(key);
      const version = String(device.mp_version ?? "");
      const deviceJson = `{${DEVICE_KEYS.map((k) => `${JSON.stringify(k)}:${JSON.stringify(device[k] ?? (k === "mp_version_code" ? 0 : ""))}`).join(",")}}`;
      const headers = {
        authorization: auth,
        remoteInfo: toBase64(await aesEcbEncrypt(keyBytes, new TextEncoder().encode(deviceJson))),
        "user-agent": "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30"
      };
      if (versionGte(version, "1.1.202")) {
        headers.version = version;
        headers["encrypted-key"] = toBase64(await rsaEncryptPkcs1(PUBLIC_KEY_V2, keyBytes));
      } else {
        headers["encrypted-key"] = toBase64(await rsaEncryptPkcs1(PUBLIC_KEY_V1, keyBytes));
      }
      let body;
      if (data) {
        headers["content-type"] = "application/json";
        body = toBase64(await aesEcbEncrypt(keyBytes, new TextEncoder().encode(stableStringify(data))));
      }
      const res = await ctx.fetch(url, { method: "POST", headers, body });
      let text = await res.text();
      if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
        text = new TextDecoder().decode(await aesEcbDecrypt(keyBytes, fromBase64(text.slice(1, -1))));
      }
      let r = {};
      try {
        r = JSON.parse(text.replace(/([:\[,]\s*)(-?\d{16,})(?=\s*[,}\]])/g, '$1"$2"'));
      } catch {
        if (res.status !== 401 && !res.ok) throw errorFromStatus(res.status, text.slice(0, 200));
      }
      const code = res.status === 401 ? 401 : Number(r.code ?? 0);
      if (code !== 200) throw new MoError(code, `Code:${code}, Message:${r.message ?? ""}`);
      return r.data;
    }
    async function login() {
      let resp;
      try {
        if (c.smsCode) {
          resp = await rawRequest(`${AUTH}/through/login/sms`, { phone: c.phone, smsCode: c.smsCode }, "");
        } else {
          const time = Date.now();
          const random = Math.fround(Math.random()).toFixed(20);
          const sign = await md5Hex(`${c.phone}${c.password}${time}${random}`);
          resp = await rawRequest(`${AUTH}/through/login/pwd`, { phone: c.phone, password: c.password, random, time, sign }, "");
        }
      } catch (e) {
        throw new DriverError("UNAUTHORIZED", `login failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        if (c.smsCode) await ctx.saveConfig({ smsCode: "" });
      }
      const token = resp.token.startsWith("Bearer") ? resp.token : `Bearer ${resp.token}`;
      const info = await rawRequest(`${FAMILY}/user/info/getUserInfo`, {}, token);
      const session2 = { phone: c.phone, token, userId: info.userId };
      await ctx.state.set("session", session2);
      if (!rootId) {
        for (const r of resp.userCloudStorageRelations ?? []) if (r.path === "/文件") rootId = r.folderId;
        if (rootId) await ctx.saveConfig({ rootFolderId: rootId });
      }
      return session2;
    }
    function relogin() {
      relogging ??= login().finally(() => relogging = null);
      return relogging;
    }
    async function cached() {
      const s = await ctx.state.get("session");
      return s && s.phone === c.phone ? s : null;
    }
    async function session() {
      return await cached() ?? relogin();
    }
    async function api(url, data) {
      const s = await session();
      try {
        return await rawRequest(url, data, s.token);
      } catch (e) {
        if (e instanceof MoError && e.code === 401) {
          const s2 = await relogin();
          return rawRequest(url, data, s2.token).catch((e2) => {
            throw toDriverError(e2);
          });
        }
        throw toDriverError(e);
      }
    }
    function toDriverError(e) {
      if (!(e instanceof MoError)) return e;
      if (e.code === 401) return new DriverError("UNAUTHORIZED", e.message);
      if (e.code === 404) return new DriverError("NOT_FOUND", e.message);
      if (e.code === 403) return new DriverError("FORBIDDEN", e.message);
      return new DriverError("UPSTREAM", e.message);
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const folderObj = (f) => ({
      id: String(f.id),
      name: f.name,
      size: 0,
      isDir: true,
      modified: parseTime(f.lastOpTime),
      created: parseTime(f.createDate)
    });
    const fileObj = (f) => ({
      id: String(f.id),
      name: f.name,
      size: Number(f.size) || 0,
      isDir: false,
      modified: parseTime(f.lastOpTime),
      created: parseTime(f.createDate),
      mime: mimeFromName(f.name),
      thumb: f.icon?.smallUrl || void 0,
      hash: f.md5 ? { md5: f.md5.toLowerCase() } : void 0
    });
    async function task(obj, dst, taskType) {
      const s = await session();
      const owner = c.cloudId || s.userId;
      const source = c.cloudId ? 2 : 1;
      const t = await api(`${FAMILY}/task/status/addTask`, {
        userOrCloudId: owner,
        source,
        taskType,
        targetUserOrCloudId: owner,
        targetSource: source,
        targetType: 1,
        targetFolderId: id(dst),
        taskStatusDetailDTOList: [{ fileId: id(obj), isFolder: obj.isDir, fileName: obj.name }]
      });
      for (let count = 0; count < 5; count++) {
        const st = await api(`${FAMILY}/task/status/checkBatchTask`, {
          taskId: t.taskIdList[0],
          taskType: t.taskType,
          targetType: 1,
          targetFolderId: t.targetFolderId,
          targetSource: source,
          targetUserOrCloudId: owner
        });
        if (st.taskStatus === 2) {
          await api(`${FAMILY}/task/status/cancelBatchTask`, { taskId: st.taskId, taskType: t.taskType });
          throw new DriverError("ALREADY_EXISTS", "file name conflict");
        }
        if (st.taskStatus === 4) return;
        await new Promise((r) => setTimeout(r, 1e3));
      }
    }
    const driver = {
      async init() {
        if (c.deviceInfo?.trim()) {
          try {
            device = { ...device, ...JSON.parse(c.deviceInfo) };
          } catch {
          }
        }
        const deviceStr = JSON.stringify(Object.fromEntries(DEVICE_KEYS.map((k) => [k, device[k]])));
        if (deviceStr !== c.deviceInfo) await ctx.saveConfig({ deviceInfo: deviceStr });
        if (c.smsCode?.includes("send")) {
          await ctx.saveConfig({ smsCode: "" });
          try {
            await rawRequest(`${AUTH}/through/auth/getSmsCode`, { phone: c.phone }, "");
          } catch (e) {
            throw new DriverError("UPSTREAM", `send sms: ${e instanceof Error ? e.message : String(e)}`);
          }
          throw new DriverError("INVALID_CONFIG", "please enter the SMS code");
        }
        if (c.smsCode || !rootId || !await cached()) await relogin();
        if (!rootId) throw new DriverError("INVALID_CONFIG", "root folder id not found; set it manually");
      },
      async root() {
        return { id: rootId, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        for (let page = 1; ; page++) {
          const d = await api(
            `${FAMILY}/file/listFiles`,
            share({
              folderId: id(dir),
              pageNum: String(page),
              source: 1,
              type: 1,
              remark: 60,
              fileType: 0,
              mediaType: 0,
              orderBy: c.orderBy || "filename",
              descending: c.orderDirection === "desc",
              pageSize: "1024",
              mediaAttr: 1,
              iconOption: 1
            })
          );
          const folders = d.fileListAO?.folderList ?? [];
          const files = d.fileListAO?.fileList ?? [];
          if (folders.length + files.length === 0) break;
          for (const f of folders) out.push(folderObj(f));
          for (const f of files) out.push(fileObj(f));
        }
        return out;
      },
      async link(file) {
        const d = await api(
          `${FAMILY}/file/getFileDownloadUrl`,
          share({ fileId: id(file), forcedGet: 0, ifShort: false, limitRate: "10485760", source: 1 })
        );
        if (!d?.downloadUrl) throw new DriverError("UPSTREAM", "no download url returned");
        let url = d.downloadUrl.replace(/&amp;/g, "&").replace("http://", "https://");
        const res = await ctx.fetch(url, { redirect: "manual" });
        await res.body?.cancel();
        if (res.status === 302) url = res.headers.get("location") ?? url;
        return { url };
      },
      async mkdir(parent, name) {
        const f = await api(`${FAMILY}/file/createFolder`, share({ folderName: name, parentFolderId: id(parent), relativePath: "/", source: 1 }));
        return folderObj({ ...f, name: f.name || name });
      },
      async rename(obj, newName) {
        if (obj.isDir) await api(`${FAMILY}/file/renameFolder`, share({ folderId: id(obj), destFolderName: newName, source: 1 }));
        else await api(`${FAMILY}/file/renameFile`, share({ fileId: id(obj), destFileName: newName, source: 1 }));
      },
      move: (obj, dst) => task(obj, dst, "MOVE"),
      copy: (obj, dst) => task(obj, dst, "COPY"),
      async remove(obj) {
        await api(
          `${FAMILY}/recycle/deleteToRecycle`,
          share({ source: 1, type: 1, taskInfos: [{ fileId: id(obj), isFolder: obj.isDir, fileName: obj.name }] })
        );
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "MoPan (mopan.sc.189.cn). Warning: the service may store your password in clear text.": "魔盘（mopan.sc.189.cn）。警告：该服务可能以明文保存你的密码。", "Phone": "手机号", "Password": "密码", "SMS code": "短信验证码", "input 'send' send sms; save, then enter the received code and save again": "输入 'send' 并保存以发送短信，收到后填写验证码并再次保存", "Root folder id": "根文件夹 ID", 'Empty = the "/文件" folder': "留空表示“/文件”文件夹", "Cloud id": "云空间 ID", "Shared cloud space id; empty = personal space": "共享云空间 ID；留空表示个人空间", "Order by": "排序依据", "filename": "文件名", "filesize": "文件大小", "lastOpTime": "最后操作时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Device info": "设备信息", "JSON device info; generated automatically when empty": "JSON 格式的设备信息，留空自动生成" }, "en": { "魔盘": "MoPan", 'Empty = the "/文件" folder': "Empty = the default files folder" } };
var entry_default = src_default;
export {
  entry_default as default
};
