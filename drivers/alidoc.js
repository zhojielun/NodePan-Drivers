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
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/alidoc/src/oss.ts
function ossOrigin(endpoint, bucket, cname) {
  const u = new URL(/^https?:\/\//.test(endpoint) ? endpoint : `https://${endpoint}`);
  return cname ? `${u.protocol}//${u.host}` : `${u.protocol}//${bucket}.${u.host}`;
}
var encodeKey = (k) => k.split("/").map(encodeURIComponent).join("/");
async function ossFetch(f, c, method, sub, init = {}) {
  const date = (/* @__PURE__ */ new Date()).toUTCString();
  const ct = init.contentType ?? "";
  const ossHeaders = `x-oss-security-token:${c.securityToken}
`;
  const sorted = [...sub].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const subStr = sorted.map(([k, v]) => v === null ? k : `${k}=${v}`).join("&");
  const resource = `/${c.bucket}/${c.objectKey}${subStr ? `?${subStr}` : ""}`;
  const toSign = `${method}

${ct}
${date}
${ossHeaders}${resource}`;
  const sig = toBase64(await hmac("SHA-1", c.accessKeySecret, toSign));
  const headers = {
    authorization: `OSS ${c.accessKeyId}:${sig}`,
    date,
    "x-oss-security-token": c.securityToken
  };
  if (ct) headers["content-type"] = ct;
  if (init.length !== void 0) headers["content-length"] = String(init.length);
  const qs = sorted.map(([k, v]) => v === null ? encodeURIComponent(k) : `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
  const res = await f(`${c.origin}/${encodeKey(c.objectKey)}${qs ? `?${qs}` : ""}`, { method, headers, body: init.body });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    const code = /<Code>([^<]*)<\/Code>/.exec(text)?.[1] ?? "";
    throw new DriverError(res.status === 403 ? "FORBIDDEN" : "UPSTREAM", `OSS ${method} failed: HTTP ${res.status} ${code || text}`);
  }
  return res;
}
async function putObject(f, c, body, length) {
  await (await ossFetch(f, c, "PUT", [], { body, length })).body?.cancel();
}
async function initMultipart(f, c) {
  const text = await (await ossFetch(f, c, "POST", [["sequential", null], ["uploads", null]])).text();
  const id = /<UploadId>([^<]*)<\/UploadId>/.exec(text)?.[1];
  if (!id) throw new DriverError("UPSTREAM", "OSS did not return an upload id");
  return id;
}
async function uploadPart(f, c, uploadId, partNumber, body, length) {
  const res = await ossFetch(f, c, "PUT", [["partNumber", String(partNumber)], ["uploadId", uploadId]], { body, length });
  await res.body?.cancel();
  const etag = res.headers.get("etag");
  if (!etag) throw new DriverError("UPSTREAM", "OSS did not return a part ETag");
  return etag;
}
var xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
async function completeMultipart(f, c, uploadId, parts) {
  const xml = "<CompleteMultipartUpload>" + [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${xmlEscape(p.etag)}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
  const body = new TextEncoder().encode(xml);
  await (await ossFetch(f, c, "POST", [["uploadId", uploadId]], { body, contentType: "application/xml", length: body.length })).body?.cancel();
}
async function abortMultipart(f, c, uploadId) {
  await (await ossFetch(f, c, "DELETE", [["uploadId", uploadId]])).body?.cancel();
}

// plugins/alidoc/src/index.ts
var API = "https://alidocs.dingtalk.com";
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var MULTIPART_THRESHOLD = 16 * 1024 * 1024;
var DEFAULT_PART = 100 * 1024;
var MAX_PARTS = 1e4;
var MIN_PART = 16 * 1024 * 1024;
var MAX_PART = 90 * 1024 * 1024;
var calcPartSize = (size, min) => {
  let part = min && min > 0 ? min : DEFAULT_PART;
  if (size > 0) part = Math.max(part, Math.ceil(size / MAX_PARTS));
  return part;
};
var src_default = defineDriver({
  manifest: {
    name: "alidoc",
    displayName: "钉钉文档",
    version: "1.0.0",
    sdk: 1,
    description: "DingTalk Docs (钉钉文档 / alidocs.dingtalk.com) file space via the web API.",
    openlist: ["AliDoc"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "rootFolderId",
        label: "根目录 ID",
        type: "string",
        required: true,
        help: "文件夹的 dentryUuid（打开文件夹后从网址 `alidocs.dingtalk.com/i/nodes/<id>` 获取）。"
      },
      { key: "cookie", label: "Cookie", type: "text", secret: true, required: true, help: "钉钉文档网页 Cookie" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const cookie = () => (c.cookie ?? "").trim();
    function check(res, r) {
      const msg = r?.message || r?.msg || "";
      if (!res.ok) throw errorFromStatus(res.status, msg || `http error: ${res.status}`);
      if (!r?.isSuccess || r.status !== 200) {
        const st = r?.status ?? 0;
        throw st >= 400 && st < 500 ? errorFromStatus(st, msg || "request failed") : new DriverError("UPSTREAM", msg || "request failed");
      }
    }
    async function api(method, path, opts = {}) {
      const u = new URL(API + path);
      for (const [k, v] of Object.entries(opts.query ?? {})) u.searchParams.set(k, v);
      const headers = {
        cookie: cookie(),
        accept: "application/json, text/plain, */*",
        referer: API + "/",
        origin: API,
        "user-agent": UA
      };
      if (opts.body !== void 0) headers["content-type"] = "application/json";
      const res = await ctx.fetch(u.toString(), { method, headers, body: opts.body === void 0 ? void 0 : JSON.stringify(opts.body) });
      const text = await res.text();
      let data;
      try {
        data = text ? JSON.parse(text) : void 0;
      } catch {
        if (res.ok) throw new DriverError("UNAUTHORIZED", "unexpected non-JSON response (cookie expired?)");
      }
      check(res, data);
      return data.data;
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const toObj = (d) => {
      const isDir = d.dentryType === "folder";
      return {
        id: d.dentryUuid,
        name: d.name,
        size: d.fileSize ?? 0,
        isDir,
        modified: d.updatedTime && d.updatedTime > 0 ? d.updatedTime : void 0,
        created: d.createdTime && d.createdTime > 0 ? d.createdTime : void 0,
        mime: isDir ? void 0 : mimeFromName(d.name)
      };
    };
    async function uploadInfo(parent, name, size, multipart) {
      const info = await api("POST", "/box/api/v2/file/uploadinfo", {
        body: {
          uploadType: "STS_SIGNATURE",
          supportUploadTypes: ["STS_SIGNATURE", "HTTP_TO_CENTER"],
          parentDentryUuid: parent,
          fileSize: size,
          name,
          multipart
        }
      });
      if (!info?.stsSignatureInfo?.bucket?.trim()) throw new DriverError("UPSTREAM", "empty upload bucket");
      return info;
    }
    function creds(info) {
      const sts = info.stsSignatureInfo;
      const objectKey = sts.objectKey?.trim() || info.uploadKey?.trim();
      if (!objectKey) throw new DriverError("UPSTREAM", "empty upload object key");
      let endpoint = sts.endPoint?.trim() ?? "";
      let cname = false;
      if (!endpoint) {
        endpoint = sts.cname?.trim() || sts.accelerateCname?.trim() || "";
        cname = true;
      }
      if (!endpoint) throw new DriverError("UPSTREAM", "empty upload endpoint");
      return {
        origin: ossOrigin(endpoint, sts.bucket, cname),
        bucket: sts.bucket,
        objectKey,
        accessKeyId: sts.accessKeyId,
        accessKeySecret: sts.accessKeySecret,
        securityToken: sts.accessToken
      };
    }
    async function commit(parent, name, size, uploadKey) {
      if (!uploadKey?.trim()) throw new DriverError("UPSTREAM", "empty upload key");
      await api("POST", "/box/api/v2/file/commit", {
        body: {
          parentDentryUuid: parent,
          uploadKey: uploadKey.trim(),
          fileSize: size,
          name,
          toPrevDentryUuid: null,
          toNextDentryUuid: null,
          batchId: crypto.randomUUID(),
          batchUploadType: 1,
          batchParentDentryUuid: parent
        }
      });
    }
    async function prepare(parent, name, size) {
      let multipart = size > MULTIPART_THRESHOLD;
      let info = await uploadInfo(parent, name, size, multipart);
      if (!multipart && size > calcPartSize(size, info.fileUploadProtocolConfig?.minPartSize)) {
        multipart = true;
        info = await uploadInfo(parent, name, size, true);
      }
      return { info, multipart };
    }
    const partSizeFor = (size, info) => Math.min(MAX_PART, Math.max(MIN_PART, calcPartSize(size, info.fileUploadProtocolConfig?.minPartSize)));
    const driver = {
      async init() {
        if (!cookie()) throw new DriverError("INVALID_CONFIG", "cookie is empty");
        if (!c.rootFolderId?.trim()) throw new DriverError("INVALID_CONFIG", "root folder id is empty");
        await api("GET", "/portal/api/v1/mine/info");
      },
      async root() {
        return { id: c.rootFolderId.trim(), name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const r = await api("GET", "/box/api/v2/dentry/list", {
          query: {
            dentryUuid: id(dir),
            withParentAncestors: "true",
            orderType: "SORT_KEY",
            sortType: "desc",
            listDentrySource: "2",
            pageSize: "1000"
          }
        });
        return (r?.children ?? []).filter((d) => d.dentryUuid?.trim() && d.name?.trim()).map(toObj);
      },
      async link(file) {
        if (file.isDir) throw new DriverError("NOT_SUPPORTED", "alidoc does not support directory links");
        const r = await api("GET", "/box/api/v2/file/download", {
          query: {
            dentryUuid: id(file),
            version: "1",
            supportDownloadTypes: "URL_PRE_SIGNATURE,HTTP_TO_CENTER",
            downloadType: "URL_PRE_SIGNATURE"
          }
        });
        const url = r?.ossUrlPreSignatureInfo?.preSignUrls?.[0];
        if (!url) throw new DriverError("UPSTREAM", "empty download url");
        return { url, headers: { "User-Agent": UA, Referer: API + "/" }, expiresAt: Date.now() + 5 * 6e4 };
      },
      async mkdir(parent, name) {
        await api("POST", "/box/api/v2/dentry/createfolder", {
          body: { dentryType: "folder", name, parentDentryUuid: id(parent), conflictHandleStrategy: "auto_rename" }
        });
      },
      async move(obj, dst) {
        await api("POST", "/box/api/v2/dentry/move", { body: { targetParentDentryUuid: id(dst), sourceDentryUuid: id(obj), operateFrom: 1 } });
      },
      async rename(obj, newName) {
        await api("POST", "/box/api/v2/dentry/rename", { body: { dentryUuid: id(obj), name: newName } });
      },
      async copy(obj, dst) {
        await api("POST", "/box/api/v2/dentry/copy", {
          body: { sourceDentryUuid: id(obj), targetParentDentryUuid: id(dst), operateFrom: 1, onlyCopyMeta: false }
        });
      },
      async remove(obj) {
        await api("POST", "/box/api/v1/dentry/recycle", { body: { dentryUuid: id(obj) } });
      },
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        const parent = id(dir);
        const { info, multipart } = await prepare(parent, file.name, size);
        const cr = creds(info);
        if (!multipart) {
          await putObject(ctx.fetch, cr, body, size);
        } else {
          const ossId = await initMultipart(ctx.fetch, cr);
          const parts = [];
          try {
            let n = 0;
            for await (const chunk of chunkStream(new Response(body).body, partSizeFor(size, info))) {
              n++;
              parts.push({ partNumber: n, etag: await uploadPart(ctx.fetch, cr, ossId, n, chunk, chunk.byteLength) });
            }
            await completeMultipart(ctx.fetch, cr, ossId, parts);
          } catch (e) {
            await abortMultipart(ctx.fetch, cr, ossId).catch(() => {
            });
            throw e;
          }
        }
        await commit(parent, file.name, size, info.uploadKey);
      },
      // uploadId = random key of an MpState kept in ctx.state.
      multipart: {
        async init(dir, name, size) {
          const parent = id(dir);
          const info = await uploadInfo(parent, name, size, true);
          const cr = creds(info);
          const ossUploadId = await initMultipart(ctx.fetch, cr);
          const uploadId = crypto.randomUUID();
          const st = { creds: cr, ossUploadId, uploadKey: info.uploadKey, parent, name, size };
          await ctx.state.set(`mp:${uploadId}`, st, 86400);
          return { uploadId, partSize: partSizeFor(size, info) };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const st = await ctx.state.get(`mp:${uploadId}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          const fl = await sizedBody(body, size);
          return { etag: await uploadPart(ctx.fetch, st.creds, st.ossUploadId, partNumber, fl.body, size) };
        },
        async complete(_dir, _name, uploadId, parts) {
          const st = await ctx.state.get(`mp:${uploadId}`);
          if (!st) throw new DriverError("NOT_FOUND", "upload session expired");
          await completeMultipart(ctx.fetch, st.creds, st.ossUploadId, parts);
          await commit(st.parent, st.name, st.size, st.uploadKey);
          await ctx.state.delete(`mp:${uploadId}`);
        },
        async abort(_dir, _name, uploadId) {
          const st = await ctx.state.get(`mp:${uploadId}`);
          if (!st) return;
          await abortMultipart(ctx.fetch, st.creds, st.ossUploadId).catch(() => {
          });
          await ctx.state.delete(`mp:${uploadId}`);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "DingTalk Docs (钉钉文档 / alidocs.dingtalk.com) file space via the web API.": "通过网页版 API 访问钉钉文档（alidocs.dingtalk.com）的文件空间。" }, "en": { "钉钉文档": "DingTalk Docs", "DingTalk Docs (钉钉文档 / alidocs.dingtalk.com) file space via the web API.": "DingTalk Docs (alidocs.dingtalk.com) file space via the web API.", "根目录 ID": "Root folder ID", "文件夹的 dentryUuid（打开文件夹后从网址 `alidocs.dingtalk.com/i/nodes/<id>` 获取）。": "The folder's dentryUuid (open the folder and take it from the URL: `alidocs.dingtalk.com/i/nodes/<id>`).", "钉钉文档网页 Cookie": "Cookie of the DingTalk Docs web app" } };
var entry_default = src_default;
export {
  entry_default as default
};
