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

// plugins/wopan/src/index.ts
var CLIENT_ID = "1001000021";
var CLIENT_SECRET = "XFmi9GS2hzk98jGX";
var APP_ID = "10000001";
var BASE = "https://panservice.mail.wo.cn";
var DEFAULT_ZONE = "https://tjupload.pan.wo.cn";
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36 Edg/114.0.1823.37";
var IV = new TextEncoder().encode("wNSOYIB1k1DjY5lA");
var PART_SIZE = 8 * 1024 * 1024;
var MIN_TOKEN_LEN = 16;
var SORT = { name_asc: 1, name_desc: 2, size_asc: 3, size_desc: 4, time_asc: 5, time_desc: 6 };
function parseTime(s) {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(s ?? "");
  if (!m) return void 0;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) - 8 * 36e5;
}
function batchNo() {
  return new Date(Date.now() + 8 * 36e5).toISOString().replace(/\D/g, "").slice(0, 14);
}
async function aesKey(raw) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(raw.slice(0, 16)), "AES-CBC", false, ["encrypt", "decrypt"]);
}
var src_default = defineDriver({
  manifest: {
    name: "wopan",
    displayName: "联通云盘",
    version: "1.0.0",
    sdk: 1,
    description: "China Unicom WoPan (pan.wo.cn).",
    openlist: ["WoPan"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        help: "Provide a refresh token or an access token (at least 16 characters). Copy them from the pan.wo.cn web storage after logging in (SMS login cannot run headless)."
      },
      { key: "familyId", label: "Family id", type: "string", help: "Keep it empty if you want to use your personal drive" },
      {
        key: "sortRule",
        label: "Sort rule",
        type: "select",
        default: "name_asc",
        options: Object.keys(SORT).map((v) => ({ label: v, value: v }))
      },
      {
        key: "accessToken",
        label: "Access token",
        type: "password",
        help: "Optional when a refresh token is provided; it is refreshed automatically when missing or too short"
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const spaceType = () => c.familyId ? "1" : "0";
    const userKey = aesKey(CLIENT_SECRET);
    let tokenKey = null;
    let refreshing = null;
    let fileTypes = null;
    let zoneUrl = "";
    let defaultFamilyId = "";
    function keyFor(channel) {
      if (channel === "api-user") return userKey;
      const t = c.accessToken ?? "";
      if (t.length < MIN_TOKEN_LEN) throw new DriverError("UNAUTHORIZED", "invalid access token");
      if (tokenKey?.token !== t) tokenKey = { token: t, key: aesKey(t) };
      return tokenKey.key;
    }
    async function encrypt(channel, param) {
      const data = new TextEncoder().encode(JSON.stringify(param));
      const out = await crypto.subtle.encrypt({ name: "AES-CBC", iv: IV }, await keyFor(channel), data);
      return toBase64(out);
    }
    async function decrypt(channel, b64) {
      const out = await crypto.subtle.decrypt({ name: "AES-CBC", iv: IV }, await keyFor(channel), fromBase64(b64));
      return new TextDecoder().decode(out);
    }
    async function header(channel, key) {
      const resTime = Date.now();
      const reqSeq = 1e5 + Math.floor(Math.random() * 8999);
      const version = "";
      const sign = await md5Hex(`${key}${resTime}${reqSeq}${channel}${version}`);
      return { key, resTime, reqSeq, channel, sign, version };
    }
    async function request(channel, key, param, other, retry = true) {
      const body = param === null ? other : { ...other, param: await encrypt(channel, param) };
      const headers = {
        "content-type": "application/json",
        accept: "application/json",
        origin: "https://pan.wo.cn",
        referer: "https://pan.wo.cn/",
        "user-agent": UA
      };
      if (c.accessToken) headers.accesstoken = c.accessToken;
      const res = await ctx.fetch(`${BASE}/${channel}/dispatcher`, {
        method: "POST",
        headers,
        body: JSON.stringify({ header: await header(channel, key), body })
      });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status, `${key}: ${text.slice(0, 300)}`);
      let r;
      try {
        r = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `${key}: invalid response`);
      }
      if (r.STATUS !== "200") throw new DriverError("UPSTREAM", `${key}: status ${r.STATUS}, msg: ${r.MSG}`);
      if (r.RSP?.RSP_CODE !== "0000") {
        if (channel !== "api-user" && retry && c.refreshToken) {
          await refreshToken();
          return request(channel, key, param, other, false);
        }
        throw new DriverError("UPSTREAM", `${key}: rsp_code ${r.RSP?.RSP_CODE}, ${r.RSP?.RSP_DESC ?? ""}`);
      }
      const data = r.RSP.DATA;
      if (typeof data === "string") return JSON.parse(await decrypt(channel, data));
      return data;
    }
    const wohome = (key, param, other = { secret: true }) => request("wohome", key, param, other);
    function refreshToken() {
      refreshing ??= (async () => {
        if (!c.refreshToken) throw new DriverError("UNAUTHORIZED", "access token expired and no refresh token configured");
        const r = await request(
          "api-user",
          "AppRefreshToken",
          { refreshToken: c.refreshToken, clientSecret: CLIENT_SECRET },
          { clientId: CLIENT_ID, secret: true }
        ).catch((e) => {
          throw new DriverError("UNAUTHORIZED", `refresh access token: ${DriverError.from(e).detail}`);
        });
        if (!r.access_token || r.access_token.length < MIN_TOKEN_LEN)
          throw new DriverError("UNAUTHORIZED", "refresh access token: the server returned an invalid access token");
        await ctx.saveConfig({ accessToken: r.access_token, refreshToken: r.refresh_token || c.refreshToken });
      })().finally(() => refreshing = null);
      return refreshing;
    }
    async function fileType(name) {
      const i = name.lastIndexOf(".");
      if (i < 0) return "5";
      if (!fileTypes) {
        try {
          fileTypes = (await wohome("ClassifyRule", {}, { key: true })).fileTypes ?? {};
        } catch {
          return "5";
        }
      }
      return fileTypes[name.slice(i + 1)]?.type ?? "5";
    }
    const toObj = (f) => {
      const isDir = f.type === 0;
      return {
        id: f.id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: parseTime(f.createTime),
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: f.thumbUrl || void 0,
        extra: { fid: f.fid }
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const lists = (o) => ({ dirList: o.isDir ? [id(o)] : [], fileList: o.isDir ? [] : [id(o)] });
    async function listAll(dirId) {
      const out = [];
      const pageSize = 100;
      for (let pageNum = 0; ; pageNum++) {
        const param = {
          spaceType: spaceType(),
          parentDirectoryId: dirId,
          pageNum,
          pageSize,
          sortRule: SORT[c.sortRule] ?? 1,
          clientId: CLIENT_ID
        };
        if (c.familyId) param.familyId = c.familyId;
        const data = await wohome("QueryAllFiles", param);
        const files = data.files ?? [];
        for (const f of files) out.push(toObj(f));
        if (files.length < pageSize) break;
      }
      return out;
    }
    async function rename(obj, newName) {
      const type = obj.isDir ? 0 : 1;
      const param = {
        spaceType: spaceType(),
        type,
        fileType: type === 0 ? "0" : await fileType(newName),
        id: id(obj),
        name: newName,
        clientId: CLIENT_ID
      };
      if (c.familyId) param.familyId = c.familyId;
      await wohome("RenameFileOrDirectory", param);
    }
    async function transfer(key, obj, dst) {
      const param = {
        targetDirId: id(dst),
        sourceType: spaceType(),
        targetType: spaceType(),
        ...lists(obj),
        secret: false,
        clientId: CLIENT_ID
      };
      if (c.familyId) {
        param.fromFamilyId = c.familyId;
        param.familyId = c.familyId;
      }
      await wohome(key, param);
    }
    async function remove(obj) {
      await wohome("DeleteFile", { spaceType: spaceType(), vipLevel: "0", ...lists(obj), clientId: CLIENT_ID });
    }
    async function upload(dir, name, size, mime, stream) {
      const fileInfo = {
        spaceType: spaceType(),
        directoryId: id(dir),
        batchNo: batchNo(),
        fileName: name,
        fileSize: size,
        fileType: await fileType(name)
      };
      if (c.familyId) fileInfo.familyId = c.familyId;
      const fileInfoStr = await encrypt("wohome", fileInfo);
      const totalPart = Math.max(1, Math.floor(size / PART_SIZE));
      const uniqueId = String(Date.now());
      const reader = stream.getReader();
      let pending = null;
      async function readN(n) {
        const buf = new Uint8Array(n);
        let got = 0;
        while (got < n) {
          let chunk = pending;
          pending = null;
          if (!chunk) {
            const r = await reader.read();
            if (r.done) throw new DriverError("UPSTREAM", "upload stream ended early");
            chunk = r.value;
          }
          const take = Math.min(n - got, chunk.length);
          buf.set(chunk.subarray(0, take), got);
          got += take;
          if (take < chunk.length) pending = chunk.subarray(take);
        }
        return buf;
      }
      let fid = "";
      let done = 0;
      for (let partIndex = 1; partIndex <= totalPart; partIndex++) {
        const partSize = partIndex === totalPart ? size - done : PART_SIZE;
        const data = await readN(partSize);
        const fd = new FormData();
        const fields = {
          uniqueId,
          accessToken: c.accessToken,
          fileName: name,
          psToken: "undefined",
          fileSize: String(size),
          totalPart: String(totalPart),
          channel: "wocloud",
          directoryId: id(dir),
          fileInfo: fileInfoStr,
          partSize: String(partSize),
          partIndex: String(partIndex)
        };
        for (const [k, v] of Object.entries(fields)) fd.append(k, v);
        fd.append("file", new Blob([data], { type: mime }), name);
        const res = await ctx.fetch(`${zoneUrl || DEFAULT_ZONE}/openapi/client/upload2C`, {
          method: "POST",
          headers: { origin: "https://pan.wo.cn", referer: "https://pan.wo.cn/", "user-agent": UA },
          body: fd
        });
        const text = await res.text();
        if (!res.ok) throw errorFromStatus(res.status, `partIndex ${partIndex}: upload2C failed: ${text.slice(0, 300)}`);
        let r;
        try {
          r = JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", `partIndex ${partIndex}: invalid upload2C response`);
        }
        if (r.code !== "0000") throw new DriverError("UPSTREAM", `partIndex ${partIndex}: upload2C failed with code ${r.code}, msg: ${r.msg}`);
        if (r.data?.fid) fid = r.data.fid;
        done += partSize;
      }
      reader.releaseLock();
      return fid;
    }
    const driver = {
      async init() {
        if ((c.accessToken ?? "").length < MIN_TOKEN_LEN) {
          if (!c.refreshToken)
            throw new DriverError("INVALID_CONFIG", `an access token of at least ${MIN_TOKEN_LEN} characters or a refresh token is required`);
          await refreshToken();
        }
        const [zone, fml] = await Promise.all([
          wohome("GetZoneInfo", { appId: APP_ID }, { key: true }),
          wohome("FamilyUserCurrentEncode", { clientId: CLIENT_ID })
        ]);
        zoneUrl = zone?.url ?? "";
        defaultFamilyId = String(fml?.defaultHomeId ?? "");
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      list: (dir) => listAll(id(dir)),
      async link(file) {
        const fid = file.extra?.fid;
        if (!fid) throw new DriverError("INTERNAL", "missing fid");
        const r = await wohome("GetDownloadUrlV2", {
          type: "1",
          fidList: [fid],
          clientId: CLIENT_ID
        });
        const url = r.list?.[0]?.downloadUrl;
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        return { url };
      },
      async mkdir(parent, name) {
        const r = await wohome("CreateDirectory", {
          spaceType: spaceType(),
          familyId: c.familyId || defaultFamilyId,
          parentDirectoryId: id(parent),
          directoryName: name,
          clientId: CLIENT_ID
        });
        return { id: r.id, name, size: 0, isDir: true, modified: Date.now() };
      },
      rename,
      move: (obj, dst) => transfer("MoveFile", obj, dst),
      copy: (obj, dst) => transfer("CopyFile", obj, dst),
      remove,
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        const stream = new Response(body).body;
        const old = (await listAll(id(dir))).find((o) => !o.isDir && o.name === file.name && o.size > 0);
        const temp = `${file.name}.cfpan_tmp_${Date.now()}`;
        if (old) await rename(old, temp);
        try {
          await upload(dir, file.name, size, file.mime || mimeFromName(file.name), stream);
        } catch (e) {
          if (old) await rename(old, file.name).catch(() => {
          });
          throw e;
        }
        if (old) await remove(old);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "China Unicom WoPan (pan.wo.cn).": "中国联通云盘（pan.wo.cn）。", "Root folder id": "根文件夹 ID", "Refresh token": "刷新令牌 (Refresh token)", "Provide a refresh token or an access token (at least 16 characters). Copy them from the pan.wo.cn web storage after logging in (SMS login cannot run headless).": "填写刷新令牌或访问令牌（至少 16 个字符）。登录 pan.wo.cn 后从网页存储中复制（此处无法使用短信登录）。", "Family id": "家庭云 ID", "Keep it empty if you want to use your personal drive": "使用个人云盘时请留空", "Sort rule": "排序规则", "name_asc": "名称升序", "name_desc": "名称降序", "size_asc": "大小升序", "size_desc": "大小降序", "time_asc": "时间升序", "time_desc": "时间降序", "Access token": "访问令牌 (Access token)", "Optional when a refresh token is provided; it is refreshed automatically when missing or too short": "已填写刷新令牌时可不填；缺失或过短时会自动更新" }, "en": { "联通云盘": "China Unicom Cloud" } };
var entry_default = src_default;
export {
  entry_default as default
};
