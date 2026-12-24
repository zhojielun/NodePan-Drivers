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

// plugins/aliyundrive-open/src/index.ts
var API = "https://openapi.alipan.com";
var PART_SIZE = 16 * 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "aliyundrive-open",
    displayName: "阿里云盘 Open",
    version: "1.0.0",
    sdk: 1,
    description: "Aliyun Drive (阿里云盘) through the official open platform API.",
    openlist: ["AliyundriveOpen"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      { key: "useOnlineApi", label: "Use online token API", type: "boolean", default: true, help: "Refresh tokens through the OpenList renew API (for tokens obtained from the OpenList token page). Disable to use your own client id/secret." },
      { key: "oauthTokenUrl", label: "Online API address", type: "url", default: "https://api.oplist.org/alicloud/renewapi" },
      {
        key: "alipanType",
        label: "Token type",
        type: "select",
        default: "default",
        options: [
          { label: "Default (QR)", value: "default" },
          { label: "Alipan TV", value: "alipanTV" }
        ]
      },
      { key: "clientId", label: "Client ID", type: "string", help: "Leave empty when using the online API." },
      { key: "clientSecret", label: "Client secret", type: "password", help: "Leave empty when using the online API." },
      {
        key: "driveType",
        label: "Drive",
        type: "select",
        default: "resource",
        options: [
          { label: "Resource (资源库)", value: "resource" },
          { label: "Backup (备份盘)", value: "backup" },
          { label: "Default", value: "default" }
        ]
      },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "root" },
      {
        key: "removeWay",
        label: "Remove",
        type: "select",
        default: "trash",
        options: [
          { label: "Move to recycle bin", value: "trash" },
          { label: "Delete permanently", value: "delete" }
        ]
      },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "size", "updated_at", "created_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "ASC",
        options: ["ASC", "DESC"].map((v) => ({ label: v, value: v }))
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let driveId = "";
    const tokens = oauthTokenManager(ctx, {
      async refresh(refreshToken) {
        let data;
        if (c.useOnlineApi !== false && c.oauthTokenUrl) {
          const u = new URL(c.oauthTokenUrl);
          u.searchParams.set("refresh_ui", refreshToken);
          u.searchParams.set("server_use", "true");
          u.searchParams.set("driver_txt", c.alipanType === "alipanTV" ? "alicloud_tv" : "alicloud_qr");
          data = await (await ctx.fetch(u.toString())).json().catch(() => ({}));
          if (!data.access_token || !data.refresh_token)
            throw new DriverError("UNAUTHORIZED", `token refresh failed: ${data.text || "empty token (wrong refresh token?)"}`);
        } else {
          if (!c.clientId || !c.clientSecret) throw new DriverError("INVALID_CONFIG", "clientId/clientSecret required when the online API is disabled");
          const res = await ctx.fetch(`${API}/oauth/access_token`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ client_id: c.clientId, client_secret: c.clientSecret, grant_type: "refresh_token", refresh_token: refreshToken })
          });
          data = await res.json().catch(() => ({}));
          if (!res.ok || !data.access_token) throw new DriverError("UNAUTHORIZED", `token refresh failed: ${data.message ?? res.status}`);
        }
        return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresIn: 6820 };
      }
    });
    const token = tokens.token;
    async function api(uri, body = {}) {
      for (let attempt = 0; ; attempt++) {
        const res = await ctx.fetch(API + uri, {
          method: "POST",
          headers: { authorization: `Bearer ${await token(attempt > 0)}`, "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const text = await res.text();
        if (res.ok) return text ? JSON.parse(text) : {};
        let code = "";
        let message = text;
        try {
          const e = JSON.parse(text);
          code = e.code ?? "";
          message = `${e.code}: ${e.message}`;
        } catch {
        }
        if (attempt === 0 && (res.status === 401 || code === "AccessTokenInvalid" || code === "AccessTokenExpired")) continue;
        if (code === "NotFound.File" || code === "NotFound.FileId") throw new DriverError("NOT_FOUND", message);
        if (code === "AlreadyExist.File") throw new DriverError("ALREADY_EXISTS", message);
        if (code === "TooManyRequests") throw new DriverError("RATE_LIMITED", message);
        throw errorFromStatus(res.status, message);
      }
    }
    const toObj = (f) => {
      const name = f.name || f.file_name || "";
      const isDir = f.type === "folder";
      return {
        id: f.file_id,
        name,
        size: f.size ?? 0,
        isDir,
        modified: f.updated_at ? Date.parse(f.updated_at) : void 0,
        created: f.created_at ? Date.parse(f.created_at) : void 0,
        mime: isDir ? void 0 : mimeFromName(name),
        thumb: f.thumbnail || void 0,
        hash: f.content_hash ? { sha1: f.content_hash.toLowerCase() } : void 0
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function createUpload(dir, name, size) {
      const count = Math.max(1, Math.ceil(size / PART_SIZE));
      return api("/adrive/v1.0/openFile/create", {
        drive_id: driveId,
        parent_file_id: id(dir),
        name,
        type: "file",
        check_name_mode: "ignore",
        size,
        part_info_list: Array.from({ length: count }, (_, i) => ({ part_number: i + 1 }))
      });
    }
    async function uploadUrl(fileId, uploadId, partNumber) {
      const r = await api("/adrive/v1.0/openFile/getUploadUrl", {
        drive_id: driveId,
        file_id: fileId,
        upload_id: uploadId,
        part_info_list: [{ part_number: partNumber }]
      });
      return r.part_info_list[0].upload_url;
    }
    async function putPart(url, body, length) {
      const res = await ctx.fetch(url, { method: "PUT", headers: { "content-length": String(length) }, body });
      if (!res.ok && res.status !== 409) {
        throw new DriverError("UPSTREAM", `part upload failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      }
    }
    async function complete(fileId, uploadId) {
      return toObj(await api("/adrive/v1.0/openFile/complete", { drive_id: driveId, file_id: fileId, upload_id: uploadId }));
    }
    const driver = {
      async init() {
        const info = await api("/adrive/v1.0/user/getDriveInfo");
        driveId = info[`${c.driveType || "resource"}_drive_id`] || info.default_drive_id;
        if (!driveId) throw new DriverError("INVALID_CONFIG", `drive "${c.driveType}" not available for this account`);
      },
      async root() {
        return { id: c.rootFolderId || "root", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let marker = "";
        do {
          const r = await api("/adrive/v1.0/openFile/list", {
            drive_id: driveId,
            parent_file_id: id(dir),
            limit: 200,
            marker: marker || void 0,
            order_by: c.orderBy || void 0,
            order_direction: c.orderDirection || void 0
          });
          for (const f of r.items) out.push(toObj(f));
          marker = r.next_marker;
        } while (marker);
        return out;
      },
      async link(file) {
        const r = await api("/adrive/v1.0/openFile/getDownloadUrl", {
          drive_id: driveId,
          file_id: id(file),
          expire_sec: 14400
        });
        if (!r.url) throw new DriverError("UPSTREAM", "no download url (file may be a livp / blocked file)");
        return { url: r.url, expiresAt: r.expiration ? Date.parse(r.expiration) - 6e4 : Date.now() + 36e5 };
      },
      async mkdir(parent, name) {
        return toObj(
          await api("/adrive/v1.0/openFile/create", {
            drive_id: driveId,
            parent_file_id: id(parent),
            name,
            type: "folder",
            check_name_mode: "refuse"
          })
        );
      },
      async rename(obj, newName) {
        return toObj(await api("/adrive/v1.0/openFile/update", { drive_id: driveId, file_id: id(obj), name: newName, check_name_mode: "refuse" }));
      },
      async move(obj, dst) {
        await api("/adrive/v1.0/openFile/move", { drive_id: driveId, file_id: id(obj), to_parent_file_id: id(dst), check_name_mode: "ignore" });
      },
      async copy(obj, dst) {
        await api("/adrive/v1.0/openFile/copy", { drive_id: driveId, file_id: id(obj), to_parent_file_id: id(dst), auto_rename: false });
      },
      async remove(obj) {
        const uri = c.removeWay === "delete" ? "/adrive/v1.0/openFile/delete" : "/adrive/v1.0/openFile/recyclebin/trash";
        await api(uri, { drive_id: driveId, file_id: id(obj) });
      },
      async put(dir, file) {
        const { body: sized, size: total } = await fileBody(file);
        const stream = new Response(sized).body;
        const created = await createUpload(dir, file.name, total);
        let n = 0;
        for await (const chunk of chunkStream(stream, PART_SIZE)) {
          const info = created.part_info_list[n];
          const url = n === 0 && info?.upload_url ? info.upload_url : await uploadUrl(created.file_id, created.upload_id, n + 1);
          await putPart(url, chunk, chunk.byteLength);
          n++;
        }
        if (n === 0) await putPart(created.part_info_list[0].upload_url, new Uint8Array(0), 0);
        return complete(created.file_id, created.upload_id);
      },
      // uploadId = "<file_id>|<upload_id>"
      multipart: {
        async init(dir, name, size) {
          const r = await createUpload(dir, name, size);
          return { uploadId: `${r.file_id}|${r.upload_id}`, partSize: PART_SIZE };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const [fileId, up] = uploadId.split("|");
          const fl = await sizedBody(body, size);
          await putPart(await uploadUrl(fileId, up, partNumber), fl.body, size);
          return { etag: String(partNumber) };
        },
        async complete(_dir, _name, uploadId) {
          const [fileId, up] = uploadId.split("|");
          return complete(fileId, up);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Aliyun Drive (阿里云盘) through the official open platform API.": "通过官方开放平台 API 访问阿里云盘。", "Refresh token": "刷新令牌 (Refresh token)", "Use online token API": "使用在线令牌 API", "Refresh tokens through the OpenList renew API (for tokens obtained from the OpenList token page). Disable to use your own client id/secret.": "通过 OpenList 续期 API 刷新令牌（适用于从 OpenList 令牌页面获取的令牌）。关闭后使用你自己的客户端 ID 和密钥。", "Online API address": "在线 API 地址", "Token type": "令牌类型", "Default (QR)": "默认（扫码）", "Alipan TV": "阿里云盘 TV", "Client ID": "客户端 ID", "Leave empty when using the online API.": "使用在线 API 时留空。", "Client secret": "客户端密钥", "Drive": "网盘空间", "Resource (资源库)": "资源库", "Backup (备份盘)": "备份盘", "Default": "默认", "Root folder id": "根文件夹 ID", "Remove": "删除方式", "Move to recycle bin": "移到回收站", "Delete permanently": "彻底删除", "Order by": "排序依据", "name": "名称", "size": "大小", "updated_at": "更新时间", "created_at": "创建时间", "Order direction": "排序方向", "ASC": "升序", "DESC": "降序" }, "en": { "阿里云盘 Open": "Aliyun Drive Open", "Aliyun Drive (阿里云盘) through the official open platform API.": "Aliyun Drive through the official open platform API.", "Resource (资源库)": "Resource library", "Backup (备份盘)": "Backup drive" } };
var entry_default = src_default;
export {
  entry_default as default
};
