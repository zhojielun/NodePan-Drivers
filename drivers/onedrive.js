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

// plugins/onedrive/src/index.ts
var HOSTS = {
  global: { oauth: "https://login.microsoftonline.com", api: "https://graph.microsoft.com" },
  cn: { oauth: "https://login.chinacloudapi.cn", api: "https://microsoftgraph.chinacloudapi.cn" },
  us: { oauth: "https://login.microsoftonline.us", api: "https://graph.microsoft.us" },
  de: { oauth: "https://login.microsoftonline.de", api: "https://graph.microsoft.de" }
};
var CHUNK = 320 * 1024 * 32;
var SIMPLE_UPLOAD_MAX = 4 * 1024 * 1024;
var src_default = defineDriver({
  manifest: {
    name: "onedrive",
    displayName: "OneDrive / SharePoint",
    version: "1.0.0",
    sdk: 1,
    description: "Microsoft OneDrive (personal / business / 世纪互联) and SharePoint document libraries via Microsoft Graph.",
    openlist: ["OneDrive"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "region",
        label: "Region",
        type: "select",
        required: true,
        default: "global",
        options: [
          { label: "Global", value: "global" },
          { label: "China (世纪互联)", value: "cn" },
          { label: "US Government", value: "us" },
          { label: "Germany", value: "de" }
        ]
      },
      { key: "clientId", label: "Client ID", type: "string", required: true },
      { key: "clientSecret", label: "Client secret", type: "password", required: true },
      { key: "redirectUri", label: "Redirect URI", type: "url", required: true, default: "https://api.oplist.org/onedrive/callback", help: "Must match the redirect URI used when the refresh token was obtained." },
      { key: "refreshToken", label: "Refresh token", type: "password", required: true },
      { key: "isSharepoint", label: "SharePoint", type: "boolean", default: false },
      { key: "siteId", label: "SharePoint site id", type: "string", help: "Required when SharePoint is enabled." },
      { key: "rootPath", label: "Root path", type: "string", default: "/", help: "Folder inside the drive used as the mount root." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const hosts = HOSTS[c.region] ?? HOSTS.global;
    if (c.isSharepoint && !c.siteId) throw new DriverError("INVALID_CONFIG", "siteId is required for SharePoint");
    const driveBase = `${hosts.api}/v1.0${c.isSharepoint ? `/sites/${c.siteId}/drive` : "/me/drive"}`;
    const rootPath = normalizePath(c.rootPath || "/");
    const tokens = oauthTokenManager(ctx, {
      tokenUrl: `${hosts.oauth}/common/oauth2/v2.0/token`,
      body: (rt) => ({
        grant_type: "refresh_token",
        refresh_token: rt,
        client_id: c.clientId,
        client_secret: c.clientSecret,
        redirect_uri: c.redirectUri
      })
    });
    async function api(url, init = {}) {
      const full = url.startsWith("http") ? url : driveBase + url;
      for (let attempt = 0; ; attempt++) {
        const headers = new Headers(init.headers);
        headers.set("authorization", `Bearer ${await tokens.token(attempt > 0)}`);
        try {
          return await fetchJson(ctx.fetch, full, { ...init, headers });
        } catch (e) {
          if (attempt === 0 && e instanceof DriverError && e.code === "UNAUTHORIZED") continue;
          throw e;
        }
      }
    }
    const pathRef = (p) => {
      const full = normalizePath(rootPath + "/" + p);
      return full === "/" ? "/root" : `/root:${encodePath(full)}:`;
    };
    const ref = (o) => o.id ? `/items/${o.id}` : pathRef(o.path ?? "/");
    const childRef = (dir, name) => dir.id ? `/items/${dir.id}:/${encodeURIComponent(name)}:` : pathRef(`${dir.path ?? "/"}/${name}`);
    async function idOf(o) {
      if (o.id) return o.id;
      return (await api(ref(o) + "?$select=id")).id;
    }
    let driveId;
    async function getDriveId() {
      driveId ??= (await api("?$select=id")).id;
      return driveId;
    }
    const toObj = (i) => ({
      id: i.id,
      name: i.name,
      size: i.size ?? 0,
      isDir: !!i.folder,
      modified: i.lastModifiedDateTime ? Date.parse(i.lastModifiedDateTime) : void 0,
      created: i.createdDateTime ? Date.parse(i.createdDateTime) : void 0,
      mime: i.folder ? void 0 : i.file?.mimeType ?? mimeFromName(i.name),
      hash: i.file?.hashes ? Object.fromEntries(
        Object.entries({ sha1: i.file.hashes.sha1Hash, sha256: i.file.hashes.sha256Hash, quickxor: i.file.hashes.quickXorHash }).filter(
          (e) => !!e[1]
        )
      ) : void 0
    });
    const SELECT = "$select=id,name,size,folder,file,lastModifiedDateTime,createdDateTime";
    async function uploadSession(dir, name) {
      const r = await api(childRef(dir, name) + "/createUploadSession", {
        method: "POST",
        json: { item: { "@microsoft.graph.conflictBehavior": "replace" } }
      });
      return r.uploadUrl;
    }
    async function putFragment(uploadUrl, data, offset, length, total) {
      let body = data;
      if (data instanceof ReadableStream) {
        const fl = await sizedBody(data, length);
        body = fl.body;
      }
      const res = await ctx.fetch(uploadUrl, {
        method: "PUT",
        headers: { "content-range": `bytes ${offset}-${offset + length - 1}/${total}`, "content-length": String(length) },
        body
      });
      if (!res.ok) throw new DriverError("UPSTREAM", `upload fragment failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      return res;
    }
    const driver = {
      async init() {
        await tokens.token();
      },
      async list(dir) {
        const out = [];
        let url = `${ref(dir)}/children?${SELECT}&$top=1000`;
        while (url) {
          const r = await api(url);
          for (const i of r.value) out.push(toObj(i));
          url = r["@odata.nextLink"];
        }
        return out;
      },
      async get(path) {
        try {
          const i = await api(`${pathRef(path)}?${SELECT}`);
          const o = toObj(i);
          if (normalizePath(path) === "/") o.name = "";
          return o;
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        const i = await api(ref(file) + "?$select=id,@microsoft.graph.downloadUrl");
        const url = i["@microsoft.graph.downloadUrl"];
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        return { url, expiresAt: Date.now() + 50 * 60 * 1e3 };
      },
      async mkdir(parent, name) {
        const i = await api(`${ref(parent)}/children`, {
          method: "POST",
          json: { name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }
        });
        return toObj(i);
      },
      async rename(obj, newName) {
        return toObj(await api(ref(obj), { method: "PATCH", json: { name: newName } }));
      },
      async move(obj, dst) {
        const id = await idOf(dst);
        return toObj(await api(ref(obj), { method: "PATCH", json: { parentReference: { id } } }));
      },
      async copy(obj, dst) {
        const [id, did] = await Promise.all([idOf(dst), getDriveId()]);
        const res = await ctx.fetch(driveBase + ref(obj) + "/copy", {
          method: "POST",
          headers: { authorization: `Bearer ${await tokens.token()}`, "content-type": "application/json" },
          body: JSON.stringify({ parentReference: { driveId: did, id } })
        });
        if (res.status !== 202 && !res.ok) throw new DriverError("UPSTREAM", `copy failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      },
      async remove(obj) {
        const res = await ctx.fetch(driveBase + ref(obj), {
          method: "DELETE",
          headers: { authorization: `Bearer ${await tokens.token()}` }
        });
        if (!res.ok && res.status !== 404) throw new DriverError("UPSTREAM", `delete failed: HTTP ${res.status}`);
      },
      async put(dir, file) {
        if (file.size >= 0 && file.size <= SIMPLE_UPLOAD_MAX) {
          const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
          return toObj(
            await api(childRef(dir, file.name) + "/content", {
              method: "PUT",
              headers: { "content-type": file.mime || mimeFromName(file.name) },
              body: data
            })
          );
        }
        const { body: sized, size: total } = await fileBody(file);
        const stream = new Response(sized).body;
        const uploadUrl = await uploadSession(dir, file.name);
        let offset = 0;
        let last;
        for await (const chunk of chunkStream(stream, CHUNK)) {
          last = await putFragment(uploadUrl, chunk, offset, chunk.byteLength, total);
          offset += chunk.byteLength;
        }
        if (last && (last.status === 200 || last.status === 201)) return toObj(await last.json());
      },
      // Parts must be uploaded sequentially (Graph requires in-order fragments).
      // uploadId = "<size>|<uploadUrl>"
      multipart: {
        async init(dir, name, size) {
          const url = await uploadSession(dir, name);
          return { uploadId: `${size}|${url}`, partSize: CHUNK };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const i = uploadId.indexOf("|");
          const total = Number(uploadId.slice(0, i));
          await putFragment(uploadId.slice(i + 1), body, (partNumber - 1) * CHUNK, size, total);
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
src_default.manifest.texts = { "zh": { "Microsoft OneDrive (personal / business / 世纪互联) and SharePoint document libraries via Microsoft Graph.": "通过 Microsoft Graph 访问 OneDrive（个人版 / 商业版 / 世纪互联）和 SharePoint 文档库。", "Region": "区域", "Global": "国际版", "China (世纪互联)": "世纪互联（中国）", "US Government": "美国政府版", "Germany": "德国版", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Redirect URI": "重定向 URI", "Must match the redirect URI used when the refresh token was obtained.": "必须与获取刷新令牌时使用的重定向 URI 一致。", "Refresh token": "刷新令牌 (Refresh token)", "SharePoint site id": "SharePoint 站点 ID", "Required when SharePoint is enabled.": "启用 SharePoint 时必填。", "Root path": "根路径", "Folder inside the drive used as the mount root.": "网盘中用作挂载根目录的文件夹。" }, "en": { "Microsoft OneDrive (personal / business / 世纪互联) and SharePoint document libraries via Microsoft Graph.": "Microsoft OneDrive (personal / business / 21Vianet) and SharePoint document libraries via Microsoft Graph.", "China (世纪互联)": "China (21Vianet)" } };
var entry_default = src_default;
export {
  entry_default as default
};
