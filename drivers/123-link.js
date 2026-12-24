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

// plugins/123-link/src/index.ts
function buildTree(text) {
  const root = { url: "", name: "root", level: -1, modified: 0, size: 0, children: [] };
  const stack = [root];
  for (let line of text.split("\n")) {
    let indent = 0;
    while (indent < line.length && line[indent] === " ") indent++;
    if (indent % 2 !== 0) throw new DriverError("INVALID_CONFIG", `the line '${line}' is not a multiple of 2`);
    const level = indent / 2;
    line = line.slice(indent).trim();
    if (!line) continue;
    while (level <= stack[stack.length - 1].level) stack.pop();
    const parent = stack[stack.length - 1];
    if (line.endsWith(":")) {
      const node = { url: "", name: line.slice(0, -1), level, modified: 0, size: 0, children: [] };
      parent.children.push(node);
      stack.push(node);
    } else {
      const node = parseFileLine(line);
      node.level = level;
      parent.children.push(node);
    }
  }
  calSize(root);
  return root;
}
function parseFileLine(line) {
  if (!line.includes("http://") && !line.includes("https://"))
    throw new DriverError("INVALID_CONFIG", `invalid line: ${line}, because url is required for file`);
  let index = line.indexOf("http://");
  if (index === -1) index = line.indexOf("https://");
  const url = line.slice(index);
  let info = line.slice(0, index);
  let name = url.replace(/\/+$/, "");
  name = name.slice(name.lastIndexOf("/") + 1) || "/";
  try {
    name = decodeURIComponent(name);
  } catch {
  }
  const node = { url, name, level: 0, modified: 0, size: 0, children: [] };
  if (index > 0) {
    if (!info.endsWith(":")) throw new DriverError("INVALID_CONFIG", `invalid line: ${line}, because file info must end with ':'`);
    info = info.slice(0, -1);
    if (!info) throw new DriverError("INVALID_CONFIG", `invalid line: ${line}, because file name can't be empty`);
    const parts = info.split(":");
    if (!/^[+-]?\d+$/.test(parts[0])) throw new DriverError("INVALID_CONFIG", `invalid line: ${line}, because file size must be an integer`);
    node.size = Number(parts[0]);
    if (parts.length > 1) {
      if (!/^[+-]?\d+$/.test(parts[1]))
        throw new DriverError("INVALID_CONFIG", `invalid line: ${line}, because file modified must be an unix timestamp`);
      node.modified = Number(parts[1]);
    } else {
      node.modified = Math.floor(Date.now() / 1e3);
    }
  }
  return node;
}
var isFile = (n) => n.url !== "";
function calSize(n) {
  if (isFile(n)) return n.size;
  n.size = n.children.reduce((s, c) => s + calSize(c), 0);
  return n.size;
}
function getByPath(node, parts) {
  if (!parts.length || !node || node.name !== parts[0]) return void 0;
  if (parts.length === 1) return node;
  for (const child of node.children) {
    const hit = getByPath(child, parts.slice(1));
    if (hit) return hit;
  }
  return void 0;
}
function nodeByPath(root, path) {
  const parts = path === "/" ? ["root"] : path.split("/");
  parts[0] = "root";
  return getByPath(root, parts);
}
var toObj = (n) => ({
  name: n.name,
  size: n.size,
  isDir: !isFile(n),
  modified: n.modified ? n.modified * 1e3 : void 0,
  mime: isFile(n) ? mimeFromName(n.name) : void 0
});
async function signUrl(origin, privateKey, uid, validMinutes) {
  if (!privateKey) return origin;
  const ts = Math.floor(Date.now() / 1e3) + validMinutes * 60;
  const rInt = Math.floor(Math.random() * Number.MAX_SAFE_INTEGER);
  const u = new URL(origin);
  let path = u.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
  }
  const sum = await md5Hex(`${path}-${ts}-${rInt}-${uid}-${privateKey}`);
  u.searchParams.append("auth_key", `${ts}-${rInt}-${uid}-${sum}`);
  return u.toString();
}
var src_default = defineDriver({
  manifest: {
    name: "123-link",
    displayName: "123云盘直链",
    version: "1.0.0",
    sdk: 1,
    description: "Read-only tree of 123Pan direct links, optionally signed with the URL auth key.",
    openlist: ["123PanLink"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "originUrls",
        label: "Origin URLs",
        type: "text",
        required: true,
        default: "https://vip.123pan.com/29/folder/file.mp3",
        help: "structure:FolderName:\n  [FileSize:][Modified:]Url"
      },
      { key: "privateKey", label: "Private key", type: "password", help: "直链鉴权密钥 (URL auth key). Leave empty for unsigned links." },
      { key: "uid", label: "UID", type: "number" },
      { key: "validDuration", label: "Valid duration", type: "number", default: 30, help: "minutes" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const root = buildTree(c.originUrls ?? "");
    const driver = {
      async get(path) {
        const n = nodeByPath(root, path);
        return n ? toObj(n) : null;
      },
      async list(dir) {
        const n = nodeByPath(root, dir.path ?? "/");
        if (!n) throw notFound("folder");
        if (isFile(n)) throw new DriverError("NOT_FOUND", "not a folder");
        return n.children.map(toObj);
      },
      async link(file) {
        const n = nodeByPath(root, file.path ?? "/");
        if (!n) throw notFound("file");
        if (!isFile(n)) throw new DriverError("NOT_FOUND", "not a file");
        const validMinutes = Number(c.validDuration) || 0;
        const url = await signUrl(n.url, c.privateKey ?? "", Number(c.uid) || 0, validMinutes);
        return c.privateKey && validMinutes > 0 ? { url, expiresAt: Date.now() + validMinutes * 6e4 } : { url };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Read-only tree of 123Pan direct links, optionally signed with the URL auth key.": "123 云盘直链的只读目录树，可选用 URL 鉴权密钥签名。", "Origin URLs": "直链列表", "structure:FolderName:\n  [FileSize:][Modified:]Url": "结构：文件夹名:\n  [文件大小:][修改时间:]链接", "Private key": "私钥", "直链鉴权密钥 (URL auth key). Leave empty for unsigned links.": "直链鉴权密钥。留空则不对链接签名。", "Valid duration": "有效时长", "minutes": "单位：分钟" }, "en": { "123云盘直链": "123Pan Direct Links", "直链鉴权密钥 (URL auth key). Leave empty for unsigned links.": "URL auth key. Leave empty for unsigned links." } };
var entry_default = src_default;
export {
  entry_default as default
};
