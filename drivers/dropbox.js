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
async function* chunkStream(stream, size) {
  const reader = stream.getReader();
  let buf = new Uint8Array(size);
  let n = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    let off = 0;
    while (off < value.length) {
      const take = Math.min(size - n, value.length - off);
      buf.set(value.subarray(off, off + take), n);
      n += take;
      off += take;
      if (n === size) {
        yield buf;
        buf = new Uint8Array(size);
        n = 0;
      }
    }
  }
  if (n > 0) yield buf.subarray(0, n);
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

// plugins/dropbox/src/index.ts
var RPC = "https://api.dropboxapi.com/2";
var CONTENT = "https://content.dropboxapi.com/2";
var SIMPLE_UPLOAD_MAX = 150 * 1024 * 1024;
var CHUNK = 16 * 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "dropbox",
    displayName: "Dropbox",
    version: "1.0.0",
    sdk: 1,
    description: "Dropbox via API v2 (refresh-token auth with your own app key/secret).",
    openlist: ["Dropbox"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "clientId", label: "App key", type: "string", required: true },
      { key: "clientSecret", label: "App secret", type: "password", required: true },
      { key: "refreshToken", label: "Refresh token", type: "password", required: true, help: "Obtained with `token_access_type=offline`." },
      { key: "rootPath", label: "Root path", type: "string", default: "/" }
    ]
  },
  create(ctx) {
    const rootPath = normalizePath(ctx.config.rootPath || "/");
    const tokens = oauthTokenManager(ctx, { tokenUrl: "https://api.dropboxapi.com/oauth2/token" });
    const dbx = (p) => {
      const full = normalizePath(rootPath + "/" + p);
      return full === "/" ? "" : full;
    };
    const pathOf = (o) => dbx(o.path ?? "/");
    const child = (dir, name) => dbx(`${dir.path ?? "/"}/${name}`);
    async function raise(res) {
      const text = await res.text();
      let summary = text;
      try {
        summary = JSON.parse(text).error_summary ?? text;
      } catch {
      }
      if (res.status === 401) throw new DriverError("UNAUTHORIZED", summary);
      if (res.status === 429) throw new DriverError("RATE_LIMITED", summary);
      if (res.status === 409) {
        if (summary.includes("not_found")) throw new DriverError("NOT_FOUND", summary);
        if (summary.includes("conflict")) throw new DriverError("ALREADY_EXISTS", summary);
      }
      throw new DriverError("UPSTREAM", `HTTP ${res.status}: ${summary.slice(0, 300)}`);
    }
    async function call(url, init) {
      for (let attempt = 0; ; attempt++) {
        const res = await ctx.fetch(url, init(await tokens.token(attempt > 0)));
        if (res.ok) return res;
        if (res.status === 401 && attempt === 0) continue;
        return raise(res);
      }
    }
    async function rpc(endpoint, body) {
      const res = await call(`${RPC}${endpoint}`, (t) => ({
        method: "POST",
        headers: { authorization: `Bearer ${t}`, "content-type": "application/json" },
        body: JSON.stringify(body)
      }));
      return await res.json();
    }
    async function content(endpoint, arg, body, length) {
      const res = await call(`${CONTENT}${endpoint}`, (t) => ({
        method: "POST",
        headers: {
          authorization: `Bearer ${t}`,
          "content-type": "application/octet-stream",
          "content-length": String(length),
          "dropbox-api-arg": headerJson(arg)
        },
        body
      }));
      const text = await res.text();
      return text ? JSON.parse(text) : void 0;
    }
    const toObj = (e) => ({
      id: e.id,
      name: e.name,
      size: e.size ?? 0,
      isDir: e[".tag"] === "folder",
      modified: e.server_modified ? Date.parse(e.server_modified) : void 0,
      mime: e[".tag"] === "folder" ? void 0 : mimeFromName(e.name),
      hash: e.content_hash ? { dropbox: e.content_hash } : void 0
    });
    async function session(stream, total, path) {
      let sessionId;
      let offset = 0;
      for await (const chunk of chunkStream(stream, CHUNK)) {
        if (!sessionId) {
          sessionId = (await content("/files/upload_session/start", { close: false }, chunk, chunk.byteLength)).session_id;
        } else {
          await content("/files/upload_session/append_v2", { cursor: { session_id: sessionId, offset }, close: false }, chunk, chunk.byteLength);
        }
        offset += chunk.byteLength;
      }
      if (!sessionId) throw new DriverError("INTERNAL", "empty upload");
      return content(
        "/files/upload_session/finish",
        { cursor: { session_id: sessionId, offset: total }, commit: { path, mode: "overwrite", autorename: false, mute: true } },
        null,
        0
      );
    }
    const driver = {
      async init() {
        await tokens.token();
      },
      async list(dir) {
        const out = [];
        let r = await rpc("/files/list_folder", { path: pathOf(dir), limit: 2e3 });
        for (; ; ) {
          for (const e of r.entries) if (e[".tag"] !== "deleted") out.push(toObj(e));
          if (!r.has_more) break;
          r = await rpc("/files/list_folder/continue", { cursor: r.cursor });
        }
        return out;
      },
      async get(path) {
        const p = dbx(path);
        if (p === "") return { name: "", size: 0, isDir: true };
        try {
          return toObj(await rpc("/files/get_metadata", { path: p }));
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        const r = await rpc("/files/get_temporary_link", { path: pathOf(file) });
        return { url: r.link, expiresAt: Date.now() + 3.5 * 3600 * 1e3 };
      },
      async mkdir(parent, name) {
        const r = await rpc("/files/create_folder_v2", { path: child(parent, name), autorename: false });
        return toObj({ ...r.metadata, ".tag": "folder" });
      },
      async rename(obj, newName) {
        const parent = (obj.path ?? "/").replace(/\/[^/]*$/, "") || "/";
        const r = await rpc("/files/move_v2", { from_path: pathOf(obj), to_path: dbx(`${parent}/${newName}`) });
        return toObj(r.metadata);
      },
      async move(obj, dst) {
        const r = await rpc("/files/move_v2", { from_path: pathOf(obj), to_path: child(dst, obj.name) });
        return toObj(r.metadata);
      },
      async copy(obj, dst) {
        const r = await rpc("/files/copy_v2", { from_path: pathOf(obj), to_path: child(dst, obj.name) });
        return toObj(r.metadata);
      },
      async remove(obj) {
        await rpc("/files/delete_v2", { path: pathOf(obj) });
      },
      async put(dir, file) {
        const path = child(dir, file.name);
        const { body: sized, size: total } = await fileBody(file);
        if (total <= SIMPLE_UPLOAD_MAX) {
          return toObj(await content("/files/upload", { path, mode: "overwrite", autorename: false, mute: true }, sized, total));
        }
        return toObj(await session(new Response(sized).body, total, path));
      },
      // Parts must be uploaded sequentially. uploadId = "<size>|<session id>"
      multipart: {
        async init(_dir, _name, size) {
          const r = await content("/files/upload_session/start", { close: false }, new Uint8Array(0), 0);
          return { uploadId: `${size}|${r.session_id}`, partSize: CHUNK };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const sessionId = uploadId.slice(uploadId.indexOf("|") + 1);
          const fl = await sizedBody(body, size);
          await content(
            "/files/upload_session/append_v2",
            { cursor: { session_id: sessionId, offset: (partNumber - 1) * CHUNK }, close: false },
            fl.body,
            size
          );
          return { etag: String(partNumber) };
        },
        async complete(dir, name, uploadId) {
          const i = uploadId.indexOf("|");
          const r = await content(
            "/files/upload_session/finish",
            {
              cursor: { session_id: uploadId.slice(i + 1), offset: Number(uploadId.slice(0, i)) },
              commit: { path: child(dir, name), mode: "overwrite", autorename: false, mute: true }
            },
            null,
            0
          );
          return toObj(r);
        }
      }
    };
    return driver;
  }
});
function headerJson(v) {
  return JSON.stringify(v).replace(/[\u007f-￿]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
}

// entry.js
src_default.manifest.texts = { "zh": { "Dropbox via API v2 (refresh-token auth with your own app key/secret).": "通过 API v2 访问 Dropbox（使用你自己的 App Key/Secret 和刷新令牌认证）。", "Refresh token": "刷新令牌 (Refresh token)", "Obtained with `token_access_type=offline`.": "通过 `token_access_type=offline` 获取。", "Root path": "根路径" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
