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
function oauthTokenManager(ctx, opts) {
  const key = opts.refreshTokenKey ?? "refreshToken";
  let inflight = null;
  async function refresh() {
    const rt = ctx.config[key];
    if (!rt) throw errorFromStatus(401, "missing refresh token");
    if (opts.refresh) {
      const r = await opts.refresh(rt);
      await ctx.state.set("access_token", r.accessToken, Math.max(60, (r.expiresIn ?? 3600) - 120));
      if (r.refreshToken && r.refreshToken !== rt) await ctx.saveConfig({ [key]: r.refreshToken });
      return r.accessToken;
    }
    const body = opts.body?.(rt) ?? {
      grant_type: "refresh_token",
      refresh_token: rt,
      client_id: ctx.config.clientId,
      client_secret: ctx.config.clientSecret
    };
    const res = await ctx.fetch(opts.tokenUrl, {
      method: "POST",
      headers: { "content-type": opts.json ? "application/json" : "application/x-www-form-urlencoded" },
      body: opts.json ? JSON.stringify(body) : new URLSearchParams(body).toString()
    });
    const text = await res.text();
    if (!res.ok) throw errorFromStatus(res.status === 400 ? 401 : res.status, `token refresh failed: ${text.slice(0, 300)}`);
    const data = JSON.parse(text);
    const access = data.access_token;
    const ttl = Math.max(60, Number(data.expires_in ?? 3600) - 120);
    await ctx.state.set("access_token", access, ttl);
    if (data.refresh_token && data.refresh_token !== rt) await ctx.saveConfig({ [key]: data.refresh_token });
    return access;
  }
  return {
    async token(force = false) {
      if (!force) {
        const cached = await ctx.state.get("access_token");
        if (cached) return cached;
      }
      inflight ??= refresh().finally(() => inflight = null);
      return inflight;
    }
  };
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

// plugins/yandex-disk/src/index.ts
var API = "https://cloud-api.yandex.net/v1/disk/resources";
var PAGE = 100;
var src_default = defineDriver({
  manifest: {
    name: "yandex-disk",
    displayName: "Yandex Disk",
    version: "1.0.0",
    sdk: 1,
    description: "Yandex Disk via the official REST API.",
    openlist: ["YandexDisk"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "path", "created", "modified", "size"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      { key: "useOnlineApi", label: "Use online API", type: "boolean", default: true, help: "Refresh through the OpenList renew API (tokens from the OpenList token page). Disable to use your own app credentials." },
      { key: "apiUrlAddress", label: "Online API address", type: "url", default: "https://api.oplist.org/yandexui/renewapi" },
      { key: "clientId", label: "Client ID", type: "string" },
      { key: "clientSecret", label: "Client secret", type: "password" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const root = normalizePath(c.rootPath || "/");
    const full = (path) => normalizePath(root + "/" + path);
    const p = (o) => o.path ?? "/";
    const tokens = oauthTokenManager(ctx, {
      async refresh(rt) {
        if (c.useOnlineApi && c.apiUrlAddress) {
          const u = new URL(c.apiUrlAddress);
          u.searchParams.set("refresh_ui", rt);
          u.searchParams.set("server_use", "true");
          u.searchParams.set("driver_txt", "yandexui_go");
          const res2 = await ctx.fetch(u.toString());
          const text = await res2.text();
          let j2 = {};
          try {
            j2 = JSON.parse(text);
          } catch {
            throw errorFromStatus(res2.ok ? 502 : res2.status, "failed to refresh token: invalid response");
          }
          if (!j2.refresh_token || !j2.access_token) {
            throw new DriverError(
              "UNAUTHORIZED",
              j2.text ? `failed to refresh token: ${j2.text}` : "empty token returned from official API, a wrong refresh token may have been used"
            );
          }
          return { accessToken: j2.access_token, refreshToken: j2.refresh_token };
        }
        if (!c.clientId || !c.clientSecret) throw new DriverError("INVALID_CONFIG", "empty ClientID or ClientSecret");
        const res = await ctx.fetch("https://oauth.yandex.com/token", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: rt, client_id: c.clientId, client_secret: c.clientSecret })
        });
        const j = await res.json().catch(() => ({}));
        if (j.error || !j.access_token) throw new DriverError("UNAUTHORIZED", `${j.error ?? `HTTP ${res.status}`} : ${j.error_description ?? ""}`);
        return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresIn: j.expires_in };
      }
    });
    async function request(pathname, method, query) {
      const u = new URL(API + pathname);
      for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
      for (let attempt = 0; ; attempt++) {
        const res = await ctx.fetch(u.toString(), {
          method,
          headers: { Authorization: `OAuth ${await tokens.token(attempt > 0)}`, Accept: "application/json" }
        });
        const text = await res.text();
        let body;
        try {
          body = text ? JSON.parse(text) : void 0;
        } catch {
          body = void 0;
        }
        if (res.ok && !body?.error) return body;
        if ((body?.error === "UnauthorizedError" || res.status === 401) && attempt === 0) continue;
        const msg = body?.description || body?.message || text.slice(0, 300) || res.statusText;
        if (body?.error === "UnauthorizedError") throw new DriverError("UNAUTHORIZED", msg);
        if (body?.error === "DiskPathPointsToExistentDirectoryError" || body?.error === "DiskResourceAlreadyExistsError") {
          throw new DriverError("ALREADY_EXISTS", msg);
        }
        if (body?.error === "DiskNotFoundError") throw new DriverError("NOT_FOUND", msg);
        throw errorFromStatus(res.ok ? 502 : res.status, msg);
      }
    }
    const toObj = (f) => ({
      name: f.name,
      size: f.type === "dir" ? 0 : f.size ?? 0,
      isDir: f.type === "dir",
      modified: f.modified ? Date.parse(f.modified) : void 0,
      created: f.created ? Date.parse(f.created) : void 0,
      mime: f.type === "dir" ? void 0 : f.mime_type ?? mimeFromName(f.name),
      hash: f.md5 ? { md5: f.md5, ...f.sha256 ? { sha256: f.sha256 } : {} } : void 0
    });
    const moveOrCopy = (op, from, to) => request(op, "POST", { from: full(from), path: full(to), overwrite: "true" });
    const driver = {
      async init() {
        await tokens.token();
      },
      async list(dir) {
        const out = [];
        for (let offset = 0; ; offset += PAGE) {
          const query = { path: full(p(dir)), limit: String(PAGE), offset: String(offset) };
          if (c.orderBy) query.sort = (c.orderDirection === "desc" ? "-" : "") + c.orderBy;
          const r = await request("", "GET", query);
          const items = r._embedded?.items ?? [];
          out.push(...items.map(toObj));
          if (!items.length || (r._embedded?.total ?? 0) <= offset + PAGE) break;
        }
        return out;
      },
      async get(path) {
        try {
          const f = await request("", "GET", { path: full(path), limit: "0", fields: "name,size,modified,created,type,mime_type,md5,sha256" });
          const o = toObj(f);
          if (normalizePath(path) === "/") o.name = "";
          return o;
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        const r = await request("/download", "GET", { path: full(p(file)) });
        if (!r?.href) throw new DriverError("UPSTREAM", "no download href returned");
        return { url: r.href };
      },
      async mkdir(parent, name) {
        await request("", "PUT", { path: full(`${p(parent)}/${name}`) });
      },
      async rename(obj, newName) {
        const parent = p(obj).slice(0, p(obj).lastIndexOf("/"));
        await moveOrCopy("/move", p(obj), `${parent}/${newName}`);
      },
      async move(obj, dst) {
        await moveOrCopy("/move", p(obj), `${p(dst)}/${obj.name}`);
      },
      async copy(obj, dst) {
        await moveOrCopy("/copy", p(obj), `${p(dst)}/${obj.name}`);
      },
      async remove(obj) {
        await request("", "DELETE", { path: full(p(obj)) });
      },
      async put(dir, file) {
        const r = await request("/upload", "GET", { path: full(`${p(dir)}/${file.name}`), overwrite: "true" });
        const { body } = await fileBody(file);
        const res = await ctx.fetch(r.href, {
          method: r.method || "PUT",
          headers: { "content-type": "application/octet-stream" },
          body
        });
        if (!res.ok) throw errorFromStatus(res.status, `upload failed: ${(await res.text()).slice(0, 300)}`);
        await res.body?.cancel();
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Yandex Disk via the official REST API.": "通过官方 REST API 访问 Yandex Disk。", "Refresh token": "刷新令牌 (Refresh token)", "Order by": "排序依据", "name": "名称", "path": "路径", "created": "创建时间", "modified": "修改时间", "size": "大小", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Root path": "根路径", "Use online API": "使用在线 API", "Refresh through the OpenList renew API (tokens from the OpenList token page). Disable to use your own app credentials.": "通过 OpenList 续期 API 刷新（使用从 OpenList 令牌页面获取的令牌）。关闭后使用你自己的应用凭据。", "Online API address": "在线 API 地址", "Client ID": "客户端 ID", "Client secret": "客户端密钥" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
