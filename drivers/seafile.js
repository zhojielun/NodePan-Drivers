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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/seafile/src/index.ts
var PART_SIZE = 32 * 1024 * 1024;
var enc2 = new TextEncoder();
var joinP = (dir, name) => (dir === "/" || dir === "" ? "" : dir.replace(/\/+$/, "")) + "/" + name;
var quoteField = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]/g, " ");
async function multipartBody(fields, fileName, stream, size) {
  const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
  let head = "";
  for (const [k, v] of Object.entries(fields)) {
    head += `--${boundary}\r
Content-Disposition: form-data; name="${k}"\r
\r
${v}\r
`;
  }
  head += `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${quoteField(fileName)}"\r
Content-Type: application/octet-stream\r
\r
`;
  const pre = enc2.encode(head);
  const post = enc2.encode(`\r
--${boundary}--\r
`);
  const contentType = `multipart/form-data; boundary=${boundary}`;
  const file = await sizedBody(stream, size);
  const total = pre.byteLength + file.size + post.byteLength;
  const fl = new FixedLengthStream(total);
  (async () => {
    const w = fl.writable.getWriter();
    try {
      await w.write(pre);
      if (file.body instanceof ArrayBuffer) await w.write(new Uint8Array(file.body));
      else {
        const r = file.body.getReader();
        for (; ; ) {
          const { done, value } = await r.read();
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
  return { body: fl.readable, contentType, length: total };
}
var src_default = defineDriver({
  manifest: {
    name: "seafile",
    displayName: "Seafile",
    version: "1.0.0",
    sdk: 1,
    description: "Seafile server through its Web API (api2).",
    openlist: ["Seafile"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "address", label: "Address", type: "url", required: true, placeholder: "https://seafile.example.com" },
      { key: "rootPath", label: "Root folder path", type: "string", default: "/", help: "With no repo id: `/` lists all libraries, `/<library>/sub` mounts a folder of a library." },
      { key: "username", label: "Username", type: "string" },
      { key: "password", label: "Password", type: "password" },
      { key: "token", label: "Token", type: "password", help: "API token; if set, username/password are not used." },
      { key: "repoId", label: "Repo id", type: "string", help: "Mount a single library (rootPath is then a path inside it)." },
      { key: "repoPwd", label: "Repo password", type: "password", help: "Password for encrypted libraries." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.address ?? "").replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "address is required");
    const rootPath = "/" + (c.rootPath ?? "").split("/").filter(Boolean).join("/");
    async function login() {
      if (c.token) return c.token;
      if (!c.username || !c.password) throw new DriverError("INVALID_CONFIG", "token or username/password required");
      const res = await ctx.fetch(`${address}/api2/auth-token/`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
        body: new URLSearchParams({ username: c.username, password: c.password }).toString()
      });
      const text = await res.text();
      if (res.status >= 400) throw new DriverError("UNAUTHORIZED", `get token failed: ${text.slice(0, 200)}`);
      const token2 = JSON.parse(text).token;
      if (!token2) throw new DriverError("UNAUTHORIZED", "get token failed: empty token");
      await ctx.state.set("token", token2);
      return token2;
    }
    async function token(force = false) {
      if (c.token) return c.token;
      if (!force) {
        const t = await ctx.state.get("token");
        if (t) return t;
      }
      return login();
    }
    async function request(method, pathname, opts = {}) {
      let u = pathname.startsWith("http") ? pathname : address + pathname;
      if (opts.query) u += (u.includes("?") ? "&" : "?") + new URLSearchParams(opts.query).toString();
      for (let attempt = 0; ; attempt++) {
        const headers = { authorization: `Token ${await token(attempt > 0)}`, accept: "application/json" };
        let body;
        if (opts.form) {
          headers["content-type"] = "application/x-www-form-urlencoded";
          body = new URLSearchParams(opts.form).toString();
        }
        const res = await ctx.fetch(u, { method, headers, body, redirect: opts.noRedirect ? "manual" : "follow" });
        const text = await res.text();
        if (res.status === 401 && attempt === 0 && !c.token) continue;
        if (res.status >= 400) throw errorFromStatus(res.status, `request failed: ${text.slice(0, 300)}`);
        return text;
      }
    }
    const json = (text) => JSON.parse(text);
    const loc = (o) => o.extra ?? {};
    const repoOf = (o) => {
      const l = loc(o);
      if (l.kind === "repos" || !l.repo) throw new DriverError("NOT_SUPPORTED", "operation not supported on the library list");
      return { ...l, repo: l.repo, p: l.p ?? "/" };
    };
    const fileTarget = (o) => {
      const l = repoOf(o);
      if (l.lib) throw new DriverError("NOT_SUPPORTED", "operation not supported on a library");
      return l;
    };
    const libObj = (r, p) => ({
      id: r.id,
      name: r.name,
      size: r.size ?? 0,
      isDir: true,
      modified: r.mtime ? r.mtime * 1e3 : void 0,
      extra: { repo: r.id, p, lib: true, encrypted: !!r.encrypted }
    });
    async function decryptLibrary(repo) {
      if (!c.repoPwd) throw new DriverError("FORBIDDEN", "library password not configured");
      const key = `decrypted:${repo}`;
      const cached = await ctx.state.get(key);
      if (cached === true) return;
      if (cached === false) throw new DriverError("FORBIDDEN", "library password is incorrect");
      let ok = false;
      try {
        ok = (await request("POST", `/api2/repos/${encodeURIComponent(repo)}/`, { form: { password: c.repoPwd } })).includes("success");
      } catch (e) {
        await ctx.state.set(key, false, 10);
        throw e;
      }
      await ctx.state.set(key, ok, ok ? 1800 : 10);
      if (!ok) throw new DriverError("FORBIDDEN", "library password is incorrect");
    }
    let rootPromise = null;
    async function resolveRoot() {
      if (c.repoId) {
        const lib = json(await request("GET", `/api2/repos/${encodeURIComponent(c.repoId)}/`));
        return { ...libObj(lib, rootPath), name: "" };
      }
      if (rootPath === "/") return { name: "", size: 0, isDir: true, extra: { kind: "repos" } };
      const libs = json(await request("GET", "/api2/repos/"));
      for (const lib of libs) {
        const rest = rootPath.slice(1);
        if (!rest.startsWith(lib.name)) continue;
        let p = rest.slice(lib.name.length);
        if (p === "") p = "/";
        else if (p[0] !== "/") continue;
        return { ...libObj(lib, p), name: "" };
      }
      throw new DriverError("INVALID_CONFIG", `library for root folder path "${rootPath}" not found`);
    }
    async function uploadLink(repo, p) {
      return json(await request("GET", `/api2/repos/${encodeURIComponent(repo)}/upload-link/`, { query: { p } }));
    }
    async function postUpload(link, body, contentType, length, extra = {}) {
      const res = await ctx.fetch(link, {
        method: "POST",
        headers: { authorization: `Token ${await token()}`, "content-type": contentType, "content-length": String(length), ...extra },
        body
      });
      const text = await res.text();
      if (res.status >= 400) throw errorFromStatus(res.status, `upload failed: ${text.slice(0, 300)}`);
    }
    const driver = {
      async init() {
        await token();
      },
      async root() {
        rootPromise ??= resolveRoot().catch((e) => {
          rootPromise = null;
          throw e;
        });
        return rootPromise;
      },
      async list(dir) {
        const l = loc(dir);
        if (l.kind === "repos") {
          const libs = json(await request("GET", "/api2/repos/"));
          return libs.map((r) => libObj(r, "/"));
        }
        const { repo, p, encrypted } = repoOf(dir);
        if (encrypted) await decryptLibrary(repo);
        const items = json(await request("GET", `/api2/repos/${encodeURIComponent(repo)}/dir/`, { query: { p } }));
        return items.map((f) => {
          const isDir = f.type === "dir";
          return {
            id: repo,
            name: f.name,
            size: f.size ?? 0,
            isDir,
            modified: f.mtime ? f.mtime * 1e3 : void 0,
            mime: isDir ? void 0 : mimeFromName(f.name),
            extra: { repo, p: joinP(p, f.name), encrypted }
          };
        });
      },
      async link(file) {
        const { repo, p } = fileTarget(file);
        const text = await request("GET", `/api2/repos/${encodeURIComponent(repo)}/file/`, { query: { p, reuse: "1" } });
        return { url: json(text) };
      },
      async mkdir(parent, name) {
        const { repo, p } = repoOf(parent);
        await request("POST", `/api2/repos/${encodeURIComponent(repo)}/dir/`, { query: { p: joinP(p, name) }, form: { operation: "mkdir" } });
      },
      async move(obj, dstDir) {
        const src = fileTarget(obj);
        const dst = repoOf(dstDir);
        await request("POST", `/api2/repos/${encodeURIComponent(src.repo)}/file/`, {
          query: { p: src.p },
          form: { operation: "move", dst_repo: dst.repo, dst_dir: dst.p },
          noRedirect: true
        });
      },
      async rename(obj, newName) {
        const src = fileTarget(obj);
        await request("POST", `/api2/repos/${encodeURIComponent(src.repo)}/file/`, {
          query: { p: src.p },
          form: { operation: "rename", newname: newName },
          noRedirect: true
        });
      },
      async copy(obj, dstDir) {
        const src = fileTarget(obj);
        const dst = repoOf(dstDir);
        await request("POST", `/api2/repos/${encodeURIComponent(src.repo)}/file/`, {
          query: { p: src.p },
          form: { operation: "copy", dst_repo: dst.repo, dst_dir: dst.p }
        });
      },
      async remove(obj) {
        const { repo, p } = fileTarget(obj);
        await request("DELETE", `/api2/repos/${encodeURIComponent(repo)}/file/`, { query: { p } });
      },
      async put(dir, file) {
        const { repo, p } = repoOf(dir);
        const link = await uploadLink(repo, p);
        const mp = await multipartBody({ parent_dir: p, replace: "1" }, file.name, file.stream, file.size);
        await postUpload(link, mp.body, mp.contentType, mp.length);
      },
      // Seafile's resumable upload: sequential chunks POSTed to one upload link with Content-Range.
      multipart: {
        async init(dir, _name, size) {
          const { repo, p } = repoOf(dir);
          const st = { link: await uploadLink(repo, p), parentDir: p, size, partSize: PART_SIZE };
          return { uploadId: JSON.stringify(st), partSize: PART_SIZE };
        },
        async part(_dir, name, uploadId, partNumber, body, size) {
          const st = JSON.parse(uploadId);
          const start = (partNumber - 1) * st.partSize;
          const end = start + size - 1;
          const mp = await multipartBody({ parent_dir: st.parentDir, replace: "1" }, name, body, size);
          await postUpload(st.link, mp.body, mp.contentType, mp.length, {
            "content-range": `bytes ${start}-${end}/${st.size}`,
            "content-disposition": `attachment; filename="${encodeURI(name)}"`
          });
          return { etag: String(partNumber) };
        },
        async complete() {
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Seafile server through its Web API (api2).": "通过 Web API（api2）访问 Seafile 服务器。", "Address": "地址", "Root folder path": "根文件夹路径", "With no repo id: `/` lists all libraries, `/<library>/sub` mounts a folder of a library.": "未填写资料库 ID 时：`/` 列出所有资料库，`/<资料库>/子目录` 挂载资料库中的文件夹。", "Username": "用户名", "Password": "密码", "Token": "令牌", "API token; if set, username/password are not used.": "API 令牌；填写后不使用用户名和密码。", "Repo id": "资料库 ID", "Mount a single library (rootPath is then a path inside it).": "只挂载一个资料库（此时根路径是该资料库内的路径）。", "Repo password": "资料库密码", "Password for encrypted libraries.": "加密资料库的密码。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
