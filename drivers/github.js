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
async function fetchJson(f, url, init = {}) {
  const { json, query, ...rest } = init;
  let u = url;
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== void 0) qs.set(k, String(v));
    const s = qs.toString();
    if (s) u += (u.includes("?") ? "&" : "?") + s;
  }
  const headers = new Headers(rest.headers);
  if (json !== void 0) {
    headers.set("content-type", "application/json");
    rest.body = JSON.stringify(json);
  }
  if (!headers.has("accept")) headers.set("accept", "application/json");
  const res = await f(u, { ...rest, headers });
  const text = await res.text();
  if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 500) || res.statusText);
  return text ? JSON.parse(text) : void 0;
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/github/src/index.ts
var API = "https://api.github.com";
var src_default = defineDriver({
  manifest: {
    name: "github",
    displayName: "GitHub Repository",
    version: "1.0.0",
    sdk: 1,
    description: "Browse and edit the files of a GitHub repository. Every change becomes a commit.",
    openlist: ["GitHub API"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "owner", label: "Owner", type: "string", required: true, placeholder: "octocat" },
      { key: "repo", label: "Repository", type: "string", required: true, placeholder: "hello-world" },
      { key: "token", label: "Personal access token", type: "password", help: "Needed for private repos and for writing (`contents: write`). Without it the API limit is 60 req/h." },
      { key: "ref", label: "Branch", type: "string", default: "", help: "Leave empty for the default branch." },
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder inside the repo to mount." },
      { key: "committerName", label: "Committer name", type: "string", default: "" },
      { key: "committerEmail", label: "Committer email", type: "string", default: "" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.owner || !c.repo) throw new DriverError("INVALID_CONFIG", "owner and repo are required");
    const repoUrl = `${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`;
    const root = (c.rootPath ?? "/").replace(/^\/+|\/+$/g, "");
    const headers = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "cf-pan",
      ...c.token ? { authorization: `Bearer ${c.token}` } : {}
    };
    const committer = c.committerName && c.committerEmail ? { name: c.committerName, email: c.committerEmail } : void 0;
    const repoPath = (path) => [root, path.replace(/^\/+|\/+$/g, "")].filter(Boolean).join("/");
    const p = (o) => o.path ?? "/";
    const gh = (url, init = {}) => fetchJson(ctx.fetch, url, { ...init, headers: { ...headers, ...init.headers } });
    let branchCache = c.ref || void 0;
    async function branch() {
      if (branchCache) return branchCache;
      const r = await gh(repoUrl);
      return branchCache = r.default_branch;
    }
    async function contents(path) {
      return gh(`${repoUrl}/contents/${encodePath(repoPath(path))}`, { query: { ref: await branch() } });
    }
    const toObj = (x) => ({
      id: x.sha,
      name: x.name,
      size: x.type === "dir" ? 0 : x.size,
      isDir: x.type === "dir",
      mime: x.type === "dir" ? void 0 : mimeFromName(x.name),
      hash: x.type === "file" ? { gitsha1: x.sha } : void 0,
      extra: x.download_url ? { downloadUrl: x.download_url } : void 0
    });
    async function commitTree(changes, message) {
      if (!changes.length) return;
      const br = await branch();
      const ref = await gh(`${repoUrl}/git/ref/heads/${encodePath(br)}`);
      const commit = await gh(`${repoUrl}/git/commits/${ref.object.sha}`);
      const tree = await gh(`${repoUrl}/git/trees`, {
        method: "POST",
        json: { base_tree: commit.tree.sha, tree: changes }
      });
      const next = await gh(`${repoUrl}/git/commits`, {
        method: "POST",
        json: { message, tree: tree.sha, parents: [ref.object.sha], ...committer ? { author: committer, committer } : {} }
      });
      await gh(`${repoUrl}/git/refs/heads/${encodePath(br)}`, { method: "PATCH", json: { sha: next.sha } });
    }
    async function blobsUnder(path, isDir) {
      const br = await branch();
      if (!isDir) {
        const x = await contents(path);
        return [{ path: x.path, mode: "100644", type: "blob", sha: x.sha }];
      }
      const t = await gh(`${repoUrl}/git/trees/${encodePath(br)}`, { query: { recursive: 1 } });
      if (t.truncated) throw new DriverError("NOT_SUPPORTED", "repository tree too large for folder operations");
      const prefix = repoPath(path) + "/";
      return t.tree.filter((e) => e.type !== "tree" && e.path.startsWith(prefix));
    }
    async function relocate(obj, dstPath, keepSource, verb) {
      const src = repoPath(p(obj));
      const dst = repoPath(dstPath);
      const blobs = await blobsUnder(p(obj), obj.isDir);
      if (!blobs.length) throw notFound(p(obj));
      const changes = blobs.flatMap((b) => {
        const moved = { path: dst + b.path.slice(src.length), mode: b.mode, type: b.type, sha: b.sha };
        return keepSource ? [moved] : [moved, { path: b.path, mode: b.mode, type: b.type, sha: null }];
      });
      await commitTree(changes, `${verb} ${src} -> ${dst}`);
    }
    async function putFile(path, data, message) {
      const target = repoPath(path);
      let sha;
      try {
        const existing = await contents(path);
        if (!Array.isArray(existing)) sha = existing.sha;
      } catch (err) {
        if (!(err instanceof DriverError && err.code === "NOT_FOUND")) throw err;
      }
      await gh(`${repoUrl}/contents/${encodePath(target)}`, {
        method: "PUT",
        json: { message, content: toBase64(data), branch: await branch(), ...sha ? { sha } : {}, ...committer ? { committer } : {} }
      });
    }
    const driver = {
      async list(dir) {
        const r = await contents(p(dir));
        if (!Array.isArray(r)) throw new DriverError("NOT_FOUND", `${p(dir)} is not a directory`);
        return r.map(toObj);
      },
      async get(path) {
        if (path === "/" && !root) return { name: "", size: 0, isDir: true };
        try {
          const r = await contents(path);
          const name = path.slice(path.lastIndexOf("/") + 1);
          return Array.isArray(r) ? { name, size: 0, isDir: true } : toObj(r);
        } catch (err) {
          if (err instanceof DriverError && err.code === "NOT_FOUND") return null;
          throw err;
        }
      },
      async link(file) {
        if (c.token) {
          const u = `${repoUrl}/contents/${encodePath(repoPath(p(file)))}?ref=${encodeURIComponent(await branch())}`;
          return { url: u, headers: { ...headers, accept: "application/vnd.github.raw" } };
        }
        let dl = file.extra?.downloadUrl;
        if (!dl) {
          const r = await contents(p(file));
          if (Array.isArray(r) || !r.download_url) throw notFound(p(file));
          dl = r.download_url;
        }
        return { url: dl };
      },
      async mkdir(parent, name) {
        const dir = joinRel(p(parent), name);
        await putFile(joinRel(dir, ".gitkeep"), new Uint8Array(0), `Create ${repoPath(dir)}`);
      },
      async rename(obj, newName) {
        const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
        await relocate(obj, joinRel(parent, newName), false, "Rename");
      },
      async move(obj, dst) {
        await relocate(obj, joinRel(p(dst), obj.name), false, "Move");
      },
      async copy(obj, dst) {
        await relocate(obj, joinRel(p(dst), obj.name), true, "Copy");
      },
      async remove(obj) {
        const blobs = await blobsUnder(p(obj), obj.isDir);
        if (!blobs.length) throw notFound(p(obj));
        await commitTree(
          blobs.map((b) => ({ path: b.path, mode: b.mode, type: b.type, sha: null })),
          `Delete ${repoPath(p(obj))}`
        );
      },
      async put(dir, file) {
        if (file.size > 100 * 1024 * 1024) throw new DriverError("NOT_SUPPORTED", "GitHub does not accept files over 100 MB");
        const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
        const path = joinRel(p(dir), file.name);
        await putFile(path, data, `Upload ${repoPath(path)}`);
      }
    };
    return driver;
  }
});
function joinRel(dir, name) {
  return (dir === "/" ? "" : dir) + "/" + name;
}
function toBase64(bytes) {
  let bin = "";
  const CHUNK = 32768;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

// entry.js
src_default.manifest.texts = { "zh": { "GitHub Repository": "GitHub 仓库", "Browse and edit the files of a GitHub repository. Every change becomes a commit.": "浏览和编辑 GitHub 仓库中的文件，每次修改都会生成一个提交。", "Owner": "所有者", "Repository": "仓库", "Personal access token": "个人访问令牌", "Needed for private repos and for writing (`contents: write`). Without it the API limit is 60 req/h.": "访问私有仓库和写入时需要（`contents: write`）。不填则 API 限制为每小时 60 次请求。", "Branch": "分支", "Leave empty for the default branch.": "留空则使用默认分支。", "Root path": "根路径", "Folder inside the repo to mount.": "仓库中要挂载的文件夹。", "Committer name": "提交者名称", "Committer email": "提交者邮箱" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
