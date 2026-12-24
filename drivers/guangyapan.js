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
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/guangyapan/src/oss.ts
var enc2 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
async function oss(f, t, method, key, sub, body, contentType = "") {
  const u = new URL(/^https?:\/\//.test(t.endpoint) ? t.endpoint : "https://" + t.endpoint);
  const host = `${t.bucket}.${u.host}`;
  const names = Object.keys(sub).sort();
  const query = names.map((k) => sub[k] === null ? k : `${k}=${enc2(sub[k])}`).join("&");
  const resource = `/${t.bucket}/${key}` + (names.length ? "?" + names.map((k) => sub[k] === null ? k : `${k}=${sub[k]}`).join("&") : "");
  const date = (/* @__PURE__ */ new Date()).toUTCString();
  const ossHeaders = t.securityToken ? { "x-oss-security-token": t.securityToken } : {};
  const canonHeaders = Object.keys(ossHeaders).sort().map((k) => `${k}:${ossHeaders[k]}
`).join("");
  const toSign = `${method}

${contentType}
${date}
${canonHeaders}${resource}`;
  const sig = toBase64(await hmac("SHA-1", t.accessKeySecret, toSign));
  const headers = { date, authorization: `OSS ${t.accessKeyId}:${sig}`, ...ossHeaders };
  if (contentType) headers["content-type"] = contentType;
  if (t.userAgent) headers["user-agent"] = t.userAgent;
  const url = `${u.protocol}//${host}/${key.split("/").map(enc2).join("/")}${query ? "?" + query : ""}`;
  const res = await f(url, { method, headers, body });
  if (!res.ok) throw new DriverError("UPSTREAM", `OSS ${method} failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res;
}
var CT = "application/octet-stream";
async function ossPutObject(f, t, key, body) {
  await (await oss(f, t, "PUT", key, {}, body, CT)).body?.cancel();
}
async function ossInitMultipart(f, t, key, sequential = false) {
  const sub = sequential ? { uploads: null, sequential: null } : { uploads: null };
  const xml = await (await oss(f, t, "POST", key, sub, null, CT)).text();
  const id = /<UploadId>([^<]+)<\/UploadId>/.exec(xml)?.[1];
  if (!id) throw new DriverError("UPSTREAM", "OSS returned no UploadId");
  return id;
}
async function ossUploadPart(f, t, key, uploadId, partNumber, body) {
  const res = await oss(f, t, "PUT", key, { partNumber: String(partNumber), uploadId }, body, CT);
  await res.body?.cancel();
  const etag = res.headers.get("etag");
  if (!etag) throw new DriverError("UPSTREAM", `OSS returned no ETag for part ${partNumber}`);
  return etag;
}
async function ossCompleteMultipart(f, t, key, uploadId, parts) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const xml = "<CompleteMultipartUpload>" + [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${esc(p.etag)}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
  await (await oss(f, t, "POST", key, { uploadId }, xml, "application/xml")).body?.cancel();
}
async function ossAbortMultipart(f, t, key, uploadId) {
  await (await oss(f, t, "DELETE", key, { uploadId }, null)).body?.cancel();
}

// plugins/guangyapan/src/index.ts
var ACCOUNT = "https://account.guangyapan.com";
var API = "https://api.guangyapan.com";
var RATE_INTERVAL = 500;
var MP_PART_SIZE = 16 * 1024 * 1024;
var isSuccessMsg = (msg) => {
  const m = (msg ?? "").trim();
  return m === "" || m.toLowerCase() === "success";
};
var isUploadAlreadyDone = (msg) => ["上传已完成", "upload completed", "already uploaded", "秒传成功"].includes((msg ?? "").trim().toLowerCase());
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var unixMs = (v) => v > 0 ? v * 1e3 : void 0;
function normalizeDeviceId(v = "") {
  const s = v.trim().toLowerCase().replace(/-/g, "");
  return /^[0-9a-f]{32}$/.test(s) ? s : "";
}
function normalizePhoneE164(phone = "") {
  let p = phone.trim();
  if (!p) return "";
  p = p.replace(/ /g, "");
  if (p.startsWith("+")) return p.startsWith("+86") && p.length > 3 ? "+86 " + p.slice(3) : p;
  let digits = p.replace(/[^0-9]/g, "");
  if (digits.startsWith("86") && digits.length > 11) digits = digits.slice(2);
  return digits.length === 11 ? "+86 " + digits : p;
}
function calcUploadPartSize(size) {
  const MB = 1024 * 1024;
  const GB = 1024 * MB;
  if (size <= 100 * MB) return MB;
  if (size <= 16 * GB) return 2 * MB;
  if (size <= 160 * GB) return 4 * MB;
  return 8 * MB;
}
var src_default = defineDriver({
  manifest: {
    name: "guangyapan",
    displayName: "光鸭云盘",
    version: "1.0.0",
    sdk: 1,
    description: "GuangYaPan (光鸭云盘) cloud drive.",
    openlist: ["GuangYaPan"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "", help: "Full path in GuangYaPan cloud drive" },
      { key: "phoneNumber", label: "Phone number", type: "string", help: "Phone number for SMS login, e.g. +86 13800000000" },
      { key: "captchaToken", label: "Captcha token", type: "password", help: "Captcha token required by /v1/auth/verification" },
      { key: "sendCode", label: "Send code", type: "boolean", default: false, help: "Set true and save to send SMS code, it auto-resets to false after sending" },
      { key: "verifyCode", label: "Verify code", type: "string", help: "SMS verification code used with phone_number; fill then save to finish login" },
      { key: "verificationId", label: "Verification id", type: "string", help: "Auto-generated after sending SMS code; do not edit manually" },
      { key: "accessToken", label: "Access token", type: "password", help: "Bearer access token (optional if refresh_token is provided)" },
      { key: "refreshToken", label: "Refresh token", type: "password", help: "Refresh token for auto-login/auto-refresh" },
      { key: "clientId", label: "Client id", type: "string", required: true, help: "Client ID for GuangYaPan API, must be provided" },
      { key: "deviceId", label: "Device id", type: "string", help: "Optional custom device id (32 hex chars), auto-generated when empty" },
      { key: "deviceSign", label: "Device sign", type: "string", help: "Optional custom X-Device-Sign header (generated from device_id when empty)" },
      { key: "pageSize", label: "Page size", type: "number", default: 100 },
      { key: "orderBy", label: "Order by", type: "number", default: 3, help: "Sort field used by the file list (0-4)" },
      { key: "sortType", label: "Sort type", type: "number", default: 1, help: "Sort direction used by the file list (0 or 1)" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const clientId = (c.clientId ?? "").trim();
    let deviceId = "";
    let deviceSign = "";
    let rootId = "";
    let refreshing = null;
    const nextAt = /* @__PURE__ */ new Map();
    const pageSize = () => c.pageSize > 0 ? c.pageSize : 100;
    const orderBy = () => c.orderBy >= 0 ? c.orderBy : 3;
    const sortType = () => c.sortType === 0 || c.sortType === 1 ? c.sortType : 1;
    const access = () => (c.accessToken ?? "").trim();
    const refreshTokenValue = () => (c.refreshToken ?? "").trim();
    function accountHeaders(extra = {}) {
      return {
        accept: "application/json, text/plain, */*",
        "content-type": "application/json",
        "x-device-model": "chrome%2F147.0.0.0",
        "x-device-name": "PC-Chrome",
        "x-device-sign": deviceSign,
        "x-net-work-type": "NONE",
        "x-os-version": "MacIntel",
        "x-platform-version": "1",
        "x-protocol-version": "301",
        "x-provider-name": "NONE",
        "x-sdk-version": "9.0.2",
        "x-client-id": clientId,
        "x-client-version": "0.0.1",
        "x-device-id": deviceId,
        ...extra
      };
    }
    async function account(method, path, body, headers) {
      const res = await ctx.fetch(ACCOUNT + path, { method, headers: accountHeaders(headers), body: body === void 0 ? void 0 : JSON.stringify(body) });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : data;
      } catch {
      }
      const message = (data.error_description ?? "").trim() || (data.error ?? "").trim() || text.trim().slice(0, 300) || `status=${res.status}`;
      return { data, failed: res.status >= 400 || !!data.error, message };
    }
    async function validateToken() {
      const r = await account("GET", "/v1/user/me", void 0, { authorization: "Bearer " + access() });
      if (r.failed) throw new DriverError("UNAUTHORIZED", `validate token failed: ${r.message}`);
      if (!(r.data.sub ?? "").trim()) throw new DriverError("UNAUTHORIZED", "validate token failed: empty user sub");
    }
    function refreshToken() {
      refreshing ??= (async () => {
        if (!refreshTokenValue()) throw new DriverError("UNAUTHORIZED", "refresh_token is empty");
        const r = await account("POST", "/v1/auth/token", {
          client_id: clientId,
          grant_type: "refresh_token",
          refresh_token: refreshTokenValue()
        });
        const at = (r.data.access_token ?? "").trim();
        if (r.failed || !at) throw new DriverError("UNAUTHORIZED", `refresh token failed: ${r.message}`);
        await ctx.saveConfig({ accessToken: at, refreshToken: (r.data.refresh_token ?? "").trim() || refreshTokenValue() });
      })().finally(() => refreshing = null);
      return refreshing;
    }
    async function ensureAccessToken() {
      if (access()) return;
      if (!refreshTokenValue()) throw new DriverError("UNAUTHORIZED", "not logged in, please re-init storage");
      await refreshToken();
    }
    async function rateWait(path) {
      const now = Date.now();
      const at = Math.max(now, nextAt.get(path) ?? 0);
      nextAt.set(path, at + RATE_INTERVAL);
      if (at > now) await sleep(at - now);
    }
    async function postAPI(path, body) {
      await ensureAccessToken();
      await rateWait(path);
      const send = () => ctx.fetch(API + path, {
        method: "POST",
        headers: { accept: "application/json, text/plain, */*", "content-type": "application/json", did: deviceId, dt: "4", authorization: "Bearer " + access() },
        body: JSON.stringify(body)
      });
      let res = await send();
      if (res.status === 401 || res.status === 403) {
        if (!refreshTokenValue()) throw errorFromStatus(res.status, `request failed: ${(await res.text()).slice(0, 300)}`);
        await res.body?.cancel();
        await refreshToken();
        res = await send();
      }
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status, `request failed: ${text.slice(0, 300)}`);
      try {
        return text ? JSON.parse(text) : {};
      } catch {
        throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
      }
    }
    async function checked(what, path, body) {
      const r = await postAPI(path, body);
      if (!isSuccessMsg(r.msg)) throw new DriverError("UPSTREAM", `${what} failed: code=${r.code} msg=${(r.msg ?? "").trim()}`);
      return r;
    }
    async function waitTaskDone(taskId) {
      for (let i = 0; i < 30; i++) {
        const r = await checked("get task status", "/nd.bizuserres.s/v1/get_task_status", { taskId });
        const status = r.data?.status;
        if (status === 2) return;
        if (status === -1 || status === 3) throw new DriverError("UPSTREAM", `task ${taskId} failed with status=${status}`);
        if (i < 29) await sleep(300);
      }
      throw new DriverError("UPSTREAM", `task ${taskId} timeout`);
    }
    async function taskOp(what, path, body) {
      const r = await checked(what, path, body);
      const taskId = (r.data?.taskId ?? "").trim();
      if (taskId) await waitTaskDone(taskId);
    }
    async function findChildFolderId(parentId, name) {
      let seen = 0;
      for (let page = 0; page < 1e4; page++) {
        const r = await checked("list files", "/nd.bizuserres.s/v1/file/get_file_list", {
          parentId,
          page,
          pageSize: pageSize(),
          orderBy: orderBy(),
          sortType: sortType()
        });
        const list = r.data?.list ?? [];
        for (const item of list) {
          seen++;
          if (item.resType === 2 && item.fileName === name) return item.fileId;
        }
        if (list.length < pageSize() || r.data.total > 0 && seen >= r.data.total) break;
      }
      throw new DriverError("NOT_FOUND", `resolve root folder path failed: folder "${name}" not found under ${parentId ? "parent " + parentId : "/"}`);
    }
    async function prepareRoot() {
      let parentId = "";
      for (const name of (c.rootPath ?? "").trim().replace(/\\/g, "/").split("/")) {
        if (name) parentId = await findChildFolderId(parentId, name);
      }
      rootId = parentId;
    }
    async function ensureCaptchaToken(force) {
      if (!force && c.captchaToken) return;
      const phone = normalizePhoneE164(c.phoneNumber);
      const r = await account(
        "POST",
        "/v1/shield/captcha/init",
        { client_id: clientId, action: "POST:/v1/auth/verification", device_id: deviceId, meta: { username: phone, phone_number: phone, VERIFICATION_PHONE: phone } },
        c.captchaToken ? { "x-captcha-token": c.captchaToken } : void 0
      );
      const token = (r.data.captcha_token ?? "").trim();
      if (r.failed || !token) throw new DriverError("UNAUTHORIZED", `init captcha token failed: ${r.message}`);
      await ctx.saveConfig({ captchaToken: token });
    }
    async function requestVerificationId(retried = false) {
      const r = await account(
        "POST",
        "/v1/auth/verification",
        { phone_number: normalizePhoneE164(c.phoneNumber), target: "ANY", client_id: clientId },
        c.captchaToken ? { "x-captcha-token": c.captchaToken } : void 0
      );
      const id2 = (r.data.verification_id ?? "").trim();
      if (r.failed || !id2) {
        if (!retried && ((r.data.error ?? "").includes("captcha_invalid") || (r.data.error_description ?? "").includes("captcha_token expired"))) {
          const ok = await ensureCaptchaToken(true).then(
            () => true,
            () => false
          );
          if (ok) return requestVerificationId(true);
        }
        throw new DriverError("UNAUTHORIZED", `request verification failed: ${r.message}`);
      }
      return id2;
    }
    async function loginBySMSCode() {
      const verificationId = (c.verificationId ?? "").trim() || await requestVerificationId();
      const code = c.verifyCode.trim();
      const step2 = await account("POST", "/v1/auth/verification/verify", {
        verification_id: verificationId,
        verification_code: code,
        client_id: clientId
      });
      const vt = (step2.data.verification_token ?? "").trim();
      if (step2.failed || !vt) throw new DriverError("UNAUTHORIZED", `verify code failed: ${step2.message}`);
      const out = await account("POST", "/v1/auth/signin", {
        verification_code: code,
        verification_token: vt,
        username: normalizePhoneE164(c.phoneNumber),
        client_id: clientId
      });
      const at = (out.data.access_token ?? "").trim();
      if (out.failed || !at) throw new DriverError("UNAUTHORIZED", `signin failed: ${out.message}`);
      await ctx.saveConfig({ accessToken: at, refreshToken: (out.data.refresh_token ?? "").trim(), verificationId: "", verifyCode: "" });
    }
    async function getUploadToken(parentId, name, size) {
      const r = await postAPI("/nd.bizuserres.s/v1/get_res_center_token", { capacity: 2, name, parentId, res: { fileSize: size } });
      const msg = (r.msg ?? "").trim();
      if (!isSuccessMsg(msg) && !isUploadAlreadyDone(msg)) throw new DriverError("UPSTREAM", `get upload token failed: ${msg}`);
      const t = r.data;
      if (!t?.taskId) throw new DriverError("UPSTREAM", "get upload token failed: empty task id");
      t.accessKeyID ||= t.creds?.accessKeyID ?? "";
      t.secretAccessKey ||= t.creds?.secretAccessKey ?? "";
      t.sessionToken ||= t.creds?.sessionToken ?? "";
      if (!(t.endPoint ?? "").trim()) t.endPoint = (t.fullEndPoint ?? "").trim();
      const ep = (t.endPoint ?? "").trim();
      if (ep && !/^https?:\/\//.test(ep)) {
        const full = (t.fullEndPoint ?? "").trim();
        const bucket = (t.bucketName ?? "").trim();
        if (full) t.endPoint = full;
        else if (bucket) t.endPoint = ep.startsWith(bucket + ".") ? "https://" + ep : `https://${bucket}.${ep}`;
        else t.endPoint = "https://" + ep;
      }
      return { token: t, done: r.code === 156 || isUploadAlreadyDone(msg) };
    }
    function ossTarget(t) {
      if (!t.objectPath || !t.bucketName || !t.endPoint || !t.accessKeyID || !t.secretAccessKey) throw new DriverError("UPSTREAM", "upload token is incomplete");
      let endpoint = t.endPoint.trim();
      if (!/^https?:\/\//.test(endpoint)) endpoint = "https://" + endpoint;
      try {
        const u = new URL(endpoint);
        const bucket = t.bucketName.trim();
        if (bucket && u.host.startsWith(bucket + ".")) u.host = u.host.slice(bucket.length + 1);
        endpoint = u.origin;
      } catch {
      }
      return { endpoint, bucket: t.bucketName, accessKeyId: t.accessKeyID, accessKeySecret: t.secretAccessKey, securityToken: t.sessionToken };
    }
    async function waitUploadTaskInfo(taskId) {
      for (let i = 0; i < 300; i++) {
        const r = await postAPI("/nd.bizuserres.s/v1/file/get_info_by_task_id", { taskId });
        if (r.data?.fileId) return;
        if (![145, 146, 147, 155, 163, 0].includes(r.code) && (r.msg ?? "").trim()) {
          throw new DriverError("UPSTREAM", `upload task failed: code=${r.code} msg=${r.msg.trim()}`);
        }
        if (i < 299) await sleep(1e3);
      }
      throw new DriverError("UPSTREAM", `upload task ${taskId} timeout`);
    }
    const toObj = (item) => {
      const isDir = item.resType === 2;
      return {
        id: item.fileId,
        name: item.fileName,
        size: item.fileSize ?? 0,
        isDir,
        modified: unixMs(item.utime),
        created: unixMs(item.ctime),
        mime: isDir ? void 0 : mimeFromName(item.fileName)
      };
    };
    const id = (o) => (o.id ?? "").trim();
    const driver = {
      async init() {
        if (!clientId) throw new DriverError("INVALID_CONFIG", "client_id is required, please provide a valid client_id");
        deviceId = normalizeDeviceId(c.deviceId) || crypto.randomUUID().replace(/-/g, "");
        if (deviceId !== c.deviceId) await ctx.saveConfig({ deviceId });
        deviceSign = (c.deviceSign ?? "").trim() || "wdi10." + deviceId;
        let lastErr = "";
        if (access()) {
          try {
            await validateToken();
            return prepareRoot();
          } catch (e) {
            lastErr = e instanceof Error ? e.message : String(e);
          }
        }
        if (refreshTokenValue()) {
          try {
            await refreshToken();
            await validateToken();
            return prepareRoot();
          } catch (e) {
            lastErr = e instanceof Error ? e.message : String(e);
          }
        }
        if ((c.phoneNumber ?? "").trim()) {
          if ((c.verifyCode ?? "").trim()) {
            await loginBySMSCode();
            await validateToken();
            return prepareRoot();
          }
          if (c.sendCode) {
            let verificationId = "";
            try {
              await ensureCaptchaToken(false);
              verificationId = await requestVerificationId();
            } catch (e) {
              await ctx.saveConfig({ verificationId: "", sendCode: false });
              throw new DriverError("INVALID_CONFIG", `SMS send failed: ${e instanceof Error ? e.message : e}. Please check captcha_token and set send_code=true to retry.`);
            }
            await ctx.saveConfig({ verificationId, sendCode: false });
            throw new DriverError("INVALID_CONFIG", "SMS sent successfully. Please fill verify_code and save to complete login.");
          }
          throw new DriverError("INVALID_CONFIG", "fill verify_code (or set send_code to receive one) and save to complete login");
        }
        throw new DriverError(
          "UNAUTHORIZED",
          `login failed: provide a valid access_token, or refresh_token, or phone_number + verify_code + captcha_token${lastErr ? ` (${lastErr})` : ""}`
        );
      },
      async root() {
        return { id: rootId, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        for (let page = 0; page < 1e4; page++) {
          const r = await checked("list files", "/userres/v1/file/get_file_list", {
            parentId: dir.id ?? "",
            page,
            pageSize: pageSize(),
            orderBy: orderBy(),
            sortType: sortType()
          });
          const list = r.data?.list ?? [];
          for (const item of list) out.push(toObj(item));
          if (list.length < pageSize() || r.data.total > 0 && out.length >= r.data.total) break;
        }
        return out;
      },
      async link(file) {
        if (file.isDir) throw new DriverError("NOT_FOUND", "not a file");
        const r = await postAPI("/nd.bizuserres.s/v1/get_res_download_url", { fileId: file.id ?? "" });
        const url = (r.data?.signedURL ?? "").trim() || (r.data?.downloadUrl ?? "").trim();
        if (!url) throw new DriverError("UPSTREAM", `empty download url${r.msg ? ": " + r.msg : ""}`);
        return { url };
      },
      async mkdir(parent, dirName) {
        const name = dirName.trim();
        if (!name) throw new DriverError("UPSTREAM", "dir name is empty");
        await checked("make dir", "/nd.bizuserres.s/v1/file/create_dir", { parentId: parent.id ?? "", dirName: name });
      },
      async rename(obj, newName) {
        const name = newName.trim();
        if (!id(obj) || !name) throw new DriverError("UPSTREAM", "file id or new name is empty");
        await checked("rename", "/nd.bizuserres.s/v1/file/rename", { fileId: id(obj), newName: name });
      },
      async remove(obj) {
        await taskOp("delete", "/nd.bizuserres.s/v1/file/delete_file", { fileIds: [id(obj)] });
      },
      async move(obj, dst) {
        await taskOp("move", "/nd.bizuserres.s/v1/file/move_file", { fileIds: [id(obj)], parentId: dst.id ?? "" });
      },
      async copy(obj, dst) {
        await taskOp("copy", "/nd.bizuserres.s/v1/file/copy_file", { fileIds: [id(obj)], parentId: dst.id ?? "" });
      },
      async put(dir, file) {
        const name = file.name.trim();
        if (!name) throw new DriverError("UPSTREAM", "file name is empty");
        const { body, size } = await fileBody(file);
        const { token, done } = await getUploadToken(dir.id ?? "", name, size);
        const taskId = token.taskId.trim();
        if (done) {
          await new Response(body).body?.cancel();
          return waitUploadTaskInfo(taskId);
        }
        const target = ossTarget(token);
        if (size === 0) {
          await ossPutObject(ctx.fetch, target, token.objectPath, "");
        } else {
          const uploadId = await ossInitMultipart(ctx.fetch, target, token.objectPath, true);
          try {
            const parts = [];
            for await (const chunk of chunkStream(new Response(body).body, calcUploadPartSize(size))) {
              const partNumber = parts.length + 1;
              parts.push({ partNumber, etag: await ossUploadPart(ctx.fetch, target, token.objectPath, uploadId, partNumber, chunk) });
            }
            await ossCompleteMultipart(ctx.fetch, target, token.objectPath, uploadId, parts);
          } catch (e) {
            await ossAbortMultipart(ctx.fetch, target, token.objectPath, uploadId).catch(() => {
            });
            throw e;
          }
        }
        if (taskId) await waitUploadTaskInfo(taskId);
      },
      // uploadId = key of an MpState record in ctx.state (keeps the OSS STS credentials server-side).
      multipart: {
        async init(dir, name, size) {
          const { token, done } = await getUploadToken(dir.id ?? "", name.trim(), size);
          const st = { taskId: token.taskId.trim(), target: null, key: "", uploadId: "" };
          if (!done) {
            st.target = ossTarget(token);
            st.key = token.objectPath;
            st.uploadId = await ossInitMultipart(ctx.fetch, st.target, st.key, true);
          }
          const key = crypto.randomUUID();
          await ctx.state.set(`mp:${key}`, st, 86400);
          return { uploadId: key, partSize: MP_PART_SIZE };
        },
        async part(_dir, _name, key, partNumber, body, size) {
          const st = await ctx.state.get(`mp:${key}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (!st.target) {
            await body.cancel();
            return { etag: String(partNumber) };
          }
          const { body: sized } = await sizedBody(body, size);
          return { etag: await ossUploadPart(ctx.fetch, st.target, st.key, st.uploadId, partNumber, sized) };
        },
        async complete(_dir, _name, key, parts) {
          const st = await ctx.state.get(`mp:${key}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          if (st.target) await ossCompleteMultipart(ctx.fetch, st.target, st.key, st.uploadId, parts);
          await ctx.state.delete(`mp:${key}`);
          if (st.taskId) await waitUploadTaskInfo(st.taskId);
        },
        async abort(_dir, _name, key) {
          const st = await ctx.state.get(`mp:${key}`);
          if (st?.target) await ossAbortMultipart(ctx.fetch, st.target, st.key, st.uploadId).catch(() => {
          });
          await ctx.state.delete(`mp:${key}`);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "GuangYaPan (光鸭云盘) cloud drive.": "光鸭云盘。", "Root path": "根路径", "Full path in GuangYaPan cloud drive": "光鸭云盘中的完整路径", "Phone number": "手机号", "Phone number for SMS login, e.g. +86 13800000000": "用于短信登录的手机号，例如 +86 13800000000", "Captcha token": "验证码令牌 (Captcha token)", "Captcha token required by /v1/auth/verification": "/v1/auth/verification 接口所需的验证码令牌", "Send code": "发送验证码", "Set true and save to send SMS code, it auto-resets to false after sending": "开启并保存后发送短信验证码，发送后自动恢复为关闭", "Verify code": "短信验证码", "SMS verification code used with phone_number; fill then save to finish login": "手机收到的短信验证码；填写后保存即可完成登录", "Verification id": "验证 ID", "Auto-generated after sending SMS code; do not edit manually": "发送短信验证码后自动生成，请勿手动修改", "Access token": "访问令牌 (Access token)", "Bearer access token (optional if refresh_token is provided)": "Bearer 访问令牌（已填写刷新令牌时可不填）", "Refresh token": "刷新令牌 (Refresh token)", "Refresh token for auto-login/auto-refresh": "用于自动登录和自动更新的刷新令牌", "Client id": "客户端 ID", "Client ID for GuangYaPan API, must be provided": "光鸭云盘 API 的客户端 ID，必填", "Device id": "设备 ID", "Optional custom device id (32 hex chars), auto-generated when empty": "可选，自定义设备 ID（32 位十六进制字符），留空自动生成", "Device sign": "设备签名", "Optional custom X-Device-Sign header (generated from device_id when empty)": "可选，自定义 X-Device-Sign 请求头（留空则根据设备 ID 生成）", "Page size": "每页数量", "Order by": "排序依据", "Sort field used by the file list (0-4)": "文件列表的排序字段（0–4）", "Sort type": "排序类型", "Sort direction used by the file list (0 or 1)": "文件列表的排序方向（0 或 1）" }, "en": { "光鸭云盘": "GuangYaPan", "GuangYaPan (光鸭云盘) cloud drive.": "GuangYaPan cloud drive." } };
var entry_default = src_default;
export {
  entry_default as default
};
