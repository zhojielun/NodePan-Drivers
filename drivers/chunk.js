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
function joinPath(...parts) {
  return normalizePath(parts.join("/"));
}
function dirname(p) {
  const n = normalizePath(p);
  const i = n.lastIndexOf("/");
  return i <= 0 ? "/" : n.slice(0, i);
}
function basename(p) {
  const n = normalizePath(p);
  return n.slice(n.lastIndexOf("/") + 1);
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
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

// plugins/chunk/src/range.ts
var empty = () => new ReadableStream({ start: (c) => c.close() });
function sliceStream(src, skip, limit) {
  if (skip === 0 && limit === void 0) return src;
  const reader = src.getReader();
  let toSkip = skip;
  let left = limit ?? Infinity;
  return new ReadableStream({
    async pull(ctrl) {
      for (; ; ) {
        if (left <= 0) {
          await reader.cancel().catch(() => {
          });
          ctrl.close();
          return;
        }
        const { done, value } = await reader.read();
        if (done) {
          if (left !== Infinity) ctrl.error(new DriverError("UPSTREAM", "file is shorter than expected"));
          else ctrl.close();
          return;
        }
        let chunk = value;
        if (toSkip > 0) {
          const n = Math.min(toSkip, chunk.length);
          toSkip -= n;
          chunk = chunk.subarray(n);
        }
        if (chunk.length > left) chunk = chunk.subarray(0, left);
        if (chunk.length === 0) continue;
        left -= chunk.length;
        ctrl.enqueue(chunk);
        return;
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    }
  });
}
async function openRange(fs, fetcher, path, offset, length) {
  if (length === 0) return empty();
  const partial = offset > 0 || length !== void 0;
  const link = await fs.link(path, partial ? { range: { offset, length } } : {});
  if ("url" in link) {
    const headers = new Headers(link.headers);
    if (partial) headers.set("range", `bytes=${offset}-${length !== void 0 ? offset + length - 1 : ""}`);
    const res = await fetcher(link.url, { headers, redirect: "follow" });
    if (!res.ok) {
      await res.body?.cancel();
      throw errorFromStatus(res.status, `reading ${path} failed`);
    }
    const body = res.body ?? empty();
    return sliceStream(body, partial && res.status !== 206 ? offset : 0, length);
  }
  const served = link.range?.offset ?? 0;
  return sliceStream(link.body, Math.max(0, offset - served), length);
}

// plugins/chunk/src/index.ts
var HASH_NAMES = /* @__PURE__ */ new Set(["md5", "sha1", "sha256"]);
var MAX_MULTIPART_PART = 90 * 1024 * 1024;
async function mapLimit(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, worker));
  return out;
}
var ByteReader = class {
  reader;
  pending = new Uint8Array(0);
  done = false;
  constructor(stream) {
    this.reader = stream.getReader();
  }
  /** Up to `size` bytes without copying when possible; empty at end of stream. */
  async read(size) {
    while (!this.pending.length && !this.done) {
      const r = await this.reader.read();
      if (r.done) this.done = true;
      else this.pending = r.value;
    }
    const out = this.pending.subarray(0, size);
    this.pending = this.pending.subarray(out.length);
    return out;
  }
  /** Exactly `size` bytes (fewer only at end of stream), buffered. */
  async readFull(size) {
    const buf = new Uint8Array(size);
    let len = 0;
    while (len < size) {
      const b = await this.read(size - len);
      if (!b.length) break;
      buf.set(b, len);
      len += b.length;
    }
    return buf.subarray(0, len);
  }
  /** A stream of exactly the next `size` bytes. */
  take(size) {
    let left = size;
    return new ReadableStream({
      pull: async (ctrl) => {
        if (left === 0) return ctrl.close();
        const b = await this.read(left);
        if (!b.length) return ctrl.error(new DriverError("UPSTREAM", "upload stream ended early"));
        left -= b.length;
        ctrl.enqueue(b.slice());
      }
    });
  }
};
var src_default = defineDriver({
  manifest: {
    name: "chunk",
    displayName: "Chunk",
    version: "1.0.0",
    sdk: 1,
    description: "Split files into fixed-size parts stored on another cf-pan path.",
    openlist: ["Chunk"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "remotePath", label: "Remote path", type: "string", required: true, placeholder: "/r2/chunks", help: "Absolute cf-pan path where the parts are stored (on another mount, not inside this one)." },
      { key: "partSize", label: "Part size", type: "number", required: true, placeholder: "20971520", help: "bytes. Keep it ≤ 94371840 (90 MiB) so browsers can upload large files in parts." },
      { key: "chunkLargeFileOnly", label: "Chunk large file only", type: "boolean", default: false, help: "chunk only if file size > part_size" },
      { key: "chunkPrefix", label: "Chunk prefix", type: "string", default: "[openlist_chunk]", help: "the prefix of chunk folder" },
      { key: "customExt", label: "Custom ext", type: "string", default: "", help: "Extension appended to every part file name, e.g. `.bin`." },
      { key: "storeHash", label: "Store hash", type: "boolean", default: true, help: "Store the file MD5 as a `hash_md5_…` marker next to the parts (single-request uploads only)." },
      { key: "numListWorkers", label: "List workers", type: "number", required: true, default: 5, help: "How many chunk folders are read in parallel when listing." },
      { key: "showHidden", label: "Show hidden", type: "boolean", default: true, help: "show hidden directories and files" }
    ]
  },
  create(ctx) {
    const fs = ctx.fs;
    if (!fs) throw new DriverError("INVALID_CONFIG", "chunk needs access to other mounts and cannot run as a remote plugin");
    const cfg = ctx.config;
    if (!cfg.remotePath) throw new DriverError("INVALID_CONFIG", "remote path is required");
    const remoteRoot = normalizePath(cfg.remotePath);
    const own = normalizePath(ctx.mount.path);
    if (own === "/" || remoteRoot === own || remoteRoot.startsWith(own + "/")) {
      throw new DriverError("INVALID_CONFIG", "remote path must not be inside this mount");
    }
    const partSize = Number(cfg.partSize);
    if (!Number.isSafeInteger(partSize) || partSize <= 0) throw new DriverError("INVALID_CONFIG", "part size must be positive");
    const prefix = cfg.chunkPrefix ?? "[openlist_chunk]";
    if (!prefix) throw new DriverError("INVALID_CONFIG", "chunk folder prefix must not be empty");
    const ext = cfg.customExt ?? "";
    const workers = Math.max(1, Number(cfg.numListWorkers) || 5);
    const partName = (i) => `${i}${ext}`;
    const trimExt = (s) => ext && s.endsWith(ext) ? s.slice(0, s.length - ext.length) : s;
    const isChunk = (o) => o.extra?.chunk === true;
    const remoteOf = (o) => {
      const p = o.path ?? "/";
      return isChunk(o) ? joinPath(remoteRoot, dirname(p), prefix + o.name) : joinPath(remoteRoot, p);
    };
    function parseParts(items) {
      const sizes = [-1];
      const hash = {};
      let total = 0;
      let first;
      for (const o of items) {
        if (o.isDir) continue;
        if (o.name.startsWith("hash_")) {
          const rest = trimExt(o.name.slice(5));
          const i = rest.indexOf("_");
          if (i > 0 && HASH_NAMES.has(rest.slice(0, i))) hash[rest.slice(0, i)] = rest.slice(i + 1);
          continue;
        }
        const s = trimExt(o.name);
        if (!/^[+-]?\d+$/.test(s)) continue;
        const idx = parseInt(s, 10);
        if (idx < 0) continue;
        total += o.size;
        if (idx === 0) first = o;
        while (sizes.length <= idx) sizes.push(0);
        sizes[idx] = o.size;
      }
      if (sizes[0] === -1) return null;
      for (let i = 1; i < sizes.length - 1; i++) if (sizes[i] === 0) return null;
      return { sizes, total, first, hash };
    }
    const chunkObj = (name, parts) => ({
      name,
      size: parts.total,
      isDir: false,
      modified: parts.first?.modified,
      created: parts.first?.created,
      hash: Object.keys(parts.hash).length ? parts.hash : void 0,
      extra: { chunk: true }
    });
    const plainObj = (o, name = o.name) => ({
      name,
      size: o.isDir ? 0 : o.size,
      isDir: o.isDir,
      modified: o.modified,
      created: o.created,
      hash: o.hash,
      thumb: o.thumb,
      extra: { chunk: false }
    });
    async function removeIfExists(path) {
      try {
        await fs.remove(path);
      } catch (e) {
        if (DriverError.from(e).code !== "NOT_FOUND") throw e;
      }
    }
    async function prepareChunkDir(dir, name) {
      const base = joinPath(remoteRoot, dir.path ?? "/");
      const dst = joinPath(base, prefix + name);
      await removeIfExists(dst);
      await removeIfExists(joinPath(base, name));
      await fs.mkdir(dst);
      return dst;
    }
    const driver = {
      async get(path) {
        const remote = joinPath(remoteRoot, path);
        try {
          return plainObj(await fs.stat(remote), basename(path));
        } catch (e) {
          if (DriverError.from(e).code !== "NOT_FOUND") throw e;
        }
        let items;
        try {
          items = await fs.list(joinPath(dirname(remote), prefix + basename(path)));
        } catch (e) {
          if (DriverError.from(e).code === "NOT_FOUND") return null;
          throw e;
        }
        const parts = parseParts(items);
        return parts ? chunkObj(basename(path), parts) : null;
      },
      async list(dir) {
        const remoteDir = joinPath(remoteRoot, dir.path ?? "/");
        const items = await fs.list(remoteDir);
        const out = await mapLimit(items, workers, async (o) => {
          if (o.isDir && o.name.startsWith(prefix)) {
            const parts = parseParts(await fs.list(joinPath(remoteDir, o.name)));
            return parts ? chunkObj(o.name.slice(prefix.length), parts) : plainObj(o);
          }
          if (!cfg.showHidden && o.name.startsWith(".")) return null;
          return plainObj(o);
        });
        return out.filter((o) => o !== null);
      },
      async link(file, args) {
        if (!isChunk(file)) return fs.link(remoteOf(file), args);
        const chunkDir = remoteOf(file);
        const parts = parseParts(await fs.list(chunkDir));
        if (!parts) throw new DriverError("UPSTREAM", "chunk parts are missing");
        const { sizes, total } = parts;
        const offset = Math.min(args.range?.offset ?? 0, total);
        const length = Math.min(args.range?.length ?? total - offset, total - offset);
        const range = args.range ? { offset, length, total } : void 0;
        const plan = [];
        let pos = 0;
        for (let idx = 0; idx < sizes.length && pos < offset + length; idx++) {
          const size = sizes[idx];
          const start = Math.max(offset - pos, 0);
          const end = Math.min(offset + length - pos, size);
          if (start < size && end > start) plan.push({ idx, start, len: end - start });
          pos += size;
        }
        const open = (p) => openRange(fs, ctx.fetch, joinPath(chunkDir, partName(p.idx)), p.start, p.start === 0 && p.len === sizes[p.idx] ? void 0 : p.len);
        let i = 0;
        let current = plan.length ? (await open(plan[0])).getReader() : null;
        const body = new ReadableStream({
          async pull(ctrl) {
            for (; ; ) {
              if (!current) return ctrl.close();
              const { done, value } = await current.read();
              if (!done) {
                ctrl.enqueue(value);
                return;
              }
              i++;
              current = i < plan.length ? (await open(plan[i])).getReader() : null;
            }
          },
          cancel(reason) {
            return current?.cancel(reason);
          }
        });
        return { body, size: total, range };
      },
      async mkdir(parent, name) {
        await fs.mkdir(joinPath(remoteRoot, parent.path ?? "/", name));
      },
      async rename(obj, newName) {
        await fs.rename(remoteOf(obj), isChunk(obj) ? prefix + newName : newName);
      },
      async move(obj, dstDir) {
        await fs.move(remoteOf(obj), remoteOf(dstDir));
      },
      async copy(obj, dstDir) {
        await fs.copy(remoteOf(obj), remoteOf(dstDir));
      },
      async remove(obj) {
        await fs.remove(remoteOf(obj));
      },
      async put(dir, file) {
        if (cfg.chunkLargeFileOnly && file.size >= 0 && file.size <= partSize) {
          await removeIfExists(joinPath(remoteRoot, dir.path ?? "/", prefix + file.name));
          await fs.put(joinPath(remoteRoot, dir.path ?? "/", file.name), { size: file.size, mime: file.mime, stream: file.stream });
          return;
        }
        const dst = await prepareChunkDir(dir, file.name);
        let stream = file.stream;
        let md5;
        if (cfg.storeHash) ({ stream, digest: md5 } = hashThrough("MD5", stream));
        const reader = new ByteReader(stream);
        try {
          if (file.size >= 0) {
            let full = Math.floor(file.size / partSize);
            let tail = file.size % partSize;
            if (tail === 0 && full > 0) {
              full--;
              tail = partSize;
            }
            for (let i = 0; i < full; i++) {
              await fs.put(joinPath(dst, partName(i)), { size: partSize, mime: file.mime, stream: reader.take(partSize) });
            }
            await fs.put(joinPath(dst, partName(full)), { size: tail, mime: file.mime, stream: reader.take(tail) });
          } else {
            for (let i = 0; ; i++) {
              const buf = await reader.readFull(partSize);
              if (buf.length === 0 && i > 0) break;
              const body = new Response(buf).body;
              await fs.put(joinPath(dst, partName(i)), { size: buf.length, mime: file.mime, stream: body });
              if (buf.length < partSize) break;
            }
          }
          if (md5) {
            const hex = toHex(await md5);
            await fs.put(joinPath(dst, `hash_md5_${hex}${ext}`), { size: 1, stream: new Response(new Uint8Array([0])).body });
          }
        } catch (e) {
          await removeIfExists(dst).catch(() => {
          });
          throw e;
        }
      },
      multipart: {
        async init(dir, name, size) {
          if (cfg.chunkLargeFileOnly && size <= partSize) {
            await removeIfExists(joinPath(remoteRoot, dir.path ?? "/", prefix + name));
            return { uploadId: JSON.stringify({ plain: true }), partSize: Math.max(size, 1) };
          }
          if (partSize > MAX_MULTIPART_PART) {
            throw new DriverError("NOT_SUPPORTED", "part uploads need a chunk part size of at most 90 MiB");
          }
          await prepareChunkDir(dir, name);
          return { uploadId: JSON.stringify({ plain: false }), partSize };
        },
        async part(dir, name, uploadId, partNumber, body, size) {
          const { plain } = JSON.parse(uploadId);
          const base = joinPath(remoteRoot, dir.path ?? "/");
          if (plain) {
            if (partNumber !== 1) throw new DriverError("INVALID_CONFIG", "unexpected part number");
            await fs.put(joinPath(base, name), { size, stream: body });
          } else {
            await fs.put(joinPath(base, prefix + name, partName(partNumber - 1)), { size, stream: body });
          }
          return { etag: String(partNumber) };
        },
        async complete(dir, name, uploadId, parts) {
          const { plain } = JSON.parse(uploadId);
          if (!parts.length) {
            const target = plain ? joinPath(remoteRoot, dir.path ?? "/", name) : joinPath(remoteRoot, dir.path ?? "/", prefix + name, partName(0));
            await fs.put(target, { size: 0, stream: new Response(new Uint8Array(0)).body });
          }
        },
        async abort(dir, name, uploadId) {
          const { plain } = JSON.parse(uploadId);
          if (!plain) await removeIfExists(joinPath(remoteRoot, dir.path ?? "/", prefix + name));
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Chunk": "Chunk 分块存储", "Split files into fixed-size parts stored on another cf-pan path.": "将文件切成固定大小的分片，存放到另一个网盘路径。", "Remote path": "存放路径", "Absolute cf-pan path where the parts are stored (on another mount, not inside this one).": "存放分片的网盘绝对路径（须在其他挂载上，不能位于本挂载之内）。", "Part size": "分片大小", "bytes. Keep it ≤ 94371840 (90 MiB) so browsers can upload large files in parts.": "单位为字节。建议不超过 94371840（90 MiB），以便浏览器分片上传大文件。", "Chunk large file only": "仅对大文件分片", "chunk only if file size > part_size": "仅当文件大于分片大小时才分片", "Chunk prefix": "分片文件夹前缀", "the prefix of chunk folder": "分片文件夹的名称前缀", "Custom ext": "自定义扩展名", "Extension appended to every part file name, e.g. `.bin`.": "附加到每个分片文件名的扩展名，例如 `.bin`。", "Store hash": "保存哈希", "Store the file MD5 as a `hash_md5_…` marker next to the parts (single-request uploads only).": "在分片旁保存文件 MD5 标记 `hash_md5_…`（仅限单次请求上传）。", "List workers": "列目录并发数", "How many chunk folders are read in parallel when listing.": "列目录时并行读取的分片文件夹数量。", "Show hidden": "显示隐藏文件", "show hidden directories and files": "显示隐藏的文件夹和文件" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
