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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/febbox/src/index.ts
var API = "https://api.febbox.com/oauth";
var TOKEN_URL = "https://api.febbox.com/oauth/token";
var SORT_RULES = ["size_asc", "size_desc", "name_asc", "name_desc", "update_asc", "update_desc", "ext_asc", "ext_desc"];
var src_default = defineDriver({
  manifest: {
    name: "febbox",
    displayName: "FebBox",
    version: "1.0.0",
    sdk: 1,
    description: "FebBox through its OAuth API (no upload).",
    openlist: ["FebBox"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      { key: "clientId", label: "Client ID", type: "string", required: true },
      { key: "clientSecret", label: "Client secret", type: "password", required: true },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        help: "Optional. Filled in automatically after the first login with the client credentials."
      },
      {
        key: "sortRule",
        label: "Sort rule",
        type: "select",
        required: true,
        default: "name_asc",
        options: SORT_RULES.map((v) => ({ label: v, value: v }))
      },
      { key: "pageSize", label: "Page size", type: "number", required: true, default: 100, help: "list api per page size of FebBox driver" },
      { key: "userIp", label: "User IP", type: "string", help: "user ip address for download link which can speed up the download" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let inflight = null;
    async function fetchToken() {
      const form = new URLSearchParams();
      if (c.refreshToken) {
        form.set("grant_type", "refresh_token");
        form.set("refresh_token", c.refreshToken);
      } else {
        form.set("grant_type", "client_credentials");
      }
      form.set("client_id", c.clientId);
      form.set("client_secret", c.clientSecret);
      const res = await ctx.fetch(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form.toString()
      });
      if (res.status !== 200) throw new DriverError("UNAUTHORIZED", `oauth2: cannot fetch token (HTTP ${res.status})`);
      const r = await res.json().catch(() => ({}));
      if (r.code !== 1 || !r.data?.access_token) throw new DriverError("UNAUTHORIZED", `oauth2: server response error: ${r.msg ?? ""}`);
      const tok = { accessToken: r.data.access_token, tokenType: r.data.token_type || "Bearer" };
      await ctx.state.set("token", tok, Math.max(60, (r.data.expires_in ?? 3600) - 120));
      if (r.data.refresh_token && r.data.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: r.data.refresh_token });
      return tok;
    }
    async function token(force = false) {
      if (!force) {
        const cached = await ctx.state.get("token");
        if (cached) return cached;
      }
      inflight ??= fetchToken().finally(() => inflight = null);
      return inflight;
    }
    async function request(params) {
      for (let attempt = 0; ; attempt++) {
        const tok = await token(attempt > 0);
        const form = new FormData();
        for (const [k, v] of Object.entries(params)) form.append(k, v);
        const res = await ctx.fetch(API, { method: "POST", headers: { authorization: `${tok.tokenType} ${tok.accessToken}` }, body: form });
        const text = await res.text();
        let body;
        try {
          body = JSON.parse(text);
        } catch {
          if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
          throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 300)}`);
        }
        const code = body.code ?? 0;
        if (code === 0 || code === 1) {
          if (!res.ok) throw errorFromStatus(res.status, body.msg ?? text.slice(0, 300));
          return body;
        }
        if (code === -10001 && body.server_name) {
          if (attempt === 0) continue;
          throw new DriverError("UNAUTHORIZED", `${code}: ${body.msg ?? ""}`);
        }
        if (res.status === 429) throw new DriverError("RATE_LIMITED", `${code}: ${body.msg ?? ""}`);
        throw new DriverError("UPSTREAM", `${code}: ${body.msg ?? ""}`);
      }
    }
    const toObj = (f) => {
      const isDir = f.is_dir === 1;
      return {
        id: String(f.fid),
        name: f.file_name,
        size: f.file_size ?? 0,
        isDir,
        created: f.file_create_time ? f.file_create_time * 1e3 : void 0,
        modified: f.file_update_time ? f.file_update_time * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.file_name),
        thumb: f.thumb || void 0,
        hash: f.hash ? { gcid: f.hash } : void 0
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const driver = {
      async init() {
        await token();
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const pageSize = c.pageSize > 0 ? c.pageSize : 100;
        const out = [];
        for (let page = 1; ; page++) {
          const r = await request({
            module: "file_list",
            parent_id: id(dir),
            page: String(page),
            pagelimit: String(pageSize),
            order: c.sortRule || "name_asc"
          });
          const files = r.data?.file_list ?? [];
          for (const f of files) out.push(toObj(f));
          if (files.length < pageSize) break;
        }
        return out;
      },
      async link(file, args) {
        const r = await request({
          module: "file_get_download_url",
          "fids[]": id(file),
          ip: c.userIp || args.ip || ""
        });
        const url = r.data?.[0]?.download_url;
        if (!url) throw new DriverError("UPSTREAM", `can not get download link, code:${r.code}, msg:${r.msg ?? ""}`);
        return { url };
      },
      async mkdir(parent, name) {
        await request({ module: "create_dir", parent_id: id(parent), name });
      },
      async move(obj, dst) {
        await request({ module: "file_move", "fids[]": id(obj), to: id(dst) });
      },
      async rename(obj, newName) {
        await request({ module: "file_rename", fid: id(obj), name: newName });
      },
      async copy(obj, dst) {
        await request({ module: "file_copy", "fids[]": id(obj), to: id(dst) });
      },
      async remove(obj) {
        await request({ module: "file_delete", "fids[]": id(obj) });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "FebBox through its OAuth API (no upload).": "通过 OAuth API 访问 FebBox（不支持上传）。", "Root folder id": "根文件夹 ID", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Refresh token": "刷新令牌 (Refresh token)", "Optional. Filled in automatically after the first login with the client credentials.": "可选，首次用客户端凭据登录后自动填写。", "Sort rule": "排序规则", "size_asc": "大小升序", "size_desc": "大小降序", "name_asc": "名称升序", "name_desc": "名称降序", "update_asc": "更新时间升序", "update_desc": "更新时间降序", "ext_asc": "扩展名升序", "ext_desc": "扩展名降序", "Page size": "每页数量", "list api per page size of FebBox driver": "FebBox 驱动列目录时，每页返回的数量", "User IP": "用户 IP", "user ip address for download link which can speed up the download": "用于生成下载链接的用户 IP，可加快下载" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
