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

// packages/sdk/src/utils.ts
function encodePath(p) {
  return p.split("/").map((s) => encodeURIComponent(s)).join("/");
}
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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/openlist/src/index.ts
var src_default = defineDriver({
  manifest: {
    name: "openlist",
    displayName: "OpenList / AList v3",
    version: "1.0.0",
    sdk: 1,
    description: "Bridge to a remote OpenList or AList v3 server. Gives cf-pan access to every storage OpenList supports (115, 123pan, Quark, PikPak, Thunder, FTP, SFTP, SMB, local disks…).",
    openlist: ["OpenList", "AList V3"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "url", label: "Server URL", type: "url", required: true, placeholder: "https://openlist.example.com" },
      { key: "username", label: "Username", type: "string", help: "Leave username/password empty to use a token or guest access." },
      { key: "password", label: "Password", type: "password" },
      { key: "token", label: "Token", type: "password", help: "Admin token from OpenList settings. Used instead of username/password." },
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder on the remote server to mount." },
      { key: "metaPassword", label: "Folder (meta) password", type: "password", help: "Password for protected folders, if any." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.url) throw new DriverError("INVALID_CONFIG", "url is required");
    const server = c.url.replace(/\/+$/, "");
    const rootPath = "/" + (c.rootPath ?? "/").replace(/^\/+|\/+$/g, "");
    const remote = (path) => (rootPath === "/" ? "" : rootPath) + (path === "/" ? "" : path) || "/";
    const p = (o) => o.path ?? "/";
    async function token(force = false) {
      if (c.token) return c.token;
      if (!c.username) return "";
      if (!force) {
        const cached = await ctx.state.get("token");
        if (cached) return cached;
      }
      const res = await raw("/api/auth/login", { username: c.username, password: c.password }, "");
      if (res.code !== 200) throw new DriverError("UNAUTHORIZED", `login failed: ${res.message}`);
      await ctx.state.set("token", res.data.token, 47 * 3600);
      return res.data.token;
    }
    async function raw(endpoint, body, tk) {
      const res = await ctx.fetch(server + endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", ...tk ? { authorization: tk } : {} },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new DriverError("UPSTREAM", `HTTP ${res.status} from ${endpoint}`);
      return res.json();
    }
    async function api(endpoint, body) {
      let res = await raw(endpoint, body, await token());
      if (res.code === 401 && !c.token && c.username) res = await raw(endpoint, body, await token(true));
      if (res.code !== 200) throw mapError(res.code, res.message);
      return res.data;
    }
    const toObj = (o) => ({
      name: o.name,
      size: o.size,
      isDir: o.is_dir,
      modified: o.modified ? Date.parse(o.modified) || void 0 : void 0,
      created: o.created ? Date.parse(o.created) || void 0 : void 0,
      mime: o.is_dir ? void 0 : mimeFromName(o.name),
      thumb: o.thumb || void 0,
      hash: o.hash_info ?? void 0,
      extra: o.sign ? { sign: o.sign } : void 0
    });
    const split = (path) => {
      const i = path.lastIndexOf("/");
      return { dir: path.slice(0, i) || "/", name: path.slice(i + 1) };
    };
    const driver = {
      async init() {
        await token();
      },
      async list(dir) {
        const data = await api("/api/fs/list", {
          path: remote(p(dir)),
          password: c.metaPassword ?? "",
          page: 1,
          per_page: 0,
          refresh: false
        });
        return (data.content ?? []).map(toObj);
      },
      async get(path) {
        try {
          const o = await api("/api/fs/get", { path: remote(path), password: c.metaPassword ?? "" });
          return { ...toObj(o), name: path === "/" ? "" : o.name };
        } catch (err) {
          if (err instanceof DriverError && err.code === "NOT_FOUND") return null;
          throw err;
        }
      },
      async link(file) {
        let sign = file.extra?.sign;
        if (sign === void 0) {
          const o = await api("/api/fs/get", { path: remote(p(file)), password: c.metaPassword ?? "" });
          sign = o.sign;
        }
        const qs = sign ? `?sign=${encodeURIComponent(sign)}` : "";
        return { url: `${server}/d${encodePath(remote(p(file)))}${qs}` };
      },
      async mkdir(parent, name) {
        await api("/api/fs/mkdir", { path: remote(joinRel(p(parent), name)) });
      },
      async rename(obj, newName) {
        await api("/api/fs/rename", { path: remote(p(obj)), name: newName });
      },
      async move(obj, dst) {
        const s = split(p(obj));
        await api("/api/fs/move", { src_dir: remote(s.dir), dst_dir: remote(p(dst)), names: [s.name] });
      },
      async copy(obj, dst) {
        const s = split(p(obj));
        await api("/api/fs/copy", { src_dir: remote(s.dir), dst_dir: remote(p(dst)), names: [s.name] });
      },
      async remove(obj) {
        const s = split(p(obj));
        await api("/api/fs/remove", { dir: remote(s.dir), names: [s.name] });
      },
      async put(dir, file) {
        const { body } = await fileBody(file);
        const send = async (tk) => ctx.fetch(`${server}/api/fs/put`, {
          method: "PUT",
          headers: {
            ...tk ? { authorization: tk } : {},
            "file-path": encodeURIComponent(remote(joinRel(p(dir), file.name))),
            "content-type": file.mime || mimeFromName(file.name),
            "as-task": "false",
            ...c.metaPassword ? { password: c.metaPassword } : {}
          },
          body
        });
        const res = await send(await token());
        if (!res.ok) throw new DriverError("UPSTREAM", `upload failed: HTTP ${res.status}`);
        const json = await res.json();
        if (json.code === 401 && !c.token && c.username) await ctx.state.delete("token");
        if (json.code !== 200) throw mapError(json.code, json.message);
      }
    };
    return driver;
  }
});
function mapError(code, message) {
  if (code === 401) return new DriverError("UNAUTHORIZED", message);
  if (code === 403) return new DriverError("FORBIDDEN", message);
  if (code === 404 || /not found/i.test(message)) return new DriverError("NOT_FOUND", message);
  if (/exist/i.test(message)) return new DriverError("ALREADY_EXISTS", message);
  if (/not (support|implement)/i.test(message)) return new DriverError("NOT_SUPPORTED", message);
  return new DriverError("UPSTREAM", `${code}: ${message}`);
}
function joinRel(dir, name) {
  return (dir === "/" ? "" : dir) + "/" + name;
}

// entry.js
src_default.manifest.texts = { "zh": { "Bridge to a remote OpenList or AList v3 server. Gives cf-pan access to every storage OpenList supports (115, 123pan, Quark, PikPak, Thunder, FTP, SFTP, SMB, local disks…).": "连接远程 OpenList 或 AList v3 服务器，从而使用 OpenList 支持的所有存储（115、123 云盘、夸克、PikPak、迅雷、FTP、SFTP、SMB、本地磁盘等）。", "Server URL": "服务器地址", "Username": "用户名", "Leave username/password empty to use a token or guest access.": "用户名和密码留空，则使用令牌或访客身份访问。", "Password": "密码", "Token": "令牌", "Admin token from OpenList settings. Used instead of username/password.": "OpenList 设置中的管理员令牌，可代替用户名和密码。", "Root path": "根路径", "Folder on the remote server to mount.": "远程服务器上要挂载的文件夹。", "Folder (meta) password": "文件夹（元信息）密码", "Password for protected folders, if any.": "受保护文件夹的密码（如有）。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
