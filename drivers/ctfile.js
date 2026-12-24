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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/ctfile/src/index.ts
var DEFAULT_BASE_URL = "https://rest.ctfile.com/v1";
var DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
var ROOT_FOLDER_ID = "d0";
var MAX_LIST_PAGES = 500;
var MAX_UPLOAD = 90 * 1024 * 1024;
var SESSION_EXPIRED = "session expired (401); regenerate the session token under 开放接口登录密钥管理";
var ApiError = class extends Error {
  constructor(code, apiMessage, raw) {
    super(`CtFile API error (code=${code}): ${apiMessage}`);
    this.code = code;
    this.apiMessage = apiMessage;
    this.raw = raw;
  }
  code;
  apiMessage;
  raw;
};
var toInt = (v) => {
  if (typeof v === "number") return Math.trunc(v);
  if (typeof v === "string") {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
};
var toStr = (v) => v == null ? "" : String(v);
var stripIdPrefix = (id) => /^[df]\d/.test(id) ? id.slice(1) : id;
var normFolder = (id) => !id || id === "0" ? ROOT_FOLDER_ID : id;
function parseDate(v) {
  if (typeof v === "number") return v > 0 ? v * 1e3 : void 0;
  if (typeof v !== "string" || !v) return void 0;
  if (/^\d+$/.test(v)) return +v > 0 ? +v * 1e3 : void 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})Z?$/.exec(v);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  return void 0;
}
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function toDriverError(e) {
  const msg = e.message;
  if (e.code === 401) return new DriverError("UNAUTHORIZED", SESSION_EXPIRED);
  if (e.code === 403) return new DriverError("FORBIDDEN", msg);
  if (e.code === 404) return new DriverError("NOT_FOUND", msg);
  if (e.code === 409) return new DriverError("ALREADY_EXISTS", msg);
  if (e.code === 429) return new DriverError("RATE_LIMITED", msg);
  return new DriverError("UPSTREAM", msg);
}
async function readAll(file) {
  if (file.size < 0) {
    const buf = new Uint8Array(await new Response(file.stream).arrayBuffer());
    if (buf.byteLength > MAX_UPLOAD) throw new DriverError("FORBIDDEN", `file too large for this driver (max ${MAX_UPLOAD} bytes)`);
    return buf;
  }
  const out = new Uint8Array(file.size);
  let n = 0;
  const reader = file.stream.getReader();
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.byteLength > out.byteLength) throw new DriverError("INTERNAL", "upload stream longer than declared size");
    out.set(value, n);
    n += value.byteLength;
  }
  if (n !== out.byteLength) throw new DriverError("INTERNAL", "upload stream shorter than declared size");
  return out;
}
var src_default = defineDriver({
  manifest: {
    name: "ctfile",
    displayName: "城通网盘",
    version: "1.0.0",
    sdk: 1,
    description: "城通网盘 (CtFile) through the official OpenAPI with a session token.",
    openlist: ["CtFile"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "session",
        label: "Session",
        type: "password",
        required: true,
        help: "OpenAPI session token, generated in the CtFile backend under 「开放接口登录密钥管理」."
      },
      {
        key: "cloudType",
        label: "Cloud type",
        type: "select",
        default: "public",
        options: [
          { label: "public", value: "public" },
          { label: "private", value: "private" }
        ]
      },
      { key: "baseUrl", label: "Base URL", type: "url", default: DEFAULT_BASE_URL, help: "API base URL" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "size", "time"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "userAgent", label: "User agent", type: "string", default: DEFAULT_UA },
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "0" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const ns = () => c.cloudType === "private" ? "private" : "public";
    const baseUrl = () => (c.baseUrl || "").replace(/\/+$/, "") || DEFAULT_BASE_URL;
    const ua = () => c.userAgent || DEFAULT_UA;
    const orderby = () => {
      const keys = { name: "az", size: "big", time: "new" };
      const rev = { az: "za", big: "small", new: "old" };
      const base = keys[c.orderBy] ?? "az";
      return c.orderDirection === "desc" ? rev[base] : base;
    };
    async function post(path, body = {}) {
      const session = (c.session || "").trim();
      if (!session) throw new DriverError("INVALID_CONFIG", "session is not configured");
      const data = JSON.stringify({ ...body, session });
      let last = "";
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await sleep(300 * attempt);
        let res;
        try {
          res = await ctx.fetch(baseUrl() + path, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json", "user-agent": ua() },
            body: data
          });
        } catch (e) {
          last = e instanceof Error ? e.message : String(e);
          continue;
        }
        if (res.status === 429 || res.status >= 500) {
          await res.body?.cancel();
          last = `HTTP ${res.status}`;
          continue;
        }
        const text = await res.text();
        let result;
        try {
          result = JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", `${path}: non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`);
        }
        const code = toInt(result.code);
        if (code === 401) throw new DriverError("UNAUTHORIZED", SESSION_EXPIRED);
        if (code === 429) {
          last = "rate limited (code 429)";
          continue;
        }
        return result;
      }
      if (last.startsWith("HTTP 429") || last.startsWith("rate limited")) throw new DriverError("RATE_LIMITED", `${path}: ${last}`);
      throw new DriverError("UPSTREAM", `${path} failed after retries: ${last}`);
    }
    async function callRaw(path, body) {
      const result = await post(path, body);
      if ("code" in result) {
        const code = toInt(result.code);
        if (code !== 200) throw new ApiError(code, toStr(result.message), result);
      }
      return result;
    }
    const wrap = async (p) => {
      try {
        return await p;
      } catch (e) {
        throw e instanceof ApiError ? toDriverError(e) : e;
      }
    };
    const call = (path, body) => wrap(callRaw(path, body));
    async function callWithId(path, idKey, id2, extra, prefer) {
      const stripped = stripIdPrefix(id2);
      const [primary, secondary] = prefer === "stripped" ? [stripped, id2] : [id2, stripped];
      try {
        return await callRaw(path, { ...extra, [idKey]: primary });
      } catch (e) {
        if (e instanceof ApiError && (e.code === 400 || e.code === 404) && primary !== secondary)
          return call(path, { ...extra, [idKey]: secondary });
        throw e instanceof ApiError ? toDriverError(e) : e;
      }
    }
    async function callWithIds(path, ids, extra = {}) {
      try {
        return await callRaw(path, { ...extra, ids: ids.join(",") });
      } catch (e) {
        if (e instanceof ApiError && (e.code === 400 || e.code === 404 || e.code === 405)) return call(path, { ...extra, ids });
        throw e instanceof ApiError ? toDriverError(e) : e;
      }
    }
    const id = (o) => o.id ?? "";
    async function listFolders(folderId) {
      const r = await call(`/${ns()}/folder/list`, { folder_id: normFolder(folderId), orderby: orderby() });
      const items = Array.isArray(r.results) ? r.results : [];
      const out = [];
      for (const m of items) {
        if (!m || typeof m !== "object") continue;
        const f = m;
        const t = parseDate(f.date);
        out.push({ id: toStr(f.key), name: toStr(f.name), size: 0, isDir: true, modified: t, created: t });
      }
      return out;
    }
    async function listFiles(folderId) {
      const out = [];
      let start = 0;
      let prevFirst = "";
      for (let page = 0; page < MAX_LIST_PAGES; page++) {
        const r = await call(`/${ns()}/file/list`, { folder_id: normFolder(folderId), start, orderby: orderby() });
        const items = Array.isArray(r.results) ? r.results : [];
        if (items.length === 0) break;
        const first = items[0] && typeof items[0] === "object" ? toStr(items[0].key) : "";
        if (page > 0 && first === prevFirst) break;
        prevFirst = first;
        for (const m of items) {
          if (!m || typeof m !== "object") continue;
          const f = m;
          const t = parseDate(f.date);
          out.push({ id: toStr(f.key), name: toStr(f.name), size: toInt(f.size), isDir: false, modified: t, created: t });
        }
        start += items.length;
      }
      return out;
    }
    async function multipartUpload(uploadUrl, name, content) {
      const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
      const esc = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const enc2 = new TextEncoder();
      const head = enc2.encode(
        `--${boundary}\r
Content-Disposition: form-data; name="name"\r
\r
${name}\r
--${boundary}\r
Content-Disposition: form-data; name="filesize"\r
\r
${content.byteLength}\r
--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${esc(name)}"\r
Content-Type: application/octet-stream\r
\r
`
      );
      const tail = enc2.encode(`\r
--${boundary}--\r
`);
      const total = head.byteLength + content.byteLength + tail.byteLength;
      const fl = new FixedLengthStream(total);
      (async () => {
        const w = fl.writable.getWriter();
        await w.write(head);
        await w.write(content);
        await w.write(tail);
        await w.close();
      })().catch(() => {
      });
      const res = await ctx.fetch(uploadUrl, {
        method: "POST",
        headers: { "content-type": `multipart/form-data; boundary=${boundary}`, "user-agent": ua() },
        body: fl.readable
      });
      const text = await res.text();
      if (res.status !== 200) throw new DriverError("UPSTREAM", `upload HTTP ${res.status}: ${text.slice(0, 200)}`);
      let r;
      try {
        r = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `upload returned non-JSON: ${text.slice(0, 200)}`);
      }
      const code = toInt(r.code);
      if (code !== 200) throw new DriverError("UPSTREAM", `upload failed (code=${code}): ${toStr(r.message)}`);
    }
    const driver = {
      async init() {
        if (!(c.session || "").trim())
          throw new DriverError("INVALID_CONFIG", "session is required; generate one in the CtFile backend under 「开放接口登录密钥管理」");
        await call("/user/info/profile");
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const folderId = id(dir) || ROOT_FOLDER_ID;
        const folders = await listFolders(folderId);
        const files = await listFiles(folderId);
        return [...folders, ...files];
      },
      async link(file) {
        const r = await callWithId(`/${ns()}/file/fetch_url`, "file_id", id(file), {}, "stripped");
        const url = toStr(r.download_url);
        if (!url) throw new DriverError("UPSTREAM", "fetch_url returned empty download_url");
        return { url, headers: { "user-agent": ua() } };
      },
      async mkdir(parent, name) {
        let folderId;
        try {
          const r = await callRaw(`/${ns()}/folder/create`, {
            folder_id: normFolder(id(parent)),
            name,
            description: "",
            is_hidden: false
          });
          folderId = toStr(r.folder_id) || toStr(r.path);
        } catch (e) {
          if (e instanceof ApiError && e.code === 403 && toStr(e.raw.folder_id)) folderId = toStr(e.raw.folder_id);
          else throw e instanceof ApiError ? toDriverError(e) : e;
        }
        const now = Date.now();
        return { id: folderId, name, size: 0, isDir: true, modified: now, created: now };
      },
      async rename(obj, newName) {
        if (obj.isDir) await callWithId(`/${ns()}/folder/modify_meta`, "folder_id", id(obj), { name: newName, is_rename: true }, "raw");
        else await callWithId(`/${ns()}/file/modify_meta`, "file_id", id(obj), { name: newName }, "stripped");
        return { ...obj, name: newName, path: void 0 };
      },
      async move(obj, dst) {
        await callWithIds(`/${ns()}/file/move`, [id(obj)], { folder_id: normFolder(id(dst)) });
      },
      async copy(obj, dst) {
        await callWithIds(`/${ns()}/file/copy`, [id(obj)], { folder_id: normFolder(id(dst)) });
      },
      async remove(obj) {
        await callWithIds(`/${ns()}/file/delete`, [id(obj)]);
      },
      async put(dir, file) {
        if (file.size > MAX_UPLOAD) throw new DriverError("FORBIDDEN", `file too large for this driver (max ${MAX_UPLOAD} bytes)`);
        const content = await readAll(file);
        const md5 = await md5Hex(content);
        const size = content.byteLength;
        const r = await call(`/${ns()}/file/upload`, {
          folder_id: normFolder(id(dir)),
          checksum: `${md5}-${size}`,
          size,
          name: file.name
        });
        if (toInt(r.exists) > 0) return;
        const uploadUrl = toStr(r.upload_url);
        if (!uploadUrl) throw new DriverError("UPSTREAM", "upload ticket returned no upload_url");
        await multipartUpload(uploadUrl, file.name, content);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "城通网盘 (CtFile) through the official OpenAPI with a session token.": "通过官方 OpenAPI 和会话令牌访问城通网盘。", "Session": "会话令牌", "OpenAPI session token, generated in the CtFile backend under 「开放接口登录密钥管理」.": "OpenAPI 会话令牌，在城通网盘后台的「开放接口登录密钥管理」中生成。", "Cloud type": "云盘类型", "public": "公有云", "private": "私有云", "Base URL": "接口地址", "API base URL": "API 接口地址", "Order by": "排序依据", "name": "名称", "size": "大小", "time": "时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "User agent": "User-Agent", "Root folder ID": "根文件夹 ID" }, "en": { "城通网盘": "CtFile", "城通网盘 (CtFile) through the official OpenAPI with a session token.": "CtFile through the official OpenAPI with a session token.", "OpenAPI session token, generated in the CtFile backend under 「开放接口登录密钥管理」.": "OpenAPI session token, generated in the CtFile backend under the open API login key management page." } };
var entry_default = src_default;
export {
  entry_default as default
};
