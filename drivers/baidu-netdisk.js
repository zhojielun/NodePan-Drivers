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
var bytes = (d) => typeof d === "string" ? enc.encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/baidu-netdisk/src/index.ts
var PAN = "https://pan.baidu.com/rest/2.0";
var PLACEHOLDER_MD5 = "5910a591dd8fc18c32a8f3df4fdc1761";
var MB = 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "baidu-netdisk",
    displayName: "百度网盘",
    version: "1.0.0",
    sdk: 1,
    description: "Baidu Netdisk via the official xpan open API.",
    openlist: ["BaiduNetdisk"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      { key: "useOnlineApi", label: "Use online token API", type: "boolean", default: true, help: "Refresh through the OpenList renew API (tokens from the OpenList token page). Disable to use your own app credentials." },
      { key: "oauthTokenUrl", label: "Online API address", type: "url", default: "https://api.oplist.org/baiduyun/renewapi" },
      { key: "clientId", label: "App key (client_id)", type: "string" },
      { key: "clientSecret", label: "Secret key (client_secret)", type: "password" },
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "time", "size"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "uploadApi", label: "Upload API", type: "url", default: "https://d.pcs.baidu.com" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const rootPath = normalizePath(c.rootPath || "/");
    let sliceSize = 4 * MB;
    const tokens = oauthTokenManager(ctx, {
      async refresh(refreshToken) {
        let u;
        if (c.useOnlineApi !== false && c.oauthTokenUrl) {
          u = new URL(c.oauthTokenUrl);
          u.searchParams.set("refresh_ui", refreshToken);
          u.searchParams.set("server_use", "true");
          u.searchParams.set("driver_txt", "baiduyun_go");
        } else {
          if (!c.clientId || !c.clientSecret) throw new DriverError("INVALID_CONFIG", "clientId/clientSecret required when the online API is disabled");
          u = new URL("https://openapi.baidu.com/oauth/2.0/token");
          u.searchParams.set("grant_type", "refresh_token");
          u.searchParams.set("refresh_token", refreshToken);
          u.searchParams.set("client_id", c.clientId);
          u.searchParams.set("client_secret", c.clientSecret);
        }
        const data = await (await ctx.fetch(u.toString())).json().catch(() => ({}));
        if (!data.access_token) throw new DriverError("UNAUTHORIZED", `token refresh failed: ${data.text ?? data.error_description ?? "empty token"}`);
        return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresIn: Math.min(Number(data.expires_in ?? 86400), 86400) + 120 };
      }
    });
    const token = tokens.token;
    function check(data, what) {
      const errno = data?.errno ?? data?.error_code ?? 0;
      if (errno === 0) return;
      const msg = `${what}: errno ${errno} ${data?.errmsg ?? data?.error_msg ?? ""} (see https://pan.baidu.com/union/doc/)`;
      if (errno === -9 || errno === 31066) throw new DriverError("NOT_FOUND", msg);
      if (errno === -8 || errno === 31061) throw new DriverError("ALREADY_EXISTS", msg);
      if (errno === 31034 || errno === 42213) throw new DriverError("RATE_LIMITED", msg);
      if (errno === -7) throw new DriverError("INVALID_CONFIG", msg);
      throw new DriverError("UPSTREAM", msg);
    }
    const isTokenErr = (d) => [-6, 111, 110].includes(d?.errno ?? d?.error_code);
    async function api(url, params, form) {
      for (let attempt = 0; ; attempt++) {
        const u = new URL(url);
        for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
        u.searchParams.set("access_token", await token(attempt > 0));
        const res = await ctx.fetch(u.toString(), {
          method: form ? "POST" : "GET",
          headers: { "user-agent": "pan.baidu.com", ...form ? { "content-type": "application/x-www-form-urlencoded" } : {} },
          body: form ? new URLSearchParams(form).toString() : void 0
        });
        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300));
        }
        if (attempt === 0 && (res.status === 401 || isTokenErr(data))) continue;
        check(data, url.replace(PAN, "") + (params.method ? `?method=${params.method}` : ""));
        return data;
      }
    }
    const bd = (p) => normalizePath(rootPath + "/" + p);
    const pathOf = (o) => bd(o.path ?? "/");
    const child = (dir, name) => bd(`${dir.path ?? "/"}/${name}`);
    const toObj = (f) => {
      const isDir = f.isdir === 1;
      const m = f.server_mtime ?? f.mtime;
      const cr = f.server_ctime ?? f.ctime;
      const name = f.server_filename || f.path.slice(f.path.lastIndexOf("/") + 1);
      return {
        id: String(f.fs_id),
        name,
        size: f.size ?? 0,
        isDir,
        modified: m ? m * 1e3 : void 0,
        created: cr ? cr * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(name),
        thumb: f.thumbs?.url3
      };
    };
    const fileManager = (opera, filelist) => api(`${PAN}/xpan/file`, { method: "filemanager", opera }, { async: "0", filelist: JSON.stringify(filelist), ondup: "fail" });
    async function precreate(path, size) {
      const count = Math.max(1, Math.ceil(size / sliceSize));
      const r = await api(
        `${PAN}/xpan/file`,
        { method: "precreate" },
        { path, size: String(size), isdir: "0", autoinit: "1", rtype: "3", block_list: JSON.stringify(Array(count).fill(PLACEHOLDER_MD5)) }
      );
      return r.uploadid;
    }
    async function uploadSlice(path, uploadId, partseq, data) {
      for (let attempt = 0; ; attempt++) {
        const u = new URL(`${(c.uploadApi || "https://d.pcs.baidu.com").replace(/\/+$/, "")}/rest/2.0/pcs/superfile2`);
        u.search = new URLSearchParams({
          method: "upload",
          access_token: await token(attempt > 0),
          type: "tmpfile",
          path,
          uploadid: uploadId,
          partseq: String(partseq)
        }).toString();
        const fd = new FormData();
        fd.append("file", new Blob([data]), "file");
        const res = await ctx.fetch(u.toString(), { method: "POST", body: fd });
        const d = await res.json().catch(() => ({}));
        if (res.ok && !d.error_code) return d.md5 ?? await md5Hex(data);
        if (attempt === 0 && (res.status === 401 || isTokenErr(d))) continue;
        throw new DriverError("UPSTREAM", `slice ${partseq} upload failed: HTTP ${res.status} ${d.error_code ?? ""} ${d.error_msg ?? ""}`);
      }
    }
    async function createFile(path, size, uploadId, md5s) {
      const r = await api(
        `${PAN}/xpan/file`,
        { method: "create" },
        { path, size: String(size), isdir: "0", rtype: "3", uploadid: uploadId, block_list: JSON.stringify(md5s) }
      );
      return toObj(r);
    }
    const driver = {
      async init() {
        const u = await api(`${PAN}/xpan/nas`, { method: "uinfo" });
        sliceSize = u.vip_type === 2 ? 32 * MB : u.vip_type === 1 ? 16 * MB : 4 * MB;
      },
      async list(dir) {
        const out = [];
        const limit = 1e3;
        for (let start = 0; ; start += limit) {
          const r = await api(`${PAN}/xpan/file`, {
            method: "list",
            dir: pathOf(dir),
            web: "web",
            start: String(start),
            limit: String(limit),
            order: c.orderBy || "name",
            ...c.orderDirection === "desc" ? { desc: "1" } : {}
          });
          for (const f of r.list ?? []) out.push(toObj(f));
          if (!r.list || r.list.length < limit) break;
        }
        return out;
      },
      async link(file) {
        if (!file.id) throw new DriverError("INTERNAL", "missing fs_id");
        const r = await api(`${PAN}/xpan/multimedia`, {
          method: "filemetas",
          fsids: `[${file.id}]`,
          dlink: "1"
        });
        const dlink = r.list?.[0]?.dlink;
        if (!dlink) throw new DriverError("UPSTREAM", "no dlink returned");
        return {
          url: `${dlink}&access_token=${encodeURIComponent(await token())}`,
          headers: { "user-agent": "pan.baidu.com" },
          expiresAt: Date.now() + 7 * 3600 * 1e3
        };
      },
      async mkdir(parent, name) {
        const r = await api(`${PAN}/xpan/file`, { method: "create" }, { path: child(parent, name), size: "0", isdir: "1", rtype: "0" });
        return toObj({ ...r, isdir: 1, server_filename: name });
      },
      async rename(obj, newName) {
        await fileManager("rename", [{ path: pathOf(obj), newname: newName }]);
      },
      async move(obj, dst) {
        await fileManager("move", [{ path: pathOf(obj), dest: pathOf(dst), newname: obj.name }]);
      },
      async copy(obj, dst) {
        await fileManager("copy", [{ path: pathOf(obj), dest: pathOf(dst), newname: obj.name }]);
      },
      async remove(obj) {
        await fileManager("delete", [pathOf(obj)]);
      },
      async put(dir, file) {
        const { body: sized, size: total } = await fileBody(file);
        const stream = new Response(sized).body;
        if (total === 0) throw new DriverError("NOT_SUPPORTED", "Baidu Netdisk does not allow empty files");
        const path = child(dir, file.name);
        const uploadId = await precreate(path, total);
        const md5s = [];
        let seq = 0;
        for await (const chunk of chunkStream(stream, sliceSize)) md5s.push(await uploadSlice(path, uploadId, seq++, chunk));
        return createFile(path, total, uploadId, md5s);
      },
      // uploadId = "<size>|<baidu uploadid>"; etag = slice md5 returned by superfile2.
      multipart: {
        async init(dir, name, size) {
          if (size === 0) throw new DriverError("NOT_SUPPORTED", "Baidu Netdisk does not allow empty files");
          const id = await precreate(child(dir, name), size);
          return { uploadId: `${size}|${id}`, partSize: sliceSize };
        },
        async part(dir, name, uploadId, partNumber, body) {
          const data = new Uint8Array(await new Response(body).arrayBuffer());
          const md5 = await uploadSlice(child(dir, name), uploadId.slice(uploadId.indexOf("|") + 1), partNumber - 1, data);
          return { etag: md5 };
        },
        async complete(dir, name, uploadId, parts) {
          const i = uploadId.indexOf("|");
          const md5s = [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => p.etag);
          return createFile(child(dir, name), Number(uploadId.slice(0, i)), uploadId.slice(i + 1), md5s);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Baidu Netdisk via the official xpan open API.": "通过官方 xpan 开放 API 访问百度网盘。", "Refresh token": "刷新令牌 (Refresh token)", "Use online token API": "使用在线令牌 API", "Refresh through the OpenList renew API (tokens from the OpenList token page). Disable to use your own app credentials.": "通过 OpenList 续期 API 刷新（使用从 OpenList 令牌页面获取的令牌）。关闭后使用你自己的应用凭据。", "Online API address": "在线 API 地址", "App key (client_id)": "App Key (client_id)", "Secret key (client_secret)": "Secret Key (client_secret)", "Root path": "根路径", "Order by": "排序依据", "name": "名称", "time": "时间", "size": "大小", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Upload API": "上传 API" }, "en": { "百度网盘": "Baidu Netdisk" } };
var entry_default = src_default;
export {
  entry_default as default
};
