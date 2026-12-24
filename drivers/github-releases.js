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

// plugins/github-releases/src/index.ts
function parseRepos(text) {
  const points = [];
  for (let line of text.split("\n")) {
    line = line.trim();
    if (!line) continue;
    const parts = line.split(":");
    if (parts.length === 1) points.push({ point: "/", repo: parts[0] });
    else if (parts.length === 2) points.push({ point: "/" + parts[0].replace(/^\/+|\/+$/g, ""), repo: parts[1] });
    else throw new DriverError("INVALID_CONFIG", `invalid format: ${line}`);
  }
  return points;
}
function nextDir(whole, base) {
  const b = base.replace(/\/+$/, "") + "/";
  if (!whole.startsWith(b)) return "";
  const rest = whole.slice(b.length).replace(/^\/+/, "");
  return rest ? rest.split("/")[0] : "";
}
var releaseSize = (r) => (r.assets ?? []).reduce((n, a) => n + a.size, 0);
var assetFiles = (r) => (r.assets ?? []).map((a) => ({ name: a.name, size: a.size, isDir: false, createAt: a.created_at, url: a.browser_download_url }));
var sourceCodeFiles = (r) => [
  { name: "Source code (zip)", size: 1, isDir: false, createAt: r.created_at, url: r.zipball_url },
  { name: "Source code (tar.gz)", size: 1, isDir: false, createAt: r.created_at, url: r.tarball_url }
];
var otherFiles = (infos) => infos.filter((f) => f.type !== "dir" && (f.name.toLowerCase() === "readme.md" || f.name.startsWith("LICENSE"))).map((f) => ({ name: f.name, size: f.size, isDir: false, createAt: "1970-01-01T00:00:00Z", url: f.download_url }));
var src_default = defineDriver({
  manifest: {
    name: "github-releases",
    displayName: "GitHub Releases",
    version: "1.0.0",
    sdk: 1,
    description: "Browse release assets of one or more GitHub repositories.",
    openlist: ["GitHub Releases"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      {
        key: "repoStructure",
        label: "Repo structure",
        type: "text",
        required: true,
        default: "OpenListTeam/OpenList",
        help: "One per line: `[path:]org/repo`, e.g. `/openlist:OpenListTeam/OpenList`."
      },
      { key: "showReadme", label: "Show README / LICENSE", type: "boolean", default: true },
      { key: "token", label: "GitHub token", type: "password", help: "Optional. For private repositories or a higher rate limit." },
      { key: "showSourceCode", label: "Show source code (zip/tar.gz)", type: "boolean", default: false },
      { key: "showAllVersion", label: "Show all versions", type: "boolean", default: false },
      { key: "perPage", label: "Releases per page", type: "number", default: 30, help: "Max 100; only used when showing all versions." },
      { key: "maxPage", label: "Max pages", type: "number", default: 0, help: "0 = unlimited; only used when showing all versions." },
      {
        key: "ghProxy",
        label: "GitHub proxy",
        type: "string",
        default: "",
        help: "e.g. `https://ghproxy.net/https://github.com` or `https://gh-proxy.com/https://github.com`."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const points = parseRepos(c.repoStructure ?? "");
    const rootPath = normalizePath(c.rootPath || "/");
    async function get(url) {
      const headers = {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "cf-pan"
      };
      if (c.token) headers.authorization = `Bearer ${c.token}`;
      const res = await ctx.fetch(url, { headers });
      if (res.status !== 200) throw errorFromStatus(res.status, `github api error: status ${res.status}`);
      return await res.json();
    }
    const latestRelease = (repo) => get(`https://api.github.com/repos/${repo}/releases/latest`);
    const repoFiles = (repo) => get(`https://api.github.com/repos/${repo}/contents`);
    async function allReleases(repo) {
      let perPage = Number(c.perPage) || 30;
      if (perPage < 1) perPage = 30;
      else if (perPage > 100) perPage = 100;
      const maxPage = Math.max(0, Number(c.maxPage) || 0);
      const out = [];
      for (let page = 1; ; page++) {
        const releases = await get(`https://api.github.com/repos/${repo}/releases?per_page=${perPage}&page=${page}`);
        if (!releases.length) break;
        out.push(...releases);
        if (maxPage > 0 && page >= maxPage) break;
        if (releases.length < perPage) break;
      }
      return out;
    }
    async function readme(point) {
      try {
        return otherFiles(await repoFiles(point.repo));
      } catch (e) {
        ctx.log.warn(`failed to get other files for ${point.repo}: ${e.message}`);
        return [];
      }
    }
    function addDir(files, name, size, createAt) {
      const same = files.find((f) => f.name === name);
      if (same) same.size += size;
      else files.push({ name, size, isDir: true, createAt, url: "" });
    }
    const toObj = (f) => {
      const t = Date.parse(f.createAt) || void 0;
      return {
        name: f.name,
        size: f.size,
        isDir: f.isDir,
        modified: t,
        created: t,
        mime: f.isDir ? void 0 : mimeFromName(f.name),
        extra: f.url ? { url: f.url } : void 0
      };
    };
    const driver = {
      /** `list()` skips repositories that fail. */
      async check() {
        for (const { repo } of points) await (c.showAllVersion ? allReleases(repo) : latestRelease(repo));
      },
      async list(dir) {
        const path = "/" + normalizePath(rootPath + "/" + (dir.path ?? "/")).replace(/^\/+|\/+$/g, "");
        const files = [];
        for (const point of points) {
          if (!c.showAllVersion) {
            let release;
            try {
              release = await latestRelease(point.repo);
            } catch (e) {
              ctx.log.warn(`failed to request release for ${point.repo}: ${e.message}`);
              continue;
            }
            if (point.point === path) {
              files.push(...assetFiles(release));
              if (c.showReadme) files.push(...await readme(point));
              if (c.showSourceCode) files.push(...sourceCodeFiles(release));
            } else if (point.point.startsWith(path)) {
              const next = nextDir(point.point, path);
              if (next) addDir(files, next, releaseSize(release), release.created_at);
            }
          } else {
            let releases;
            try {
              releases = await allReleases(point.repo);
            } catch (e) {
              ctx.log.warn(`failed to request releases for ${point.repo}: ${e.message}`);
              continue;
            }
            if (!releases.length) {
              if (point.point === path && c.showReadme) files.push(...await readme(point));
              continue;
            }
            if (point.point === path) {
              for (const r of releases) files.push({ name: r.tag_name, size: releaseSize(r), isDir: true, createAt: r.created_at, url: "" });
              if (c.showReadme) files.push(...await readme(point));
            } else if (point.point.startsWith(path)) {
              const next = nextDir(point.point, path);
              if (next) addDir(files, next, releases.reduce((n, r) => n + releaseSize(r), 0), releases[0].created_at);
            } else if (path.startsWith(point.point)) {
              const tag = nextDir(path, point.point);
              if (!tag) continue;
              const r = releases.find((x) => x.tag_name === tag);
              if (r) {
                files.push(...assetFiles(r));
                if (c.showSourceCode) files.push(...sourceCodeFiles(r));
              }
            }
          }
        }
        return files.map(toObj);
      },
      async link(file) {
        let url = file.extra?.url;
        if (!url) throw new DriverError("NOT_FOUND", "no download url for this item");
        const proxy = (c.ghProxy ?? "").trim();
        if (proxy) url = url.replace("https://github.com", proxy);
        return { url };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse release assets of one or more GitHub repositories.": "浏览一个或多个 GitHub 仓库的 Release 附件。", "Root path": "根路径", "Repo structure": "仓库列表", "One per line: `[path:]org/repo`, e.g. `/openlist:OpenListTeam/OpenList`.": "每行一个：`[路径:]组织/仓库`，例如 `/openlist:OpenListTeam/OpenList`。", "Show README / LICENSE": "显示 README / LICENSE", "GitHub token": "GitHub 令牌", "Optional. For private repositories or a higher rate limit.": "可选，用于私有仓库或提高请求频率限制。", "Show source code (zip/tar.gz)": "显示源代码（zip/tar.gz）", "Show all versions": "显示所有版本", "Releases per page": "每页版本数", "Max 100; only used when showing all versions.": "最大 100，仅在显示所有版本时有效。", "Max pages": "最大页数", "0 = unlimited; only used when showing all versions.": "0 表示不限制，仅在显示所有版本时有效。", "GitHub proxy": "GitHub 代理", "e.g. `https://ghproxy.net/https://github.com` or `https://gh-proxy.com/https://github.com`.": "例如 `https://ghproxy.net/https://github.com` 或 `https://gh-proxy.com/https://github.com`。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
