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

// plugins/onedrive-app/src/index.ts
var HOSTS = {
  global: { oauth: "https://login.microsoftonline.com", api: "https://graph.microsoft.com" },
  cn: { oauth: "https://login.chinacloudapi.cn", api: "https://microsoftgraph.chinacloudapi.cn" },
  us: { oauth: "https://login.microsoftonline.us", api: "https://graph.microsoft.us" },
  de: { oauth: "https://login.microsoftonline.de", api: "https://graph.microsoft.de" }
};
var SIMPLE_UPLOAD_MAX = 4 * 1024 * 1024;
var FRAGMENT_UNIT = 320 * 1024;
var FRAGMENT_MAX = 60 * 1024 * 1024;
function normalizeSiteId(siteId) {
  siteId = siteId.trim();
  if (!siteId) return "";
  let host;
  let path;
  if (siteId.startsWith("https://") || siteId.startsWith("http://")) {
    let u;
    try {
      u = new URL(siteId);
    } catch {
      return siteId;
    }
    if (!u.host) return siteId;
    host = u.host;
    path = decodeURIComponent(u.pathname);
  } else if (siteId.includes(":/")) {
    const i = siteId.indexOf(":/");
    host = siteId.slice(0, i);
    path = siteId.slice(i + 2);
  } else {
    return siteId.replace(/\/$/, "");
  }
  path = path.replace(/^[/:]+|[/:]+$/g, "");
  return path ? `${host}:/${path}:` : host;
}
function parseUploadId(id) {
  const a = id.indexOf("|");
  const b = id.indexOf("|", a + 1);
  return [Number(id.slice(0, a)), Number(id.slice(a + 1, b)), id.slice(b + 1)];
}
var src_default = defineDriver({
  manifest: {
    name: "onedrive-app",
    displayName: "OneDrive App",
    version: "1.0.0",
    sdk: 1,
    description: "OneDrive for Business / SharePoint through an Azure AD application (client credentials, no user login).",
    openlist: ["OnedriveAPP"],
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
          { label: "global", value: "global" },
          { label: "cn", value: "cn" },
          { label: "us", value: "us" },
          { label: "de", value: "de" }
        ]
      },
      { key: "clientId", label: "Client ID", type: "string", required: true },
      { key: "clientSecret", label: "Client secret", type: "password", required: true },
      { key: "tenantId", label: "Tenant ID", type: "string", help: "Azure AD tenant (directory) ID. The app needs the Files.ReadWrite.All / Sites.ReadWrite.All application permission." },
      { key: "email", label: "Email", type: "string", help: "User whose OneDrive is mounted. Required unless SharePoint is enabled." },
      { key: "isSharepoint", label: "Is SharePoint", type: "boolean", default: false, help: "Mount a SharePoint site's default document library instead of a user's OneDrive" },
      {
        key: "siteId",
        label: "Site ID",
        type: "string",
        help: "One of: `<host>,<siteGuid>,<webGuid>`; `<host>:/sites/<name>`; or a full site URL. Point it at the site that owns the library — a bare host resolves to the empty root-site library"
      },
      { key: "chunkSize", label: "Chunk size (MB)", type: "number", default: 5 },
      { key: "customHost", label: "Custom host", type: "string", default: "", help: "Custom host for onedrive download link" },
      { key: "rootPath", label: "Root folder path", type: "string", default: "/" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const hosts = HOSTS[c.region] ?? HOSTS.global;
    if (!c.clientId || !c.clientSecret) throw new DriverError("INVALID_CONFIG", "client_id and client_secret are required");
    if (c.isSharepoint && !c.siteId) throw new DriverError("INVALID_CONFIG", "site_id is required when is_sharepoint is enabled");
    if (!c.isSharepoint && !c.email) throw new DriverError("INVALID_CONFIG", "email is required when is_sharepoint is disabled");
    const rootPath = normalizePath(c.rootPath || "/");
    const chunkMb = Number(c.chunkSize) >= 1 ? Number(c.chunkSize) : 5;
    const partSize = Math.min(FRAGMENT_MAX, Math.max(FRAGMENT_UNIT, Math.floor(chunkMb * 1024 * 1024 / FRAGMENT_UNIT) * FRAGMENT_UNIT));
    const siteId = () => normalizeSiteId(c.siteId);
    const driveBase = () => c.isSharepoint ? `${hosts.api}/v1.0/sites/${siteId()}/drive` : `${hosts.api}/v1.0/users/${c.email}/drive`;
    const metaUrl = (p) => {
      const full = normalizePath(rootPath + "/" + p);
      return full === "/" ? `${driveBase()}/root` : `${driveBase()}/root:${encodePath(full)}:`;
    };
    const childPath = (dir, name) => (dir.path ?? "/") + "/" + name;
    let inflight = null;
    async function fetchToken() {
      let lastErr;
      for (let i = 0; i < 3; i++) {
        try {
          const res = await ctx.fetch(`${hosts.oauth}/${c.tenantId}/oauth2/token`, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              grant_type: "client_credentials",
              client_id: c.clientId,
              client_secret: c.clientSecret,
              resource: hosts.api + "/",
              scope: hosts.api + "/.default"
            }).toString()
          });
          const data = await res.json().catch(() => ({}));
          if (data.error) throw new DriverError("UNAUTHORIZED", data.error_description || data.error);
          if (!res.ok) throw errorFromStatus(res.status === 400 ? 401 : res.status, "token request failed");
          if (!data.access_token) throw new DriverError("UNAUTHORIZED", "empty token");
          await ctx.state.set("access_token", data.access_token, Math.max(60, Number(data.expires_in ?? 3600) - 120));
          return data.access_token;
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr;
    }
    async function token(force = false) {
      if (!force) {
        const cached = await ctx.state.get("access_token");
        if (cached) return cached;
      }
      inflight ??= fetchToken().finally(() => inflight = null);
      return inflight;
    }
    async function request(url, init = {}) {
      for (let attempt = 0; ; attempt++) {
        const headers = { accept: "application/json", ...init.headers, authorization: `Bearer ${await token(attempt > 0)}` };
        let body = init.body;
        if (init.json !== void 0) {
          headers["content-type"] = "application/json";
          body = JSON.stringify(init.json);
        }
        const res = await ctx.fetch(url, { method: init.method ?? "GET", headers, body });
        const text = await res.text();
        if (res.ok) return text ? JSON.parse(text) : void 0;
        let err = {};
        try {
          err = JSON.parse(text).error ?? {};
        } catch {
        }
        const replayable = !(init.body instanceof ReadableStream);
        if (attempt === 0 && replayable && (err.code === "InvalidAuthenticationToken" || res.status === 401)) continue;
        if (err.code === "nameAlreadyExists") throw new DriverError("ALREADY_EXISTS", err.message || "already exists");
        throw errorFromStatus(res.status, err.message || text.slice(0, 300) || res.statusText);
      }
    }
    const toObj = (f, parentId) => ({
      id: f.id,
      name: f.name,
      size: f.size ?? 0,
      isDir: !f.file,
      modified: f.lastModifiedDateTime ? Date.parse(f.lastModifiedDateTime) : void 0,
      mime: f.file ? f.file.mimeType ?? mimeFromName(f.name) : void 0,
      thumb: f.thumbnails?.[0]?.medium?.url || void 0,
      extra: parentId ? { parentId } : void 0
    });
    async function idOf(o) {
      if (o.id) return o.id;
      return (await request(metaUrl(o.path ?? "/") + "?$select=id")).id;
    }
    async function resolveSiteId() {
      const sid = siteId();
      if (sid.includes(",")) return;
      const r = await request(`${hosts.api}/v1.0/sites/${sid}?$select=id`);
      if (!r?.id) throw new DriverError("INVALID_CONFIG", "failed to resolve sharepoint site");
      await ctx.saveConfig({ siteId: r.id });
    }
    async function createSession(path) {
      const r = await request(metaUrl(path) + "/createUploadSession", { method: "POST" });
      if (!r?.uploadUrl) throw new DriverError("UPSTREAM", "failed to get upload URL from response");
      return r.uploadUrl;
    }
    async function putFragment(uploadUrl, body, offset, length, total) {
      const res = await ctx.fetch(uploadUrl, {
        method: "PUT",
        headers: { "content-range": `bytes ${offset}-${offset + length - 1}/${total}`, "content-length": String(length) },
        body
      });
      if (res.status !== 200 && res.status !== 201 && res.status !== 202) {
        throw errorFromStatus(res.status, `upload fragment failed: ${(await res.text()).slice(0, 300)}`);
      }
      await res.body?.cancel();
    }
    const SELECT = "$select=id,name,size,lastModifiedDateTime,file,parentReference";
    const driver = {
      async init() {
        await token();
        if (c.isSharepoint) await resolveSiteId();
      },
      async list(dir) {
        const parentId = dir.id;
        const out = [];
        let next = metaUrl(dir.path ?? "/") + "/children?$top=1000&$expand=thumbnails($select=medium)&$select=id,name,size,lastModifiedDateTime,content.downloadUrl,file,parentReference";
        while (next) {
          const r = await request(next);
          for (const f of r.value) out.push(toObj(f, parentId));
          next = r["@odata.nextLink"];
        }
        return out;
      },
      async get(path) {
        try {
          const o = toObj(await request(`${metaUrl(path)}?${SELECT}`));
          if (normalizePath(path) === "/") o.name = "";
          return o;
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        const f = await request(metaUrl(file.path ?? "/"));
        if (!f.file) throw new DriverError("NOT_FOUND", "not a file");
        let url = f["@microsoft.graph.downloadUrl"];
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        if (c.customHost) {
          const u = new URL(url);
          u.host = c.customHost;
          url = u.toString();
        }
        return { url, expiresAt: Date.now() + 50 * 60 * 1e3 };
      },
      async mkdir(parent, name) {
        return toObj(
          await request(metaUrl(parent.path ?? "/") + "/children", {
            method: "POST",
            json: { name, folder: {}, "@microsoft.graph.conflictBehavior": "rename" }
          })
        );
      },
      async move(obj, dst) {
        const id = await idOf(dst);
        await request(metaUrl(obj.path ?? "/"), { method: "PATCH", json: { parentReference: { id }, name: obj.name } });
      },
      async rename(obj, newName) {
        await request(metaUrl(obj.path ?? "/"), { method: "PATCH", json: { name: newName } });
      },
      async copy(obj, dst) {
        const d = await request(metaUrl(dst.path ?? "/"));
        await request(metaUrl(obj.path ?? "/") + "/copy", {
          method: "POST",
          json: { parentReference: { driveId: d.parentReference?.driveId, id: d.id }, name: obj.name }
        });
      },
      async remove(obj) {
        await request(metaUrl(obj.path ?? "/"), { method: "DELETE" });
      },
      async put(dir, file) {
        const path = childPath(dir, file.name);
        if (file.size >= 0 && file.size <= SIMPLE_UPLOAD_MAX) {
          const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
          await request(metaUrl(path) + "/content", { method: "PUT", body: data });
          return;
        }
        const { body, size: total } = await fileBody(file);
        const stream = body instanceof ReadableStream ? body : new Response(body).body;
        const uploadUrl = await createSession(path);
        let offset = 0;
        for await (const chunk of chunkStream(stream, partSize)) {
          await putFragment(uploadUrl, chunk, offset, chunk.byteLength, total);
          offset += chunk.byteLength;
        }
      },
      // Parts are uploaded sequentially; offset = (partNumber - 1) * partSize.
      // uploadId = "<size>|<partSize>|<uploadUrl>"
      multipart: {
        async init(dir, name, size) {
          const url = await createSession(childPath(dir, name));
          return { uploadId: `${size}|${partSize}|${url}`, partSize };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const [total, ps, url] = parseUploadId(uploadId);
          const sized = await sizedBody(body, size);
          await putFragment(url, sized.body, (partNumber - 1) * ps, size, total);
          return { etag: String(partNumber) };
        },
        async complete() {
        },
        async abort(_dir, _name, uploadId) {
          await ctx.fetch(parseUploadId(uploadId)[2], { method: "DELETE" }).catch(() => {
          });
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "OneDrive for Business / SharePoint through an Azure AD application (client credentials, no user login).": "通过 Azure AD 应用访问 OneDrive 商业版 / SharePoint（客户端凭据，无需用户登录）。", "Region": "区域", "global": "国际版", "cn": "中国（世纪互联）", "us": "美国政府版", "de": "德国版", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Tenant ID": "租户 ID", "Azure AD tenant (directory) ID. The app needs the Files.ReadWrite.All / Sites.ReadWrite.All application permission.": "Azure AD 租户（目录）ID。应用需要 Files.ReadWrite.All / Sites.ReadWrite.All 应用程序权限。", "Email": "邮箱", "User whose OneDrive is mounted. Required unless SharePoint is enabled.": "要挂载其 OneDrive 的用户。未启用 SharePoint 时必填。", "Is SharePoint": "使用 SharePoint", "Mount a SharePoint site's default document library instead of a user's OneDrive": "挂载 SharePoint 站点的默认文档库，而不是用户的 OneDrive", "Site ID": "站点 ID", "One of: `<host>,<siteGuid>,<webGuid>`; `<host>:/sites/<name>`; or a full site URL. Point it at the site that owns the library — a bare host resolves to the empty root-site library": "可填写：`<主机>,<siteGuid>,<webGuid>`；`<主机>:/sites/<名称>`；或完整的站点网址。请指向文档库所属的站点：只填主机名会指向空的根站点文档库", "Chunk size (MB)": "分片大小（MB）", "Custom host": "自定义下载域名", "Custom host for onedrive download link": "OneDrive 下载链接使用的自定义域名", "Root folder path": "根文件夹路径" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
