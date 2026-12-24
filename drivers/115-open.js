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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var sha1Hex = async (d) => toHex(await digest("SHA-1", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/115-open/src/oss.ts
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

// plugins/115-open/src/index.ts
var API = "https://proapi.115.com";
var API_REFRESH_TOKEN = "https://passportapi.115.com/open/refreshToken";
var API_USER_INFO = API + "/open/user/info";
var API_UPLOAD_GET_TOKEN = API + "/open/upload/get_token";
var API_UPLOAD_INIT = API + "/open/upload/init";
var API_MKDIR = API + "/open/folder/add";
var API_GET_FILES = API + "/open/ufile/files";
var API_FOLDER_INFO = API + "/open/folder/get_info";
var API_COPY = API + "/open/ufile/copy";
var API_MOVE = API + "/open/ufile/move";
var API_DOWNURL = API + "/open/ufile/downurl";
var API_UPDATE = API + "/open/ufile/update";
var API_DELETE = API + "/open/ufile/delete";
var DEFAULT_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var PRE_HASH_SIZE = 128 * 1024;
var PART_SIZE = 20 * 1024 * 1024;
var ApiError = class extends DriverError {
  constructor(apiCode, message) {
    super(apiCode === 430004 ? "NOT_FOUND" : String(apiCode).startsWith("401") || apiCode === 99 ? "UNAUTHORIZED" : "UPSTREAM", `code: ${apiCode}, message: ${message}`);
    this.apiCode = apiCode;
  }
  apiCode;
};
var OBJECT_NOT_FOUND = () => new ApiError(430004, "object not found");
var isObjectNotFound = (e) => e instanceof ApiError && e.apiCode === 430004;
var toObj = (f) => {
  const isDir = f.fc === "0";
  return {
    id: f.fid,
    name: f.fn,
    size: Number(f.fs) || 0,
    isDir,
    modified: f.upt ? Number(f.upt) * 1e3 : void 0,
    created: f.uppt ? Number(f.uppt) * 1e3 : void 0,
    mime: isDir ? void 0 : mimeFromName(f.fn),
    thumb: f.thumb || void 0,
    hash: f.sha1 ? { sha1: f.sha1.toLowerCase() } : void 0,
    extra: { pc: f.pc ?? "", pid: f.pid ?? "" }
  };
};
function clean(p) {
  const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
var join = (...parts) => clean(parts.join("/"));
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var src_default = defineDriver({
  manifest: {
    name: "115-open",
    displayName: "115开放平台",
    version: "1.0.0",
    sdk: 1,
    description: "115 Cloud through the official open platform API.",
    openlist: ["115 Open"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        options: ["file_name", "file_size", "user_utime", "file_type"].map((v) => ({ label: v, value: v }))
      },
      { key: "orderDirection", label: "Order direction", type: "select", options: ["asc", "desc"].map((v) => ({ label: v, value: v })) },
      { key: "limitRate", label: "Limit rate", type: "number", default: 1, help: "limit all api request rate ([limit]r/1s)" },
      { key: "pageSize", label: "Page size", type: "number", default: 200, help: "list api per page size of 115open driver" },
      { key: "accessToken", label: "Access token", type: "password", required: true },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        required: true,
        help: "From the OpenList 115 Open token page. Refresh tokens are single use and rotated automatically."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let parentPath = "/";
    let refreshing = null;
    const interval = Number(c.limitRate) > 0 ? 1e3 / Number(c.limitRate) : 0;
    let nextAt = 0;
    async function waitLimit() {
      if (!interval) return;
      const now = Date.now();
      const at = Math.max(now, nextAt);
      nextAt = at + interval;
      if (at > now) await sleep(at - now);
    }
    const rootId = () => c.rootFolderId || "0";
    const pageSize = () => {
      const n = Number(c.pageSize);
      return n <= 0 ? 200 : Math.min(n, 1150);
    };
    async function tokens() {
      const s = await ctx.state.get("tokens");
      return { accessToken: s?.accessToken || c.accessToken || "", refreshToken: s?.refreshToken || c.refreshToken || "" };
    }
    async function doRefresh() {
      const cur = await tokens();
      if (!cur.refreshToken) throw new DriverError("UNAUTHORIZED", "missing refresh token");
      const res = await ctx.fetch(API_REFRESH_TOKEN, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ refresh_token: cur.refreshToken }).toString()
      });
      const r = await res.json().catch(() => ({}));
      if (r.code) throw new DriverError("UNAUTHORIZED", `refresh token failed: code: ${r.code}, message: ${r.message}`);
      if (r.error) throw new DriverError("UNAUTHORIZED", `refresh token failed: error: ${r.error}, errno: ${r.errno}`);
      if (!res.ok) throw errorFromStatus(res.status, "refresh token failed");
      const next = { accessToken: r.data?.access_token || cur.accessToken, refreshToken: r.data?.refresh_token || cur.refreshToken };
      await ctx.state.set("tokens", next);
      await ctx.saveConfig(next);
      return next.accessToken;
    }
    const refresh = () => refreshing ??= doRefresh().finally(() => refreshing = null);
    async function auth(url, method, params = {}, opts = {}) {
      const form = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== ""));
      for (let retried = false; ; retried = true) {
        const { accessToken } = await tokens();
        const headers = {};
        if (accessToken) headers.authorization = `Bearer ${accessToken}`;
        if (opts.ua) headers["user-agent"] = opts.ua;
        if (method === "POST") headers["content-type"] = "application/x-www-form-urlencoded";
        const qs = method === "GET" && form.toString() ? `?${form}` : "";
        const res = await ctx.fetch(url + qs, { method, headers, body: method === "POST" ? form.toString() : void 0 });
        const text = await res.text();
        let r;
        try {
          r = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
        }
        if (!r.state) {
          const code = Number(r.code) || 0;
          if (!retried && (code === 99 || String(code).startsWith("401"))) {
            await refresh();
            continue;
          }
          throw new ApiError(code, r.message ?? "");
        }
        return opts.raw ? r : r.data;
      }
    }
    function folderInfo(data) {
      if (Array.isArray(data)) {
        if (!data.length) throw OBJECT_NOT_FOUND();
        return data[0];
      }
      return data ?? {};
    }
    const infoByPath = async (path) => folderInfo(await auth(API_FOLDER_INFO, "POST", { path }));
    async function listId(cid) {
      const out = [];
      const size = pageSize();
      for (let offset = 0; ; offset += size) {
        await waitLimit();
        const r = await auth(
          API_GET_FILES,
          "GET",
          {
            cid,
            limit: String(size),
            offset: String(offset),
            asc: c.orderDirection === "asc" ? "1" : "0",
            o: c.orderBy ?? "",
            custom_order: "0",
            stdir: "0",
            star: "0",
            cur: "0",
            show_dir: "1"
          },
          { raw: true }
        );
        const page = r.data ?? [];
        for (const f of page) out.push(toObj(f));
        if (out.length >= Number(r.count) || !page.length) break;
      }
      return out;
    }
    async function getFromParent(path, id) {
      path = clean(path);
      const i = path.lastIndexOf("/");
      const parent = clean(path.slice(0, i) || "/");
      const name = path.slice(i + 1);
      let parentId = rootId();
      if (parent !== clean(parentPath)) {
        await waitLimit();
        try {
          const info = await infoByPath(parent);
          parentId = info.file_id ?? "";
        } catch (e) {
          if (!isObjectNotFound(e)) throw e;
          parentId = (await getFromParent(parent, "")).id;
        }
      }
      const files = await listId(parentId);
      const hit = files.find((f) => id ? f.id === id : f.name === name);
      if (!hit) throw OBJECT_NOT_FOUND();
      return hit;
    }
    const oid = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function ossUpload(buf, init) {
      const cb = Array.isArray(init.callback) ? init.callback[0] : init.callback;
      let creds;
      const loadToken = async () => {
        await waitLimit();
        const t = await auth(API_UPLOAD_GET_TOKEN, "GET");
        creds = { endpoint: t.endpoint, accessKeyId: t.AccessKeyId, accessKeySecret: t.AccessKeySecret, securityToken: t.SecurityToken };
      };
      await loadToken();
      const withToken = async (op) => {
        try {
          return await op();
        } catch (e) {
          if (!(e instanceof DriverError) || !e.message.includes("SecurityTokenExpired")) throw e;
          await loadToken();
          return op();
        }
      };
      const oss = (method, sub, headers, body) => ossRequest(ctx.fetch, { endpoint: creds.endpoint, bucket: String(init.bucket), object: String(init.object), method, creds, sub, headers, body });
      const initRes = await withToken(() => oss("POST", { uploads: "", sequential: "" }));
      const uploadId = /<UploadId>([^<]*)<\/UploadId>/.exec(await initRes.text())?.[1];
      if (!uploadId) throw new DriverError("UPSTREAM", "OSS InitiateMultipartUpload returned no upload id");
      const total = buf.byteLength;
      const count = Math.max(1, Math.ceil(total / PART_SIZE));
      const parts = [];
      for (let n = 1; n <= count; n++) {
        const part = buf.subarray((n - 1) * PART_SIZE, Math.min(n * PART_SIZE, total));
        let lastErr;
        for (let attempt = 0; attempt < 3; attempt++) {
          if (attempt > 0) await sleep(1e3 * 2 ** (attempt - 1));
          try {
            const res = await withToken(() => oss("PUT", { partNumber: String(n), uploadId }, void 0, part));
            await res.body?.cancel();
            parts.push(res.headers.get("etag") ?? "");
            lastErr = void 0;
            break;
          } catch (e) {
            lastErr = e;
          }
        }
        if (lastErr) throw lastErr;
      }
      const xml = "<CompleteMultipartUpload>" + parts.map((etag, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${etag.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
      const done = await withToken(
        () => oss(
          "POST",
          { uploadId },
          {
            "content-type": "application/xml",
            "x-oss-callback": toBase64(new TextEncoder().encode(String(cb?.callback ?? ""))),
            "x-oss-callback-var": toBase64(new TextEncoder().encode(String(cb?.callback_var ?? "")))
          },
          xml
        )
      );
      await done.body?.cancel();
    }
    const driver = {
      async init() {
        const t = await tokens();
        if (!t.accessToken && !t.refreshToken) throw new DriverError("INVALID_CONFIG", "access token or refresh token is required");
        if (!t.accessToken) await refresh();
        await auth(API_USER_INFO, "GET");
        parentPath = "/";
        if (rootId() !== "0") {
          const info = folderInfo(await auth(API_FOLDER_INFO, "GET", { file_id: rootId() }));
          if (info.file_id !== "0") parentPath = join(parentPath, info.file_name ?? "");
          for (const p of [...info.paths ?? []].reverse()) {
            parentPath = p.file_id === "0" ? join("/", parentPath) : join("/", p.file_name, parentPath);
          }
        }
      },
      async root() {
        return { id: rootId(), name: "", size: 0, isDir: true };
      },
      async get(path) {
        await waitLimit();
        const full = join(parentPath, path);
        try {
          let info;
          try {
            info = await infoByPath(full);
          } catch (e) {
            if (isObjectNotFound(e)) return await getFromParent(full, "");
            if (e instanceof ApiError) return null;
            throw e;
          }
          if (!info.file_id) return null;
          const upt = Number.parseInt(info.utime ?? "", 10) || 0;
          const isDir = info.file_category === "0";
          if (!isDir && upt <= 0) return await getFromParent(full, info.file_id);
          const uppt = Number.parseInt(info.ptime ?? "", 10) || 0;
          return toObj({
            fid: info.file_id,
            fn: info.file_name ?? "",
            fc: info.file_category ?? "",
            sha1: info.sha1,
            pc: info.pick_code,
            fs: info.size_byte,
            upt,
            uppt
          });
        } catch (e) {
          if (isObjectNotFound(e)) return null;
          throw e;
        }
      },
      list: (dir) => listId(oid(dir)),
      async link(file, args) {
        await waitLimit();
        const ua = args.userAgent || DEFAULT_UA;
        const pc = String(file.extra?.pc ?? "");
        const r = await auth(API_DOWNURL, "POST", { pick_code: pc }, { ua });
        const url = r?.[oid(file)]?.url?.url;
        if (!url) throw new DriverError("UPSTREAM", "can't get link");
        return { url, headers: { "User-Agent": ua } };
      },
      async mkdir(parent, name) {
        await waitLimit();
        const r = await auth(API_MKDIR, "POST", { pid: oid(parent), file_name: name });
        const now = Math.floor(Date.now() / 1e3);
        return toObj({ fid: r.file_id, pid: oid(parent), fn: name, fc: "0", upt: now, uppt: now });
      },
      async move(obj, dst) {
        await waitLimit();
        await auth(API_MOVE, "POST", { file_ids: oid(obj), to_cid: oid(dst) });
      },
      async rename(obj, newName) {
        await waitLimit();
        await auth(API_UPDATE, "POST", { file_id: oid(obj), file_name: newName });
      },
      async copy(obj, dst) {
        await waitLimit();
        await auth(API_COPY, "POST", { pid: oid(dst), file_id: oid(obj), no_dupli: "1" });
      },
      async remove(obj) {
        await waitLimit();
        await auth(API_DELETE, "POST", { file_ids: oid(obj), parent_id: String(obj.extra?.pid ?? "") });
      },
      async put(dir, file) {
        await waitLimit();
        const ab = await new Response(file.stream).arrayBuffer();
        const buf = new Uint8Array(ab);
        const sha1 = (await sha1Hex(ab)).toUpperCase();
        const preId = (await sha1Hex(buf.subarray(0, Math.min(PRE_HASH_SIZE, buf.byteLength)))).toUpperCase();
        const base = { file_name: file.name, file_size: String(buf.byteLength), target: `U_1_${oid(dir)}`, fileid: sha1, preid: preId };
        let init = await auth(API_UPLOAD_INIT, "POST", base);
        if (Number(init.status) === 2) return;
        if ([6, 7, 8].includes(Number(init.status))) {
          const [start, end] = String(init.sign_check ?? "").split("-").map((s) => Number.parseInt(s, 10));
          if (Number.isNaN(start) || Number.isNaN(end)) throw new DriverError("UPSTREAM", "bad sign_check from upload/init");
          const signVal = (await sha1Hex(buf.subarray(start, end + 1))).toUpperCase();
          init = await auth(API_UPLOAD_INIT, "POST", { ...base, sign_key: String(init.sign_key ?? ""), sign_val: signVal });
          if (Number(init.status) === 2) return;
        }
        await ossUpload(buf, init);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "115 Cloud through the official open platform API.": "通过官方开放平台 API 访问 115 网盘。", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "file_name": "文件名", "file_size": "文件大小", "user_utime": "修改时间", "file_type": "文件类型", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Limit rate": "请求限速", "limit all api request rate ([limit]r/1s)": "限制所有 API 的请求频率（每秒 [limit] 次）", "Page size": "每页数量", "list api per page size of 115open driver": "115 开放平台驱动列目录时，每页返回的数量", "Access token": "访问令牌 (Access token)", "Refresh token": "刷新令牌 (Refresh token)", "From the OpenList 115 Open token page. Refresh tokens are single use and rotated automatically.": "从 OpenList 的 115 Open 令牌页面获取。刷新令牌只能使用一次，会自动更新。" }, "en": { "115开放平台": "115 Open Platform" } };
var entry_default = src_default;
export {
  entry_default as default
};
