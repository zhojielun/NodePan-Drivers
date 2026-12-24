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
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}
var hmacHex = async (algo, key, data) => toHex(await hmac(algo, key, data));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/189-tv/src/index.ts
var API = "https://api.cloud.189.cn";
var TV_APP_KEY = "600100885";
var TV_APP_SECRET = "fe5734c74c2f96a38157f420b32dc995";
var CLIENT_UA = "EcloudTV/6.5.5 (PJX110; unknown; home02) Android/35";
var DOWNLOAD_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var MAX_BUFFER = 64 * 1024 * 1024;
var CLIENT_SUFFIX = {
  clientType: "FAMILY_TV",
  version: "6.5.5",
  channelId: "home02",
  clientSn: "unknown",
  model: "PJX110",
  osFamily: "Android",
  osVersion: "35",
  networkAccessMode: "WIFI",
  telecomsOperator: "46011"
};
var parseJson = (text) => JSON.parse(text.replace(/([:\[,]\s*)(-?\d{16,})(?=\s*[,}\]])/g, '$1"$2"'));
var MONTHS = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
function parseTime(s) {
  if (!s) return void 0;
  const v = s.replace(/[  ]/g, " ").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(?: ([+-]\d{2}))?$/.exec(v);
  if (m) {
    const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] ?? "+08"}:00`);
    return Number.isNaN(t) ? void 0 : t;
  }
  m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)(?: ([+-]\d{2}))?$/.exec(v);
  if (m && MONTHS[m[1]]) {
    let h = Number(m[4]) % 12;
    if (m[7] === "PM") h += 12;
    const t = Date.parse(`${m[3]}-${MONTHS[m[1]]}-${m[2].padStart(2, "0")}T${String(h).padStart(2, "0")}:${m[5]}:${m[6]}${m[8] ?? "+08"}:00`);
    return Number.isNaN(t) ? void 0 : t;
  }
  return void 0;
}
var xmlTag = (xml, tag) => new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1];
var urlPath = (u) => /:\/\/[^/]+((\/[^/\s?#]+)*)/.exec(u)?.[1] ?? "";
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function respError(d) {
  if (!d || typeof d !== "object") return void 0;
  if (d.res_code !== void 0 && d.res_code !== 0 && d.res_code !== "" && d.res_code !== "0")
    return `res_code: ${d.res_code}, res_msg: ${d.res_message ?? ""}`;
  if (d.code && d.code !== "SUCCESS") return `code: ${d.code}, msg: ${d.msg || d.message || ""}`;
  if (d.errorCode) return `err_code: ${d.errorCode}, err_msg: ${d.errorMsg ?? ""}`;
  if (d.error) return `error: ${d.error}, message: ${d.message ?? ""}`;
  return void 0;
}
function toDriverError(msg, status) {
  if (/NotFound|NotExist/i.test(msg)) return new DriverError("NOT_FOUND", msg);
  if (/AlreadyExist|SameName/i.test(msg)) return new DriverError("ALREADY_EXISTS", msg);
  if (/InvalidSessionKey|userSessionBO is null|InvalidAccessToken/i.test(msg)) return new DriverError("UNAUTHORIZED", msg);
  return status >= 400 ? errorFromStatus(status, msg) : new DriverError("UPSTREAM", msg);
}
function parseBody(text) {
  const t = text.trim();
  if (!t) return {};
  if (t.startsWith("<")) {
    if (/<error>/.test(t)) return { code: xmlTag(t, "code"), message: xmlTag(t, "message") };
    return { id: xmlTag(t, "id"), name: xmlTag(t, "name"), size: xmlTag(t, "size"), md5: xmlTag(t, "md5"), createDate: xmlTag(t, "createDate") };
  }
  try {
    return parseJson(t);
  } catch {
    return { error: "invalid response", message: t.slice(0, 200) };
  }
}
var src_default = defineDriver({
  manifest: {
    name: "189-tv",
    displayName: "天翼云盘 TV",
    version: "1.0.0",
    sdk: 1,
    description: "China Telecom 189 Cloud via the TV client API (QR login), personal or family cloud.",
    openlist: ["189CloudTV"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "-11", help: "Personal root is -11; leave empty for the family cloud root." },
      {
        key: "accessToken",
        label: "Access token",
        type: "password",
        help: "Leave empty and save: the mount error shows a login link. Scan it as a QR code (or open it) with the 天翼云盘 app, then save again; the token is filled in automatically."
      },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "filename",
        options: ["filename", "filesize", "lastOpTime"].map((v) => ({ label: v, value: v }))
      },
      { key: "orderDirection", label: "Order direction", type: "select", default: "asc", options: ["asc", "desc"].map((v) => ({ label: v, value: v })) },
      { key: "type", label: "Type", type: "select", default: "personal", options: ["personal", "family"].map((v) => ({ label: v, value: v })) },
      { key: "familyId", label: "Family ID", type: "string", help: "Detected automatically for the family cloud when empty." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const isFamily = c.type === "family";
    let rootId = c.rootFolderId ?? "";
    if (isFamily && rootId === "-11") rootId = "";
    if (!isFamily && rootId === "") rootId = "-11";
    let session = null;
    let refreshInflight = null;
    async function appKeyHeaders(url, method) {
      const ts = Date.now();
      return {
        Timestamp: String(ts),
        "X-Request-ID": crypto.randomUUID(),
        AppKey: TV_APP_KEY,
        AppSignature: (await hmacHex("SHA-1", TV_APP_SECRET, `AppKey=${TV_APP_KEY}&Operate=${method}&RequestURI=${urlPath(url)}&Timestamp=${ts}`)).toUpperCase()
      };
    }
    async function appKeyGet(path, params = {}) {
      const url = API + path;
      const u = new URL(url);
      for (const [k, v] of Object.entries({ ...CLIENT_SUFFIX, ...params })) u.searchParams.set(k, v);
      const res = await ctx.fetch(u.toString(), {
        headers: { accept: "application/json;charset=UTF-8", "user-agent": CLIENT_UA, ...await appKeyHeaders(url, "GET") }
      });
      const data = parseBody(await res.text());
      const err = respError(data);
      if (err || !res.ok) throw toDriverError(`${path}: ${err ?? `HTTP ${res.status}`}`, res.status);
      return data;
    }
    async function loginMerge() {
      if (!c.accessToken) throw new DriverError("UNAUTHORIZED", "189 TV: not logged in, re-save the mount to start a QR login");
      const r = await appKeyGet("/family/manage/loginFamilyMerge.action", { e189AccessToken: c.accessToken });
      session = {
        loginName: r.loginName,
        sessionKey: r.sessionKey,
        sessionSecret: r.sessionSecret,
        familySessionKey: r.familySessionKey,
        familySessionSecret: r.familySessionSecret
      };
      await ctx.state.set("session", session);
      return session;
    }
    const refreshSession = () => refreshInflight ??= loginMerge().finally(() => refreshInflight = null);
    async function getSession() {
      if (session) return session;
      session = await ctx.state.get("session");
      return session ?? refreshSession();
    }
    async function signHeaders(url, method, family) {
      const s = await getSession();
      const key = family ? s.familySessionKey : s.sessionKey;
      const secret = family ? s.familySessionSecret : s.sessionSecret;
      const date = (/* @__PURE__ */ new Date()).toUTCString();
      return {
        Date: date,
        SessionKey: key,
        "X-Request-ID": crypto.randomUUID(),
        Signature: (await hmacHex("SHA-1", secret, `SessionKey=${key}&Operate=${method}&RequestURI=${urlPath(url)}&Date=${date}`)).toUpperCase()
      };
    }
    async function request(url, method, opts = {}) {
      const family = opts.family ?? false;
      for (let attempt = 0; ; attempt++) {
        const u = new URL(url);
        for (const [k, v] of Object.entries({ ...CLIENT_SUFFIX, ...opts.query })) u.searchParams.set(k, v);
        const headers = {
          accept: "application/json;charset=UTF-8",
          "user-agent": CLIENT_UA,
          ...opts.headers,
          ...await signHeaders(url, method, family)
        };
        let body = opts.body;
        if (opts.form) {
          headers["content-type"] = "application/x-www-form-urlencoded";
          body = new URLSearchParams(opts.form).toString();
        }
        const res = await ctx.fetch(u.toString(), { method, headers, body });
        const text = await res.text();
        if (/userSessionBO is null|InvalidSessionKey/.test(text)) {
          if (attempt < 2) {
            try {
              await refreshSession();
            } catch {
              await ctx.saveConfig({ accessToken: "" });
              throw new DriverError("UNAUTHORIZED", "189 TV session expired; re-save the mount to log in again");
            }
            continue;
          }
          await ctx.saveConfig({ accessToken: "" });
          throw new DriverError("UNAUTHORIZED", "189 TV session expired after retry");
        }
        const data = parseBody(text);
        const err = respError(data);
        const what = urlPath(url).split("/").pop();
        if (err && !(method === "PUT" && data.code === "InputStreamReadError")) throw toDriverError(`${what}: ${err}`, res.status);
        if (!res.ok && method !== "PUT") throw errorFromStatus(res.status, `${what}: ${text.slice(0, 200)}`);
        return data;
      }
    }
    const id = (o) => {
      if (o.id === void 0) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const fileObj = (f) => ({
      id: String(f.id),
      name: f.name,
      size: Number(f.size ?? 0),
      isDir: false,
      modified: parseTime(f.lastOpTime ?? f.createDate),
      created: parseTime(f.createDate),
      mime: mimeFromName(f.name ?? ""),
      thumb: f.icon?.smallUrl || void 0,
      hash: f.md5 ? { md5: String(f.md5).toLowerCase() } : void 0
    });
    const folderObj = (f) => ({
      id: String(f.id),
      name: f.name,
      size: 0,
      isDir: true,
      modified: parseTime(f.lastOpTime),
      created: parseTime(f.createDate)
    });
    const apiUrl = (action) => `${API}${isFamily ? "/family/file" : ""}/${action}`;
    async function batch(type, obj, target, other, interval) {
      const form = {
        type,
        taskInfos: JSON.stringify([{ fileId: id(obj), fileName: obj.name, isFolder: obj.isDir ? 1 : 0 }])
      };
      if (target !== "") form.targetFolderId = target;
      if (isFamily) form.familyId = c.familyId;
      Object.assign(form, other);
      const r = await request(`${API}/batch/createBatchTask.action`, "POST", { form, family: isFamily });
      for (let i = 0; i < 150; i++) {
        const s = await request(`${API}/batch/checkBatchTask.action`, "POST", { form: { type, taskId: String(r.taskId) } });
        if (s.taskStatus === 2) throw new DriverError("ALREADY_EXISTS", "there is a conflict with the target object");
        if (s.taskStatus === 4) return;
        await sleep(interval);
      }
      throw new DriverError("UPSTREAM", `${type} task did not finish in time`);
    }
    async function qrLogin() {
      const uuid = await ctx.state.get("qr_uuid");
      if (!uuid) {
        const r2 = await appKeyGet("/family/manage/getQrCodeUUID.action");
        if (!r2.uuid) throw new DriverError("UPSTREAM", "uuidInfo is empty");
        await ctx.state.set("qr_uuid", r2.uuid, 600);
        throw new DriverError(
          "UNAUTHORIZED",
          `need verify: scan this as a QR code (or open it) with the 天翼云盘 app, then reload: ${r2.uuid}`
        );
      }
      let r;
      try {
        r = await appKeyGet("/family/manage/qrcodeLoginResult.action", { uuid });
      } catch (e) {
        throw new DriverError("UNAUTHORIZED", `QR login not confirmed yet (${uuid}): ${DriverError.from(e).detail}`);
      }
      if (!r.accessToken) throw new DriverError("UNAUTHORIZED", `QR login not confirmed yet: ${uuid}`);
      await ctx.state.delete("qr_uuid");
      await ctx.saveConfig({ accessToken: r.accessToken });
    }
    async function isLogin() {
      if (!session) session = await ctx.state.get("session");
      if (!session) return false;
      try {
        await request(`${API}/getUserInfo.action`, "GET");
        return true;
      } catch {
        return false;
      }
    }
    async function familyId() {
      const r = await request(
        `${API}/family/manage/getFamilyList.action`,
        "GET",
        { family: true }
      );
      const infos = r.familyInfoResp ?? [];
      if (!infos.length) throw new DriverError("INVALID_CONFIG", "cannot get family id automatically, please input family_id");
      const s = await getSession();
      const hit = infos.find((i) => (s.loginName ?? "").includes(i.remarkName));
      return String((hit ?? infos[0]).familyId);
    }
    async function uploadStatus(uploadFileId) {
      const query = { uploadFileId, resumePolicy: "1" };
      if (isFamily) query.familyId = c.familyId;
      return request(isFamily ? `${API}/family/file/getFamilyFileStatus.action` : `${API}/getUploadFileStatus.action`, "GET", { query, family: isFamily });
    }
    const driver = {
      async init() {
        if (!c.accessToken) await qrLogin();
        if (!await isLogin()) await refreshSession();
        if (isFamily && !c.familyId) await ctx.saveConfig({ familyId: await familyId() });
      },
      async root() {
        return { id: rootId, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        const pageSize = 130;
        for (let pageNum = 1; ; pageNum++) {
          const query = {
            folderId: id(dir),
            fileType: "0",
            mediaAttr: "0",
            iconOption: "5",
            pageNum: String(pageNum),
            pageSize: String(pageSize),
            descending: c.orderDirection === "desc" ? "true" : "false"
          };
          if (isFamily) {
            query.familyId = c.familyId;
            query.orderBy = { filename: "1", filesize: "2", lastOpTime: "3" }[c.orderBy] ?? "1";
          } else {
            query.recursive = "0";
            query.orderBy = c.orderBy || "filename";
          }
          const r = await request(apiUrl("listFiles.action"), "GET", {
            query,
            family: isFamily
          });
          const ao = r.fileListAO;
          if (!ao || ao.count === 0) break;
          const folders = ao.folderList ?? [];
          const files = ao.fileList ?? [];
          for (const f of folders) out.push(folderObj(f));
          for (const f of files) out.push(fileObj(f));
          if (folders.length + files.length < pageSize) break;
        }
        return out;
      },
      async link(file) {
        const query = { fileId: id(file) };
        if (isFamily) query.familyId = c.familyId;
        else Object.assign(query, { dt: "3", flag: "1" });
        const r = await request(apiUrl("getFileDownloadUrl.action"), "GET", { query, family: isFamily });
        if (!r.fileDownloadUrl) throw new DriverError("UPSTREAM", "no download url");
        let url = r.fileDownloadUrl.replace(/&amp;/g, "&").replace("http://", "https://");
        const res = await ctx.fetch(url, { headers: { "user-agent": DOWNLOAD_UA }, redirect: "manual" });
        await res.body?.cancel();
        if (res.status === 302) url = res.headers.get("location") ?? url;
        return { url, headers: { "user-agent": DOWNLOAD_UA }, expiresAt: Date.now() + 10 * 6e4 };
      },
      async mkdir(parent, name) {
        const query = { folderName: name, relativePath: "" };
        if (isFamily) Object.assign(query, { familyId: c.familyId, parentId: id(parent) });
        else query.parentFolderId = id(parent);
        return folderObj(await request(apiUrl("createFolder.action"), "POST", { query, family: isFamily }));
      },
      async rename(obj, newName) {
        const query = {};
        if (isFamily) query.familyId = c.familyId;
        if (obj.isDir) Object.assign(query, { folderId: id(obj), destFolderName: newName });
        else Object.assign(query, { fileId: id(obj), destFileName: newName });
        const r = await request(apiUrl(obj.isDir ? "renameFolder.action" : "renameFile.action"), isFamily ? "GET" : "POST", { query, family: isFamily });
        return obj.isDir ? folderObj(r) : fileObj(r);
      },
      async move(obj, dst) {
        await batch("MOVE", obj, id(dst), { targetFileName: dst.name }, 400);
      },
      async copy(obj, dst) {
        await batch("COPY", obj, id(dst), { targetFileName: dst.name }, 1e3);
      },
      async remove(obj) {
        await batch("DELETE", obj, "", {}, 200);
      },
      async put(dir, file) {
        if (file.size > MAX_BUFFER) throw new DriverError("NOT_SUPPORTED", `189 TV uploads need the whole file in memory; files over ${MAX_BUFFER >> 20} MiB are not supported`);
        const { body } = await fileBody(file);
        const data = body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(await new Response(body).arrayBuffer());
        if (data.length > MAX_BUFFER) throw new DriverError("NOT_SUPPORTED", `files over ${MAX_BUFFER >> 20} MiB are not supported`);
        const size = data.length;
        const md5 = toHex(new Uint8Array(await crypto.subtle.digest("MD5", data)));
        let status = isFamily ? await request(`${API}/family/file/createFamilyFile.action`, "POST", {
          query: { familyId: c.familyId, parentId: id(dir), fileMd5: md5, fileName: file.name, fileSize: String(size), resumePolicy: "1" },
          family: true
        }) : await request(`${API}/createUploadFile.action`, "POST", {
          form: { parentFolderId: id(dir), fileName: file.name, size: String(size), md5, opertype: "3", flag: "1", resumePolicy: "1", isLog: "0" }
        });
        const uploadFileId = String(status.uploadFileId);
        const done = (s) => Number(s.dataSize ?? 0) + Number(s.size ?? 0);
        for (let i = 0; done(status) < size && Number(status.fileDataExists) !== 1; i++) {
          if (i >= 5) throw new DriverError("UPSTREAM", "upload did not complete");
          const headers = { ResumePolicy: "1" };
          if (isFamily) Object.assign(headers, { FamilyId: c.familyId, UploadFileId: uploadFileId });
          else headers["Edrive-UploadFileId"] = uploadFileId;
          await request(status.fileUploadUrl, "PUT", { headers, body: data.subarray(done(status)), family: isFamily });
          status = { ...status, ...await uploadStatus(uploadFileId) };
        }
        const commit = isFamily ? await request(status.fileCommitUrl, "POST", { headers: { ResumePolicy: "1", UploadFileId: uploadFileId, FamilyId: c.familyId }, family: true }) : await request(status.fileCommitUrl, "POST", { form: { opertype: "3", resumePolicy: "1", uploadFileId, isLog: "0" } });
        return fileObj({ ...commit, lastOpTime: commit.createDate });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "China Telecom 189 Cloud via the TV client API (QR login), personal or family cloud.": "通过 TV 客户端 API 访问天翼云盘（扫码登录），支持个人云和家庭云。", "Root folder ID": "根文件夹 ID", "Personal root is -11; leave empty for the family cloud root.": "个人云根目录为 -11；家庭云根目录请留空。", "Access token": "访问令牌 (Access token)", "Leave empty and save: the mount error shows a login link. Scan it as a QR code (or open it) with the 天翼云盘 app, then save again; the token is filled in automatically.": "留空并保存：挂载错误中会显示登录链接。用天翼云盘 App 扫码（或直接打开链接）登录，然后再次保存，令牌会自动填写。", "Order by": "排序依据", "filename": "文件名", "filesize": "文件大小", "lastOpTime": "最后操作时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Type": "类型", "personal": "个人云（旧版）", "family": "家庭云", "Family ID": "家庭云 ID", "Detected automatically for the family cloud when empty.": "留空时自动检测家庭云。" }, "en": { "天翼云盘 TV": "China Telecom Cloud (189) TV", "Leave empty and save: the mount error shows a login link. Scan it as a QR code (or open it) with the 天翼云盘 app, then save again; the token is filled in automatically.": "Leave empty and save: the mount error shows a login link. Scan it as a QR code (or open it) with the China Telecom Cloud app, then save again; the token is filled in automatically." } };
var entry_default = src_default;
export {
  entry_default as default
};
