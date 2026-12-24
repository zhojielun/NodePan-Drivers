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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/123/src/s3.ts
var encodeSegment = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
async function s3PutObject(f, creds, bucket, key, body) {
  const base = new URL(/^https?:\/\//i.test(creds.endpoint) ? creds.endpoint : `https://${creds.endpoint}`);
  const path = `${base.pathname.replace(/\/+$/, "")}/${encodeSegment(bucket)}/${key.split("/").map(encodeSegment).join("/")}`;
  const url = `${base.origin}${path}`;
  const amzDate = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = amzDate.slice(0, 8);
  const payloadHash = "UNSIGNED-PAYLOAD";
  const headers = {
    host: base.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    "x-amz-security-token": creds.sessionToken
  };
  const signed = Object.keys(headers).sort();
  const canonicalHeaders = signed.map((h) => `${h}:${headers[h].trim()}
`).join("");
  const canonical = ["PUT", path, "", canonicalHeaders, signed.join(";"), payloadHash].join("\n");
  const scope = `${day}/${creds.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonical)].join("\n");
  let k = await hmac("SHA-256", "AWS4" + creds.secretAccessKey, day);
  k = await hmac("SHA-256", k, creds.region);
  k = await hmac("SHA-256", k, "s3");
  k = await hmac("SHA-256", k, "aws4_request");
  const signature = toHex(await hmac("SHA-256", k, toSign));
  const { host: _host, ...sendHeaders } = headers;
  const res = await f(url, {
    method: "PUT",
    headers: {
      ...sendHeaders,
      authorization: `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`
    },
    body
  });
  if (!res.ok) throw new DriverError("UPSTREAM", `S3 upload failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
}

// plugins/123/src/web.ts
var WEB_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) openlist-client";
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
var enc2 = new TextEncoder();
var TABLE = "adefghlmyijnopkqrstubcvwsz";
function signPath(path, os, version) {
  const random = String(Math.round(1e7 * Math.random()));
  const nowMs = Date.now();
  const timestamp = String(Math.floor(nowMs / 1e3));
  const d = new Date(nowMs + 8 * 36e5);
  const pad = (n) => String(n).padStart(2, "0");
  const nowStr = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  const mapped = [...nowStr].map((ch) => TABLE[ch.charCodeAt(0) - 48]).join("");
  const timeSign = String(crc32(enc2.encode(mapped)));
  const data = [timestamp, random, path, os, version, timeSign].join("|");
  const dataSign = String(crc32(enc2.encode(data)));
  return [timeSign, [timestamp, random, dataSign].join("-")];
}
function getApi(rawUrl, query) {
  const u = new URL(rawUrl);
  for (const [k2, v2] of Object.entries(query ?? {})) u.searchParams.set(k2, v2);
  const [k, v] = signPath(u.pathname, "web", "3");
  u.searchParams.append(k, v);
  return u.toString();
}
function thumb(f) {
  if (!f.DownloadUrl) return void 0;
  let du;
  try {
    du = new URL(f.DownloadUrl);
  } catch {
    return void 0;
  }
  du.pathname = du.pathname.replace(/_24_24$/, "") + "_70_70";
  du.searchParams.set("w", "70");
  du.searchParams.set("h", "70");
  if (!du.searchParams.has("type")) {
    const base = f.FileName.slice(f.FileName.lastIndexOf("/") + 1);
    du.searchParams.set("type", base.replace(/^\./, ""));
  }
  if (!du.searchParams.has("trade_key")) du.searchParams.set("trade_key", "123pan-thumbnail");
  return du.toString();
}
function toObj(f) {
  const isDir = f.Type === 1;
  const t = f.UpdateAt ? Date.parse(f.UpdateAt) : NaN;
  return {
    id: String(f.FileId),
    name: f.FileName,
    size: f.Size ?? 0,
    isDir,
    modified: Number.isNaN(t) ? void 0 : t,
    created: Number.isNaN(t) ? void 0 : t,
    mime: isDir ? void 0 : mimeFromName(f.FileName),
    thumb: thumb(f),
    hash: f.Etag ? { md5: f.Etag } : void 0,
    extra: { file: f }
  };
}
function fileOf(o) {
  const f = o.extra?.file;
  if (!f) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no 123pan metadata`);
  return f;
}
async function resolveDownload(f, downloadUrl) {
  let ou;
  try {
    ou = new URL(downloadUrl);
  } catch {
    throw new DriverError("UPSTREAM", "invalid download url from 123pan");
  }
  let target = ou.toString();
  const nu = ou.searchParams.get("params");
  if (nu) {
    let decoded = "";
    try {
      decoded = atob(nu);
    } catch {
    }
    try {
      target = new URL(decoded).toString();
    } catch {
      throw new DriverError("UPSTREAM", "invalid download url from 123pan");
    }
  }
  const res = await f(target, { redirect: "manual", headers: { Referer: "https://yun.123pan.com/" } });
  let url = target;
  if (res.status === 302) {
    url = res.headers.get("location") ?? "";
    await res.body?.cancel();
  } else if (res.status < 300) {
    const body = await res.json().catch(() => ({}));
    url = body.data?.redirect_url ?? "";
  } else {
    await res.body?.cancel();
  }
  if (!url) throw new DriverError("UPSTREAM", "123pan returned no download url");
  return { url, headers: { Referer: `${ou.protocol}//${ou.host}/` } };
}
function rateLimiter(intervalMs) {
  let next = 0;
  return async () => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + intervalMs;
    if (at > now) await new Promise((r) => setTimeout(r, at - now));
  };
}

// plugins/123/src/index.ts
var MAIN_API = "https://yun.123pan.com/b/api";
var SIGN_IN = "https://login.123pan.com/api/user/sign_in";
var LOGOUT = MAIN_API + "/user/logout";
var USER_INFO = MAIN_API + "/user/info";
var FILE_LIST = MAIN_API + "/file/list/new";
var DOWNLOAD_INFO = MAIN_API + "/file/download_info";
var MKDIR = MAIN_API + "/file/upload_request";
var MOVE = MAIN_API + "/file/mod_pid";
var RENAME = MAIN_API + "/file/rename";
var TRASH = MAIN_API + "/file/trash";
var UPLOAD_REQUEST = MAIN_API + "/file/upload_request";
var UPLOAD_COMPLETE = MAIN_API + "/file/upload_complete";
var S3_PRESIGNED_URLS = MAIN_API + "/file/s3_repare_upload_parts_batch";
var S3_AUTH = MAIN_API + "/file/s3_upload_object/auth";
var UPLOAD_COMPLETE_V2 = MAIN_API + "/file/upload_complete/v2";
var CHUNK_SIZE = 16 * 1024 * 1024;
var EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var src_default = defineDriver({
  manifest: {
    name: "123",
    displayName: "123云盘",
    version: "1.0.0",
    sdk: 1,
    description: "123Pan through the web API (username + password).",
    openlist: ["123Pan"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "username", label: "Username", type: "string", required: true, help: "Phone number, passport or email." },
      { key: "password", label: "Password", type: "password", required: true },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      { key: "accessToken", label: "Access token", type: "password", help: "Optional. Filled in automatically after login." },
      { key: "uploadThread", label: "Upload threads", type: "number", default: 3, help: "the threads of upload" },
      { key: "platform", label: "Platform", type: "string", default: "web", help: "the platform header value, sent with API requests" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const listLimit = rateLimiter(700);
    let loginInflight = null;
    async function token() {
      return await ctx.state.get("access_token") ?? c.accessToken ?? "";
    }
    async function login() {
      const body = EMAIL_RE.test(c.username) ? { mail: c.username, password: c.password, type: 2 } : { passport: c.username, password: c.password, remember: true };
      const res = await ctx.fetch(SIGN_IN, {
        method: "POST",
        headers: {
          origin: "https://yun.123pan.com",
          referer: "https://yun.123pan.com/",
          "user-agent": "Dart/2.19(dart:io)-openlist",
          platform: "web",
          "app-version": "3",
          "content-type": "application/json"
        },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (Number(data.code) !== 200 || !data.data?.token) throw new DriverError("UNAUTHORIZED", `login failed: ${data.message ?? `HTTP ${res.status}`}`);
      await ctx.state.set("access_token", data.data.token);
      return data.data.token;
    }
    const relogin = () => loginInflight ??= login().finally(() => loginInflight = null);
    async function request(url, method, opts = {}) {
      for (let retried = false; ; retried = true) {
        const res = await ctx.fetch(getApi(url, opts.query), {
          method,
          headers: {
            origin: "https://yun.123pan.com",
            referer: "https://yun.123pan.com/",
            authorization: "Bearer " + await token(),
            "user-agent": WEB_UA,
            platform: opts.platform ?? (c.platform || "web"),
            "app-version": "3",
            ...opts.body !== void 0 ? { "content-type": "application/json" } : {}
          },
          body: opts.body !== void 0 ? JSON.stringify(opts.body) : void 0
        });
        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
        }
        const code = Number(data.code ?? 0);
        if (code === 0) return data;
        if (code === 401 && !retried) {
          await relogin();
          continue;
        }
        const msg = data.message || `code ${code}`;
        if (code === 401) throw new DriverError("UNAUTHORIZED", msg);
        if (code === 429) throw new DriverError("RATE_LIMITED", msg);
        throw new DriverError("UPSTREAM", msg);
      }
    }
    async function newUpload(up, buf) {
      const size = buf.byteLength;
      const chunkCount = size > CHUNK_SIZE ? Math.ceil(size / CHUNK_SIZE) : 1;
      const batchSize = chunkCount > 1 ? 10 : 1;
      const urlApi = chunkCount > 1 ? S3_PRESIGNED_URLS : S3_AUTH;
      const getUrls = async (start, end) => (await request(urlApi, "POST", {
        body: {
          bucket: up.Bucket,
          key: up.Key,
          partNumberEnd: end,
          partNumberStart: start,
          uploadId: up.UploadId,
          StorageNode: up.StorageNode
        }
      })).data.presignedUrls ?? {};
      const threads = Math.max(1, Math.min(chunkCount, Number(c.uploadThread) || 3));
      for (let i = 1; i <= chunkCount; i += batchSize) {
        const start = i;
        const end = Math.min(i + batchSize, chunkCount + 1);
        let urls = await getUrls(start, end);
        let refreshing = null;
        const uploadPart = async (cur) => {
          const part = buf.subarray((cur - 1) * CHUNK_SIZE, Math.min(cur * CHUNK_SIZE, size));
          let lastErr;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) await sleep(1e3 * 2 ** (attempt - 1));
            const url = urls[String(cur)];
            if (!url) throw new DriverError("UPSTREAM", `upload url for part ${cur} is empty`);
            const res = await ctx.fetch(url, { method: "PUT", body: part });
            if (res.ok) {
              await res.body?.cancel();
              return;
            }
            const text = await res.text();
            if (res.status === 403) {
              refreshing ??= getUrls(cur, end).then((u) => void (urls = u)).finally(() => refreshing = null);
              await refreshing;
            }
            lastErr = new DriverError("UPSTREAM", `upload chunk ${cur} failed, status code: ${res.status} ${text.slice(0, 200)}`);
          }
          throw lastErr;
        };
        const queue = Array.from({ length: end - start }, (_, k) => start + k);
        await Promise.all(
          Array.from({ length: Math.min(threads, queue.length) }, async () => {
            for (let cur = queue.shift(); cur !== void 0; cur = queue.shift()) await uploadPart(cur);
          })
        );
      }
      await request(UPLOAD_COMPLETE_V2, "POST", {
        body: {
          StorageNode: up.StorageNode,
          bucket: up.Bucket,
          fileId: up.FileId,
          fileSize: size,
          isMultipart: chunkCount > 1,
          key: up.Key,
          uploadId: up.UploadId
        }
      });
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const driver = {
      async init() {
        await request(USER_INFO, "GET", { platform: "web" });
      },
      async drop() {
        await request(LOGOUT, "POST", { body: {} }).catch(() => {
        });
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        for (let page = 1; ; page++) {
          await listLimit();
          const r = await request(FILE_LIST, "GET", {
            query: {
              driveId: "0",
              limit: "100",
              next: "0",
              orderBy: "file_id",
              orderDirection: "desc",
              parentFileId: id(dir),
              trashed: "false",
              SearchData: "",
              Page: String(page),
              OnlyLookAbnormalFile: "0",
              event: "homeListFile",
              operateType: "4",
              inDirectSpace: "false"
            }
          });
          const list = r.data?.InfoList ?? [];
          for (const f of list) out.push(toObj(f));
          if (!list.length || r.data.Next === "-1") break;
        }
        return out;
      },
      async link(file) {
        const f = fileOf(file);
        const r = await request(DOWNLOAD_INFO, "POST", {
          body: {
            driveId: 0,
            etag: f.Etag,
            fileId: f.FileId,
            fileName: f.FileName,
            s3keyFlag: f.S3KeyFlag,
            size: f.Size,
            type: f.Type
          }
        });
        return resolveDownload(ctx.fetch, r.data?.DownloadUrl ?? "");
      },
      async mkdir(parent, name) {
        await request(MKDIR, "POST", {
          body: { driveId: 0, etag: "", fileName: name, parentFileId: id(parent), size: 0, type: 1 }
        });
      },
      async move(obj, dst) {
        await request(MOVE, "POST", { body: { fileIdList: [{ FileId: id(obj) }], parentFileId: id(dst) } });
      },
      async rename(obj, newName) {
        await request(RENAME, "POST", { body: { driveId: 0, fileId: id(obj), fileName: newName } });
      },
      async remove(obj) {
        const f = fileOf(obj);
        const info = {
          FileName: f.FileName,
          Size: f.Size,
          UpdateAt: f.UpdateAt,
          FileId: f.FileId,
          Type: f.Type,
          Etag: f.Etag,
          S3KeyFlag: f.S3KeyFlag,
          DownloadUrl: f.DownloadUrl
        };
        await request(TRASH, "POST", { body: { driveId: 0, operation: true, fileTrashInfoList: [info] } });
      },
      async put(dir, file) {
        const ab = await new Response(file.stream).arrayBuffer();
        const buf = new Uint8Array(ab);
        const etag = await md5Hex(ab);
        const resp = await request(UPLOAD_REQUEST, "POST", {
          body: {
            driveId: 0,
            duplicate: 2,
            // 2 = overwrite
            etag: etag.toLowerCase(),
            fileName: file.name,
            parentFileId: id(dir),
            size: buf.byteLength,
            type: 0
          }
        });
        const up = resp.data;
        if (up.Reuse || !up.Key) return;
        if (!up.AccessKeyId || !up.SecretAccessKey || !up.SessionToken) {
          await newUpload(up, buf);
          return;
        }
        await s3PutObject(
          ctx.fetch,
          { accessKeyId: up.AccessKeyId, secretAccessKey: up.SecretAccessKey, sessionToken: up.SessionToken, endpoint: up.EndPoint, region: "123pan" },
          up.Bucket,
          up.Key,
          buf
        );
        await request(UPLOAD_COMPLETE, "POST", { body: { fileId: up.FileId } });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "123Pan through the web API (username + password).": "通过网页版 API 访问 123 云盘（用户名 + 密码）。", "Username": "用户名", "Phone number, passport or email.": "手机号、通行证或邮箱。", "Password": "密码", "Root folder id": "根文件夹 ID", "Access token": "访问令牌 (Access token)", "Optional. Filled in automatically after login.": "可选，登录后自动填写。", "Upload threads": "上传线程数", "the threads of upload": "上传使用的线程数", "Platform": "平台", "the platform header value, sent with API requests": "随 API 请求发送的 platform 请求头的值" }, "en": { "123云盘": "123Pan" } };
var entry_default = src_default;
export {
  entry_default as default
};
