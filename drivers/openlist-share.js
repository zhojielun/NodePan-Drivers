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
function normalizePath(p) {
  const out = [];
  for (const seg of p.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
function joinPath(...parts) {
  return normalizePath(parts.join("/"));
}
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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/openlist-share/src/index.ts
function time(s) {
  if (!s) return void 0;
  const t = Date.parse(s);
  return Number.isFinite(t) && t > 0 ? t : void 0;
}
function hashes(s) {
  if (!s) return void 0;
  try {
    const m = JSON.parse(s);
    if (!m) return void 0;
    const out = {};
    for (const [k, v] of Object.entries(m)) if (typeof v === "string" && v) out[k] = v;
    return Object.keys(out).length ? out : void 0;
  } catch {
    return void 0;
  }
}
var src_default = defineDriver({
  manifest: {
    name: "openlist-share",
    displayName: "OpenList Share",
    version: "1.0.0",
    sdk: 1,
    description: "Mount a share link (/@s/<id>) published by a remote OpenList server. Read-only.",
    openlist: ["OpenListShare"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "url", label: "Server URL", type: "url", required: true, placeholder: "https://openlist.example.com" },
      { key: "sid", label: "Share ID", type: "string", required: true, help: "The `<id>` part of `https://host/@s/<id>`." },
      {
        key: "pwd",
        label: "Share password",
        type: "password",
        help: "Sent as `?pwd=` on download links; in redirect mode it is visible to the browser. Use proxy mode to hide it."
      },
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "/", help: "Folder inside the share to mount." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.url ?? "").replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "url is required");
    if (!c.sid) throw new DriverError("INVALID_CONFIG", "sid is required");
    const root = joinPath(c.rootFolderPath || "/");
    const sharePath = (o) => joinPath(root, o.path ?? "/");
    async function request(api, method, body) {
      const res = await ctx.fetch(`${address}/api${api}`, {
        method,
        headers: body === void 0 ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
        body: body === void 0 ? void 0 : JSON.stringify(body)
      });
      const text = await res.text();
      if (res.status >= 400) throw errorFromStatus(res.status, `request failed, status: ${res.status}`);
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `invalid response from ${api}`);
      }
      if (data.code !== 200) {
        const msg = `request failed, code: ${data.code}, message: ${data.message ?? ""}`;
        if (data.code && data.code >= 400 && data.code < 600) throw errorFromStatus(data.code, msg);
        throw new DriverError("UPSTREAM", msg);
      }
      return data.data;
    }
    return {
      async init() {
        await request("/public/settings", "GET");
      },
      async list(dir) {
        const data = await request("/fs/list", "POST", {
          page: 1,
          per_page: 0,
          path: joinPath(`/@s/${c.sid}`, sharePath(dir)),
          password: c.pwd ?? "",
          refresh: false
        });
        return (data.content ?? []).map(
          (f) => ({
            name: f.name,
            size: f.size ?? 0,
            isDir: f.is_dir,
            modified: time(f.modified),
            created: time(f.created),
            mime: f.is_dir ? void 0 : mimeFromName(f.name),
            thumb: f.thumb || void 0,
            hash: hashes(f.hashinfo)
          })
        );
      },
      async link(file) {
        const path = joinPath(c.sid, sharePath(file));
        return { url: `${address}/sd${encodePath(path)}?pwd=${encodeURIComponent(c.pwd ?? "")}` };
      }
    };
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "OpenList Share": "OpenList 分享", "Mount a share link (/@s/<id>) published by a remote OpenList server. Read-only.": "挂载远程 OpenList 服务器发布的分享链接（/@s/<id>），只读。", "Server URL": "服务器地址", "Share ID": "分享 ID", "The `<id>` part of `https://host/@s/<id>`.": "`https://host/@s/<id>` 中的 `<id>` 部分。", "Share password": "分享密码", "Sent as `?pwd=` on download links; in redirect mode it is visible to the browser. Use proxy mode to hide it.": "以 `?pwd=` 形式附加在下载链接上；重定向模式下浏览器可以看到。如需隐藏，请使用代理模式。", "Root folder path": "根文件夹路径", "Folder inside the share to mount.": "分享中要挂载的文件夹。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
