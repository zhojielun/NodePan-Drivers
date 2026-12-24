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
    const msg2 = err instanceof Error ? err.message : String(err);
    const m = /^([A-Z_]+): ([\s\S]*)$/.exec(msg2);
    if (m && m[1] in STATUS) return new _DriverError(m[1], m[2]);
    return new _DriverError("INTERNAL", msg2);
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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/kodbox/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var TOKEN_KEY = "access_token";
var src_default = defineDriver({
  manifest: {
    name: "kodbox",
    displayName: "KodBox",
    version: "1.0.0",
    sdk: 1,
    description: "KodBox (可道云) self-hosted cloud via its web API.",
    openlist: ["KodBox"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "address", label: "Address", type: "url", required: true, placeholder: "https://kodbox.example.com" },
      {
        key: "rootFolderPath",
        label: "Root folder path",
        type: "string",
        default: "",
        help: "KodBox path to mount, e.g. `{source:1}/folder`. Empty = KodBox root."
      },
      { key: "username", label: "Username", type: "string" },
      { key: "password", label: "Password", type: "password" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.address ?? "").trim().replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "address is required");
    const rootPath = cleanPath(c.rootFolderPath ?? "").replace(/^\//, "");
    async function login() {
      const qs = new URLSearchParams({ name: c.username ?? "", password: c.password ?? "" });
      const res = await ctx.fetch(`${address}/?user/index/loginSubmit&${qs}`, {
        method: "POST",
        headers: { "user-agent": UA, accept: "application/json" }
      });
      const text = await res.text();
      if (res.status >= 400) throw errorFromStatus(res.status === 400 ? 401 : res.status, "KodBox login failed");
      let r;
      try {
        r = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", "KodBox login: invalid response");
      }
      if (r.code !== true) throw new DriverError("UNAUTHORIZED", `KodBox login failed: ${msg(r.data)}`);
      const token2 = String(r.info ?? "");
      await ctx.state.set(TOKEN_KEY, token2);
      return token2;
    }
    async function token(force = false) {
      if (!force) {
        const t = await ctx.state.get(TOKEN_KEY);
        if (t) return t;
      }
      return login();
    }
    async function request(route, form) {
      for (let attempt = 0; ; attempt++) {
        const body = new URLSearchParams({ accessToken: await token(attempt > 0), ...form });
        const res = await ctx.fetch(`${address}/?${route}`, {
          method: "POST",
          headers: { "user-agent": UA, accept: "application/json" },
          body,
          redirect: "manual"
        });
        const r = await parse(res);
        if (r.code === "10001" && attempt === 0) continue;
        return check(r);
      }
    }
    async function parse(res) {
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200) || res.statusText);
      }
    }
    function check(r) {
      if (r.code === true) return r;
      if (r.code === "10001") throw new DriverError("UNAUTHORIZED", "KodBox token expired");
      throw new DriverError("UPSTREAM", `KodBox request failed: ${msg(r.data)}`);
    }
    const kpath = (o) => {
      const p = o.extra?.kpath;
      if (typeof p === "string") return p;
      if (!o.path || o.path === "/") return rootPath;
      throw new DriverError("INTERNAL", `object ${o.path} has no KodBox path`);
    };
    const dataArr = (o) => JSON.stringify([{ path: kpath(o), name: o.name }]);
    const toObj = (f) => {
      const isDir = f.type === "folder";
      return {
        name: f.name,
        size: isDir ? 0 : Number(f.size) || 0,
        isDir,
        modified: f.modifyTime ? f.modifyTime * 1e3 : void 0,
        created: f.createTime ? f.createTime * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        extra: { kpath: f.path }
      };
    };
    const driver = {
      async init() {
        await token(true);
      },
      async root() {
        return { name: "", size: 0, isDir: true, extra: { kpath: rootPath } };
      },
      async list(dir) {
        const r = await request("explorer/list/path", { path: kpath(dir) });
        const d = r.data ?? {};
        return [...d.folderList ?? [], ...d.fileList ?? []].map(toObj);
      },
      async link(file) {
        const qs = new URLSearchParams({ path: kpath(file), download: "1", accessToken: await token() });
        return { url: `${address}/?explorer/index/fileOut&${qs}`, headers: { "user-agent": UA } };
      },
      async mkdir(parent, name) {
        const r = await request("explorer/index/mkdir", { path: joinK(kpath(parent), name) });
        return { name, size: 0, isDir: true, modified: Date.now(), extra: { kpath: String(r.info ?? "") } };
      },
      async rename(obj, newName) {
        await request("explorer/index/pathRename", { path: kpath(obj), newName });
      },
      async move(obj, dstDir) {
        await request("explorer/index/pathCuteTo", { dataArr: dataArr(obj), path: kpath(dstDir) });
      },
      async copy(obj, dstDir) {
        await request("explorer/index/pathCopyTo", { dataArr: dataArr(obj), path: kpath(dstDir) });
      },
      async remove(obj) {
        await request("explorer/index/pathDelete", { dataArr: dataArr(obj), shiftDelete: "1" });
      },
      async put(dir, file) {
        const tk = await token();
        const { body, length, contentType } = await multipartBody(
          { path: kpath(dir), accessToken: tk },
          "file",
          file
        );
        const res = await ctx.fetch(`${address}/?explorer/upload/fileUpload`, {
          method: "POST",
          headers: { "user-agent": UA, accept: "application/json", "content-type": contentType },
          body
        });
        const r = await parse(res);
        if (r.code === "10001") {
          await token(true);
          throw new DriverError("UNAUTHORIZED", "KodBox token expired, please retry the upload");
        }
        check(r);
        return {
          name: file.name,
          size: file.size < 0 ? length : file.size,
          isDir: false,
          modified: Date.now(),
          extra: { kpath: String(r.info ?? "") }
        };
      }
    };
    return driver;
  }
});
function msg(data) {
  if (typeof data === "string") return data;
  try {
    return JSON.stringify(data).slice(0, 300);
  } catch {
    return String(data);
  }
}
function joinK(parent, name) {
  const j = cleanPath(`${parent}/${name}`);
  return parent.startsWith("/") ? j : j.slice(1);
}
function cleanPath(p) {
  const out = [];
  for (const seg of p.replace(/\\/g, "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return "/" + out.join("/");
}
async function multipartBody(fields, fileField, file) {
  const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
  const enc2 = new TextEncoder();
  const q = (s) => s.replace(/[\r\n"]/g, (ch) => encodeURIComponent(ch));
  let head = "";
  for (const [k, v] of Object.entries(fields)) {
    head += `--${boundary}\r
Content-Disposition: form-data; name="${q(k)}"\r
\r
${v}\r
`;
  }
  head += `--${boundary}\r
Content-Disposition: form-data; name="${q(fileField)}"; filename="${q(file.name)}"\r
Content-Type: ${file.mime || "application/octet-stream"}\r
\r
`;
  const pre = enc2.encode(head);
  const post = enc2.encode(`\r
--${boundary}--\r
`);
  const { body: content, size } = file.size >= 0 ? { body: file.stream, size: file.size } : await fileBody(file);
  const length = pre.length + size + post.length;
  const fl = new FixedLengthStream(length);
  (async () => {
    const w = fl.writable.getWriter();
    try {
      await w.write(pre);
      if (content instanceof ArrayBuffer) await w.write(new Uint8Array(content));
      else {
        const reader = content.getReader();
        for (; ; ) {
          const { done, value } = await reader.read();
          if (done) break;
          await w.write(value);
        }
      }
      await w.write(post);
      await w.close();
    } catch (e) {
      await w.abort(e).catch(() => {
      });
    }
  })();
  return { body: fl.readable, length, contentType: `multipart/form-data; boundary=${boundary}` };
}

// entry.js
src_default.manifest.texts = { "zh": { "KodBox": "可道云 KodBox", "KodBox (可道云) self-hosted cloud via its web API.": "通过网页版 API 访问自建的可道云（KodBox）。", "Address": "地址", "Root folder path": "根文件夹路径", "KodBox path to mount, e.g. `{source:1}/folder`. Empty = KodBox root.": "要挂载的可道云路径，例如 `{source:1}/folder`。留空表示可道云根目录。", "Username": "用户名", "Password": "密码" }, "en": { "KodBox (可道云) self-hosted cloud via its web API.": "KodBox self-hosted cloud via its web API." } };
var entry_default = src_default;
export {
  entry_default as default
};
