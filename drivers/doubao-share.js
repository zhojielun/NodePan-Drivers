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

// plugins/doubao-share/src/index.ts
var BASE = "https://www.doubao.com";
var UA_NT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var DIRECTORY = 1;
var VIDEO = 6;
var AUDIO = 7;
function extractShareId(input) {
  const s = input.trim();
  if (s.startsWith("http")) return /\/drive\/s\/([a-zA-Z0-9]+)/.exec(s)?.[1] ?? "";
  return s;
}
function parseShares(text) {
  const rootShares = [];
  const paths = /* @__PURE__ */ new Map();
  for (const raw of text.trim().split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split("|");
    const shareId = extractShareId(parts[0]);
    if (!shareId) continue;
    const p = parts.length > 1 ? parts[1].replace(/^\/+|\/+$/g, "") : "";
    if (!p) {
      rootShares.push(shareId);
      continue;
    }
    const prev = paths.get(p);
    if (prev && prev !== shareId) throw new DriverError("INVALID_CONFIG", `路径冲突: 路径 '${p}' 被多个不同的分享ID使用: ${prev}, ${shareId}`);
    paths.set(p, shareId);
  }
  for (const [p1, id1] of paths)
    for (const [p2, id2] of paths)
      if (p1 !== p2 && id1 !== id2 && p2.startsWith(p1 + "/"))
        throw new DriverError("INVALID_CONFIG", `路径冲突: 路径 '${p1}' (ID: ${id1}) 与路径 '${p2}' (ID: ${id2}) 存在层次冲突`);
  if (!rootShares.length && !paths.size) throw new DriverError("INVALID_CONFIG", "no valid share_ids found");
  return { rootShares, paths };
}
var src_default = defineDriver({
  manifest: {
    name: "doubao-share",
    displayName: "豆包分享",
    version: "1.0.0",
    sdk: 1,
    description: "Browse Doubao (豆包) share links.",
    openlist: ["DoubaoShare"],
    capabilities: { range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "cookie", label: "Cookie", type: "text", secret: true, help: "Optional `Cookie` header of a logged-in www.doubao.com session." },
      {
        key: "shareIds",
        label: "Share IDs",
        type: "text",
        required: true,
        help: "One per line: `share id or link` or `share id or link|virtual/path`. Links look like `https://www.doubao.com/drive/s/<id>`."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const { rootShares, paths } = parseShares(c.shareIds || "");
    async function request(path, body) {
      const u = new URL(BASE + path);
      u.searchParams.set("version_code", "20800");
      u.searchParams.set("device_platform", "web");
      const res = await ctx.fetch(u.toString(), {
        method: "POST",
        headers: { ...c.cookie ? { cookie: c.cookie } : {}, "user-agent": UA_NT, "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300));
      }
      if (!res.ok) throw errorFromStatus(res.status, data?.message || data?.msg || text.slice(0, 300));
      const code = Number(data?.code ?? 0);
      if (code !== 0) {
        const msg = data?.error?.message || data?.message || data?.msg || "";
        throw new DriverError("UPSTREAM", `doubao API error (code: ${code}): ${msg}`);
      }
      return data;
    }
    async function paginate(path, base, field) {
      const out = [];
      const seen = /* @__PURE__ */ new Set();
      let cursor = "";
      for (; ; ) {
        const body = { ...base };
        if (cursor) {
          body.cursor = cursor;
          body.size = 50;
        } else body.need_full_path = false;
        const r = await request(path, body);
        out.push(...r.data?.[field] ?? []);
        const next = String(r.data?.next_cursor ?? "-1");
        if (next === "-1" || next === "" || seen.has(next)) break;
        seen.add(next);
        cursor = next;
      }
      return out;
    }
    const toObj = (f, shareId) => {
      const isDir = f.node_type === DIRECTORY;
      return {
        id: f.id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: f.update_time ? f.update_time * 1e3 : void 0,
        created: f.create_time ? f.create_time * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        extra: { shareId, key: f.key, nodeType: f.node_type }
      };
    };
    const shareRoot = async (shareId) => (await paginate("/samantha/aispace/share/overview", { share_id: shareId }, "node_list")).map((f) => toObj(f, shareId));
    const virtualDir = (name, vpath) => ({ name, size: 0, isDir: true, extra: { virtualPath: vpath } });
    function virtualChildren(vpath) {
      const prefix = vpath ? vpath + "/" : "";
      const names = /* @__PURE__ */ new Set();
      for (const p of paths.keys()) if (p.startsWith(prefix)) names.add(p.slice(prefix.length).split("/")[0]);
      return [...names].map((n) => virtualDir(n, prefix + n));
    }
    const driver = {
      async root() {
        return { id: "", name: "", size: 0, isDir: true, extra: { virtualPath: "" } };
      },
      /** `list()` skips shares that fail. */
      async check() {
        const ids = [...rootShares, ...paths.values()];
        if (!ids.length) throw new DriverError("INVALID_CONFIG", "no valid share link or ID");
        for (const id of ids) await shareRoot(id);
      },
      async list(dir) {
        const extra = dir.extra ?? {};
        if (extra.shareId && dir.id) {
          return (await paginate("/samantha/aispace/share/node_info", { share_id: extra.shareId, node_id: dir.id }, "children")).map(
            (f) => toObj(f, extra.shareId)
          );
        }
        const vpath = extra.virtualPath ?? "";
        const mounted = vpath ? paths.get(vpath) : void 0;
        if (mounted) return shareRoot(mounted);
        const out = virtualChildren(vpath);
        if (!vpath) {
          for (const id of rootShares) {
            try {
              out.push(...await shareRoot(id));
            } catch (e) {
              ctx.log.warn(`doubao-share: failed to list share ${id}: ${e instanceof Error ? e.message : String(e)}`);
            }
          }
        }
        return out;
      },
      async link(file) {
        const extra = file.extra;
        if (!extra?.shareId || !file.id) throw new DriverError("NOT_FOUND", "not a shared file");
        let url;
        if (extra.nodeType === VIDEO || extra.nodeType === AUDIO) {
          const r = await request("/samantha/media/get_play_info", {
            key: extra.key,
            share_id: extra.shareId,
            node_id: file.id
          });
          url = r.data?.original_media_info?.main_url;
        } else {
          const r = await request("/samantha/aispace/get_download_info", {
            requests: [{ node_id: file.id }]
          });
          url = r.data?.download_infos?.[0]?.main_url;
        }
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        return { url, headers: { "user-agent": UA_NT }, expiresAt: Date.now() + 10 * 60 * 1e3 };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse Doubao (豆包) share links.": "浏览豆包分享链接。", "Optional `Cookie` header of a logged-in www.doubao.com session.": "可选，已登录 www.doubao.com 的 `Cookie` 请求头。", "Share IDs": "分享链接", "One per line: `share id or link` or `share id or link|virtual/path`. Links look like `https://www.doubao.com/drive/s/<id>`.": "每行一个：`分享 ID 或链接`，或 `分享 ID 或链接|虚拟路径`。链接形如 `https://www.doubao.com/drive/s/<id>`。" }, "en": { "豆包分享": "Doubao Share", "Browse Doubao (豆包) share links.": "Browse Doubao share links." } };
var entry_default = src_default;
export {
  entry_default as default
};
