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
function joinPath(...parts) {
  return normalizePath(parts.join("/"));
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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/ipfs-api/src/index.ts
var enc2 = new TextEncoder();
var src_default = defineDriver({
  manifest: {
    name: "ipfs-api",
    displayName: "IPFS API",
    version: "1.0.0",
    sdk: 1,
    description: "IPFS through a Kubo RPC endpoint; read-only for ipfs/ipns paths, read-write in MFS mode.",
    openlist: ["IPFS API"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "/", help: "In ipfs/ipns mode: `/<cid or name>[/sub/path]`. In mfs mode: an MFS path." },
      {
        key: "mode",
        label: "Mode",
        type: "select",
        required: true,
        default: "ipfs",
        options: [
          { label: "ipfs", value: "ipfs" },
          { label: "ipns", value: "ipns" },
          { label: "mfs", value: "mfs" }
        ],
        help: "Only `mfs` mode supports writing."
      },
      {
        key: "endpoint",
        label: "Endpoint",
        type: "url",
        required: true,
        default: "http://127.0.0.1:5001",
        help: "Kubo RPC API address. Must be reachable from Cloudflare (not localhost)."
      },
      { key: "gateway", label: "Gateway", type: "url", required: true, default: "http://127.0.0.1:8080", help: "HTTP gateway used for downloads." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!["ipfs", "ipns", "mfs"].includes(c.mode)) throw new DriverError("INVALID_CONFIG", "mode error");
    const endpoint = (c.endpoint ?? "").replace(/\/+$/, "");
    const gateway = (c.gateway ?? "").replace(/\/+$/, "");
    if (!endpoint || !gateway) throw new DriverError("INVALID_CONFIG", "endpoint and gateway are required");
    const root = joinPath(c.rootFolderPath || "/");
    const raw = (o) => joinPath(root, typeof o === "string" ? o : o.path ?? "/");
    async function rpc(cmd, args, opts = {}, body) {
      const qs = new URLSearchParams();
      for (const a of args) qs.append("arg", a);
      for (const [k, v] of Object.entries(opts)) qs.set(k, String(v));
      const res = await ctx.fetch(`${endpoint}/api/v0/${cmd}?${qs}`, {
        method: "POST",
        headers: body ? { "content-type": body.contentType } : void 0,
        body: body?.stream
      });
      const text = await res.text();
      if (!res.ok) {
        let msg = text.slice(0, 300) || res.statusText;
        try {
          msg = JSON.parse(text).Message ?? msg;
        } catch {
        }
        if (/does not exist|not found|no link named/i.test(msg)) throw new DriverError("NOT_FOUND", msg);
        if (res.status === 401 || res.status === 403) throw new DriverError(res.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN", msg);
        throw new DriverError("UPSTREAM", `${cmd}: ${msg}`);
      }
      if (!text) return void 0;
      const lines = text.trim().split("\n");
      return JSON.parse(lines[lines.length - 1]);
    }
    const stat = (p) => rpc("files/stat", [p]);
    async function ipfsPath(path) {
      if (c.mode === "ipfs") return joinPath("/ipfs", path);
      if (c.mode === "ipns") return joinPath("/ipns", path);
      return joinPath("/ipfs", (await stat(path)).Hash);
    }
    const mfsOnly = () => {
      if (c.mode !== "mfs") throw new DriverError("NOT_SUPPORTED", "only write in mfs mode");
    };
    const rmForce = (p) => rpc("files/rm", [p], { force: true }).catch(() => {
    });
    async function addBody(file) {
      const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
      const head = enc2.encode(
        `--${boundary}\r
Content-Disposition: form-data; name="file"; filename=""\r
Content-Type: application/octet-stream\r
\r
`
      );
      const tail = enc2.encode(`\r
--${boundary}--\r
`);
      const contentType = `multipart/form-data; boundary=${boundary}`;
      if (file.size < 0) {
        const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
        const buf = new Uint8Array(head.length + data.length + tail.length);
        buf.set(head, 0);
        buf.set(data, head.length);
        buf.set(tail, head.length + data.length);
        return { stream: buf.buffer, contentType };
      }
      const fl = new FixedLengthStream(head.length + file.size + tail.length);
      (async () => {
        const w = fl.writable.getWriter();
        try {
          await w.write(head);
          const r = file.stream.getReader();
          for (; ; ) {
            const { done, value } = await r.read();
            if (done) break;
            await w.write(value);
          }
          await w.write(tail);
          await w.close();
        } catch (e) {
          await w.abort(e).catch(() => {
          });
        }
      })();
      return { stream: fl.readable, contentType };
    }
    const driver = {
      async list(dir) {
        const p = dir.id ? joinPath("/ipfs", dir.id) : await ipfsPath(raw(dir));
        const out = await rpc("ls", [p]);
        if (!out?.Objects || out.Objects.length !== 1) throw new DriverError("UPSTREAM", "bad response from server");
        return (out.Objects[0].Links ?? []).map(
          (f) => ({
            id: f.Hash,
            name: f.Name,
            size: f.Size ?? 0,
            isDir: f.Type === 1,
            mime: f.Type === 1 ? void 0 : mimeFromName(f.Name)
          })
        );
      },
      async get(path) {
        const rp = raw(path);
        try {
          const f = await stat(await ipfsPath(rp));
          const isDir = f.Type === "directory";
          const name = path === "/" ? "" : path.slice(path.lastIndexOf("/") + 1);
          return { id: f.Hash, name, size: f.Size ?? 0, isDir, mime: isDir ? void 0 : mimeFromName(name) };
        } catch (e) {
          if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
          throw e;
        }
      },
      async link(file) {
        if (!file.id) throw new DriverError("NOT_FOUND", "missing cid");
        return { url: `${gateway}/ipfs/${encodeURIComponent(file.id)}?filename=${encodeURIComponent(file.name)}` };
      },
      async mkdir(parent, name) {
        mfsOnly();
        const p = joinPath(raw(parent), name);
        await rpc("files/mkdir", [p], { parents: true });
        const f = await stat(p);
        return { id: f.Hash, name, size: f.Size ?? 0, isDir: true };
      },
      async move(obj, dstDir) {
        mfsOnly();
        const src = raw(obj);
        await rmForce(joinPath(raw(dstDir), obj.name));
        await rpc("files/mv", [src, raw(dstDir)]);
      },
      async rename(obj, newName) {
        mfsOnly();
        const src = raw(obj);
        const dst = joinPath(src, "..", newName);
        await rmForce(dst);
        await rpc("files/mv", [src, dst]);
      },
      async copy(obj, dstDir) {
        mfsOnly();
        if (!obj.id) throw new DriverError("NOT_FOUND", "missing cid");
        const dst = joinPath(raw(dstDir), obj.name);
        await rmForce(dst);
        await rpc("files/cp", [joinPath("/ipfs", obj.id), dst], { parents: true });
      },
      async remove(obj) {
        mfsOnly();
        await rpc("files/rm", [raw(obj)], { force: true });
      },
      async put(dir, file) {
        mfsOnly();
        const out = await rpc("add", [], {}, await addBody(file));
        if (!out?.Hash) throw new DriverError("UPSTREAM", "add returned no hash");
        const dst = joinPath(raw(dir), file.name);
        await rmForce(dst);
        await rpc("files/cp", [joinPath("/ipfs", out.Hash), dst], { parents: true });
        return { id: out.Hash, name: file.name, size: file.size, isDir: false, mime: mimeFromName(file.name) };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "IPFS through a Kubo RPC endpoint; read-only for ipfs/ipns paths, read-write in MFS mode.": "通过 Kubo RPC 接口访问 IPFS；ipfs/ipns 路径只读，MFS 模式可读写。", "Root folder path": "根文件夹路径", "In ipfs/ipns mode: `/<cid or name>[/sub/path]`. In mfs mode: an MFS path.": "ipfs/ipns 模式：`/<cid 或名称>[/子路径]`。mfs 模式：MFS 路径。", "Mode": "模式", "Only `mfs` mode supports writing.": "只有 `mfs` 模式支持写入。", "Endpoint": "接口地址 (Endpoint)", "Kubo RPC API address. Must be reachable from Cloudflare (not localhost).": "Kubo RPC API 地址，必须能从本服务器访问。", "Gateway": "网关", "HTTP gateway used for downloads.": "用于下载的 HTTP 网关。" }, "en": { "Kubo RPC API address. Must be reachable from Cloudflare (not localhost).": "Kubo RPC API address. Must be reachable from this server." } };
var entry_default = src_default;
export {
  entry_default as default
};
