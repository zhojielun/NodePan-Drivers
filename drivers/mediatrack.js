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
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}
function hashThrough(algo, stream) {
  const [a, b] = stream.tee();
  const ds = new Digest(algo);
  const digestP = b.pipeTo(ds).then(() => ds.digest).then((d) => new Uint8Array(d));
  return { stream: a, digest: digestP };
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/mediatrack/src/md5.ts
var S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
var K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
var Md5 = class {
  h;
  buf = new Uint8Array(64);
  n = 0;
  len;
  w = new Int32Array(16);
  constructor(state) {
    this.h = Int32Array.from(state?.h ?? [1732584193, 4023233417 | 0, 2562383102 | 0, 271733878]);
    this.len = state?.len ?? 0;
    if (state?.tail) {
      for (let i = 0; i < state.tail.length; i += 2) this.buf[this.n++] = parseInt(state.tail.substr(i, 2), 16);
    }
  }
  block(b, o) {
    const w = this.w;
    for (let i = 0; i < 16; i++) w[i] = b[o + i * 4] | b[o + i * 4 + 1] << 8 | b[o + i * 4 + 2] << 16 | b[o + i * 4 + 3] << 24;
    let [a, bb, c, d] = this.h;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) f = bb & c | ~bb & d, g = i;
      else if (i < 32) f = d & bb | ~d & c, g = 5 * i + 1 & 15;
      else if (i < 48) f = bb ^ c ^ d, g = 3 * i + 5 & 15;
      else f = c ^ (bb | ~d), g = 7 * i & 15;
      const t = d;
      d = c;
      c = bb;
      const x = a + f + K[i] + w[g] | 0;
      bb = bb + (x << S[i] | x >>> 32 - S[i]) | 0;
      a = t;
    }
    this.h[0] += a;
    this.h[1] += bb;
    this.h[2] += c;
    this.h[3] += d;
  }
  update(data) {
    this.len += data.length;
    let i = 0;
    if (this.n > 0) {
      const take = Math.min(64 - this.n, data.length);
      this.buf.set(data.subarray(0, take), this.n);
      this.n += take;
      i = take;
      if (this.n < 64) return this;
      this.block(this.buf, 0);
      this.n = 0;
    }
    for (; i + 64 <= data.length; i += 64) this.block(data, i);
    if (i < data.length) {
      this.buf.set(data.subarray(i), 0);
      this.n = data.length - i;
    }
    return this;
  }
  state() {
    let tail = "";
    for (let i = 0; i < this.n; i++) tail += this.buf[i].toString(16).padStart(2, "0");
    return { h: [...this.h], tail, len: this.len };
  }
  hex() {
    const bits = this.len * 8;
    const pad = new Uint8Array((this.n < 56 ? 56 : 120) - this.n + 8);
    pad[0] = 128;
    const dv = new DataView(pad.buffer);
    dv.setUint32(pad.length - 8, bits >>> 0, true);
    dv.setUint32(pad.length - 4, Math.floor(bits / 2 ** 32), true);
    const len = this.len;
    this.update(pad);
    this.len = len;
    let out = "";
    for (const v of this.h) for (let i = 0; i < 4; i++) out += (v >>> i * 8 & 255).toString(16).padStart(2, "0");
    return out;
  }
};

// plugins/mediatrack/src/sigv4.ts
var rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
async function signedHeaders(method, url, cred, extra = {}) {
  const u = new URL(url);
  const amzDate = (/* @__PURE__ */ new Date()).toISOString().replace(/[:-]|\.\d{3}/g, "");
  const day = amzDate.slice(0, 8);
  const headers = {
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k.toLowerCase(), v.trim()])),
    host: u.host,
    "x-amz-date": amzDate,
    "x-amz-content-sha256": "UNSIGNED-PAYLOAD"
  };
  if (cred.sessionToken) headers["x-amz-security-token"] = cred.sessionToken;
  const names = Object.keys(headers).sort();
  const pairs = [];
  u.searchParams.forEach((v, k) => pairs.push([rfc3986(k), rfc3986(v)]));
  const query = pairs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1).map(([k, v]) => `${k}=${v}`).join("&");
  const canonical = [method, u.pathname, query, names.map((n) => `${n}:${headers[n]}
`).join(""), names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${day}/${cred.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonical)].join("\n");
  let key = await hmac("SHA-256", "AWS4" + cred.secretAccessKey, day);
  for (const part of [cred.region, "s3", "aws4_request"]) key = await hmac("SHA-256", key, part);
  const signature = toHex(await hmac("SHA-256", key, toSign));
  delete headers.host;
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${cred.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}`;
  return headers;
}

// plugins/mediatrack/src/index.ts
var JAYCE = "https://jayce.api.mediatrack.cn";
var KAYN = "https://kayn.api.mediatrack.cn";
var COS_ENDPOINT = "cos.accelerate.myqcloud.com";
var MiB = 1024 * 1024;
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var src_default = defineDriver({
  manifest: {
    name: "mediatrack",
    displayName: "MediaTrack",
    version: "1.0.0",
    sdk: 1,
    description: "MediaTrack (mediatrack.cn) media asset storage.",
    openlist: ["MediaTrack"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "accessToken", label: "Access token", type: "password", required: true, help: "Bearer token of a logged-in mediatrack.cn session (browser DevTools → `Authorization` header)." },
      { key: "projectId", label: "Project ID", type: "string" },
      { key: "rootFolderId", label: "Root folder ID", type: "string", help: "Asset id of the folder to mount." },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "title",
        options: ["updated_at", "title", "size"].map((v) => ({ label: v, value: v }))
      },
      { key: "orderDesc", label: "Order descending", type: "boolean", default: false }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    async function request(url, method = "GET", body) {
      const res = await ctx.fetch(url, {
        method,
        headers: { "user-agent": UA, authorization: `Bearer ${c.accessToken}`, ...body !== void 0 ? { "content-type": "application/json" } : {} },
        body: body !== void 0 ? JSON.stringify(body) : void 0
      });
      const text = await res.text();
      let data = {};
      try {
        data = JSON.parse(text);
      } catch {
      }
      if (data.status !== "SUCCESS") {
        const msg = data.message || text.slice(0, 300) || res.statusText;
        throw res.ok ? new DriverError("UPSTREAM", msg) : errorFromStatus(res.status, msg);
      }
      return data;
    }
    const toObj = (f, parentId) => {
      const isDir = !f.file;
      return {
        id: f.id,
        name: f.title,
        size: Number.parseInt(f.size, 10) || 0,
        isDir,
        modified: f.updated_at ? Date.parse(f.updated_at) : void 0,
        created: f.created_at ? Date.parse(f.created_at) : void 0,
        mime: isDir ? void 0 : mimeFromName(f.title),
        thumb: f.file?.cover ? "https://nano.mtres.cn/" + f.file.cover : void 0,
        extra: { parentId }
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function uploadToken() {
      const src = "assets/" + crypto.randomUUID();
      const r = await request(`${JAYCE}/v3/storage/tokens/asset?src=${encodeURIComponent(src)}`);
      const d = r.data;
      return {
        src,
        cred: { accessKeyId: d.credentials.TmpSecretId, secretAccessKey: d.credentials.TmpSecretKey, sessionToken: d.credentials.Token, region: d.region },
        objectUrl: `https://${d.bucket}.${COS_ENDPOINT}/${d.object.split("/").map(rfc3986).join("/")}`
      };
    }
    async function cos(method, url, cred, body, extra = {}) {
      const res = await ctx.fetch(url, { method, headers: await signedHeaders(method, url, cred, extra), body });
      if (!res.ok) {
        const text = await res.text();
        throw errorFromStatus(res.status, /<Message>([^<]*)<\/Message>/.exec(text)?.[1] || text.slice(0, 300) || res.statusText);
      }
      return res;
    }
    async function register(dirId, name, mime, size, src, hash) {
      await request(`${JAYCE}/v3/assets/${dirId}/children`, "POST", {
        category: 0,
        description: name,
        hash,
        mime,
        size,
        src,
        title: name,
        type: 0
      });
    }
    const sessionKey = (uploadId) => `mp:${uploadId}`;
    async function session(uploadId) {
      const s = await ctx.state.get(sessionKey(uploadId));
      if (!s) throw new DriverError("NOT_FOUND", "upload session expired");
      return s;
    }
    const driver = {
      async init() {
        await request("https://kayle.api.mediatrack.cn/users");
      },
      async root() {
        return { id: c.rootFolderId || "", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const parentId = id(dir);
        const sort = c.orderBy ? (c.orderDesc ? "-" : "") + c.orderBy : "";
        const out = [];
        for (let page = 1; ; page++) {
          const q = new URLSearchParams({ page: String(page), size: "50", sort });
          const r = await request(`${JAYCE}/v4/assets/${parentId}/children?${q}`);
          const assets = r.data?.assets ?? [];
          if (assets.length === 0) break;
          for (const a of assets) out.push(toObj(a, parentId));
        }
        return out;
      },
      async link(file) {
        const q = new URLSearchParams({ asset_id: id(file), source_type: "project", password: "", source_id: c.projectId ?? "" });
        const r = await request(`${KAYN}/v1/download_token/asset?${q}`);
        const url = `${KAYN}/v1/download/redirect?token=${encodeURIComponent(r.data.token)}`;
        const res = await ctx.fetch(url, { redirect: "manual", headers: { "user-agent": UA } });
        await res.body?.cancel();
        const location = res.headers.get("location");
        if (res.status === 302 && location) return { url: location, expiresAt: Date.now() + 6e4 };
        return { url };
      },
      async mkdir(parent, name) {
        await request(`${JAYCE}/v3/assets/${id(parent)}/children`, "POST", { type: 1, title: name });
      },
      async rename(obj, newName) {
        await request(`${JAYCE}/v3/assets/${id(obj)}`, "PUT", { title: newName });
      },
      async move(obj, dst) {
        await request(`${JAYCE}/v4/assets/batch/move`, "POST", { parent_id: id(dst), ids: [id(obj)] });
      },
      async copy(obj, dst) {
        await request(`${JAYCE}/v4/assets/batch/clone`, "POST", { parent_id: id(dst), ids: [id(obj)] });
      },
      async remove(obj) {
        const parentId = obj.extra?.parentId;
        if (parentId === void 0) throw new DriverError("INTERNAL", "object has no parent id");
        await request(`${JAYCE}/v4/assets/batch/delete`, "DELETE", { origin_id: parentId, ids: [id(obj)] });
      },
      async put(dir, file) {
        const { src, cred, objectUrl } = await uploadToken();
        const hashed = hashThrough("MD5", file.stream);
        const { body, size } = await fileBody({ ...file, stream: hashed.stream });
        await cos("PUT", objectUrl, cred, body);
        const mime = file.mime || mimeFromName(file.name);
        await register(id(dir), file.name, mime, size, src, toHex(await hashed.digest));
      },
      multipart: {
        async init(dir, name, size, mime) {
          const { src, cred, objectUrl } = await uploadToken();
          const res = await cos("POST", `${objectUrl}?uploads`, cred);
          const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await res.text())?.[1];
          if (!uploadId) throw new DriverError("UPSTREAM", "COS did not return an upload id");
          const partSize = Math.min(90 * MiB, Math.max(20 * MiB, Math.ceil(size / 9999 / MiB) * MiB));
          const s = { cred, objectUrl, uploadId, src, dirId: id(dir), name, mime: mime || mimeFromName(name), size, md5: new Md5().state(), lastPart: 0 };
          await ctx.state.set(sessionKey(uploadId), s, 86400);
          return { uploadId, partSize };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const s = await session(uploadId);
          const fresh = partNumber === s.lastPart + 1;
          const md5 = new Md5(s.md5);
          const stream = fresh ? body.pipeThrough(
            new TransformStream({
              transform(chunk, ctl) {
                md5.update(chunk);
                ctl.enqueue(chunk);
              }
            })
          ) : body;
          const sized = await sizedBody(stream, size);
          const url = `${s.objectUrl}?partNumber=${partNumber}&uploadId=${encodeURIComponent(uploadId)}`;
          const res = await cos("PUT", url, s.cred, sized.body);
          const etag = res.headers.get("etag") ?? "";
          if (fresh) await ctx.state.set(sessionKey(uploadId), { ...s, md5: md5.state(), lastPart: partNumber }, 86400);
          return { etag };
        },
        async complete(_dir, _name, uploadId, parts) {
          const s = await session(uploadId);
          const xml = "<CompleteMultipartUpload>" + [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${p.etag.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
          const res = await cos("POST", `${s.objectUrl}?uploadId=${encodeURIComponent(uploadId)}`, s.cred, xml, { "content-type": "application/xml" });
          const text = await res.text();
          if (text.includes("<Error>")) throw new DriverError("UPSTREAM", /<Message>([^<]*)<\/Message>/.exec(text)?.[1] || "complete multipart upload failed");
          await register(s.dirId, s.name, s.mime, s.size, s.src, new Md5(s.md5).hex());
          await ctx.state.delete(sessionKey(uploadId));
        },
        async abort(_dir, _name, uploadId) {
          const s = await ctx.state.get(sessionKey(uploadId));
          if (!s) return;
          await cos("DELETE", `${s.objectUrl}?uploadId=${encodeURIComponent(uploadId)}`, s.cred);
          await ctx.state.delete(sessionKey(uploadId));
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "MediaTrack (mediatrack.cn) media asset storage.": "MediaTrack（mediatrack.cn）媒体资产存储。", "Access token": "访问令牌 (Access token)", "Bearer token of a logged-in mediatrack.cn session (browser DevTools → `Authorization` header).": "已登录 mediatrack.cn 会话的 Bearer 令牌（浏览器开发者工具 → `Authorization` 请求头）。", "Project ID": "项目 ID", "Root folder ID": "根文件夹 ID", "Asset id of the folder to mount.": "要挂载的文件夹的资产 ID。", "Order by": "排序依据", "updated_at": "更新时间", "title": "标题", "size": "大小", "Order descending": "降序排列" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
