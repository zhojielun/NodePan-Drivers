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
var md5Hex = async (d) => toHex(await digest("MD5", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/teldrive/src/index.ts
var MiB = 1024 * 1024;
var MAX_RETRIES = 3;
var src_default = defineDriver({
  manifest: {
    name: "teldrive",
    displayName: "Teldrive",
    version: "1.0.0",
    sdk: 1,
    description: "Teldrive — Telegram-backed self-hosted drive.",
    openlist: ["Teldrive"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "url", label: "URL", type: "url", required: true, placeholder: "https://teldrive.example.com" },
      { key: "rootPath", label: "Root folder path", type: "string", default: "/" },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        required: true,
        help: "access_token=xxx — copy the `access_token` cookie from a logged-in Teldrive web session."
      },
      {
        key: "useShareLink",
        label: "Use share link",
        type: "boolean",
        default: false,
        help: "Create share link when getting link to support 302. If disabled, downloads are proxied by the Worker."
      },
      { key: "chunkSize", label: "Chunk size (MiB)", type: "number", default: 10, help: "Chunk size in MiB (max 90)." },
      { key: "randomChunkName", label: "Random chunk name", type: "boolean", default: true, help: "Random chunk name" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const base = (c.url ?? "").replace(/\/+$/, "");
    const cookie = (c.cookie ?? "").trim();
    if (!base) throw new DriverError("INVALID_CONFIG", "url is required");
    if (!cookie.startsWith("access_token=")) throw new DriverError("INVALID_CONFIG", "cookie must start with 'access_token='");
    const rootPath = "/" + (c.rootPath ?? "").split("/").filter(Boolean).join("/");
    const chunkSize = Math.min(90, Math.max(1, Number(c.chunkSize) || 10)) * MiB;
    const join = (dir, name) => (dir === "/" ? "" : dir) + "/" + name;
    const real = (o) => {
      const p = typeof o === "string" ? o : o.path ?? "/";
      if (p === "/") return rootPath;
      return rootPath === "/" ? p : rootPath + p;
    };
    const splitPath = (p) => {
      const i = p.lastIndexOf("/");
      return [i <= 0 ? "/" : p.slice(0, i), p.slice(i + 1)];
    };
    async function request(method, uri, opts = {}) {
      let u = base + uri;
      if (opts.query) u += "?" + new URLSearchParams(opts.query).toString();
      const headers = { cookie, accept: "application/json", ...opts.headers };
      let body = opts.body;
      if (opts.json !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(opts.json);
      }
      const res = await ctx.fetch(u, { method, headers, body });
      const text = await res.text();
      if (!res.ok) {
        let msg = text.slice(0, 300) || res.statusText;
        try {
          const e = JSON.parse(text);
          if (e.message) msg = `${e.message} (code ${e.code ?? res.status})`;
        } catch {
        }
        throw errorFromStatus(res.status, `[Teldrive] ${msg}`);
      }
      return text ? JSON.parse(text) : void 0;
    }
    const toObj = (f) => {
      const isDir = f.type === "folder";
      return {
        id: f.id,
        name: f.name,
        size: isDir ? 0 : f.size ?? 0,
        isDir,
        modified: f.updatedAt ? Date.parse(f.updatedAt) : void 0,
        mime: isDir ? void 0 : f.mimeType || mimeFromName(f.name)
      };
    };
    async function listReal(dirPath) {
      const page = (n) => request("GET", "/api/files", { query: { path: dirPath, limit: "500", page: String(n) } });
      const first = await page(1);
      const total = first.meta?.totalPages ?? 0;
      if (total < 1) return [];
      const items = [...first.items ?? []];
      for (let start = 2; start <= total; start += 8) {
        const batch = [];
        for (let i = start; i < Math.min(start + 8, total + 1); i++) batch.push(page(i));
        for (const r of await Promise.all(batch)) items.push(...r.items ?? []);
      }
      return items.map(toObj);
    }
    async function findFile(dirPath, name, isFolder) {
      const r = await request("GET", "/api/files", {
        query: { path: dirPath, name, type: isFolder ? "folder" : "file", operation: "find" }
      });
      const f = r.items?.[0];
      return f ? toObj(f) : null;
    }
    const removeIds = (ids) => request("POST", "/api/files/delete", { json: { ids } });
    async function dirId(dir) {
      if (dir.id) return dir.id;
      const p = real(dir);
      if (p === "/") return "";
      const [parent, name] = splitPath(p);
      const f = await findFile(parent, name, true);
      if (!f?.id) throw new DriverError("NOT_FOUND", `folder ${p} not found`);
      return f.id;
    }
    async function partName(fileName, partNo, totalParts) {
      if (c.randomChunkName !== false) return md5Hex(crypto.randomUUID());
      return totalParts > 1 ? `${fileName}.part.${String(partNo).padStart(3, "0")}` : fileName;
    }
    async function uploadPart(fileId, fileName, partNo, name, body, size) {
      const part = await request("POST", `/api/uploads/${encodeURIComponent(fileId)}`, {
        query: { partName: name, partNo: String(partNo), fileName },
        headers: { "content-type": "application/octet-stream", "content-length": String(size) },
        body
      });
      if (!part?.name) throw new DriverError("UPSTREAM", `[Teldrive] upload chunk ${partNo} failed: part info missing`);
      return part;
    }
    async function uploadBufferedPart(fileId, fileName, partNo, totalParts, chunk) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await uploadPart(fileId, fileName, partNo, await partName(fileName, partNo, totalParts), chunk, chunk.byteLength);
        } catch (e) {
          if (attempt >= MAX_RETRIES) throw e;
          await new Promise((r) => setTimeout(r, 1e3 * 2 ** (attempt - 1)));
        }
      }
    }
    const deleteUpload = (fileId) => request("DELETE", `/api/uploads/${encodeURIComponent(fileId)}`).catch(() => void 0);
    async function finishFile(dirPath, name, fileId, expectedParts, size) {
      const remote = await request("GET", `/api/uploads/${encodeURIComponent(fileId)}`) ?? [];
      if (remote.length !== expectedParts)
        throw new DriverError("UPSTREAM", `[Teldrive] file parts count mismatch: expected ${expectedParts}, got ${remote.length}`);
      remote.sort((a, b) => a.partNo - b.partNo);
      const existing = await findFile(dirPath, name, false);
      if (existing?.id) await removeIds([existing.id]);
      await request("POST", "/api/files", {
        json: { name, type: "file", path: dirPath, parts: remote.map((p) => ({ id: p.partId, salt: p.salt })), size }
      });
    }
    async function touch(dirPath, name) {
      const existing = await findFile(dirPath, name, false);
      if (existing?.id) await removeIds([existing.id]);
      await request("POST", "/api/files", { json: { name, type: "file", path: dirPath } });
    }
    async function copyFile(src, dstPath) {
      const existing = await findFile(dstPath, src.name, src.isDir);
      if (existing?.id) await removeIds([existing.id]);
      await request("POST", `/api/files/${encodeURIComponent(src.id)}/copy`, {
        json: { newName: src.name, destination: dstPath }
      });
    }
    async function copyTree(src, srcPath, dstPath) {
      if (!src.isDir) return copyFile(src, dstPath);
      const children = await listReal(srcPath);
      await request("POST", "/api/files/mkdir", { json: { path: join(dstPath, src.name) } });
      const newDst = join(dstPath, src.name);
      for (const child of children) await copyTree(child, join(srcPath, child.name), newDst);
    }
    async function getShare(fileId) {
      try {
        const s = await request("GET", `/api/files/${encodeURIComponent(fileId)}/share`);
        return s?.id ? s : null;
      } catch (e) {
        if (e instanceof DriverError && (e.code === "NOT_FOUND" || e.code === "UPSTREAM")) return null;
        throw e;
      }
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("NOT_SUPPORTED", "operation not supported on the mount root");
      return o.id;
    };
    const driver = {
      async list(dir) {
        return listReal(real(dir));
      },
      async link(file) {
        const fid = id(file);
        if (c.useShareLink) {
          let share = await getShare(fid);
          if (!share) {
            const expiresAt = new Date(Date.now() + 36e5).toISOString();
            await request("POST", `/api/files/${encodeURIComponent(fid)}/share`, { json: { expiresAt } });
            share = await getShare(fid);
            if (!share) throw new DriverError("UPSTREAM", "[Teldrive] failed to create share link");
          }
          const exp = share.expiresAt ? Date.parse(share.expiresAt) : NaN;
          return {
            url: `${base}/api/shares/${encodeURIComponent(share.id)}/files/${encodeURIComponent(fid)}/${encodeURIComponent(file.name)}`,
            expiresAt: Number.isFinite(exp) && exp > 0 ? exp : void 0
          };
        }
        return {
          url: `${base}/api/files/${encodeURIComponent(fid)}/${encodeURIComponent(file.name)}`,
          headers: { cookie }
        };
      },
      async mkdir(parent, name) {
        await request("POST", "/api/files/mkdir", { json: { path: join(real(parent), name) } });
      },
      async rename(obj, newName) {
        await request("PATCH", `/api/files/${encodeURIComponent(id(obj))}`, { json: { name: newName } });
      },
      async move(obj, dstDir) {
        await request("POST", "/api/files/move", { json: { ids: [id(obj)], destinationParent: await dirId(dstDir) } });
      },
      async copy(obj, dstDir) {
        id(obj);
        await copyTree(obj, real(obj), real(dstDir));
      },
      async remove(obj) {
        await removeIds([id(obj)]);
      },
      async put(dir, file) {
        const dirPath = real(dir);
        const fileId = crypto.randomUUID();
        try {
          const it = chunkStream(file.stream, chunkSize);
          let cur = await it.next();
          if (cur.done) return touch(dirPath, file.name);
          const knownParts = file.size > 0 ? Math.ceil(file.size / chunkSize) : 0;
          let partNo = 0;
          let total = 0;
          while (!cur.done) {
            const next = await it.next();
            partNo++;
            const totalParts = knownParts || (next.done && partNo === 1 ? 1 : partNo + 1);
            await uploadBufferedPart(fileId, file.name, partNo, totalParts, cur.value);
            total += cur.value.byteLength;
            cur = next;
          }
          await finishFile(dirPath, file.name, fileId, partNo, total);
        } finally {
          await deleteUpload(fileId);
        }
      },
      multipart: {
        async init(_dir, _name, size) {
          const st = { fileId: crypto.randomUUID(), size, partSize: chunkSize };
          return { uploadId: JSON.stringify(st), partSize: chunkSize };
        },
        async part(_dir, name, uploadId, partNumber, body, size) {
          const st = JSON.parse(uploadId);
          const totalParts = Math.max(1, Math.ceil(st.size / st.partSize));
          const sized = await sizedBody(body, size);
          const p = await uploadPart(st.fileId, name, partNumber, await partName(name, partNumber, totalParts), sized.body, sized.size);
          return { etag: String(p.partId) };
        },
        async complete(dir, name, uploadId, parts) {
          const st = JSON.parse(uploadId);
          try {
            if (st.size === 0) await touch(real(dir), name);
            else await finishFile(real(dir), name, st.fileId, parts.length, st.size);
          } finally {
            await deleteUpload(st.fileId);
          }
        },
        async abort(_dir, _name, uploadId) {
          await deleteUpload(JSON.parse(uploadId).fileId);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Teldrive — Telegram-backed self-hosted drive.": "Teldrive：以 Telegram 为存储后端的自建网盘。", "URL": "网址", "Root folder path": "根文件夹路径", "access_token=xxx — copy the `access_token` cookie from a logged-in Teldrive web session.": "access_token=xxx：从已登录的 Teldrive 网页中复制 `access_token` Cookie。", "Use share link": "使用分享链接下载", "Create share link when getting link to support 302. If disabled, downloads are proxied by the Worker.": "获取链接时创建分享链接，以支持 302 重定向。关闭则由服务器中转下载。", "Chunk size (MiB)": "分片大小（MiB）", "Chunk size in MiB (max 90).": "分片大小，单位 MiB（最大 90）。", "Random chunk name": "随机分片名称" }, "en": { "Create share link when getting link to support 302. If disabled, downloads are proxied by the Worker.": "Create share link when getting link to support 302. If disabled, downloads are proxied by the server." } };
var entry_default = src_default;
export {
  entry_default as default
};
