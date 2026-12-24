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
  const ext2 = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return MIME[ext2] ?? "application/octet-stream";
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/emby/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var AUTH_HEADER = 'MediaBrowser Client="OpenList", Device="OpenList", DeviceId="openlist-emby", Version="1.0.0"';
var EPISODE_RE = /\bS\d{1,2}E\d{1,2}\b/i;
var EPISODE_RE_G = /\bS\d{1,2}E\d{1,2}\b/gi;
var src_default = defineDriver({
  manifest: {
    name: "emby",
    displayName: "Emby",
    version: "1.0.0",
    sdk: 1,
    description: "Browse and stream an Emby media server library (read-only).",
    openlist: ["Emby"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "url", label: "URL", type: "url", required: true, placeholder: "https://emby.example.com" },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "1" },
      {
        key: "apiKey",
        label: "API key",
        type: "password",
        help: "API key or access token. Requires User ID. Leave empty to log in with username/password (the token is then saved here)."
      },
      { key: "userId", label: "User ID", type: "string" },
      { key: "username", label: "Username", type: "string" },
      { key: "password", label: "Password", type: "password" },
      {
        key: "linkMethod",
        label: "Link method",
        type: "select",
        default: "stream",
        options: [
          { label: "stream", value: "stream" },
          { label: "download", value: "download" }
        ]
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const base = (c.url ?? "").trim().replace(/\/+$/, "");
    if (!base) throw new DriverError("INVALID_CONFIG", "url is required");
    const rootId = (c.rootFolderId ?? "").trim() || "1";
    const auth = () => ({ token: (c.apiKey ?? "").trim(), userId: (c.userId ?? "").trim() });
    async function login() {
      const res = await ctx.fetch(`${base}/Users/AuthenticateByName`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-emby-authorization": AUTH_HEADER },
        body: JSON.stringify({ Username: c.username, Pw: c.password ?? "" })
      });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status === 400 ? 401 : res.status, `emby auth failed: ${text.trim().slice(0, 200)}`);
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", "emby auth: invalid response");
      }
      const token = (data.AccessToken ?? "").trim();
      const userId = (data.User?.Id ?? "").trim();
      if (!token || !userId) throw new DriverError("UPSTREAM", "emby auth response missing access token or user id");
      await ctx.saveConfig({ apiKey: token, userId });
    }
    const canLogin = () => !!(c.username ?? "").trim();
    async function get(path, query) {
      for (let attempt = 0; ; attempt++) {
        const qs = new URLSearchParams({ ...query, api_key: auth().token });
        const res = await ctx.fetch(`${base}${path}?${qs}`, { headers: { accept: "application/json" } });
        const text = await res.text();
        if (res.status === 401 && attempt === 0 && canLogin()) {
          await login();
          continue;
        }
        if (!res.ok) throw errorFromStatus(res.status, `emby request failed: ${text.trim().slice(0, 200)}`);
        try {
          return JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", "emby: invalid JSON response");
        }
      }
    }
    const userPath = () => `/Users/${encodeURIComponent(auth().userId)}`;
    const driver = {
      async init() {
        const { token, userId } = auth();
        if (token) {
          if (!userId) throw new DriverError("INVALID_CONFIG", "user id is required when api key is set");
          return;
        }
        if (!canLogin()) throw new DriverError("INVALID_CONFIG", "please provide api key + user id or username (+ password)");
        await login();
      },
      async root() {
        return { id: rootId, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const parentId = (dir.id ?? "").trim() || rootId;
        const data = await get(`${userPath()}/Items`, {
          ParentId: parentId,
          Recursive: "false",
          Fields: "Path,Size,DateCreated,SeriesName,IndexNumber,ParentIndexNumber"
        });
        return (data.Items ?? []).map(toObj);
      },
      async link(file) {
        if (file.isDir) throw new DriverError("NOT_FOUND", "not a file");
        const fileId = (file.id ?? "").trim();
        if (!fileId) throw new DriverError("NOT_FOUND", "invalid file id");
        const useDownload = c.linkMethod === "download";
        let sourceId = "";
        let container = "";
        if (!useDownload) {
          const detail = await get(`${userPath()}/Items/${encodeURIComponent(fileId)}`, {
            Fields: "MediaSources"
          }).catch(() => null);
          const sources = (detail?.MediaSources ?? []).filter((s) => (s.Id ?? "").trim());
          const pick = sources.find((s) => s.SupportsDirectStream) ?? sources[0];
          if (pick) {
            sourceId = pick.Id.trim();
            container = (pick.Container ?? "").trim();
          }
        }
        const id = encodeURIComponent(fileId);
        const path = useDownload ? `/Items/${id}/Download` : `/Videos/${id}/${container ? "stream." + encodeURIComponent(container) : "stream"}`;
        const qs = new URLSearchParams({ api_key: auth().token });
        if (sourceId) qs.set("MediaSourceId", sourceId);
        if (!useDownload) qs.set("Static", "true");
        return { url: `${base}${path}?${qs}`, headers: { "user-agent": UA } };
      }
    };
    return driver;
  }
});
function ext(p) {
  for (let i = p.length - 1; i >= 0 && p[i] !== "/"; i--) if (p[i] === ".") return p.slice(i);
  return "";
}
function trimSet(s, set) {
  let a = 0;
  let b = s.length;
  while (a < b && set.includes(s[a])) a++;
  while (b > a && set.includes(s[b - 1])) b--;
  return s.slice(a, b);
}
var pad2 = (n) => String(n).padStart(2, "0");
function displayName(it, name, id) {
  if (!name || !id) return name;
  if (it.IsFolder) return `${name} (ID${id})`;
  let e = ext((it.Path ?? "").trim());
  if (!e) e = ext(name);
  const baseName = (e && name.endsWith(e) ? name.slice(0, -e.length) : name).trim();
  let episode = "";
  const m = EPISODE_RE.exec(baseName);
  if (m) episode = m[0].toUpperCase();
  else if ((it.ParentIndexNumber ?? 0) > 0 && (it.IndexNumber ?? 0) > 0) episode = `S${pad2(it.ParentIndexNumber)}E${pad2(it.IndexNumber)}`;
  let title = baseName.trim();
  if (episode) {
    title = title.replace(EPISODE_RE_G, "").trim();
    title = trimSet(title, "-_:[]() ").trim();
  }
  let series = (it.SeriesName ?? "").trim();
  if (!series && episode) {
    const idx = title.indexOf(" - ");
    if (idx > 0) {
      series = title.slice(0, idx).trim();
      title = title.slice(idx + 3).trim();
    }
  }
  let core = title;
  if (series) core = !title || series.toLowerCase() === title.toLowerCase() ? series : `${series} ${title}`;
  if (!core) core = baseName;
  if (episode) core = `${core} - [${episode}]`;
  return e ? `${core} (ID${id})${e}` : `${core} (ID${id})`;
}
function toObj(it) {
  const name = (it.Name ?? "").trim();
  const id = (it.Id ?? "").trim();
  const dn = displayName(it, name, id).replace(/\//g, "_");
  const isDir = !!it.IsFolder;
  const t = it.DateCreated ? Date.parse(it.DateCreated) : NaN;
  return {
    id,
    name: dn,
    size: isDir ? 0 : Number(it.Size) || 0,
    isDir,
    modified: Number.isNaN(t) ? Date.now() : t,
    mime: isDir ? void 0 : mimeFromName(dn)
  };
}

// entry.js
src_default.manifest.texts = { "zh": { "Browse and stream an Emby media server library (read-only).": "浏览和播放 Emby 媒体服务器的媒体库（只读）。", "URL": "网址", "Root folder id": "根文件夹 ID", "API key": "API 密钥", "API key or access token. Requires User ID. Leave empty to log in with username/password (the token is then saved here).": "API 密钥或访问令牌，需同时填写用户 ID。留空则使用用户名和密码登录（登录后令牌会保存到这里）。", "User ID": "用户 ID", "Username": "用户名", "Password": "密码", "Link method": "链接方式", "stream": "流式播放", "download": "下载" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
