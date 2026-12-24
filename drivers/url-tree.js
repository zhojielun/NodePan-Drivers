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
var notFound = (what = "object") => new DriverError("NOT_FOUND", `${what} not found`);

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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/url-tree/src/index.ts
var src_default = defineDriver({
  manifest: {
    name: "url-tree",
    displayName: "URL Tree",
    version: "1.0.0",
    sdk: 1,
    description: "Read-only folder tree of direct links written as indented text (OpenList UrlTree format).",
    openlist: ["UrlTree"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "tree",
        label: "Tree",
        type: "text",
        required: true,
        placeholder: "folder:\n  name:https://example.com/a.zip\n  https://example.com/b.mp4",
        help: "One entry per line. Files: `[name:][size:][modified:]url`. Folders: `name:` with children indented below."
      }
    ]
  },
  create(ctx) {
    const root = parseTree(ctx.config.tree ?? "");
    const find = (path) => {
      let node = root;
      for (const seg of path.split("/").filter(Boolean)) {
        const next = node.children?.find((c) => c.name === seg);
        if (!next) return null;
        node = next;
      }
      return node;
    };
    const toObj = (n) => ({
      name: n.name,
      size: n.size,
      isDir: n.isDir,
      modified: n.modified,
      mime: n.isDir ? void 0 : mimeFromName(n.name)
    });
    const driver = {
      async list(dir) {
        const node = find(dir.path ?? "/");
        if (!node || !node.isDir) throw notFound(dir.path);
        return (node.children ?? []).map(toObj);
      },
      async get(path) {
        const node = find(path);
        return node ? toObj(node) : null;
      },
      async link(file) {
        const node = find(file.path ?? "/");
        if (!node?.url) throw notFound(file.path);
        return { url: node.url };
      }
    };
    return driver;
  }
});
function parseTree(text) {
  const root = { name: "", isDir: true, size: 0, children: [] };
  const stack = [{ indent: -1, node: root }];
  for (const rawLine of text.split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
    const indent = rawLine.length - rawLine.trimStart().length;
    const line = rawLine.trim();
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].node;
    const urlStart = line.search(/[a-z][a-z0-9+.-]*:\/\//i);
    if (urlStart < 0) {
      if (!line.endsWith(":")) throw new DriverError("INVALID_CONFIG", `invalid line (no URL, not a folder): ${line}`);
      const dir = { name: line.slice(0, -1).trim(), isDir: true, size: 0, children: [] };
      parent.children.push(dir);
      stack.push({ indent, node: dir });
      continue;
    }
    const url = line.slice(urlStart).trim();
    const meta = line.slice(0, urlStart).replace(/:$/, "");
    const parts = meta ? meta.split(":") : [];
    let name = parts[0]?.trim() || nameFromUrl(url);
    const size = parts[1] ? Number(parts[1]) || 0 : 0;
    const modified = parts[2] ? Number(parts[2]) * (parts[2].length <= 10 ? 1e3 : 1) || void 0 : void 0;
    if (!name) name = "file";
    parent.children.push({ name, isDir: false, url, size, modified });
  }
  return root;
}
function nameFromUrl(url) {
  try {
    const u = new URL(url);
    const seg = u.pathname.split("/").filter(Boolean).pop() ?? u.hostname;
    return decodeURIComponent(seg);
  } catch {
    return url;
  }
}

// entry.js
src_default.manifest.texts = { "zh": { "URL Tree": "网址目录树", "Read-only folder tree of direct links written as indented text (OpenList UrlTree format).": "用缩进文本编写的只读直链目录树（OpenList UrlTree 格式）。", "Tree": "目录树", "One entry per line. Files: `[name:][size:][modified:]url`. Folders: `name:` with children indented below.": "每行一个条目。文件：`[名称:][大小:][修改时间:]网址`。文件夹：`名称:`，子项在下方缩进。", "folder:\n  name:https://example.com/a.zip\n  https://example.com/b.mp4": "文件夹:\n  名称:https://example.com/a.zip\n  https://example.com/b.mp4" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
