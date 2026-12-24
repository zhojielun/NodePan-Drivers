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
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/wps/src/index.ts
var ENDPOINT_BUSINESS = "https://365.kdocs.cn";
var ENDPOINT_PERSONAL = "https://drive.wps.cn";
var DEFAULT_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var MAX_PUT_SIZE = 64 * 1024 * 1024;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function normalizeETag(v) {
  v = v.trim();
  if (v.startsWith("W/")) v = v.slice(2).trim();
  return v.replace(/^"+|"+$/g, "");
}
function extractXMLTag(v, tag) {
  const s = v.trim();
  if (!s) return "";
  const ls = s.toLowerCase();
  const open = `<${tag.toLowerCase()}>`;
  const close = `</${tag.toLowerCase()}>`;
  let i = ls.indexOf(open);
  if (i < 0) return "";
  i += open.length;
  const j = ls.indexOf(close, i);
  if (j < 0) return "";
  return s.slice(i, j).trim().replace(/&quot;/g, "").replace(/^["']+|["']+$/g, "");
}
function respArg(arg, headers, body) {
  const a = (arg ?? "").trim();
  if (!a) return "";
  const l = a.toLowerCase();
  if (l.startsWith("header.")) {
    const h = a.slice(7).trim();
    return h ? (headers.get(h) ?? "").trim() : "";
  }
  if (l.startsWith("body.")) {
    const k = a.slice(5).trim();
    if (!k) return "";
    try {
      const v = JSON.parse(body)?.[k];
      return typeof v === "string" ? v.trim() : "";
    } catch {
      return "";
    }
  }
  return "";
}
async function readAll(stream, size, max) {
  const tooBig = () => new DriverError("NOT_SUPPORTED", `files above ${max / 1048576} MiB cannot be uploaded (the file must be hashed in memory first)`);
  if (size > max) {
    await stream.cancel();
    throw tooBig();
  }
  let buf = new Uint8Array(size >= 0 ? size : 1 << 20);
  let n = 0;
  const reader = stream.getReader();
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    if (n + value.length > buf.length) {
      if (size >= 0 || n + value.length > max) {
        await reader.cancel();
        throw size >= 0 ? new DriverError("UPSTREAM", "stream longer than declared size") : tooBig();
      }
      const next = new Uint8Array(Math.min(max, Math.max(buf.length * 2, n + value.length)));
      next.set(buf.subarray(0, n));
      buf = next;
    }
    buf.set(value, n);
    n += value.length;
  }
  if (size >= 0 && n !== size) throw new DriverError("UPSTREAM", `stream size mismatch: got ${n}, expected ${size}`);
  return buf.subarray(0, n);
}
var src_default = defineDriver({
  manifest: {
    name: "wps",
    displayName: "WPS 云盘",
    version: "1.0.0",
    sdk: 1,
    description: "WPS cloud drive / Kdocs (personal or business) via browser cookie.",
    openlist: ["WPS"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "rootFolderPath",
        label: "Root folder path",
        type: "string",
        default: "/",
        help: "`/` lists all groups; otherwise `/<group name>/<folder>/…`."
      },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        required: true,
        help: "Log in at www.kdocs.cn (or drive.wps.cn) in a browser and copy the whole `Cookie` request header."
      },
      {
        key: "mode",
        label: "Mode",
        type: "select",
        default: "Personal",
        options: ["Personal", "Business"].map((v) => ({ label: v, value: v }))
      },
      { key: "customUa", label: "Custom UA", type: "string" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const ua = () => c.customUa || DEFAULT_UA;
    async function login() {
      const cached = await ctx.state.get("login");
      if (cached) return cached;
      const res = await ctx.fetch("https://account.kdocs.cn/api/v3/islogin", {
        headers: { cookie: c.cookie, accept: "application/json", "user-agent": ua() }
      });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status === 403 ? 401 : res.status, `failed to check login status: ${text.slice(0, 200)}`);
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", "invalid islogin response");
      }
      await ctx.state.set("login", data, 3600);
      return data;
    }
    async function isPersonal() {
      const l = await login();
      return l ? !l.is_company_account : c.mode.trim() === "Personal";
    }
    const driveHost = async () => await isPersonal() ? ENDPOINT_PERSONAL : ENDPOINT_BUSINESS;
    const driveBase = async () => await isPersonal() ? ENDPOINT_PERSONAL : ENDPOINT_BUSINESS + "/3rd/drive";
    async function call(method, url, json) {
      const headers = { cookie: c.cookie, accept: "application/json", "user-agent": ua() };
      if (json !== void 0) {
        headers["content-type"] = "application/json";
        headers.origin = await driveHost();
      }
      const res = await ctx.fetch(url, { method, headers, body: json !== void 0 ? JSON.stringify(json) : void 0 });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
      }
      return { status: res.status, ok: res.ok, data, text, headers: res.headers };
    }
    function fail(status, result, msg) {
      const detail = result && result !== "ok" ? `${result}: ${msg || "unknown error"}` : msg || `http error: ${status}`;
      if (result && /login|unauthor/i.test(result)) throw new DriverError("UNAUTHORIZED", detail);
      if (result && /notexist|notfound/i.test(result)) throw new DriverError("NOT_FOUND", detail);
      if (result && /exist|dup/i.test(result)) throw new DriverError("ALREADY_EXISTS", detail);
      if (status >= 400) throw errorFromStatus(status, detail);
      throw new DriverError("UPSTREAM", detail);
    }
    function checkAPI(r) {
      const result = r.data?.result;
      if (result && result !== "ok" || r.status >= 400) fail(r.status, result, r.data?.msg);
    }
    async function doJSON(method, url, body, waitDuplicated = false) {
      for (let i = 0; ; i++) {
        const r = await call(method, url, body);
        if (waitDuplicated && r.status === 403 && r.data?.result === "fileTaskDuplicated" && i < 120) {
          await sleep(500);
          continue;
        }
        checkAPI(r);
        return r;
      }
    }
    async function getGroups() {
      if (c.mode === "Business") {
        const l = await login();
        const r2 = await call("GET", `${ENDPOINT_BUSINESS}/3rd/plus/groups/v1/companies/${l?.companyid ?? 0}/users/self/groups/private`);
        if (r2.status >= 400) fail(r2.status, r2.data?.result, r2.data?.msg);
        return (r2.data?.groups ?? []).map((g) => ({ group_id: g.group_id, name: g.name }));
      }
      const r = await call("GET", `${await driveBase()}/api/v3/groups`);
      checkAPI(r);
      return (r.data?.groups ?? []).map((g) => ({ group_id: g.id, name: g.name }));
    }
    async function getFiles(groupId, parentId) {
      const files = [];
      let offset = 0;
      const base = await driveBase();
      for (let i = 0; i < 50; i++) {
        const r = await call("GET", `${base}/api/v5/groups/${groupId}/files?parentid=${parentId}&offset=${offset}`);
        if (r.status >= 400) fail(r.status, r.data?.result, r.data?.msg);
        files.push(...r.data?.files ?? []);
        if (r.data?.next_offset === -1 || r.data?.next_offset === void 0) break;
        offset = r.data.next_offset;
      }
      return files;
    }
    const groupObj = (g) => ({
      id: String(g.group_id),
      name: g.name,
      size: 0,
      isDir: true,
      extra: { kind: "group", groupId: g.group_id, fileId: 0 }
    });
    const fileObj = (f, personal) => {
      const isDir = f.ftype === "folder";
      return {
        id: String(f.id),
        name: f.fname,
        size: f.fsize ?? 0,
        isDir,
        modified: f.mtime > 0 ? f.mtime * 1e3 : void 0,
        created: f.ctime > 0 ? f.ctime * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.fname),
        extra: {
          kind: isDir ? "folder" : "file",
          groupId: f.groupid,
          fileId: f.id,
          canDownload: !isDir && ((f.file_perms_acl?.download ?? 0) !== 0 || personal)
        }
      };
    };
    const ext = (o) => {
      const e = o.extra;
      if (!e?.kind) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no WPS metadata`);
      return e;
    };
    function container(o) {
      const e = ext(o);
      if (e.kind !== "group" && e.kind !== "folder") throw new DriverError("NOT_SUPPORTED", "operation not supported at the group list level");
      return [e.groupId, e.kind === "folder" ? e.fileId : 0];
    }
    function entry(o) {
      const e = ext(o);
      if (e.kind !== "file" && e.kind !== "folder") throw new DriverError("NOT_SUPPORTED", "groups cannot be modified");
      return e;
    }
    async function batch(op, src, body) {
      await doJSON("POST", `${await driveBase()}/api/v3/groups/${src.groupId}/files/batch/${op}`, body, true);
    }
    const driver = {
      async init() {
        if (!c.cookie) throw new DriverError("INVALID_CONFIG", "cookie is empty");
        await ctx.state.delete("login");
        await login();
      },
      async root() {
        const rootObj = { id: "", name: "root", size: 0, isDir: true, extra: { kind: "root", groupId: 0, fileId: 0 } };
        const rootPath = (c.rootFolderPath || "/").trim();
        if (rootPath === "" || rootPath === "/") return rootObj;
        const parts = rootPath.replace(/^\/+|\/+$/g, "").split("/");
        const g = (await getGroups()).find((x) => x.name === parts[0]);
        if (!g) throw new DriverError("INVALID_CONFIG", `root path "${rootPath}" not found`);
        let current = groupObj(g);
        const personal = await isPersonal();
        for (const name of parts.slice(1)) {
          const e = ext(current);
          const f = (await getFiles(e.groupId, e.kind === "folder" ? e.fileId : 0)).find((x) => x.ftype === "folder" && x.fname === name);
          if (!f) throw new DriverError("INVALID_CONFIG", `root path "${rootPath}" not found`);
          current = fileObj(f, personal);
        }
        return current;
      },
      async list(dir) {
        const e = ext(dir);
        if (e.kind === "root") return (await getGroups()).map(groupObj);
        if (e.kind !== "group" && e.kind !== "folder") return [];
        const personal = await isPersonal();
        return (await getFiles(e.groupId, e.kind === "folder" ? e.fileId : 0)).map((f) => fileObj(f, personal));
      },
      async link(file) {
        const e = ext(file);
        if (e.kind !== "file") throw new DriverError("NOT_SUPPORTED", "not a file");
        if (!e.canDownload) throw new DriverError("FORBIDDEN", "can not download");
        const host = await driveHost();
        const r = await call("GET", `${await driveBase()}/api/v5/groups/${e.groupId}/files/${e.fileId}/download?support_checksums=sha1`);
        if (r.status >= 400) fail(r.status, r.data?.result, r.data?.msg);
        const url = r.data?.url;
        if (!url) throw new DriverError("UPSTREAM", "empty download url");
        return { url, headers: { "user-agent": ua(), referer: host }, expiresAt: Date.now() + 5 * 60 * 1e3 };
      },
      async mkdir(parent, name) {
        const [groupid, parentid] = container(parent);
        await doJSON("POST", `${await driveBase()}/api/v5/files/folder`, { groupid, name, parentid });
      },
      async rename(obj, newName) {
        const e = entry(obj);
        await doJSON("PUT", `${await driveBase()}/api/v3/groups/${e.groupId}/files/${e.fileId}`, { fname: newName });
      },
      async move(obj, dst) {
        const e = entry(obj);
        const [target_groupid, target_parentid] = container(dst);
        await batch("move", e, { fileids: [e.fileId], target_groupid, target_parentid });
      },
      async copy(obj, dst) {
        const e = entry(obj);
        const [target_groupid, target_parentid] = container(dst);
        await batch("copy", e, { fileids: [e.fileId], groupid: e.groupId, target_groupid, target_parentid, duplicated_name_model: 1 });
      },
      async remove(obj) {
        const e = entry(obj);
        await batch("delete", e, { fileids: [e.fileId] });
      },
      async put(dir, file) {
        const [groupId, parentId] = container(dir);
        const buf = await readAll(file.stream, file.size, MAX_PUT_SIZE);
        const size = buf.length;
        const sha1 = toHex(await crypto.subtle.digest("SHA-1", buf));
        const sha256 = toHex(await crypto.subtle.digest("SHA-256", buf));
        const uploadName = file.name.startsWith(".") ? "_" + file.name : file.name;
        const base = await driveBase();
        const cr = await doJSON("PUT", `${base}/api/v5/files/upload/create_update`, {
          group_id: String(groupId),
          name: uploadName,
          parent_id: String(parentId),
          sha1,
          sha256,
          size: String(size)
        });
        const info = cr.data;
        if (!info.url) throw new DriverError("UPSTREAM", "empty upload url");
        const method = (info.method ?? "").trim().toUpperCase() || "PUT";
        const headers = new Headers(info.request?.headers ?? {});
        let body;
        const formData = info.request?.formData ?? {};
        if (method === "POST" && Object.keys(formData).length > 0) {
          const fd = new FormData();
          for (const [k, v] of Object.entries(formData)) fd.append(k, v);
          fd.append("file", new Blob([buf]), uploadName);
          headers.delete("content-type");
          body = fd;
        } else {
          body = buf;
        }
        const res = await ctx.fetch(info.url, { method, headers, body });
        const text = await res.text();
        const expect = info.response?.expect_code ?? [];
        const okStatus = expect.length ? expect.includes(res.status) : res.status >= 200 && res.status < 300;
        if (!okStatus) throw errorFromStatus(res.status >= 400 ? res.status : 502, `upload failed: http error: ${res.status}`);
        let etag = normalizeETag(respArg(info.response?.args_etag, res.headers, text));
        if (!etag) etag = normalizeETag(res.headers.get("etag") ?? "");
        let key = respArg(info.response?.args_key, res.headers, text).trim();
        if (!key) key = (res.headers.get("x-obs-save-key") ?? "").trim();
        let serverSha1 = "";
        try {
          const pr = JSON.parse(text);
          serverSha1 = (pr.newfilename ?? "").trim() || (pr.sha1 ?? "").trim();
          if (!etag && pr.md5) etag = pr.md5.trim();
        } catch {
        }
        if (!serverSha1) {
          const v = extractXMLTag(text, "ETag");
          if (v) {
            serverSha1 = v;
            if (!etag) etag = v;
          }
        }
        if (!serverSha1 && key.length === 40) serverSha1 = key;
        if (!serverSha1) serverSha1 = sha1;
        if (!etag) throw new DriverError("UPSTREAM", "upload returned an empty etag");
        const commitKey = (info.response?.args_key ?? "").trim() ? key || serverSha1 : "";
        await doJSON("POST", `${base}/api/v5/files/file`, {
          etag,
          groupid: groupId,
          key: commitKey,
          name: uploadName,
          parentid: parentId,
          sha1: serverSha1,
          size,
          store: (info.store ?? "").trim() || "ks3",
          storekey: commitKey
        });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "WPS cloud drive / Kdocs (personal or business) via browser cookie.": "通过浏览器 Cookie 访问 WPS 云盘 / 金山文档（个人版或企业版）。", "Root folder path": "根文件夹路径", "`/` lists all groups; otherwise `/<group name>/<folder>/…`.": "`/` 列出所有团队；也可填写 `/<团队名称>/<文件夹>/…`。", "Log in at www.kdocs.cn (or drive.wps.cn) in a browser and copy the whole `Cookie` request header.": "在浏览器登录 www.kdocs.cn（或 drive.wps.cn），复制完整的 `Cookie` 请求头。", "Mode": "模式", "Personal": "个人版", "Business": "企业版", "Custom UA": "自定义 User-Agent" }, "en": { "WPS 云盘": "WPS Cloud" } };
var entry_default = src_default;
export {
  entry_default as default
};
