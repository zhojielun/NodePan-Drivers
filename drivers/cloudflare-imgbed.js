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

// plugins/cloudflare-imgbed/src/form.ts
var enc2 = new TextEncoder();
var escapeQuotes = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
async function multipartFileBody(file, fields = [], fieldName = "file") {
  let stream = file.stream;
  let size = file.size;
  if (size < 0) {
    const buf = await new Response(stream).arrayBuffer();
    size = buf.byteLength;
    stream = new Response(buf).body;
  }
  const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
  let head = "";
  for (const [k, v] of fields) head += `--${boundary}\r
Content-Disposition: form-data; name="${escapeQuotes(k)}"\r
\r
${v}\r
`;
  head += `--${boundary}\r
Content-Disposition: form-data; name="${escapeQuotes(fieldName)}"; filename="${escapeQuotes(file.name)}"\r
Content-Type: application/octet-stream\r
\r
`;
  const headBytes = enc2.encode(head);
  const tailBytes = enc2.encode(`\r
--${boundary}--\r
`);
  const fl = new FixedLengthStream(headBytes.length + size + tailBytes.length);
  const writer = fl.writable.getWriter();
  (async () => {
    await writer.write(headBytes);
    const reader = stream.getReader();
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      await writer.write(value);
    }
    await writer.write(tailBytes);
    await writer.close();
  })().catch((e) => writer.abort(e).catch(() => {
  }));
  return { body: fl.readable, contentType: `multipart/form-data; boundary=${boundary}`, fileSize: size };
}

// plugins/cloudflare-imgbed/src/index.ts
var LIST_API = "/api/manage/list";
var DELETE_API = "/api/manage/delete";
var UPLOAD_API = "/upload";
var LIST_PAGE_SIZE = 1e3;
var DIRECT_THRESHOLD = 20 * 1024 * 1024;
var CHUNK_SIZE = 5 * 1024 * 1024;
var CHUNKED_TYPES = /* @__PURE__ */ new Set(["telegram", "cfr2", "s3", "discord"]);
var VDIR_KEY = "virtualDirs";
var PUBLIC_PREFIX_KEY = "publicUrlPrefix";
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function getInt(m, ...keys) {
  for (const k of keys) {
    if (k in m) {
      const v = m[k];
      if (typeof v === "number") return Math.trunc(v);
      if (typeof v === "string") return parseInt(v, 10) || 0;
      return 0;
    }
  }
  return 0;
}
var baseName = (p) => p.slice(p.lastIndexOf("/") + 1);
var parentOf = (p) => {
  const i = p.lastIndexOf("/");
  return i <= 0 ? "/" : p.slice(0, i);
};
var src_default = defineDriver({
  manifest: {
    name: "cloudflare-imgbed",
    displayName: "CloudFlare ImgBed",
    version: "1.0.0",
    sdk: 1,
    description: "Files hosted on a CloudFlare-ImgBed image hosting instance.",
    openlist: ["cloudflare_imgbed"],
    capabilities: { mkdir: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootPath", label: "Root path", type: "string", default: "/" },
      { key: "address", label: "Address", type: "url", required: true, placeholder: "https://img.example.com", help: "Backend API address of the image hosting service." },
      { key: "token", label: "Token", type: "password", required: true, help: "Authentication token (API token from the ImgBed admin panel)." },
      { key: "smallChannelName", label: "Small channel name", type: "string", help: "Channel name for regular files (typically <20MB)." },
      { key: "largeChannelName", label: "Large channel name", type: "string", help: "Channel name for large files." },
      {
        key: "largeChannelType",
        label: "Large channel type",
        type: "select",
        default: "",
        options: [
          { label: "(none)", value: "" },
          { label: "huggingface", value: "huggingface" },
          { label: "telegram", value: "telegram" },
          { label: "cfr2", value: "cfr2" },
          { label: "s3", value: "s3" },
          { label: "discord", value: "discord" }
        ],
        help: "telegram/cfr2/s3/discord use chunked upload (required for files over ~100 MB); others use a standard upload to the large channel."
      },
      { key: "uploadThread", label: "Upload threads", type: "number", default: 3, help: "Kept for OpenList compatibility; uploads here are sequential." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.address ?? "").replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "address is required");
    const rootPath = normalizePath(c.rootPath || "/");
    const full = (p) => normalizePath(rootPath + "/" + (p ?? "/"));
    const auth = { authorization: `Bearer ${c.token}` };
    async function request(method, path, opts = {}) {
      let url = address + path;
      if (opts.query) url += "?" + new URLSearchParams(opts.query).toString();
      const headers = { ...auth, accept: "application/json" };
      let body;
      if (opts.form) {
        headers["content-type"] = "application/x-www-form-urlencoded";
        body = new URLSearchParams(opts.form).toString();
      } else if (opts.json !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(opts.json);
      }
      for (let i = 0; i < 3; i++) {
        let res;
        try {
          res = await ctx.fetch(url, { method, headers, body });
        } catch (e) {
          if (i < 2) {
            await sleep((i + 1) * 1e3);
            continue;
          }
          throw new DriverError("UPSTREAM", e.message);
        }
        if (res.status === 429) {
          await res.body?.cancel();
          await sleep((i + 1) * 2e3);
          continue;
        }
        const text = await res.text();
        let data;
        try {
          data = text ? JSON.parse(text) : void 0;
        } catch {
          data = void 0;
        }
        if (data && typeof data === "object" && !Array.isArray(data)) {
          const { error, message } = data;
          const msg = typeof error === "string" && error || typeof message === "string" && message || "";
          if (msg) throw res.ok ? new DriverError("UPSTREAM", `API error: ${msg}`) : errorFromStatus(res.status, `API error: ${msg}`);
        }
        if (!res.ok) throw errorFromStatus(res.status, `HTTP ${res.status}`);
        return data;
      }
      throw new DriverError("RATE_LIMITED", "max retries exceeded");
    }
    async function virtualDirs() {
      return await ctx.state.get(VDIR_KEY) ?? [];
    }
    async function settleVirtual(dirPath) {
      const set = new Set(await virtualDirs());
      let key = dirPath;
      let changed = false;
      while (set.delete(key)) {
        changed = true;
        key = parentOf(key);
      }
      if (changed) await ctx.state.set(VDIR_KEY, [...set]);
    }
    async function finishUpload(resp, dirPath) {
      if (!resp?.length || !resp[0].src) throw new DriverError("UPSTREAM", "no src returned");
      if (resp[0].publicUrl) {
        try {
          const u = new URL(resp[0].publicUrl);
          const prefix = `${u.protocol}//${u.host}`;
          if (prefix !== await ctx.state.get(PUBLIC_PREFIX_KEY)) await ctx.state.set(PUBLIC_PREFIX_KEY, prefix);
        } catch {
        }
      }
      await settleVirtual(dirPath);
    }
    async function standardUpload(dirPath, file) {
      let channel = c.smallChannelName;
      if (file.size >= DIRECT_THRESHOLD) channel = c.largeChannelName;
      if (!channel) throw new DriverError("INVALID_CONFIG", "channel name not configured");
      const qs = new URLSearchParams({ returnFormat: "default", channelName: channel, uploadFolder: dirPath, autoRetry: "true" });
      const form = await multipartFileBody(file);
      const res = await ctx.fetch(`${address}${UPLOAD_API}?${qs}`, {
        method: "POST",
        headers: { ...auth, "content-type": form.contentType },
        body: form.body
      });
      const text = await res.text();
      if (res.status !== 200) throw errorFromStatus(res.status, `upload failed: ${text.slice(0, 300)}`);
      await finishUpload(JSON.parse(text), dirPath);
    }
    async function chunkInit(name, size, mime) {
      const type = c.largeChannelType;
      const channel = c.largeChannelName;
      if (!CHUNKED_TYPES.has(type)) {
        throw new DriverError("INVALID_CONFIG", "chunked upload needs large channel type telegram, cfr2, s3 or discord");
      }
      if (!channel) throw new DriverError("INVALID_CONFIG", "channel name not configured for chunked upload");
      const total = Math.max(1, Math.ceil(size / CHUNK_SIZE));
      const r = await request("POST", UPLOAD_API, {
        query: { initChunked: "true", uploadChannel: type, channelName: channel },
        form: { originalFileName: name, originalFileType: mime, totalChunks: String(total) }
      });
      if (!r?.success || !r.uploadId) throw new DriverError("UPSTREAM", "initChunked returned no uploadId");
      return { id: r.uploadId, total, type, channel, mime };
    }
    async function chunkPart(s, name, index, stream, size) {
      const form = await multipartFileBody({ name, size, stream }, [
        ["uploadId", s.id],
        ["chunkIndex", String(index)],
        ["totalChunks", String(s.total)],
        ["originalFileName", name],
        ["originalFileType", s.mime]
      ]);
      const qs = new URLSearchParams({ chunked: "true", uploadChannel: s.type, channelName: s.channel });
      const res = await ctx.fetch(`${address}${UPLOAD_API}?${qs}`, {
        method: "POST",
        headers: { ...auth, "content-type": form.contentType },
        body: form.body
      });
      if (res.status !== 200) {
        const text = await res.text();
        throw errorFromStatus(res.status, `chunk ${index} upload failed: ${text.slice(0, 300)}`);
      }
      await res.body?.cancel();
    }
    async function chunkMerge(s, dirPath, name) {
      const resp = await request("POST", UPLOAD_API, {
        query: { chunked: "true", merge: "true", uploadChannel: s.type, channelName: s.channel, returnFormat: "default", uploadFolder: dirPath },
        form: { uploadId: s.id, totalChunks: String(s.total), originalFileName: name, originalFileType: s.mime }
      });
      await finishUpload(resp, dirPath);
    }
    const driver = {
      async init() {
        await request("GET", LIST_API, { query: { start: "0", count: "1", dir: "/" } });
      },
      async list(dir) {
        const dirPath = full(dir.path);
        const dirSeen = /* @__PURE__ */ new Set();
        const fileSeen = /* @__PURE__ */ new Set();
        const out = [];
        for (let start = 0; ; start += LIST_PAGE_SIZE) {
          const r = await request("GET", LIST_API, {
            query: { dir: dirPath, start: String(start), count: String(LIST_PAGE_SIZE) }
          });
          const dirs = r?.directories ?? [];
          const files = r?.files ?? [];
          if (!dirs.length && !files.length) break;
          for (const raw of dirs) {
            const p = "/" + raw.replace(/\/+$/, "");
            if (dirSeen.has(p)) continue;
            dirSeen.add(p);
            out.push({ name: baseName(p), size: 0, isDir: true });
          }
          for (const item of files) {
            if (fileSeen.has(item.name)) continue;
            fileSeen.add(item.name);
            const name = baseName(item.name.replace(/\/+$/, ""));
            const m = item.metadata ?? {};
            const ts = getInt(m, "TimeStamp");
            out.push({
              name,
              size: getInt(m, "FileSizeBytes", "File-Size"),
              isDir: false,
              modified: ts > 0 ? ts : void 0,
              mime: mimeFromName(name)
            });
          }
          if (dirs.length + files.length < LIST_PAGE_SIZE) break;
        }
        for (const v of await virtualDirs()) {
          if (parentOf(v) !== dirPath || v === dirPath || dirSeen.has(v)) continue;
          out.push({ name: baseName(v), size: 0, isDir: true, extra: { virtual: true } });
        }
        return out;
      },
      async link(file) {
        const p = encodePath(full(file.path));
        const prefix = await ctx.state.get(PUBLIC_PREFIX_KEY);
        return { url: prefix ? prefix + p : `${address}/file${p}` };
      },
      async mkdir(parent, name) {
        const p = full(normalizePath((parent.path ?? "/") + "/" + name));
        const set = new Set(await virtualDirs());
        set.add(p);
        await ctx.state.set(VDIR_KEY, [...set]);
        return { name, size: 0, isDir: true, extra: { virtual: true } };
      },
      async remove(obj) {
        const p = full(obj.path);
        if (obj.extra?.virtual) {
          const set = new Set(await virtualDirs());
          set.delete(p);
          await ctx.state.set(VDIR_KEY, [...set]);
          return;
        }
        await request("POST", DELETE_API + encodePath(p), { query: { folder: String(obj.isDir) } });
      },
      async put(dir, file) {
        const dirPath = full(dir.path);
        if (file.size >= DIRECT_THRESHOLD && CHUNKED_TYPES.has(c.largeChannelType)) {
          const { body, size } = await fileBody(file);
          const mime = file.mime || mimeFromName(file.name);
          const s = await chunkInit(file.name, size, mime);
          let i = 0;
          for await (const chunk of chunkStream(new Response(body).body, CHUNK_SIZE)) {
            await chunkPart(s, file.name, i++, new Response(chunk).body, chunk.byteLength);
          }
          await chunkMerge(s, dirPath, file.name);
          return;
        }
        await standardUpload(dirPath, file);
      },
      // uploadId = JSON ChunkSession. Parts are 5 MiB, uploaded in order.
      multipart: {
        async init(_dir, name, size, mime) {
          const s = await chunkInit(name, size, mime || mimeFromName(name));
          return { uploadId: JSON.stringify(s), partSize: CHUNK_SIZE };
        },
        async part(_dir, name, uploadId, partNumber, body, size) {
          await chunkPart(JSON.parse(uploadId), name, partNumber - 1, body, size);
          return { etag: String(partNumber) };
        },
        async complete(dir, name, uploadId) {
          await chunkMerge(JSON.parse(uploadId), full(dir.path), name);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "CloudFlare ImgBed": "CloudFlare ImgBed 图床", "Files hosted on a CloudFlare-ImgBed image hosting instance.": "存放在 CloudFlare-ImgBed 图床实例上的文件。", "Root path": "根路径", "Address": "地址", "Backend API address of the image hosting service.": "图床服务的后端 API 地址。", "Token": "令牌", "Authentication token (API token from the ImgBed admin panel).": "认证令牌（ImgBed 管理面板中的 API Token）。", "Small channel name": "小文件渠道名称", "Channel name for regular files (typically <20MB).": "普通文件使用的渠道名称（通常小于 20 MB）。", "Large channel name": "大文件渠道名称", "Channel name for large files.": "大文件使用的渠道名称。", "Large channel type": "大文件渠道类型", "telegram/cfr2/s3/discord use chunked upload (required for files over ~100 MB); others use a standard upload to the large channel.": "telegram/cfr2/s3/discord 使用分片上传（约 100 MB 以上的文件必须使用）；其他类型以普通方式上传到大文件渠道。", "(none)": "（不指定）", "Upload threads": "上传线程数", "Kept for OpenList compatibility; uploads here are sequential.": "为兼容 OpenList 保留；此处按顺序上传。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
