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

// plugins/lenovonas-share/src/index.ts
var HEADERS = {
  origin: "https://siot-share.lenovo.com.cn",
  referer: "https://siot-share.lenovo.com.cn/",
  "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) openlist-client",
  platform: "web",
  "app-version": "3"
};
var src_default = defineDriver({
  manifest: {
    name: "lenovonas-share",
    displayName: "联想个人云分享",
    version: "1.0.0",
    sdk: 1,
    description: "Lenovo NAS (联想个人云) share links. Read-only.",
    openlist: ["LenovoNasShare"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "shareId", label: "Share ID", type: "string", required: true, help: "The part after the last / in the shared link" },
      { key: "sharePwd", label: "Share password", type: "password", required: true, help: "The password of the shared link" },
      {
        key: "host",
        label: "Host",
        type: "url",
        required: true,
        default: "https://siot-share.lenovo.com.cn",
        help: "You can change it to your local area network"
      },
      { key: "showRootFolder", label: "Show root folder", type: "boolean", default: true },
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "", help: "Path inside the share to mount. Empty = share root." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const shareId = (c.shareId ?? "").replace(/\/+$/, "").split("/").pop() ?? "";
    if (!shareId) throw new DriverError("INVALID_CONFIG", "shareId is required");
    const host = (c.host || "https://siot-share.lenovo.com.cn").replace(/\/+$/, "");
    let root = c.rootFolderPath ? joinPath(c.rootFolderPath) : "/";
    const upstream = (o) => joinPath(root, o.path ?? "/");
    async function request(api, query) {
      const res = await ctx.fetch(`${host}/oneproxy/api/share/v1${api}?${new URLSearchParams(query)}`, { headers: HEADERS });
      const text = await res.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `HTTP ${res.status}: invalid response`);
      }
      if (!body?.result) {
        const msg = String(body?.error?.msg ?? `HTTP ${res.status}`);
        if (res.status === 401 || res.status === 403) throw new DriverError("UNAUTHORIZED", msg);
        throw new DriverError("UPSTREAM", msg);
      }
      return body;
    }
    async function stoken(force = false) {
      if (!force) {
        const cached = await ctx.state.get("stoken");
        if (cached) return cached;
      }
      const body = await request("/access", { code: shareId, password: c.sharePwd ?? "" });
      const token = String(body?.data?.stoken ?? "");
      if (!token) throw new DriverError("UNAUTHORIZED", "failed to get share token (wrong password?)");
      const ttl = Number(body?.data?.expires_in ?? 0) - 60;
      await ctx.state.set("stoken", token, ttl > 0 ? ttl : 60);
      return token;
    }
    async function withToken(fn) {
      try {
        return await fn(await stoken());
      } catch (e) {
        if (e instanceof DriverError && e.code === "INVALID_CONFIG") throw e;
        return fn(await stoken(true));
      }
    }
    async function listPath(path) {
      return withToken(async (st) => {
        const body = await request("/files", { code: shareId, num: "5000", stoken: st, path: "/" + path.replace(/^\/+|\/+$/g, "") });
        return { files: body?.data?.list ?? [], st };
      });
    }
    return {
      async init() {
        await stoken(true);
        if (!c.showRootFolder && !c.rootFolderPath) {
          const { files } = await listPath("/");
          if (files[0]?.path) root = joinPath(files[0].path);
        }
      },
      async list(dir) {
        const { files, st } = await listPath(upstream(dir));
        return files.map((f) => {
          const isDir = f.type === "dir";
          return {
            id: f.path,
            name: f.name,
            size: isDir ? 0 : f.size ?? 0,
            isDir,
            modified: f.chtime ? f.chtime * 1e3 : void 0,
            created: f.time ? f.time * 1e3 : void 0,
            mime: isDir ? void 0 : mimeFromName(f.name),
            thumb: isDir ? void 0 : `${host}/oneproxy/api/share/v1/file/thumb?code=${encodeURIComponent(shareId)}&stoken=${st}&path=${encodeURIComponent(f.path)}`
          };
        });
      },
      async link(file) {
        const path = file.id || upstream(file);
        const body = await withToken((st) => request("/file/link", { code: shareId, stoken: st, path }));
        const dtoken = String(body?.data?.param?.dtoken ?? "");
        if (!dtoken) throw new DriverError("UPSTREAM", "no download token returned");
        return {
          url: `${host}/oneproxy/api/share/v1/file/download?code=${encodeURIComponent(shareId)}&dtoken=${encodeURIComponent(dtoken)}`,
          headers: { Referer: "https://siot-share.lenovo.com.cn" }
        };
      }
    };
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Lenovo NAS (联想个人云) share links. Read-only.": "联想个人云分享链接，只读。", "Share ID": "分享 ID", "The part after the last / in the shared link": "分享链接中最后一个 / 之后的部分", "Share password": "分享密码", "The password of the shared link": "分享链接的密码", "Host": "主机", "You can change it to your local area network": "可以改成你的局域网地址", "Show root folder": "显示根文件夹", "Root folder path": "根文件夹路径", "Path inside the share to mount. Empty = share root.": "分享中要挂载的路径。留空表示分享根目录。" }, "en": { "联想个人云分享": "Lenovo NAS Share", "Lenovo NAS (联想个人云) share links. Read-only.": "Lenovo personal cloud share links. Read-only." } };
var entry_default = src_default;
export {
  entry_default as default
};
