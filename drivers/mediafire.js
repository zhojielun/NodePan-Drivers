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
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/mediafire/src/index.ts
var APP_BASE = "https://app.mediafire.com";
var API_BASE = "https://www.mediafire.com/api/1.5";
var HOST_BASE = "https://www.mediafire.com";
var USER_AGENT = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var SESSION_TTL = 8 * 60;
var MAX_BUFFERED_UPLOAD = 90 * 1024 * 1024;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var parseUtc = (s) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isNaN(t) ? void 0 : t;
};
var src_default = defineDriver({
  manifest: {
    name: "mediafire",
    displayName: "MediaFire",
    version: "1.0.0",
    sdk: 1,
    description: "MediaFire through its web API (cookie authentication).",
    openlist: ["MediaFire"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        required: true,
        help: "Required for MediaFire API authentication. Copy the `Cookie` request header from a logged-in browser session on www.mediafire.com."
      },
      {
        key: "sessionToken",
        label: "Session token",
        type: "password",
        help: "Optional for MediaFire API, can be auto-acquired from cookie"
      },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "time", "size"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "chunkSize", label: "Chunk size", type: "number", default: 100, help: "Items per folder listing request" },
      { key: "uploadThreads", label: "Upload threads", type: "number", default: 3, help: "concurrent upload threads" },
      { key: "limitRate", label: "Limit rate", type: "number", default: 2, help: "limit all api request rate ([limit]r/1s)" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let nextSlot = 0;
    async function throttle() {
      const rate = Number(c.limitRate) || 0;
      if (rate <= 0) return;
      const now = Date.now();
      const at = Math.max(now, nextSlot);
      nextSlot = at + 1e3 / rate;
      if (at > now) await sleep(at - now);
    }
    const commonHeaders = () => ({
      Cookie: c.cookie,
      "User-Agent": USER_AGENT,
      Origin: APP_BASE,
      Referer: APP_BASE + "/"
    });
    function mergeCookies(res) {
      const set = res.headers.getSetCookie();
      if (!set.length) return null;
      const jar = /* @__PURE__ */ new Map();
      for (const part of (c.cookie || "").split(";")) {
        const i = part.indexOf("=");
        if (i > 0) jar.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
      }
      for (const sc of set) {
        const first = sc.split(";")[0];
        const i = first.indexOf("=");
        if (i > 0) jar.set(first.slice(0, i).trim(), first.slice(i + 1).trim());
      }
      return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    async function sessionFromCookie() {
      await throttle();
      const res = await ctx.fetch(HOST_BASE + "/application/get_session_token.php", {
        method: "POST",
        headers: {
          Accept: "*/*",
          "Accept-Language": "en-US,en;q=0.9",
          "Content-Length": "0",
          Cookie: c.cookie,
          DNT: "1",
          Origin: HOST_BASE,
          Priority: "u=1, i",
          Referer: HOST_BASE + "/",
          "Sec-Ch-Ua-Mobile": "?0",
          "Sec-Fetch-Dest": "empty",
          "Sec-Fetch-Mode": "cors",
          "Sec-Fetch-Site": "same-site",
          "User-Agent": USER_AGENT
        }
      });
      if (res.status !== 200) throw new DriverError("UNAUTHORIZED", `failed to get session token from cookie (HTTP ${res.status})`);
      const data = await res.json().catch(() => ({}));
      const token = data.response?.session_token;
      if (!token) throw new DriverError("UNAUTHORIZED", "empty session token received (cookie expired?)");
      const cookie = mergeCookies(res);
      await ctx.saveConfig(cookie && cookie !== c.cookie ? { cookie, sessionToken: token } : { sessionToken: token });
      return token;
    }
    async function renewSession(old) {
      const r = await rawPost("/user/renew_session_token.php", { session_token: old, response_format: "json" });
      if (r.result !== "Success" || !r.session_token) throw new DriverError("UNAUTHORIZED", `MediaFire token renewal failed: ${r.message ?? r.result}`);
      await ctx.saveConfig({ sessionToken: r.session_token });
      return r.session_token;
    }
    let inflight = null;
    async function session(force = false) {
      if (!force) {
        const cached = await ctx.state.get("session_token");
        if (cached) return cached;
      }
      inflight ??= (async () => {
        let token;
        try {
          token = await sessionFromCookie();
        } catch (e) {
          if (!c.sessionToken) throw e;
          token = await renewSession(c.sessionToken);
        }
        await ctx.state.set("session_token", token, SESSION_TTL);
        return token;
      })().finally(() => inflight = null);
      return inflight;
    }
    async function parse(res) {
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300) || res.statusText);
      }
      if (!data?.response) throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300));
      return data.response;
    }
    async function rawPost(endpoint, form) {
      await throttle();
      const res = await ctx.fetch(API_BASE + endpoint, {
        method: "POST",
        headers: { ...commonHeaders(), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(form).toString()
      });
      return parse(res);
    }
    async function rawGet(endpoint, query) {
      await throttle();
      const res = await ctx.fetch(`${API_BASE}${endpoint}?${new URLSearchParams(query)}`, { headers: commonHeaders() });
      return parse(res);
    }
    const isSessionError = (r) => r.error === 105 || /session token/i.test(r.message ?? "");
    function fail(r) {
      const msg = `MediaFire API error: ${r.message ?? r.result}${r.error ? ` (${r.error})` : ""}`;
      const m = (r.message ?? "").toLowerCase();
      if (isSessionError(r)) throw new DriverError("UNAUTHORIZED", msg);
      if (m.includes("not found") || m.includes("invalid quickkey") || m.includes("invalid folder")) throw new DriverError("NOT_FOUND", msg);
      if (m.includes("already exists")) throw new DriverError("ALREADY_EXISTS", msg);
      if (m.includes("permission") || m.includes("not allowed")) throw new DriverError("FORBIDDEN", msg);
      throw new DriverError("UPSTREAM", msg);
    }
    async function api(method, endpoint, params) {
      for (let attempt = 0; ; attempt++) {
        const p = { ...params, session_token: await session(attempt > 0), response_format: "json" };
        const r = method === "GET" ? await rawGet(endpoint, p) : await rawPost(endpoint, p);
        if (r.result === "Success") return r;
        if (attempt === 0 && isSessionError(r)) continue;
        fail(r);
      }
    }
    const toObj = (id2, name, size, isDir, createdUtc) => {
      const t = parseUtc(createdUtc);
      return {
        id: id2,
        name,
        size,
        isDir,
        modified: t,
        created: t,
        mime: isDir ? void 0 : mimeFromName(name),
        thumb: !isDir && id2 ? `${HOST_BASE}/convkey/acaa/${id2}3g.jpg` : void 0
      };
    };
    async function contentByType(folderKey, type, chunk) {
      const r = await api("POST", "/folder/get_content.php", {
        folder_key: folderKey,
        content_type: type,
        chunk: String(chunk),
        chunk_size: String(c.chunkSize || 100),
        details: "yes",
        order_direction: c.orderDirection || "asc",
        order_by: c.orderBy || "name",
        filter: ""
      });
      return r.folder_content;
    }
    async function listFolder(folderKey) {
      const out = [];
      for (let chunk = 1; ; chunk++) {
        const folders = await contentByType(folderKey, "folders", chunk);
        const files = await contentByType(folderKey, "files", chunk);
        for (const f of folders?.folders ?? []) out.push(toObj(f.folderkey, f.name, 0, true, f.created_utc));
        for (const f of files?.files ?? []) out.push(toObj(f.quickkey, f.filename, Number(f.size) || 0, false, f.created_utc));
        if (folders?.more_chunks !== "yes" && files?.more_chunks !== "yes") break;
      }
      return out;
    }
    const id = (o) => o.id ?? "";
    async function actionToken() {
      const r = await api("POST", "/user/get_action_token.php", { type: "upload", lifespan: "1440" });
      if (!r.action_token) throw new DriverError("UPSTREAM", "MediaFire action token failed");
      return r.action_token;
    }
    async function actionPost(endpoint, token, form) {
      const r = await rawPost(endpoint, { ...form, session_token: token, response_format: "json" });
      if (r.result !== "Success") fail(r);
      return r;
    }
    async function uploadCheck(token, name, size, hash, folderKey) {
      return await actionPost("/upload/check.php", token, {
        filename: name,
        size: String(size),
        hash,
        folder_key: folderKey,
        resumable: "yes"
      });
    }
    async function removeObj(obj) {
      if (obj.isDir) await api("POST", "/folder/delete.php", { folder_key: id(obj) });
      else await api("POST", "/file/delete.php", { quick_key: id(obj) });
    }
    async function uploadUnits(token, check, buf, name, fileHash, folderKey) {
      const ru = check.resumable_upload;
      const unitSize = Number(ru.unit_size) || 0;
      const numUnits = Number(ru.number_of_units) || 0;
      const uploadKey = ru.upload_key ?? "";
      if (unitSize <= 0 || numUnits <= 0) throw new DriverError("UPSTREAM", "MediaFire returned no resumable upload units");
      const words = (ru.bitmap?.words ?? []).map((w) => parseInt(w, 10)).filter((n) => !Number.isNaN(n));
      const uploaded = (unit) => {
        const w = Math.floor(unit / 16);
        return w < words.length && (words[w] >> unit % 16 & 1) === 1;
      };
      let finalKey = "";
      let next = 0;
      const worker = async () => {
        for (; ; ) {
          const unit = next++;
          if (unit >= numUnits) return;
          if (uploaded(unit)) continue;
          const start = unit * unitSize;
          const part = buf.slice(start, Math.min(start + unitSize, buf.byteLength));
          const unitHash = toHex(await digest("SHA-256", part));
          const q = new URLSearchParams({ folder_key: folderKey, response_format: "json", session_token: token, key: uploadKey });
          let lastErr;
          for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) await sleep(1e3 * 2 ** (attempt - 1));
            try {
              await throttle();
              const res = await ctx.fetch(`${API_BASE}/upload/resumable.php?${q}`, {
                method: "POST",
                headers: {
                  ...commonHeaders(),
                  "x-filehash": fileHash,
                  "x-filesize": String(buf.byteLength),
                  "x-unit-id": String(unit),
                  "x-unit-size": String(part.byteLength),
                  "x-unit-hash": unitHash,
                  "x-filename": name,
                  "Content-Type": "application/octet-stream"
                },
                body: part
              });
              const text = await res.text();
              let data = {};
              try {
                data = JSON.parse(text);
              } catch {
                throw new DriverError("UPSTREAM", `resumable upload: unparsable response (HTTP ${res.status})`);
              }
              if (res.status !== 200) throw errorFromStatus(res.status, "resumable upload failed");
              finalKey = data.response?.doupload?.key ?? finalKey;
              lastErr = void 0;
              break;
            } catch (e) {
              lastErr = e;
            }
          }
          if (lastErr) throw lastErr;
        }
      };
      const threads = Math.max(1, Math.min(numUnits, Number(c.uploadThreads) || 1));
      await Promise.all(Array.from({ length: threads }, worker));
      return finalKey;
    }
    async function pollUpload(token, key) {
      for (let i = 0; ; i++) {
        const r = await actionPost("/upload/poll_upload.php", token, { key });
        const d = r.doupload;
        if (d?.quickkey || d?.status === "99" || i >= 9) return d;
        await sleep(1e3);
      }
    }
    const driver = {
      async init() {
        if (!c.cookie) throw new DriverError("INVALID_CONFIG", "missing Cookie");
        await session(true);
      },
      async root() {
        return { id: "", name: "", size: 0, isDir: true };
      },
      list: (dir) => listFolder(id(dir)),
      async link(file) {
        const r = await api("GET", "/file/get_links.php", { quick_key: id(file), link_type: "direct_download" });
        let url = r.links?.[0]?.direct_download;
        if (!url) throw new DriverError("UPSTREAM", "no download links found");
        const head = await ctx.fetch(url, { method: "HEAD", redirect: "manual" });
        await head.body?.cancel();
        if (head.status === 302) url = head.headers.get("location") || url;
        return {
          url,
          headers: { Origin: APP_BASE, Referer: APP_BASE + "/", "User-Agent": USER_AGENT }
        };
      },
      async mkdir(parent, name) {
        const r = await api("POST", "/folder/create.php", { parent_key: id(parent), foldername: name });
        return toObj(r.folder_key, r.name || name, 0, true, r.created_utc);
      },
      async move(obj, dst) {
        if (obj.isDir) await api("POST", "/folder/move.php", { folder_key_src: id(obj), folder_key_dst: id(dst) });
        else await api("POST", "/file/move.php", { quick_key: id(obj), folder_key: id(dst) });
      },
      async rename(obj, newName) {
        if (obj.isDir) await api("POST", "/folder/update.php", { folder_key: id(obj), foldername: newName });
        else await api("POST", "/file/update.php", { quick_key: id(obj), filename: newName });
        return { ...obj, name: newName, mime: obj.isDir ? void 0 : mimeFromName(newName) };
      },
      async copy(obj, dst) {
        const r = obj.isDir ? await api("POST", "/folder/copy.php", { folder_key_src: id(obj), folder_key_dst: id(dst) }) : await api("POST", "/file/copy.php", { quick_key: id(obj), folder_key: id(dst) });
        const keys = obj.isDir ? r.new_folderkeys : r.new_quickkeys;
        return { ...obj, id: keys?.[0] ?? "" };
      },
      remove: removeObj,
      async put(dir, file) {
        if (file.size > MAX_BUFFERED_UPLOAD)
          throw new DriverError("NOT_SUPPORTED", `MediaFire uploads need the whole-file SHA-256 up front; files above ${MAX_BUFFERED_UPLOAD >> 20} MiB are not supported`);
        const buf = new Uint8Array(await new Response(file.stream).arrayBuffer());
        if (buf.byteLength > MAX_BUFFERED_UPLOAD) throw new DriverError("NOT_SUPPORTED", `file too large to buffer (> ${MAX_BUFFERED_UPLOAD >> 20} MiB)`);
        const fileHash = await sha256Hex(buf);
        const folderKey = id(dir);
        const token = await actionToken();
        let check = await uploadCheck(token, file.name, buf.byteLength, fileHash, folderKey);
        if (check.hash_exists === "yes" && check.in_folder === "yes" && check.file_exists === "yes") {
          const existing = (await listFolder(folderKey)).find((o) => !o.isDir && o.name === file.name);
          if (existing) return existing;
        }
        if (check.file_exists === "yes") {
          const existing = (await listFolder(folderKey)).find((o) => !o.isDir && o.name === file.name);
          if (existing) {
            await removeObj(existing);
            check = await uploadCheck(token, file.name, buf.byteLength, fileHash, folderKey);
          }
        }
        const pollKey = check.resumable_upload?.all_units_ready === "yes" ? check.resumable_upload.upload_key ?? "" : await uploadUnits(token, check, buf, file.name, fileHash, folderKey);
        if (!pollKey) throw new DriverError("UPSTREAM", "MediaFire returned no upload key");
        const d = await pollUpload(token, pollKey);
        return {
          id: d?.quickkey ?? "",
          name: file.name,
          size: buf.byteLength,
          isDir: false,
          mime: mimeFromName(file.name),
          hash: { sha256: fileHash }
        };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "MediaFire through its web API (cookie authentication).": "通过网页版 API 访问 MediaFire（Cookie 认证）。", "Required for MediaFire API authentication. Copy the `Cookie` request header from a logged-in browser session on www.mediafire.com.": "MediaFire API 认证必填。从已登录 www.mediafire.com 的浏览器中复制 `Cookie` 请求头。", "Session token": "会话令牌", "Optional for MediaFire API, can be auto-acquired from cookie": "MediaFire API 可选项，可根据 Cookie 自动获取", "Order by": "排序依据", "name": "名称", "time": "时间", "size": "大小", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Chunk size": "分片大小", "Items per folder listing request": "列目录时每次请求返回的条目数", "Upload threads": "上传线程数", "concurrent upload threads": "上传并发线程数", "Limit rate": "请求限速", "limit all api request rate ([limit]r/1s)": "限制所有 API 的请求频率（每秒 [limit] 次）" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
