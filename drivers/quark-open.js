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
var md5Hex = async (d) => toHex(await digest("MD5", d));
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/quark-open/src/index.ts
var API = "https://open-api-drive.quark.cn";
var UA = "go-resty/3.0.0-beta.1 (https://resty.dev)";
var MAX_PUT = 80 * 1024 * 1024;
async function readAll(file, max) {
  const tooBig = () => new DriverError("NOT_SUPPORTED", `files above ${max >> 20} MiB cannot be uploaded to this storage (it needs the file hash before the upload starts)`);
  if (file.size > max) {
    await file.stream.cancel();
    throw tooBig();
  }
  const reader = file.stream.getReader();
  if (file.size >= 0) {
    const buf2 = new Uint8Array(file.size);
    let n = 0;
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > buf2.length) throw new DriverError("UPSTREAM", "upload stream longer than declared size");
      buf2.set(value, n);
      n += value.length;
    }
    if (n !== buf2.length) throw new DriverError("UPSTREAM", "upload stream shorter than declared size");
    return buf2;
  }
  const chunks = [];
  let total = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let o = 0;
  for (const ch of chunks) {
    buf.set(ch, o);
    o += ch.length;
  }
  return buf;
}
var src_default = defineDriver({
  manifest: {
    name: "quark-open",
    displayName: "夸克网盘 Open",
    version: "1.0.0",
    sdk: 1,
    description: "Quark Drive (夸克网盘) through the open platform API.",
    openlist: ["QuarkOpen"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "none",
        options: ["none", "file_type", "file_name", "updated_at", "created_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "useOnlineApi", label: "Use online API", type: "boolean", default: true },
      { key: "apiUrlAddress", label: "Online API address", type: "url", default: "https://api.oplist.org/quarkyun/renewapi" },
      { key: "accessToken", label: "Access token", type: "password", default: "", help: "Filled in automatically on refresh." },
      { key: "refreshToken", label: "Refresh token", type: "password", required: true, help: "Obtain it from the OpenList token page (api.oplist.org)." },
      { key: "appId", label: "App ID", type: "string", required: true, help: "Keep it empty if you don't have one" },
      { key: "signKey", label: "Sign key", type: "password", required: true, help: "Keep it empty if you don't have one" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let userId = "";
    let refreshInflight = null;
    async function sign(method, path) {
      const tm = String(Date.now());
      const token = await sha256Hex(`${method}&${path}&${tm}&${c.signKey ?? ""}`);
      return { tm, token, reqId: crypto.randomUUID() };
    }
    async function refreshOnce() {
      if (!c.useOnlineApi || !c.apiUrlAddress) {
        throw new DriverError("INVALID_CONFIG", "local token refresh is not implemented (as in OpenList); enable the online API");
      }
      const u = new URL(c.apiUrlAddress);
      u.searchParams.set("refresh_ui", c.refreshToken);
      u.searchParams.set("server_use", "true");
      u.searchParams.set("driver_txt", "quarkyun_oa");
      const res = await ctx.fetch(u.toString());
      const data = await res.json().catch(() => ({}));
      if (!data.refresh_token || !data.access_token) {
        throw new DriverError(
          "UNAUTHORIZED",
          data.text ? `failed to refresh token: ${data.text}` : "empty token returned from official API, a wrong refresh token may have been used"
        );
      }
      await ctx.saveConfig({ refreshToken: data.refresh_token, accessToken: data.access_token });
    }
    async function refresh() {
      refreshInflight ??= (async () => {
        let err;
        for (let i = 0; i < 4; i++) {
          try {
            return await refreshOnce();
          } catch (e) {
            err = e;
            if (e instanceof DriverError && e.code === "INVALID_CONFIG") break;
          }
        }
        throw err;
      })().finally(() => refreshInflight = null);
      return refreshInflight;
    }
    async function request(method, path, body, manual) {
      for (let attempt = 0; ; attempt++) {
        const s = manual ?? await sign(method, path);
        const u = new URL(API + path);
        u.searchParams.set("req_id", s.reqId);
        u.searchParams.set("access_token", c.accessToken ?? "");
        const headers = {
          accept: "application/json, text/plain, */*",
          "user-agent": UA,
          "x-pan-tm": s.tm,
          "x-pan-token": s.token,
          "x-pan-client-id": c.appId ?? ""
        };
        if (body !== void 0) headers["content-type"] = "application/json";
        const res = await ctx.fetch(u.toString(), { method, headers, body: body === void 0 ? void 0 : JSON.stringify(body) });
        const text = await res.text();
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200) || res.statusText);
        }
        const status = Number(data?.status ?? 0);
        const errno = Number(data?.errno ?? 0);
        const info = data?.error_info ?? "";
        const tokenExpired = status === -1 && (errno === 11001 || errno === 14001 && info.includes("access_token"));
        if (tokenExpired) {
          if (attempt > 0) throw new DriverError("UNAUTHORIZED", info || "access token invalid");
          await refresh();
          continue;
        }
        if (!res.ok || status >= 400 || errno !== 0) {
          throw errorFromStatus(status >= 400 ? status : res.status >= 400 ? res.status : 502, info || `errno ${errno}`);
        }
        return data;
      }
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const toObj = (f) => {
      const isDir = f.file_type === "0";
      return {
        id: f.fid,
        name: f.filename,
        size: f.size ?? 0,
        isDir,
        modified: f.updated_at || void 0,
        created: f.created_at || void 0,
        mime: isDir ? void 0 : mimeFromName(f.filename),
        thumb: f.thumbnail_url || void 0
      };
    };
    async function proofCode(buf, seed) {
      if (buf.length === 0) return "";
      const n = BigInt("0x" + (await md5Hex(seed)).slice(0, 16));
      const start = Number(n % BigInt(buf.length));
      return toBase64(buf.subarray(start, Math.min(start + 8, buf.length)));
    }
    const driver = {
      async init() {
        if (!c.accessToken) await refresh();
        const r = await request("GET", "/open/v1/user/info");
        if (!r.data?.user_id) throw new DriverError("UPSTREAM", "failed to get user ID");
        userId = r.data.user_id;
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let cursor;
        for (; ; ) {
          const body = {
            parent_fid: id(dir),
            size: 100,
            sort: c.orderBy && c.orderBy !== "none" ? `${c.orderBy}:${c.orderDirection || "asc"}` : "file_name:asc"
          };
          if (cursor?.token) body.query_cursor = cursor;
          const r = await request(
            "POST",
            "/open/v1/file/list",
            body
          );
          for (const f of r.data?.file_list ?? []) out.push(toObj(f));
          if (r.data?.last_page || !r.data?.next_query_cursor?.token) break;
          cursor = r.data.next_query_cursor;
        }
        return out;
      },
      async link(file) {
        const r = await request("POST", "/open/v1/file/get_download_url", { fid: id(file) });
        if (!r.data?.download_url) throw new DriverError("UPSTREAM", "no download url");
        return {
          url: r.data.download_url,
          headers: { Cookie: `x_pan_client_id=${c.appId}; x_pan_access_token=${c.accessToken}` },
          expiresAt: Date.now() + 10 * 6e4
        };
      },
      async mkdir(parent, name) {
        await request("POST", "/open/v1/dir", { dir_path: name, pdir_fid: id(parent) });
      },
      async move(obj, dst) {
        await request("POST", "/open/v1/file/move", { action_type: 1, fid_list: [id(obj)], to_pdir_fid: id(dst) });
      },
      async rename(obj, newName) {
        await request("POST", "/open/v1/file/rename", { fid: id(obj), file_name: newName, conflict_mode: "REUSE" });
      },
      async remove(obj) {
        await request("POST", "/open/v1/file/delete", { action_type: 1, fid_list: [id(obj)] });
      },
      async put(dir, file) {
        const buf = await readAll(file, MAX_PUT);
        const size = buf.length;
        const [md5, sha1] = await Promise.all([digest("MD5", buf), digest("SHA-1", buf)]);
        const path = "/open/v1/file/upload_pre";
        const s = await sign("POST", path);
        const seed1 = await md5Hex(userId + s.token);
        const seed2 = await md5Hex(String(size));
        const now = Date.now();
        const pre = await request(
          "POST",
          path,
          {
            file_name: file.name,
            size,
            format_type: file.mime || mimeFromName(file.name),
            md5: toHex(md5),
            sha1: toHex(sha1),
            l_created_at: now,
            l_updated_at: now,
            pdir_fid: id(dir),
            same_path_reuse: true,
            proof_version: "v1",
            proof_seed1: seed1,
            proof_seed2: seed2,
            proof_code1: await proofCode(buf, seed1),
            proof_code2: await proofCode(buf, seed2)
          },
          s
        );
        if (pre.data.finish) return;
        const partSize = pre.data.part_size;
        if (!(partSize > 0)) throw new DriverError("UPSTREAM", "invalid part size");
        const partInfo = [];
        for (let off = 0, n = 1; off < size; off += partSize, n++) partInfo.push({ part_number: n, part_size: Math.min(partSize, size - off) });
        const up = await request("POST", "/open/v1/file/get_upload_urls", { task_id: pre.data.task_id, part_info_list: partInfo });
        const etags = [];
        for (let i = 0; i < up.data.upload_urls.length; i++) {
          const u = up.data.upload_urls[i];
          const off = i * partSize;
          const res = await ctx.fetch(u.upload_url, {
            method: "PUT",
            headers: {
              authorization: u.signature_info.signature,
              "x-oss-date": up.data.common_headers["X-Oss-Date"],
              "x-oss-content-sha256": up.data.common_headers["X-Oss-Content-Sha256"],
              "user-agent": "Go-http-client/1.1"
            },
            body: buf.subarray(off, Math.min(off + partSize, size))
          });
          if (res.status !== 200) throw new DriverError("UPSTREAM", `failed to upload part ${i}: up status: ${res.status}, error: ${(await res.text()).slice(0, 300)}`);
          await res.body?.cancel();
          etags.push(res.headers.get("etag") ?? "");
        }
        if (etags.length !== partInfo.length) {
          throw new DriverError("UPSTREAM", `part info count (${partInfo.length}) does not match etags count (${etags.length})`);
        }
        const fin = await request("POST", "/open/v1/file/upload_finish", {
          task_id: pre.data.task_id,
          part_info_list: partInfo.map((p, i) => ({ ...p, etag: etags[i] }))
        });
        if (!fin.data?.finish) throw new DriverError("UPSTREAM", `upload finish failed, task_id: ${fin.data?.task_id ?? pre.data.task_id}`);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Quark Drive (夸克网盘) through the open platform API.": "通过开放平台 API 访问夸克网盘。", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "none": "无", "file_type": "文件类型", "file_name": "文件名", "updated_at": "更新时间", "created_at": "创建时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Use online API": "使用在线 API", "Online API address": "在线 API 地址", "Access token": "访问令牌 (Access token)", "Filled in automatically on refresh.": "更新令牌时自动填写。", "Refresh token": "刷新令牌 (Refresh token)", "Obtain it from the OpenList token page (api.oplist.org).": "从 OpenList 令牌页面（api.oplist.org）获取。", "App ID": "应用 ID", "Keep it empty if you don't have one": "没有则留空", "Sign key": "签名密钥" }, "en": { "夸克网盘 Open": "Quark Open", "Quark Drive (夸克网盘) through the open platform API.": "Quark Drive through the open platform API." } };
var entry_default = src_default;
export {
  entry_default as default
};
