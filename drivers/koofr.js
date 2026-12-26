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

// plugins/webdav/src/index.ts
var PROPFIND_BODY = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/><d:getcontenttype/><d:getetag/></d:prop></d:propfind>`;
var src_default = defineDriver({
  manifest: {
    name: "webdav",
    displayName: "WebDAV",
    version: "1.0.0",
    sdk: 1,
    description: "Any WebDAV server: Nextcloud, ownCloud, Jianguoyun (坚果云), Synology, rclone, another OpenList…",
    openlist: ["WebDav"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "url", label: "Server URL", type: "url", required: true, placeholder: "https://dav.jianguoyun.com/dav/" },
      { key: "username", label: "Username", type: "string" },
      { key: "password", label: "Password", type: "password", help: "For Jianguoyun use an application password." },
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder on the server to use as the mount root." },
      {
        key: "replaceFiles",
        label: "Replace files when saving",
        type: "boolean",
        default: false,
        help: "For servers that keep the old file and add a numbered copy, such as CloudFlare ImgBed. Uploads under a temporary name first, then replaces the old file."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.url) throw new DriverError("INVALID_CONFIG", "url is required");
    return createWebdav(ctx, { url: c.url, username: c.username, password: c.password, rootPath: c.rootPath, replaceFiles: c.replaceFiles });
  }
});
function createWebdav(ctx, c) {
  const server = new URL(c.url.endsWith("/") ? c.url : c.url + "/");
  const root = (c.rootPath ?? "/").replace(/^\/+|\/+$/g, "");
  const auth = c.username || c.password ? { authorization: "Basic " + b64(`${c.username ?? ""}:${c.password ?? ""}`) } : {};
  const urlOf = (path, dir = false) => {
    const rel = [root, path.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
    const enc2 = rel.split("/").map(encodeURIComponent).join("/");
    return new URL(enc2 + (dir && enc2 ? "/" : ""), server).toString();
  };
  const p = (o) => o.path ?? "/";
  async function dav(method, url, headers = {}, body, redirect) {
    const res = await ctx.fetch(url, { method, headers: { ...auth, ...headers }, body, redirect });
    if (redirect && res.status >= 300 && res.status < 400) return res;
    if (!res.ok && res.status !== 207) {
      const text = await res.text().catch(() => "");
      throw errorFromStatus(res.status, `${method} ${res.status} ${text.slice(0, 200) || res.statusText}`);
    }
    return res;
  }
  async function propfind(path, depth, dir) {
    const url = urlOf(path, dir);
    const headers = { depth, "content-type": "application/xml; charset=utf-8" };
    let res = await dav("PROPFIND", url, headers, PROPFIND_BODY, dir ? void 0 : "manual");
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      if (new URL(res.headers.get("location") ?? "", url).pathname.endsWith("/")) return propfind(path, depth, true);
      res = await dav("PROPFIND", url, headers, PROPFIND_BODY);
    }
    const xml = await res.text();
    if (!/<(?:[\w.-]+:)?multistatus\b/i.test(xml)) throw new DriverError("UPSTREAM", "the server did not answer like a WebDAV server: check the URL");
    return parseMultistatus(xml, server);
  }
  const toObj = (e) => ({
    name: e.name,
    size: e.isDir ? 0 : e.size,
    isDir: e.isDir,
    modified: e.modified,
    mime: e.isDir ? void 0 : e.mime || mimeFromName(e.name)
  });
  const target = (path, isDir) => urlOf(path, isDir);
  const driver = {
    async list(dir) {
      const self = new URL(urlOf(p(dir), true)).pathname;
      const entries = await propfind(p(dir), "1", true);
      return entries.filter((e) => trimSlash(e.pathname) !== trimSlash(decodeSafe(self))).map(toObj);
    },
    async get(path) {
      try {
        const [e] = await propfind(path, "0", false).catch((err) => {
          if (path !== "/" && err instanceof DriverError && err.code === "NOT_FOUND") return propfind(path, "0", true);
          throw err;
        });
        if (!e) return null;
        return { ...toObj(e), name: path === "/" ? "" : path.slice(path.lastIndexOf("/") + 1) };
      } catch (err) {
        if (err instanceof DriverError && err.code === "NOT_FOUND") return null;
        throw err;
      }
    },
    async link(file) {
      return { url: urlOf(p(file)), headers: { ...auth } };
    },
    async mkdir(parent, name) {
      await dav("MKCOL", urlOf(joinRel(p(parent), name), true));
    },
    async rename(obj, newName) {
      const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
      await dav("MOVE", target(p(obj), obj.isDir), { destination: target(joinRel(parent, newName), obj.isDir), overwrite: "F" });
    },
    async move(obj, dst) {
      await dav("MOVE", target(p(obj), obj.isDir), { destination: target(joinRel(p(dst), obj.name), obj.isDir), overwrite: "F" });
    },
    async copy(obj, dst) {
      await dav("COPY", target(p(obj), obj.isDir), { destination: target(joinRel(p(dst), obj.name), obj.isDir), overwrite: "F", depth: "infinity" });
    },
    async remove(obj) {
      try {
        await dav("DELETE", target(p(obj), obj.isDir));
      } catch (err) {
        if (err instanceof DriverError && err.code === "NOT_FOUND") throw notFound(p(obj));
        throw err;
      }
    },
    async put(dir, file) {
      const headers = { "content-type": file.mime || mimeFromName(file.name) };
      const path = joinRel(p(dir), file.name);
      const existing = async () => (await driver.get(path))?.isDir === false;
      const replace = c.replaceFiles && await existing();
      const { body } = await fileBody(file);
      if (!replace) return void await dav("PUT", urlOf(path), headers, body);
      const temp = joinRel(p(dir), `nodepan-${crypto.randomUUID().slice(0, 13)}${/\.[^.]+$/.exec(file.name)?.[0] ?? ""}`);
      const discard = () => dav("DELETE", urlOf(temp)).catch(() => {
      });
      try {
        await dav("PUT", urlOf(temp), headers, body);
      } catch (err) {
        await discard();
        throw err;
      }
      try {
        await dav("MOVE", urlOf(temp), { destination: urlOf(path), overwrite: "T" });
      } catch (err) {
        if (await existing().catch(() => false)) await discard();
        throw err;
      }
    }
  };
  return driver;
}
function parseMultistatus(xml, base) {
  const out = [];
  const respRe = /<(?:[\w.-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?response\s*>/gi;
  for (let m; m = respRe.exec(xml); ) {
    const body = m[1];
    const href = prop(body, "href");
    if (!href) continue;
    const statuses = [...body.matchAll(/<(?:[\w.-]+:)?status\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?status\s*>/gi)].map((x) => x[1]);
    if (statuses.length && !statuses.some((s) => /\s2\d\d\s/.test(s + " "))) continue;
    const pathname = decodeSafe(new URL(unescapeXml(href.trim()), base).pathname);
    const resType = rawProp(body, "resourcetype") ?? "";
    const isDir = /<(?:[\w.-]+:)?collection\b/i.test(resType) || pathname.endsWith("/");
    const trimmed = trimSlash(pathname);
    out.push({
      pathname,
      name: trimmed.slice(trimmed.lastIndexOf("/") + 1),
      isDir,
      size: Number(prop(body, "getcontentlength") || 0),
      modified: Date.parse(prop(body, "getlastmodified") ?? "") || void 0,
      mime: prop(body, "getcontenttype") || void 0
    });
  }
  return out;
}
function rawProp(xml, name) {
  const re = new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>)`, "i");
  const m = re.exec(xml);
  return m ? m[1] ?? "" : void 0;
}
function prop(xml, name) {
  const v = rawProp(xml, name);
  return v === void 0 ? void 0 : unescapeXml(v.trim());
}
function unescapeXml(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
}
function decodeSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
function trimSlash(s) {
  return s.length > 1 ? s.replace(/\/+$/, "") : s;
}
function joinRel(dir, name) {
  return (dir === "/" ? "" : dir) + "/" + name;
}
function b64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

// plugins/koofr/src/index.ts
var ENDPOINTS = {
  koofr: "https://app.koofr.net",
  digistorage: "https://storage.rcs-rds.ro"
};
var src_default2 = defineDriver({
  manifest: {
    name: "koofr",
    displayName: "Koofr",
    version: "1.0.0",
    sdk: 1,
    description: "Koofr cloud storage (and Digi Storage) over WebDAV, including connected Dropbox / Google Drive / OneDrive accounts.",
    homepage: "https://koofr.eu",
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "provider",
        label: "Provider",
        type: "select",
        default: "koofr",
        options: [
          { label: "Koofr (app.koofr.net)", value: "koofr" },
          { label: "Digi Storage (storage.rcs-rds.ro)", value: "digistorage" },
          { label: "Other Koofr-compatible server", value: "other" }
        ]
      },
      { key: "endpoint", label: "Server URL", type: "url", placeholder: "https://app.koofr.net", help: 'Only used when Provider is "Other".' },
      { key: "email", label: "Email", type: "string", required: true },
      {
        key: "password",
        label: "App password",
        type: "password",
        required: true,
        help: "Create one in [Koofr → Preferences → Password → App passwords](https://app.koofr.net/app/admin/preferences/password). Your login password will not work."
      },
      {
        key: "mount",
        label: "Koofr mount",
        type: "string",
        default: "Koofr",
        help: "`Koofr` is your own storage. Connected accounts appear under their own names, e.g. `Dropbox` or `Google Drive`."
      },
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder inside the Koofr mount to use as the mount root." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const base = c.provider === "other" ? c.endpoint : ENDPOINTS[c.provider ?? "koofr"];
    if (!base) throw new DriverError("INVALID_CONFIG", 'Server URL is required when Provider is "Other"');
    if (!c.email || !c.password) throw new DriverError("INVALID_CONFIG", "email and app password are required");
    const mount = (c.mount || "Koofr").replace(/^\/+|\/+$/g, "");
    const url = `${base.replace(/\/+$/, "")}/dav/${mount.split("/").map(encodeURIComponent).join("/")}/`;
    const dav = createWebdav(ctx, { url, username: c.email, password: c.password, rootPath: c.rootPath });
    return {
      ...dav,
      async init() {
        try {
          const root = await dav.get("/");
          if (!root) throw new DriverError("NOT_FOUND", `Koofr mount "${mount}" or root path "${c.rootPath ?? "/"}" not found`);
        } catch (err) {
          if (err instanceof DriverError && err.code === "UNAUTHORIZED") {
            throw new DriverError("UNAUTHORIZED", "Koofr rejected the credentials. Use an app password, not your login password.");
          }
          throw err;
        }
      }
    };
  }
});

// entry.js
src_default2.manifest.texts = { "zh": { "Koofr cloud storage (and Digi Storage) over WebDAV, including connected Dropbox / Google Drive / OneDrive accounts.": "通过 WebDAV 访问 Koofr 云存储（及 Digi Storage），包括已关联的 Dropbox / Google Drive / OneDrive 账号。", "Provider": "服务商", "Other Koofr-compatible server": "其他兼容 Koofr 的服务器", "Server URL": "服务器地址", 'Only used when Provider is "Other".': "仅当服务商选择“其他”时使用。", "Email": "邮箱", "App password": "应用密码", "Create one in [Koofr → Preferences → Password → App passwords](https://app.koofr.net/app/admin/preferences/password). Your login password will not work.": "在 [Koofr → 偏好设置 → 密码 → 应用密码](https://app.koofr.net/app/admin/preferences/password) 中创建。登录密码无法使用。", "Koofr mount": "Koofr 存储名称", "`Koofr` is your own storage. Connected accounts appear under their own names, e.g. `Dropbox` or `Google Drive`.": "`Koofr` 是你自己的存储空间。已关联的账号以各自名称显示，例如 `Dropbox` 或 `Google Drive`。", "Root path": "根路径", "Folder inside the Koofr mount to use as the mount root.": "Koofr 存储中用作挂载根目录的文件夹。" }, "en": {} };
var entry_default = src_default2;
export {
  entry_default as default
};
