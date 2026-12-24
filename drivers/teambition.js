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
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/teambition/src/sigv4.ts
var rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
var encodeKey = (k) => k.split("/").map(rfc3986).join("/");
async function signS3(method, url, headers, c) {
  const u = new URL(url);
  const now = (/* @__PURE__ */ new Date()).toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = now.slice(0, 8);
  const h = {};
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = String(v).trim();
  h.host = u.host;
  h["x-amz-date"] = now;
  h["x-amz-content-sha256"] = "UNSIGNED-PAYLOAD";
  if (c.sessionToken) h["x-amz-security-token"] = c.sessionToken;
  const names = Object.keys(h).filter((k) => k !== "content-length").sort();
  const query = Array.from(u.searchParams).map(([k, v]) => [rfc3986(k), rfc3986(v)]).sort((a, b) => a[0] === b[0] ? a[1] < b[1] ? -1 : 1 : a[0] < b[0] ? -1 : 1).map(([k, v]) => `${k}=${v}`).join("&");
  const canonical = [method, u.pathname || "/", query, names.map((k) => `${k}:${h[k]}
`).join(""), names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
  const scope = `${date}/${c.region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", now, scope, await sha256Hex(canonical)].join("\n");
  let key = await hmac("SHA-256", "AWS4" + c.secretAccessKey, date);
  key = await hmac("SHA-256", key, c.region);
  key = await hmac("SHA-256", key, "s3");
  key = await hmac("SHA-256", key, "aws4_request");
  const sig = toHex(await hmac("SHA-256", key, toSign));
  const out = { ...h };
  delete out.host;
  out.authorization = `AWS4-HMAC-SHA256 Credential=${c.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${sig}`;
  return out;
}

// plugins/teambition/src/index.ts
var SMALL_UPLOAD = 20971520;
var src_default = defineDriver({
  manifest: {
    name: "teambition",
    displayName: "Teambition",
    version: "1.0.0",
    sdk: 1,
    description: "Teambition project files (China and international regions).",
    openlist: ["Teambition"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "region",
        label: "Region",
        type: "select",
        required: true,
        default: "china",
        options: [
          { label: "china", value: "china" },
          { label: "international", value: "international" }
        ]
      },
      { key: "cookie", label: "Cookie", type: "password", required: true, help: "Copy the `Cookie` request header from a logged-in teambition.com browser session." },
      { key: "projectId", label: "Project ID", type: "string", required: true, help: "The id in the project URL: `/project/<id>/works/…`." },
      { key: "rootFolderId", label: "Root folder id", type: "string", required: true, help: "Id of the project's root collection (from the URL `/works/<id>`)." },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "fileName",
        options: ["fileName", "fileSize", "updated", "created"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "Asc",
        options: ["Asc", "Desc"].map((v) => ({ label: v, value: v }))
      },
      { key: "useS3UploadMethod", label: "Use S3 upload method", type: "boolean", default: true }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const intl = () => c.region === "international";
    const site = () => intl() ? "https://us.teambition.com" : "https://www.teambition.com";
    const tcs = () => `https://${intl() ? "us-tcs" : "tcs"}.teambition.net`;
    async function request(pathname, method = "GET", body, query) {
      const u = new URL(site() + pathname);
      for (const [k, v] of Object.entries(query ?? {})) u.searchParams.set(k, v);
      const headers = { cookie: c.cookie };
      if (body !== void 0) headers["content-type"] = "application/json";
      const res = await ctx.fetch(u.toString(), { method, headers, body: body === void 0 ? void 0 : JSON.stringify(body) });
      const text = await res.text();
      if (!res.ok) {
        let message = text.slice(0, 300) || res.statusText;
        try {
          const e = JSON.parse(text);
          if (e.name) message = e.message || e.name;
        } catch {
        }
        throw errorFromStatus(res.status, message);
      }
      return text;
    }
    const requestJson = async (pathname, method = "GET", body, query) => {
      const t = await request(pathname, method, body, query);
      return t ? JSON.parse(t) : {};
    };
    async function pages(pathname, parentId, each) {
      for (let page = 1; ; page++) {
        const items = await requestJson(pathname, "GET", void 0, {
          _parentId: parentId,
          _projectId: c.projectId,
          order: (c.orderBy || "fileName") + (c.orderDirection || "Asc"),
          count: "50",
          page: String(page)
        });
        if (!Array.isArray(items) || items.length === 0) return;
        items.forEach(each);
      }
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const pre = (o) => o.isDir ? "/api/collections/" : "/api/works/";
    async function strikerAuth() {
      let token = "";
      if (intl()) {
        token = between(await request("/projects"), "strikerAuth&quot;:&quot;", "&quot;,&quot;phoneForLogin");
      } else {
        token = (await requestJson("/api/v2/users/me")).strikerAuth ?? "";
      }
      if (!token) throw new DriverError("UNAUTHORIZED", "could not obtain upload token (cookie expired?)");
      return token;
    }
    async function tcsFetch(url, init) {
      const res = await ctx.fetch(url, init);
      if (!res.ok) throw errorFromStatus(res.status, `upload failed: ${(await res.text()).slice(0, 300)}`);
      return res;
    }
    async function finishUpload(file, parentId) {
      const work = {
        fileKey: file.fileKey,
        fileName: file.fileName,
        fileType: file.fileType,
        fileSize: file.fileSize,
        fileCategory: file.fileCategory,
        imageWidth: file.imageWidth,
        imageHeight: file.imageHeight,
        involveMembers: [],
        source: file.source,
        visible: "members",
        _parentId: parentId
      };
      await request("/api/works", "POST", { works: [work], _parentId: parentId });
    }
    async function postUpload(name, mime, data, auth) {
      const form = new FormData();
      form.set("name", name);
      form.set("type", mime);
      form.set("size", String(data.byteLength));
      form.set("lastModifiedDate", chinaDate());
      form.set("file", new File([data], name, { type: mime }));
      return await (await tcsFetch(`${tcs()}/upload`, { method: "POST", headers: { authorization: auth }, body: form })).json();
    }
    async function chunkInit(name, size, auth) {
      const res = await tcsFetch(`${tcs()}/upload/chunk`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({ fileName: name, fileSize: size, lastUpdated: (/* @__PURE__ */ new Date()).toISOString() })
      });
      const r = await res.json();
      if (!r.fileKey || !r.chunks) throw new DriverError("UPSTREAM", "chunk upload session not created");
      return r;
    }
    const referer = () => intl() ? "https://us.teambition.com/" : "https://www.teambition.com/";
    async function chunkPart(fileKey, n, chunks, body, auth) {
      await tcsFetch(`${tcs()}/upload/chunk/${encodeURIComponent(fileKey)}?chunk=${n}&chunks=${chunks}`, {
        method: "POST",
        headers: { authorization: auth, "content-type": "application/octet-stream", referer: referer() },
        body
      });
    }
    async function chunkMerge(fileKey, auth) {
      await tcsFetch(`${tcs()}/upload/chunk/${encodeURIComponent(fileKey)}`, { method: "POST", headers: { authorization: auth } });
    }
    async function uploadToken(name, size, mime) {
      return requestJson("/api/awos/upload-token", "POST", {
        category: "work",
        fileName: name,
        fileSize: size,
        fileType: mime,
        payload: { involveMembers: [], visible: "members" },
        scope: "project:" + c.projectId
      });
    }
    function s3Target(t) {
      let ep = t.sdk.endpoint.replace(/\/+$/, "");
      if (!/^https?:\/\//.test(ep)) ep = "https://" + ep;
      const e = new URL(ep);
      const key = encodeKey(t.upload.Key);
      const url = t.sdk.s3ForcePathStyle ? `${e.origin}/${encodeURIComponent(t.upload.Bucket)}/${key}` : `${e.protocol}//${t.upload.Bucket}.${e.host}/${key}`;
      const cr = t.sdk.credentials;
      return { url, creds: { accessKeyId: cr.accessKeyId, secretAccessKey: cr.secretAccessKey, sessionToken: cr.sessionToken, region: t.sdk.region || "us-east-1" } };
    }
    async function s3(method, url, creds, headers, body) {
      const res = await ctx.fetch(url, { method, headers: await signS3(method, url, headers, creds), body });
      if (!res.ok) {
        const text = await res.text();
        throw errorFromStatus(res.status, `S3 upload failed: ${xmlTag(text, "Message") || xmlTag(text, "Code") || text.slice(0, 300)}`);
      }
      return res;
    }
    const objHeaders = (t) => {
      const h = {};
      if (t.upload.ContentType) h["content-type"] = t.upload.ContentType;
      if (t.upload.ContentDisposition) h["content-disposition"] = t.upload.ContentDisposition;
      return h;
    };
    async function s3Finish(token, parentId) {
      await request("/api/works", "POST", { fileTokens: [token], involveMembers: [], visible: "members", works: [], _parentId: parentId });
    }
    const stateKey = (uploadId) => `upload:${uploadId}`;
    const driver = {
      async init() {
        await request("/api/v2/roles");
      },
      async root() {
        return { id: c.rootFolderId, name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        const parentId = id(dir);
        await pages("/api/collections", parentId, (col) => {
          if (!col.title) return;
          out.push({ id: col._id, name: col.title, size: 0, isDir: true, modified: time(col.updated) });
        });
        await pages("/api/works", parentId, (w) => {
          out.push({
            id: w._id,
            name: w.fileName,
            size: w.fileSize ?? 0,
            isDir: false,
            modified: time(w.updated),
            mime: mimeFromName(w.fileName),
            thumb: w.thumbnail || void 0,
            extra: { downloadUrl: w.downloadUrl ?? "" }
          });
        });
        return out;
      },
      async link(file) {
        let url = file.extra?.downloadUrl ?? "";
        if (!url) throw new DriverError("NOT_FOUND", "file has no download url");
        const res = await ctx.fetch(url, { redirect: "manual" });
        await res.body?.cancel();
        if (res.status === 302) url = res.headers.get("location") || url;
        return { url };
      },
      async mkdir(parent, name) {
        await request("/api/collections", "POST", {
          objectType: "collection",
          _projectId: c.projectId,
          _creatorId: "",
          created: "",
          updated: "",
          title: name,
          color: "blue",
          description: "",
          workCount: 0,
          collectionType: "",
          recentWorks: [],
          _parentId: id(parent),
          subCount: null
        });
      },
      async move(obj, dst) {
        await request(pre(obj) + id(obj) + "/move", "PUT", { _parentId: id(dst) });
      },
      async rename(obj, newName) {
        await request(pre(obj) + id(obj), "PUT", obj.isDir ? { title: newName } : { fileName: newName });
      },
      async copy(obj, dst) {
        await request(pre(obj) + id(obj) + "/fork", "PUT", { _parentId: id(dst) });
      },
      async remove(obj) {
        await request(pre(obj) + id(obj) + "/archive", "POST");
      },
      async put(dir, file) {
        const mime = file.mime || mimeFromName(file.name);
        if (c.useS3UploadMethod !== false) {
          const { body: body2, size: size2 } = await fileBody(file);
          const t = await uploadToken(file.name, size2, mime);
          const { url, creds } = s3Target(t);
          await s3("PUT", url, creds, { ...objHeaders(t), "content-length": String(size2) }, body2);
          return s3Finish(t.token, id(dir));
        }
        const auth = await strikerAuth();
        const { body, size } = await fileBody(file);
        if (size <= SMALL_UPLOAD) {
          return finishUpload(await postUpload(file.name, mime, await new Response(body).arrayBuffer(), auth), id(dir));
        }
        const s = await chunkInit(file.name, size, auth);
        let n = 0;
        for await (const chunk of chunkStream(new Response(body).body, s.chunkSize)) {
          n++;
          await chunkPart(s.fileKey, n, s.chunks, chunk, auth);
        }
        await chunkMerge(s.fileKey, auth);
        return finishUpload(s, id(dir));
      },
      multipart: {
        async init(_dir, name, size, mime) {
          const uploadId = crypto.randomUUID();
          let session;
          let partSize;
          if (c.useS3UploadMethod !== false) {
            const t = await uploadToken(name, size, mime || mimeFromName(name));
            const { url, creds } = s3Target(t);
            const xml = await (await s3("POST", url + "?uploads", creds, objHeaders(t))).text();
            const s3Id = xmlTag(xml, "UploadId").replace(/&amp;/g, "&");
            if (!s3Id) throw new DriverError("UPSTREAM", "no UploadId in response");
            session = { kind: "s3", url, uploadId: s3Id, creds, token: t.token };
            partSize = 20 * 1024 * 1024;
          } else {
            const auth = await strikerAuth();
            const s = await chunkInit(name, size, auth);
            session = { kind: "chunk", auth, file: s, chunks: s.chunks };
            partSize = s.chunkSize;
          }
          await ctx.state.set(stateKey(uploadId), session, 86400);
          return { uploadId, partSize };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const s = await ctx.state.get(stateKey(uploadId));
          if (!s) throw new DriverError("NOT_FOUND", "upload session expired");
          const fl = await sizedBody(body, size);
          if (s.kind === "s3") {
            const u = `${s.url}?partNumber=${partNumber}&uploadId=${encodeURIComponent(s.uploadId)}`;
            const res = await s3("PUT", u, s.creds, { "content-length": String(size) }, fl.body);
            const etag = res.headers.get("etag");
            if (!etag) throw new DriverError("UPSTREAM", "no ETag for uploaded part");
            return { etag };
          }
          await chunkPart(s.file.fileKey, partNumber, s.chunks, fl.body, s.auth);
          return { etag: String(partNumber) };
        },
        async complete(dir, _name, uploadId, parts) {
          const s = await ctx.state.get(stateKey(uploadId));
          if (!s) throw new DriverError("NOT_FOUND", "upload session expired");
          if (s.kind === "s3") {
            const xml = `<CompleteMultipartUpload>${[...parts].sort((a, b) => a.partNumber - b.partNumber).map((x) => `<Part><PartNumber>${x.partNumber}</PartNumber><ETag>${escapeXml(x.etag)}</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
            const res = await s3("POST", `${s.url}?uploadId=${encodeURIComponent(s.uploadId)}`, s.creds, { "content-type": "application/xml" }, xml);
            const text = await res.text();
            if (/<Error>/.test(text)) throw new DriverError("UPSTREAM", xmlTag(text, "Message") || "complete failed");
            await s3Finish(s.token, id(dir));
          } else {
            await chunkMerge(s.file.fileKey, s.auth);
            await finishUpload(s.file, id(dir));
          }
          await ctx.state.delete(stateKey(uploadId));
        },
        async abort(_dir, _name, uploadId) {
          const s = await ctx.state.get(stateKey(uploadId));
          await ctx.state.delete(stateKey(uploadId));
          if (s?.kind === "s3") await s3("DELETE", `${s.url}?uploadId=${encodeURIComponent(s.uploadId)}`, s.creds, {});
        }
      }
    };
    return driver;
  }
});
function between(str, start, end) {
  const n = str.indexOf(start);
  if (n === -1) return "";
  const rest = str.slice(n + start.length);
  const m = rest.indexOf(end);
  return m === -1 ? "" : rest.slice(0, m);
}
function time(s) {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) && t > 0 ? t : void 0;
}
function chinaDate() {
  const d = new Date(Date.now() + 8 * 36e5);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const p = (n) => String(n).padStart(2, "0");
  return `${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${p(d.getUTCDate())} ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} GMT+0800 (中国标准时间)`;
}
function xmlTag(xml, name) {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml);
  return m ? m[1] : "";
}
function escapeXml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// entry.js
src_default.manifest.texts = { "zh": { "Teambition project files (China and international regions).": "Teambition 项目文件（中国版和国际版）。", "Region": "区域", "china": "中国版", "international": "国际版", "Copy the `Cookie` request header from a logged-in teambition.com browser session.": "从已登录 teambition.com 的浏览器中复制 `Cookie` 请求头。", "Project ID": "项目 ID", "The id in the project URL: `/project/<id>/works/…`.": "项目网址中的 ID：`/project/<id>/works/…`。", "Root folder id": "根文件夹 ID", "Id of the project's root collection (from the URL `/works/<id>`).": "项目根目录的 ID（来自网址 `/works/<id>`）。", "Order by": "排序依据", "fileName": "文件名", "fileSize": "文件大小", "updated": "更新时间", "created": "创建时间", "Order direction": "排序方向", "Asc": "升序", "Desc": "降序", "Use S3 upload method": "使用 S3 上传方式" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
