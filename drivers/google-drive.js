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

// plugins/google-drive/src/index.ts
var API = "https://www.googleapis.com/drive/v3";
var UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
var FOLDER = "application/vnd.google-apps.folder";
var SHORTCUT = "application/vnd.google-apps.shortcut";
var CHUNK = 256 * 1024 * 32;
var FIELDS = "id,name,mimeType,size,modifiedTime,createdTime,thumbnailLink,md5Checksum,sha1Checksum,sha256Checksum,shortcutDetails";
var src_default = defineDriver({
  manifest: {
    name: "google-drive",
    displayName: "Google Drive",
    version: "1.0.0",
    sdk: 1,
    description: "Google Drive (My Drive and shared drives) via the Drive v3 API.",
    openlist: ["GoogleDrive"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "clientId", label: "Client ID", type: "string", required: true },
      { key: "clientSecret", label: "Client secret", type: "password", required: true },
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "root", help: "`root` for My Drive, or a folder / shared-drive id." },
      { key: "useTrash", label: "Move to trash instead of deleting", type: "boolean", default: true }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const tokens = oauthTokenManager(ctx, { tokenUrl: "https://oauth2.googleapis.com/token" });
    async function authHeaders(force = false) {
      return { authorization: `Bearer ${await tokens.token(force)}` };
    }
    async function api(url, init = {}) {
      const full = url.startsWith("http") ? url : API + url;
      for (let attempt = 0; ; attempt++) {
        const headers = new Headers(init.headers);
        headers.set("authorization", (await authHeaders(attempt > 0)).authorization);
        try {
          return await fetchJson(ctx.fetch, full, {
            ...init,
            headers,
            query: { supportsAllDrives: true, ...init.query }
          });
        } catch (e) {
          if (attempt === 0 && e instanceof DriverError && e.code === "UNAUTHORIZED") continue;
          throw e;
        }
      }
    }
    const toObj = (f) => {
      const target = f.mimeType === SHORTCUT && f.shortcutDetails ? f.shortcutDetails : void 0;
      const mime = target?.targetMimeType ?? f.mimeType;
      const isDir = mime === FOLDER;
      const hash = {};
      if (f.md5Checksum) hash.md5 = f.md5Checksum;
      if (f.sha1Checksum) hash.sha1 = f.sha1Checksum;
      if (f.sha256Checksum) hash.sha256 = f.sha256Checksum;
      return {
        id: target?.targetId ?? f.id,
        name: f.name,
        size: Number(f.size ?? 0),
        isDir,
        modified: f.modifiedTime ? Date.parse(f.modifiedTime) : void 0,
        created: f.createdTime ? Date.parse(f.createdTime) : void 0,
        mime: isDir ? void 0 : mime || mimeFromName(f.name),
        thumb: f.thumbnailLink,
        hash: Object.keys(hash).length ? hash : void 0
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function startResumable(dir, name, size, mime) {
      const headers = {
        ...await authHeaders(),
        "content-type": "application/json; charset=UTF-8",
        "x-upload-content-type": mime || mimeFromName(name)
      };
      if (size >= 0) headers["x-upload-content-length"] = String(size);
      const res = await ctx.fetch(`${UPLOAD}?uploadType=resumable&supportsAllDrives=true`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name, parents: [id(dir)] })
      });
      const loc = res.headers.get("location");
      if (!res.ok || !loc) throw new DriverError("UPSTREAM", `resumable upload init failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      return loc;
    }
    async function putChunk(session, data, offset, length, total) {
      let body = data;
      if (data instanceof ReadableStream) {
        const fl = await sizedBody(data, length);
        body = fl.body;
      }
      const range = length > 0 ? `bytes ${offset}-${offset + length - 1}/${total}` : `bytes */${total}`;
      const res = await ctx.fetch(session, { method: "PUT", headers: { "content-range": range, "content-length": String(length) }, body });
      if (res.status === 308) return void 0;
      if (!res.ok) throw new DriverError("UPSTREAM", `upload chunk failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      return await res.json();
    }
    const driver = {
      async init() {
        await tokens.token();
      },
      async root() {
        return { id: c.rootFolderId || "root", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let pageToken;
        do {
          const r = await api("/files", {
            query: {
              q: `'${id(dir).replace(/'/g, "\\'")}' in parents and trashed = false`,
              fields: `nextPageToken,files(${FIELDS})`,
              pageSize: 1e3,
              includeItemsFromAllDrives: true,
              pageToken
            }
          });
          for (const f of r.files) {
            const mime = f.mimeType === SHORTCUT ? f.shortcutDetails?.targetMimeType : f.mimeType;
            if (mime?.startsWith("application/vnd.google-apps.") && mime !== FOLDER) continue;
            out.push(toObj(f));
          }
          pageToken = r.nextPageToken;
        } while (pageToken);
        return out;
      },
      async link(file) {
        return {
          url: `${API}/files/${encodeURIComponent(id(file))}?alt=media&supportsAllDrives=true&acknowledgeAbuse=true`,
          headers: await authHeaders(),
          expiresAt: Date.now() + 30 * 60 * 1e3
        };
      },
      async mkdir(parent, name) {
        return toObj(
          await api("/files", { method: "POST", query: { fields: FIELDS }, json: { name, mimeType: FOLDER, parents: [id(parent)] } })
        );
      },
      async rename(obj, newName) {
        return toObj(await api(`/files/${id(obj)}`, { method: "PATCH", query: { fields: FIELDS }, json: { name: newName } }));
      },
      async move(obj, dst) {
        const cur = await api(`/files/${id(obj)}`, { query: { fields: "parents" } });
        return toObj(
          await api(`/files/${id(obj)}`, {
            method: "PATCH",
            query: { addParents: id(dst), removeParents: (cur.parents ?? []).join(",") || void 0, fields: FIELDS },
            json: {}
          })
        );
      },
      async copy(obj, dst) {
        if (obj.isDir) throw new DriverError("NOT_SUPPORTED", "Google Drive cannot copy folders");
        return toObj(await api(`/files/${id(obj)}/copy`, { method: "POST", query: { fields: FIELDS }, json: { parents: [id(dst)] } }));
      },
      async remove(obj) {
        if (c.useTrash !== false) {
          await api(`/files/${id(obj)}`, { method: "PATCH", json: { trashed: true } });
          return;
        }
        const res = await ctx.fetch(`${API}/files/${encodeURIComponent(id(obj))}?supportsAllDrives=true`, {
          method: "DELETE",
          headers: await authHeaders()
        });
        if (!res.ok && res.status !== 404) throw new DriverError("UPSTREAM", `delete failed: HTTP ${res.status}`);
      },
      async put(dir, file) {
        const { body: sized, size: total } = await fileBody(file);
        const stream = new Response(sized).body;
        const session = await startResumable(dir, file.name, total, file.mime);
        if (total === 0) {
          const f = await putChunk(session, new Uint8Array(0), 0, 0, 0);
          return f ? toObj(f) : void 0;
        }
        let offset = 0;
        let result;
        for await (const chunk of chunkStream(stream, CHUNK)) {
          result = await putChunk(session, chunk, offset, chunk.byteLength, total);
          offset += chunk.byteLength;
        }
        return result ? toObj(result) : void 0;
      },
      // Parts must be uploaded in order. uploadId = "<size>|<session url>"
      multipart: {
        async init(dir, name, size, mime) {
          const session = await startResumable(dir, name, size, mime);
          return { uploadId: `${size}|${session}`, partSize: CHUNK };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const i = uploadId.indexOf("|");
          await putChunk(uploadId.slice(i + 1), body, (partNumber - 1) * CHUNK, size, Number(uploadId.slice(0, i)));
          return { etag: String(partNumber) };
        },
        async complete() {
        },
        async abort(_dir, _name, uploadId) {
          await ctx.fetch(uploadId.slice(uploadId.indexOf("|") + 1), { method: "DELETE" }).catch(() => {
          });
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Google Drive (My Drive and shared drives) via the Drive v3 API.": "通过 Drive v3 API 访问 Google Drive（我的云端硬盘和共享云端硬盘）。", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Refresh token": "刷新令牌 (Refresh token)", "Root folder id": "根文件夹 ID", "`root` for My Drive, or a folder / shared-drive id.": "`root` 表示我的云端硬盘，也可填写文件夹或共享云端硬盘的 ID。", "Move to trash instead of deleting": "删除时移到回收站" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
