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
function basename(p) {
  const n = normalizePath(p);
  return n.slice(n.lastIndexOf("/") + 1);
}

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/alias/src/index.ts
var permissionDenied = () => new DriverError("FORBIDDEN", 'permission denied (the write/put conflict policy of this alias is "disabled")');
var pathConflict = () => new DriverError("FORBIDDEN", "path conflict");
var samePathLeak = () => new DriverError("FORBIDDEN", "leak some of same-name dirs");
var notEnoughSrc = () => new DriverError("FORBIDDEN", "cannot move fewer objs to more paths, please try copying");
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function getPair(line) {
  const i = line.indexOf(":");
  if (i >= 0 && !line.slice(0, i).includes("/")) return [line.slice(0, i), line.slice(i + 1)];
  return [basename(line), line];
}
function filterFunc(policy) {
  if (policy === "all") return (err) => [true, err];
  let all = true;
  let l = 0;
  return (err) => {
    if (err) {
      if (policy === "all_strict") return [false, samePathLeak()];
      if (policy === "deterministic_or_all" && l >= 2) return [false, samePathLeak()];
      all = false;
    } else {
      if (policy === "first") return [false, null];
      if (policy === "deterministic" && l > 0) return [false, pathConflict()];
      if (policy === "deterministic_or_all" && l > 0 && !all) return [false, samePathLeak()];
      l++;
    }
    return [true, err];
  };
}
async function joinAll(items, fn) {
  const errs = [];
  for (const x of items) {
    try {
      await fn(x);
    } catch (e) {
      errs.push(DriverError.from(e));
    }
  }
  if (errs.length === 1) throw errs[0];
  if (errs.length > 1) throw new DriverError(errs[0].code, errs.map((e) => e.detail).join("; "));
}
var src_default = defineDriver({
  manifest: {
    name: "alias",
    displayName: "Alias",
    version: "1.0.0",
    sdk: 1,
    description: "Merge one or more cf-pan paths into a single mount.",
    openlist: ["Alias"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "paths",
        label: "Paths",
        type: "text",
        required: true,
        placeholder: "/r2/movies\nbackup:/onedrive/movies",
        help: "One absolute cf-pan path per line, optionally as `name:path`. Lines with the same name are merged into one folder (the first line wins for same-name files); with only one name, its paths become the mount root. Paths must not be inside this mount."
      },
      { key: "readConflictPolicy", label: "Read conflict policy", type: "select", default: "first", options: [
        { label: "first", value: "first" },
        { label: "random", value: "random" },
        { label: "all", value: "all" }
      ], help: "Which backend serves a file that exists in several paths: the first one, a random one, or a random one among all copies that exist." },
      { key: "writeConflictPolicy", label: "Write conflict policy", type: "select", default: "disabled", options: [
        { label: "disabled", value: "disabled" },
        { label: "first", value: "first" },
        { label: "deterministic", value: "deterministic" },
        { label: "deterministic_or_all", value: "deterministic_or_all" },
        { label: "all", value: "all" },
        { label: "all_strict", value: "all_strict" }
      ], help: "How the driver handles identical backend paths when renaming, removing, or making directories. `first` = only the first backend that has it; `deterministic` = refuse if more than one has it; `all` = every backend that has it; `all_strict` = refuse unless all of them have it." },
      { key: "putConflictPolicy", label: "Put conflict policy", type: "select", default: "disabled", options: [
        { label: "disabled", value: "disabled" },
        { label: "first", value: "first" },
        { label: "deterministic", value: "deterministic" },
        { label: "deterministic_or_all", value: "deterministic_or_all" },
        { label: "all", value: "all" },
        { label: "all_strict", value: "all_strict" },
        { label: "random", value: "random" }
      ], help: "How the driver handles identical backend paths when uploading, copying, or moving. Same meanings as above; `random` = upload to one random backend folder." },
      { key: "fileConsistencyCheck", label: "File consistency check", type: "boolean", default: false, help: "Only treat same-name files on other backends as copies when size and hashes match." }
    ]
  },
  create(ctx) {
    const fs = ctx.fs;
    if (!fs) throw new DriverError("INVALID_CONFIG", "alias needs access to other mounts and cannot run as a remote plugin");
    const cfg = ctx.config;
    const own = normalizePath(ctx.mount.path);
    const rootOrder = [];
    const pathMap = /* @__PURE__ */ new Map();
    for (const raw of (cfg.paths ?? "").split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const [k, v] = getPair(line);
      const p = normalizePath(v.trim());
      if (own === "/" || p === own || p.startsWith(own + "/")) {
        throw new DriverError("INVALID_CONFIG", `path ${p} is inside this mount`);
      }
      if (!pathMap.has(k)) {
        rootOrder.push(k);
        pathMap.set(k, []);
      }
      pathMap.get(k).push(p);
    }
    if (!rootOrder.length) throw new DriverError("INVALID_CONFIG", "paths is required");
    const single = rootOrder.length === 1;
    const readPolicy = ["first", "random", "all"].includes(cfg.readConflictPolicy) ? cfg.readConflictPolicy : "first";
    const writePolicy = cfg.writeConflictPolicy || "disabled";
    const putPolicy = cfg.putConflictPolicy || "disabled";
    function targets(path) {
      const p = normalizePath(path);
      let roots;
      let sub;
      if (single) {
        roots = pathMap.get(rootOrder[0]);
        sub = p;
      } else {
        const rest = p.slice(1);
        const i = rest.indexOf("/");
        roots = pathMap.get(i < 0 ? rest : rest.slice(0, i));
        sub = i < 0 ? "/" : rest.slice(i);
      }
      return roots ? roots.map((root) => ({ path: joinPath(root, sub), root })) : null;
    }
    const isNameRoot = (path) => !single && normalizePath(path).split("/").filter(Boolean).length <= 1;
    async function tryStat(path) {
      try {
        return await fs.stat(path);
      } catch (e) {
        return DriverError.from(e);
      }
    }
    const consistent = (a, b) => {
      if (a.size !== b.size) return false;
      for (const [k, v] of Object.entries(a.hash ?? {})) {
        const h = b.hash?.[k];
        if (h && h !== v) return false;
      }
      return true;
    };
    async function getAllObjs(path, filter) {
      const cands = targets(path);
      if (!cands) throw new DriverError("NOT_FOUND", `${path} not found`);
      let idx = -1;
      let ref;
      for (let i = 0; i < cands.length; i++) {
        const r = await tryStat(cands[i].path);
        if (!(r instanceof DriverError)) {
          idx = i;
          ref = r;
          break;
        }
      }
      if (idx < 0 || !ref) throw new DriverError("NOT_FOUND", `${path} not found`);
      const entries = [
        { ...cands[idx], verified: true },
        ...idx > 0 ? [null] : [],
        ...cands.slice(idx + 1).map((c) => ({ ...c, verified: false }))
      ];
      const out = [];
      for (const e of entries) {
        let err = null;
        if (!e) {
          err = new DriverError("NOT_FOUND", "object not found");
        } else if (!e.verified) {
          const o = await tryStat(e.path);
          if (o instanceof DriverError) err = o;
          else if (!ref.isDir && o.isDir) err = new DriverError("NOT_FOUND", "not a file");
          else if (!ref.isDir && cfg.fileConsistencyCheck && !consistent(ref, o)) err = new DriverError("NOT_FOUND", "object not found");
          else if (ref.isDir && !o.isDir) err = new DriverError("NOT_FOUND", "not a folder");
        }
        const [cont, e2] = filter(err);
        if (e2) {
          if (cont) continue;
          throw e2;
        }
        out.push({ path: e.path, root: e.root });
        if (!cont) break;
      }
      if (!out.length) throw new DriverError("NOT_FOUND", `${path} not found`);
      return out;
    }
    function writeObjs(path) {
      if (writePolicy === "disabled") throw permissionDenied();
      if (isNameRoot(path)) throw new DriverError("FORBIDDEN", "the alias folders themselves cannot be changed");
      return getAllObjs(path, filterFunc(writePolicy));
    }
    async function putObjs(path) {
      if (putPolicy === "disabled") throw permissionDenied();
      if (!single && normalizePath(path) === "/") throw new DriverError("FORBIDDEN", "cannot write to the alias root");
      const objs = await getAllObjs(path, filterFunc(putPolicy === "random" ? "all" : putPolicy));
      if (putPolicy === "random") {
        const i = Math.floor(Math.random() * objs.length);
        return objs.slice(i, i + 1);
      }
      return objs;
    }
    async function copyPairs(src, dstDir) {
      const dsts = await putObjs(dstDir);
      const byRoot = /* @__PURE__ */ new Map();
      for (const d of dsts) byRoot.set(d.root, [...byRoot.get(d.root) ?? [], d]);
      const allocating = new Set(dsts);
      const srcs = await getAllObjs(src, filterFunc("all"));
      const pairs = [];
      for (const s of srcs) {
        const list = byRoot.get(s.root);
        if (!list) continue;
        for (const d of list) {
          pairs.push([s, d]);
          allocating.delete(d);
        }
        byRoot.delete(s.root);
      }
      for (const d of allocating) {
        const s = readPolicy === "first" ? srcs[0] : srcs[Math.floor(Math.random() * srcs.length)];
        pairs.push([s, d]);
      }
      return pairs;
    }
    async function movePairs(src, dstDir) {
      const dsts = await putObjs(dstDir);
      const srcs = await getAllObjs(src, filterFunc("all"));
      if (srcs.length < dsts.length) throw notEnoughSrc();
      const byRoot = /* @__PURE__ */ new Map();
      for (const d of dsts) byRoot.set(d.root, [...byRoot.get(d.root) ?? [], d]);
      const allocating = new Set(dsts);
      const pairs = [];
      const rest = [];
      for (const s of srcs) {
        const list = byRoot.get(s.root);
        if (list?.length) {
          const d = list.shift();
          if (!list.length) byRoot.delete(s.root);
          pairs.push([s, d]);
          allocating.delete(d);
        } else {
          rest.push(s);
        }
      }
      for (const d of allocating) pairs.push([rest.shift(), d]);
      return { pairs, rest };
    }
    const toObj = (name, o) => ({
      name,
      size: o.size,
      isDir: o.isDir,
      modified: o.modified,
      created: o.created,
      hash: o.hash,
      thumb: o.thumb
    });
    const driver = {
      async get(path) {
        const cands = targets(path);
        if (!cands) return null;
        for (const c of cands) {
          const r = await tryStat(c.path);
          if (!(r instanceof DriverError)) return toObj(basename(path), r);
        }
        return null;
      },
      async list(dir) {
        const path = dir.path ?? "/";
        if (!single && normalizePath(path) === "/") {
          return rootOrder.map((name) => ({ name, size: 0, isDir: true }));
        }
        const cands = targets(path);
        if (!cands) throw new DriverError("NOT_FOUND", `${path} not found`);
        const seen = /* @__PURE__ */ new Map();
        let firstErr;
        let ok = false;
        for (const c of cands) {
          let items;
          try {
            items = await fs.list(c.path);
          } catch (e) {
            firstErr ??= e;
            continue;
          }
          ok = true;
          for (const o of items) if (!seen.has(o.name)) seen.set(o.name, toObj(o.name, o));
        }
        if (!ok) throw firstErr;
        return [...seen.values()];
      },
      async link(file, args) {
        const path = file.path ?? "/";
        let order;
        if (readPolicy === "all") {
          const all = await getAllObjs(path, filterFunc("all"));
          order = shuffle(all.map((t) => t.path));
        } else {
          const cands = (targets(path) ?? []).map((t) => t.path);
          order = readPolicy === "random" ? shuffle(cands) : cands;
        }
        let lastErr = new DriverError("NOT_FOUND", `${path} not found`);
        for (const p of order) {
          try {
            return await fs.link(p, args);
          } catch (e) {
            lastErr = e;
          }
        }
        throw lastErr;
      },
      async mkdir(parent, name) {
        const objs = await writeObjsForParent(parent.path ?? "/");
        await joinAll(objs, (o) => fs.mkdir(joinPath(o.path, name)));
      },
      async rename(obj, newName) {
        const objs = await writeObjs(obj.path ?? "/");
        await joinAll(objs, (o) => fs.rename(o.path, newName));
      },
      async remove(obj) {
        const objs = await writeObjs(obj.path ?? "/");
        await joinAll(objs, (o) => fs.remove(o.path));
      },
      async copy(obj, dstDir) {
        const pairs = await copyPairs(obj.path ?? "/", dstDir.path ?? "/");
        await joinAll(pairs, ([s, d]) => fs.copy(s.path, d.path));
      },
      async move(obj, dstDir) {
        if (isNameRoot(obj.path ?? "/")) throw new DriverError("FORBIDDEN", "the alias folders themselves cannot be moved");
        const { pairs, rest } = await movePairs(obj.path ?? "/", dstDir.path ?? "/");
        await joinAll([...pairs.map((p) => ({ p })), ...rest.map((r) => ({ r }))], async (x) => {
          if ("p" in x) await fs.move(x.p[0].path, x.p[1].path);
          else await fs.remove(x.r.path);
        });
      },
      async put(dir, file) {
        const objs = await putObjs(dir.path ?? "/");
        if (objs.length === 1) {
          await fs.put(joinPath(objs[0].path, file.name), { size: file.size, mime: file.mime, stream: file.stream });
          return;
        }
        const branches = [];
        let rest = file.stream;
        for (let i = 0; i < objs.length - 1; i++) {
          const [a, b] = rest.tee();
          branches.push(a);
          rest = b;
        }
        branches.push(rest);
        const results = await Promise.allSettled(
          objs.map(async (o, i) => {
            try {
              await fs.put(joinPath(o.path, file.name), { size: file.size, mime: file.mime, stream: branches[i] });
            } catch (e) {
              await branches[i].cancel().catch(() => {
              });
              throw e;
            }
          })
        );
        const errs = results.flatMap((r) => r.status === "rejected" ? [DriverError.from(r.reason)] : []);
        if (errs.length) throw new DriverError(errs[0].code, errs.map((e) => e.detail).join("; "));
      }
    };
    function writeObjsForParent(path) {
      if (writePolicy === "disabled") throw permissionDenied();
      if (!single && normalizePath(path) === "/") throw new DriverError("FORBIDDEN", "cannot create folders in the alias root");
      return getAllObjs(path, filterFunc(writePolicy));
    }
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Alias": "别名（合并目录）", "Merge one or more cf-pan paths into a single mount.": "将一个或多个网盘路径合并成一个挂载。", "Paths": "路径列表", "One absolute cf-pan path per line, optionally as `name:path`. Lines with the same name are merged into one folder (the first line wins for same-name files); with only one name, its paths become the mount root. Paths must not be inside this mount.": "每行一个网盘绝对路径，可写成 `名称:路径`。同名的行会合并为一个文件夹（同名文件以靠前的行为准）；如果只有一个名称，其路径直接作为挂载根目录。路径不能位于本挂载之内。", "Read conflict policy": "读取冲突策略", "Which backend serves a file that exists in several paths: the first one, a random one, or a random one among all copies that exist.": "同一文件存在于多个路径时由哪个后端提供：第一个、随机一个，或从所有存在的副本中随机一个。", "first": "第一个", "random": "随机", "all": "全部", "Write conflict policy": "写入冲突策略", "How the driver handles identical backend paths when renaming, removing, or making directories. `first` = only the first backend that has it; `deterministic` = refuse if more than one has it; `all` = every backend that has it; `all_strict` = refuse unless all of them have it.": "重命名、删除或新建文件夹时，如何处理多个后端中的相同路径。`first`：只操作第一个存在的后端；`deterministic`：多个后端都存在时拒绝；`all`：操作所有存在的后端；`all_strict`：不是所有后端都存在时拒绝。", "disabled": "禁用", "deterministic": "确定唯一 (deterministic)", "deterministic_or_all": "确定唯一或全部 (deterministic_or_all)", "all_strict": "严格全部 (all_strict)", "Put conflict policy": "上传冲突策略", "How the driver handles identical backend paths when uploading, copying, or moving. Same meanings as above; `random` = upload to one random backend folder.": "上传、复制或移动时，如何处理多个后端中的相同路径。各选项含义同上；`random`：随机上传到一个后端文件夹。", "File consistency check": "文件一致性检查", "Only treat same-name files on other backends as copies when size and hashes match.": "仅当大小和哈希一致时，才把其他后端的同名文件视为副本。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
