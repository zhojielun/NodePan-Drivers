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
function dirname(p) {
  const n = normalizePath(p);
  const i = n.lastIndexOf("/");
  return i <= 0 ? "/" : n.slice(0, i);
}
function basename(p) {
  const n = normalizePath(p);
  return n.slice(n.lastIndexOf("/") + 1);
}
function encodePath(p) {
  return p.split("/").map((s) => encodeURIComponent(s)).join("/");
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/strm/src/index.ts
var DEFAULT_MEDIA = "mp4,mkv,flv,avi,wmv,ts,rmvb,webm,mp3,flac,aac,wav,ogg,m4a,wma,alac";
var DEFAULT_DOWNLOAD = "ass,srt,vtt,sub,strm";
var parseTypes = (s, fallback) => new Set((s || fallback).split(",").map((x) => x.trim().toLowerCase()).filter(Boolean));
function sourceExt(name) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1) : "";
}
function getPair(line) {
  const i = line.indexOf(":");
  if (i >= 0 && !line.slice(0, i).includes("/")) return [line.slice(0, i), line.slice(i + 1)];
  return [basename(line), line];
}
var enc2 = new TextEncoder();
var src_default = defineDriver({
  manifest: {
    name: "strm",
    displayName: "Strm",
    version: "1.0.0",
    sdk: 1,
    description: "Virtual .strm files pointing at media on other cf-pan paths, for Emby/Jellyfin/Kodi.",
    openlist: ["Strm"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "paths",
        label: "Paths",
        type: "text",
        required: true,
        placeholder: "/onedrive/movies\ntv:/r2/tv",
        help: "One absolute cf-pan path per line, optionally as `name:path`. With a single name its folders become the mount root."
      },
      {
        key: "siteUrl",
        label: "Site URL",
        type: "url",
        required: true,
        placeholder: "https://pan.example.com",
        help: "The prefix URL of the strm file: cf-pan's public base URL. Each .strm contains `<Site URL><Path prefix>/<encoded path>` **without a signature**: a plugin cannot create cf-pan's signed `?sign=` links (the signing key is private to the host), so players can only open these URLs if guest access is enabled and the guest base path covers the paths above. That makes those files downloadable by anyone who knows a URL; the alternative is per-file signed links copied from cf-pan's UI, which this driver cannot generate."
      },
      { key: "pathPrefix", label: "Path prefix", type: "string", default: "/d", help: "Path prefix" },
      { key: "downloadFileTypes", label: "Download file types", type: "string", default: DEFAULT_DOWNLOAD, help: "Files need to download with strm (usally subtitles)" },
      { key: "filterFileTypes", label: "Filter file types", type: "string", default: DEFAULT_MEDIA, help: "Supports suffix name of strm file" },
      { key: "minFileSize", label: "Min file size", type: "number", default: 0, help: "Filter out files smaller than this size (unit: MB, 0 to disable)" },
      { key: "encodePath", label: "Encode path", type: "boolean", default: true, help: "encode the path in the strm file" },
      { key: "withoutUrl", label: "Without URL", type: "boolean", default: false, help: "strm file content without URL prefix" }
    ]
  },
  create(ctx) {
    const fs = ctx.fs;
    if (!fs) throw new DriverError("INVALID_CONFIG", "strm needs access to other mounts and cannot run as a remote plugin");
    const cfg = ctx.config;
    const own = normalizePath(ctx.mount.path);
    const pathMap = /* @__PURE__ */ new Map();
    for (const raw of (cfg.paths ?? "").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const [k, v] = getPair(line);
      const p = normalizePath(v.trim());
      if (own === "/" || p === own || p.startsWith(own + "/")) throw new DriverError("INVALID_CONFIG", `path ${p} is inside this mount`);
      pathMap.set(k, [...pathMap.get(k) ?? [], p]);
    }
    if (!pathMap.size) throw new DriverError("INVALID_CONFIG", "paths is required");
    if (!cfg.withoutUrl && !/^https?:\/\//i.test(cfg.siteUrl ?? "")) throw new DriverError("INVALID_CONFIG", "site URL must start with http:// or https://");
    const autoFlatten = pathMap.size === 1;
    const oneKey = [...pathMap.keys()][0];
    const media = parseTypes(cfg.filterFileTypes, DEFAULT_MEDIA);
    const downloads = parseTypes(cfg.downloadFileTypes, DEFAULT_DOWNLOAD);
    const minSize = (Number(cfg.minFileSize) || 0) * 1024 * 1024;
    const siteUrl = (cfg.siteUrl ?? "").replace(/\/+$/, "");
    function rootAndSub(path) {
      const p = normalizePath(path);
      if (autoFlatten) return [oneKey, p];
      const rest = p.slice(1);
      const i = rest.indexOf("/");
      return i < 0 ? [rest, "/"] : [rest.slice(0, i), rest.slice(i)];
    }
    function strmContent(path) {
      let final = cfg.encodePath ? encodePath(path) : path;
      if (cfg.pathPrefix) final = joinPath(cfg.pathPrefix, final);
      if (!final.startsWith("/")) final = "/" + final;
      return cfg.withoutUrl ? final : siteUrl + final;
    }
    function convert(reqDir, o) {
      if (o.isDir) return { name: o.name, size: 0, isDir: true, modified: o.modified, thumb: o.thumb };
      const src = joinPath(reqDir, o.name);
      const ext = sourceExt(o.name);
      const lower = ext.toLowerCase();
      if (downloads.has(lower)) {
        return { name: o.name, size: o.size, isDir: false, modified: o.modified, thumb: o.thumb, extra: { src } };
      }
      if (!media.has(lower) || minSize > 0 && o.size < minSize) return null;
      return {
        name: o.name.slice(0, o.name.length - ext.length) + "strm",
        size: enc2.encode(strmContent(src)).length,
        isDir: false,
        modified: o.modified,
        thumb: o.thumb,
        extra: { src, strm: true }
      };
    }
    async function listDir(path) {
      const [root, sub] = rootAndSub(path);
      const dsts = pathMap.get(root);
      if (!dsts) throw new DriverError("NOT_FOUND", `${path} not found`);
      const seen = /* @__PURE__ */ new Map();
      let firstErr;
      let ok = false;
      for (const dst of dsts) {
        const reqDir = joinPath(dst, sub);
        let items;
        try {
          items = await fs.list(reqDir);
        } catch (e) {
          firstErr ??= e;
          continue;
        }
        ok = true;
        for (const o of items) {
          const c = convert(reqDir, o);
          if (c && !seen.has(c.name)) seen.set(c.name, c);
        }
      }
      if (!ok) throw firstErr;
      return [...seen.values()];
    }
    const driver = {
      async get(path) {
        const p = normalizePath(path);
        if (!autoFlatten && p.split("/").filter(Boolean).length === 1) {
          return pathMap.has(p.slice(1)) ? { name: p.slice(1), size: 0, isDir: true } : null;
        }
        const [root, sub] = rootAndSub(p);
        const dsts = pathMap.get(root);
        if (!dsts) return null;
        const name = basename(p);
        for (const dst of dsts) {
          try {
            const o = await fs.stat(joinPath(dst, sub));
            const c = convert(joinPath(dst, dirname(sub)), { ...o, name });
            if (c && c.name === name) return c;
          } catch (e) {
            if (DriverError.from(e).code !== "NOT_FOUND") throw e;
          }
        }
        if (name.toLowerCase().endsWith(".strm")) {
          try {
            return (await listDir(dirname(p))).find((o) => o.name === name) ?? null;
          } catch (e) {
            if (DriverError.from(e).code === "NOT_FOUND") return null;
            throw e;
          }
        }
        return null;
      },
      async list(dir) {
        const path = normalizePath(dir.path ?? "/");
        if (path === "/" && !autoFlatten) return [...pathMap.keys()].map((name) => ({ name, size: 0, isDir: true }));
        return listDir(path);
      },
      async link(file, args) {
        let obj = file;
        if (typeof obj.extra?.src !== "string") obj = await driver.get(file.path ?? "/");
        if (!obj || typeof obj.extra?.src !== "string") throw new DriverError("NOT_FOUND", `${file.path} not found`);
        const src = obj.extra.src;
        if (!obj.extra.strm) return fs.link(src, args);
        const bytes = enc2.encode(strmContent(src));
        const total = bytes.length;
        const offset = Math.min(args.range?.offset ?? 0, total);
        const length = Math.min(args.range?.length ?? total - offset, total - offset);
        return {
          body: new Response(bytes.slice(offset, offset + length)).body,
          size: total,
          contentType: "text/plain; charset=utf-8",
          range: args.range ? { offset, length, total } : void 0
        };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Strm": "Strm 媒体链接", "Virtual .strm files pointing at media on other cf-pan paths, for Emby/Jellyfin/Kodi.": "生成指向其他网盘路径中媒体文件的虚拟 .strm 文件，供 Emby/Jellyfin/Kodi 使用。", "Paths": "路径列表", "One absolute cf-pan path per line, optionally as `name:path`. With a single name its folders become the mount root.": "每行一个网盘绝对路径，可写成 `名称:路径`。如果只有一个名称，其文件夹直接作为挂载根目录。", "Site URL": "站点地址", "The prefix URL of the strm file: cf-pan's public base URL. Each .strm contains `<Site URL><Path prefix>/<encoded path>` **without a signature**: a plugin cannot create cf-pan's signed `?sign=` links (the signing key is private to the host), so players can only open these URLs if guest access is enabled and the guest base path covers the paths above. That makes those files downloadable by anyone who knows a URL; the alternative is per-file signed links copied from cf-pan's UI, which this driver cannot generate.": "strm 文件中的网址前缀，即本网盘的公开访问地址。每个 .strm 的内容为 `<站点地址><路径前缀>/<编码后的路径>`，**不带签名**：插件无法生成带 `?sign=` 的签名链接，因此只有启用访客访问、且访客根目录包含上述路径时，播放器才能打开。这意味着任何知道网址的人都能下载这些文件；如需更安全，请在网盘界面中逐个复制带签名的链接（本驱动无法生成）。", "Path prefix": "路径前缀", "Download file types": "需下载的文件类型", "Files need to download with strm (usally subtitles)": "需要与 strm 一起下载的文件（通常是字幕）", "Filter file types": "生成 strm 的文件类型", "Supports suffix name of strm file": "需要生成 strm 的文件后缀", "Min file size": "最小文件大小", "Filter out files smaller than this size (unit: MB, 0 to disable)": "过滤小于此大小的文件（单位 MB，0 表示不过滤）", "Encode path": "编码路径", "encode the path in the strm file": "对 strm 文件中的路径进行编码", "Without URL": "不带站点地址", "strm file content without URL prefix": "strm 文件内容不包含网址前缀" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
