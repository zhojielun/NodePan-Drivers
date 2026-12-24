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

// plugins/misskey/src/index.ts
var PAGE = 100;
var enc2 = new TextEncoder();
var time = (s) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : void 0;
};
var fileObj = (f) => ({
  id: f.id,
  name: f.name,
  size: f.size ?? 0,
  isDir: false,
  created: time(f.createdAt),
  mime: f.type || mimeFromName(f.name),
  thumb: f.thumbnailUrl || void 0,
  hash: f.md5 ? { md5: f.md5 } : void 0
});
var folderObj = (f) => ({ id: f.id, name: f.name, size: 0, isDir: true, created: time(f.createdAt) });
var folderId = (dir) => dir.id ? dir.id : null;
var src_default = defineDriver({
  manifest: {
    name: "misskey",
    displayName: "Misskey",
    version: "1.0.0",
    sdk: 1,
    description: "Misskey drive of an account on any Misskey instance.",
    openlist: ["Misskey"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "endpoint", label: "Endpoint", type: "url", required: true, default: "https://misskey.io" },
      {
        key: "accessToken",
        label: "Access token",
        type: "password",
        required: true,
        help: "Settings → API → Generate access token, with drive read/write permissions."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const endpoint = (c.endpoint ?? "").replace(/\/+$/, "");
    if (!endpoint || !c.accessToken) throw new DriverError("INVALID_CONFIG", "endpoint and access token are required");
    async function check(res) {
      const text = await res.text();
      if (res.ok) return text;
      let msg = text.slice(0, 300) || res.statusText;
      let code = "";
      try {
        const e = JSON.parse(text).error;
        code = e?.code ?? "";
        msg = e?.message ? `${e.code}: ${e.message}` : msg;
      } catch {
      }
      if (code.startsWith("NO_SUCH_")) throw new DriverError("NOT_FOUND", msg);
      if (code === "CREDENTIAL_REQUIRED" || code === "AUTHENTICATION_FAILED") throw new DriverError("UNAUTHORIZED", msg);
      if (code === "RATE_LIMIT_EXCEEDED") throw new DriverError("RATE_LIMITED", msg);
      throw errorFromStatus(res.status, msg);
    }
    async function request(path, body = {}) {
      const res = await ctx.fetch(`${endpoint}/api/drive${path}`, {
        method: "POST",
        headers: { authorization: `Bearer ${c.accessToken}`, "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const text = await check(res);
      return text ? JSON.parse(text) : void 0;
    }
    async function all(path, dir) {
      const out = [];
      let untilId;
      for (; ; ) {
        const page = await request(path, { folderId: folderId(dir), limit: PAGE, untilId });
        out.push(...page);
        if (page.length < PAGE) return out;
        untilId = page[page.length - 1].id;
      }
    }
    async function list(dir) {
      const [files, folders] = await Promise.all([all("/files", dir), all("/folders", dir)]);
      return [...files.map(fileObj), ...folders.map(folderObj)];
    }
    const show = (file) => request("/files/show", { fileId: file.id });
    async function mkdir(parent, name) {
      return folderObj(await request("/folders/create", { parentId: folderId(parent), name }));
    }
    async function copy(src, dstDir) {
      if (src.isDir) {
        const folder = await mkdir(dstDir, src.name);
        for (const o of await list(src)) await copy(o, folder);
        return folder;
      }
      const f = await show(src);
      await request("/files/upload-from-url", { url: f.url, folderId: folderId(dstDir) });
    }
    async function remove(obj) {
      if (!obj.isDir) {
        await request("/files/delete", { fileId: obj.id });
        return;
      }
      for (const o of await list(obj)) await remove(o);
      await request("/folders/delete", { folderId: obj.id });
    }
    async function form(dir, file) {
      const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
      const fields = { name: file.name, comment: "", isSensitive: "false", force: "false" };
      const fid = folderId(dir);
      if (fid) fields.folderId = fid;
      const quoted = file.name.replace(/["\r\n\\]/g, (ch) => encodeURIComponent(ch));
      let head = "";
      for (const [k, v] of Object.entries(fields)) head += `--${boundary}\r
Content-Disposition: form-data; name="${k}"\r
\r
${v}\r
`;
      head += `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${quoted}"\r
Content-Type: application/octet-stream\r
\r
`;
      const pre = enc2.encode(head);
      const post = enc2.encode(`\r
--${boundary}--\r
`);
      const contentType = `multipart/form-data; boundary=${boundary}`;
      if (file.size < 0) {
        const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
        const buf = new Uint8Array(pre.length + data.length + post.length);
        buf.set(pre, 0);
        buf.set(data, pre.length);
        buf.set(post, pre.length + data.length);
        return { body: buf.buffer, contentType };
      }
      const fl = new FixedLengthStream(pre.length + file.size + post.length);
      (async () => {
        const w = fl.writable.getWriter();
        try {
          await w.write(pre);
          const r = file.stream.getReader();
          for (; ; ) {
            const { done, value } = await r.read();
            if (done) break;
            await w.write(value);
          }
          await w.write(post);
          await w.close();
        } catch (e) {
          await w.abort(e).catch(() => {
          });
        }
      })();
      return { body: fl.readable, contentType };
    }
    const driver = {
      async root() {
        return { id: "", name: "", size: 0, isDir: true };
      },
      list,
      async link(file) {
        const f = await show(file);
        if (!f.url) throw new DriverError("UPSTREAM", "file has no url");
        return { url: f.url };
      },
      mkdir,
      async move(obj, dstDir) {
        if (obj.isDir) return folderObj(await request("/folders/update", { folderId: obj.id, parentId: folderId(dstDir) }));
        return fileObj(await request("/files/update", { fileId: obj.id, folderId: folderId(dstDir) }));
      },
      async rename(obj, newName) {
        if (obj.isDir) return folderObj(await request("/folders/update", { folderId: obj.id, name: newName }));
        return fileObj(await request("/files/update", { fileId: obj.id, name: newName }));
      },
      copy,
      remove,
      async put(dir, file) {
        const { body, contentType } = await form(dir, file);
        const res = await ctx.fetch(`${endpoint}/api/drive/files/create`, {
          method: "POST",
          headers: { authorization: `Bearer ${c.accessToken}`, "content-type": contentType },
          body
        });
        return fileObj(JSON.parse(await check(res)));
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Misskey drive of an account on any Misskey instance.": "任意 Misskey 实例上某个账号的网盘。", "Endpoint": "接口地址 (Endpoint)", "Access token": "访问令牌 (Access token)", "Settings → API → Generate access token, with drive read/write permissions.": "设置 → API → 生成访问令牌，需要网盘读写权限。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
