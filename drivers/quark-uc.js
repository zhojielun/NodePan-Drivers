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
var bytes = (d) => typeof d === "string" ? enc.encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
function toHex(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/quark-uc/src/index.ts
var SITES = {
  quark: {
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch",
    referer: "https://pan.quark.cn",
    api: "https://drive.quark.cn/1/clouddrive",
    pr: "ucpro"
  },
  uc: {
    ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) uc-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch",
    referer: "https://drive.uc.cn",
    api: "https://pc-api.uc.cn/1/clouddrive",
    pr: "UCBrowser"
  }
};
var OSS_UA = "aliyun-sdk-js/6.6.1 Chrome 98.0.4758.80 on Windows 10 64-bit";
var MAX_PUT = 80 * 1024 * 1024;
var unescapeHtml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|#39);/gi, (m, e) => {
  const l = e.toLowerCase();
  if (l === "amp") return "&";
  if (l === "lt") return "<";
  if (l === "gt") return ">";
  if (l === "quot") return '"';
  if (l === "apos") return "'";
  if (l.startsWith("#x")) return String.fromCodePoint(parseInt(l.slice(2), 16));
  if (l.startsWith("#")) return String.fromCodePoint(parseInt(l.slice(1), 10));
  return m;
});
function setCookie(cookie, name, value) {
  const parts = cookie.split(";").map((s) => s.trim()).filter(Boolean);
  let found = false;
  const out = parts.map((p) => {
    const i = p.indexOf("=");
    if (i > 0 && p.slice(0, i).trim() === name) {
      found = true;
      return `${name}=${value}`;
    }
    return p;
  });
  if (!found) out.push(`${name}=${value}`);
  return out.join("; ");
}
async function readAll(file, max) {
  const tooBig = () => new DriverError("NOT_SUPPORTED", `files above ${max >> 20} MiB cannot be uploaded to this storage (it needs the file hash before the upload starts)`);
  if (file.size > max) {
    await file.stream.cancel();
    throw tooBig();
  }
  const reader = file.stream.getReader();
  if (file.size >= 0) {
    const buf2 = new Uint8Array(file.size);
    let n = 0;
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > buf2.length) throw new DriverError("UPSTREAM", "upload stream longer than declared size");
      buf2.set(value, n);
      n += value.length;
    }
    if (n !== buf2.length) throw new DriverError("UPSTREAM", "upload stream shorter than declared size");
    return buf2;
  }
  const chunks = [];
  let total = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > max) {
      await reader.cancel();
      throw tooBig();
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let o = 0;
  for (const ch of chunks) {
    buf.set(ch, o);
    o += ch.length;
  }
  return buf;
}
var src_default = defineDriver({
  manifest: {
    name: "quark-uc",
    displayName: "夸克网盘 / UC网盘",
    version: "1.0.0",
    sdk: 1,
    description: "Quark Drive (夸克网盘) or UC Drive (UC网盘) with a web cookie.",
    openlist: ["Quark", "UC"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "site",
        label: "Site",
        type: "select",
        required: true,
        default: "quark",
        options: [
          { label: "夸克网盘 (Quark)", value: "quark" },
          { label: "UC网盘 (UC)", value: "uc" }
        ]
      },
      {
        key: "cookie",
        label: "Cookie",
        type: "text",
        secret: true,
        required: true,
        help: "Cookie of pan.quark.cn (Quark) or drive.uc.cn (UC) after logging in, copied from the browser dev tools."
      },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "none",
        options: ["none", "file_type", "file_name", "updated_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "asc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "useTransCodingAddress",
        label: "Use transcoding address",
        type: "boolean",
        default: false,
        help: "You can watch the transcoded video and support 302 redirection (Quark only)."
      },
      { key: "onlyListVideoFile", label: "Only list video files", type: "boolean", default: false }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const site = SITES[c.site] ?? SITES.quark;
    const isQuark = c.site !== "uc";
    const transcoding = () => isQuark && !!c.useTransCodingAddress;
    async function updateCookies(res) {
      let cookie = c.cookie;
      for (const sc of res.headers.getSetCookie()) {
        const m = /^\s*([^=;\s]+)=([^;]*)/.exec(sc);
        if (!m) continue;
        if (m[1] === "__puus" || m[1] === "__pus" && transcoding()) cookie = setCookie(cookie, m[1], m[2]);
      }
      if (cookie !== c.cookie) await ctx.saveConfig({ cookie });
    }
    async function request(method, path, opts = {}) {
      const u = new URL(site.api + path);
      u.searchParams.set("pr", site.pr);
      u.searchParams.set("fr", "pc");
      for (const [k, v] of Object.entries(opts.query ?? {})) u.searchParams.set(k, v);
      const headers = {
        cookie: c.cookie,
        accept: "application/json, text/plain, */*",
        referer: site.referer,
        ...opts.headers
      };
      if (opts.body !== void 0) headers["content-type"] = "application/json";
      const res = await ctx.fetch(u.toString(), { method, headers, body: opts.body === void 0 ? void 0 : JSON.stringify(opts.body) });
      await updateCookies(res);
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200) || res.statusText);
      }
      const status = Number(data?.status ?? res.status);
      const code = Number(data?.code ?? 0);
      if (!res.ok || status >= 400 || code !== 0) {
        const msg = data?.message || `HTTP ${res.status}`;
        if (msg === "file is doloading[同名冲突]") throw new DriverError("ALREADY_EXISTS", msg);
        if (code === 31001 || /require login|login/i.test(msg)) throw new DriverError("UNAUTHORIZED", msg);
        throw errorFromStatus(status >= 400 ? status : res.status >= 400 ? res.status : 502, msg);
      }
      return data;
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const toObj = (f) => {
      const name = unescapeHtml(f.file_name);
      return {
        id: f.fid,
        name,
        size: f.size ?? 0,
        isDir: !f.file,
        modified: f.updated_at || void 0,
        created: f.created_at || void 0,
        mime: f.file ? mimeFromName(name) : void 0,
        extra: { category: f.category }
      };
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    async function uploadAuth(pre, authMeta) {
      const r = await request("POST", "/file/upload/auth", {
        body: { auth_info: pre.data.auth_info, auth_meta: authMeta, task_id: pre.data.task_id }
      });
      return r.data.auth_key;
    }
    const ossUrl = (pre) => `https://${pre.data.bucket}.${pre.data.upload_url.replace(/^https?:\/\//, "")}/${pre.data.obj_key}`;
    async function upPart(pre, mime, partNumber, chunk) {
      const time = (/* @__PURE__ */ new Date()).toUTCString();
      const authKey = await uploadAuth(
        pre,
        `PUT

${mime}
${time}
x-oss-date:${time}
x-oss-user-agent:${OSS_UA}
/${pre.data.bucket}/${pre.data.obj_key}?partNumber=${partNumber}&uploadId=${pre.data.upload_id}`
      );
      const u = new URL(ossUrl(pre));
      u.searchParams.set("partNumber", String(partNumber));
      u.searchParams.set("uploadId", pre.data.upload_id);
      const res = await ctx.fetch(u.toString(), {
        method: "PUT",
        headers: {
          authorization: authKey,
          "content-type": mime,
          referer: "https://pan.quark.cn/",
          "x-oss-date": time,
          "x-oss-user-agent": OSS_UA
        },
        body: chunk
      });
      if (res.status !== 200) throw new DriverError("UPSTREAM", `up status: ${res.status}, error: ${(await res.text()).slice(0, 300)}`);
      await res.body?.cancel();
      return res.headers.get("etag") ?? "";
    }
    async function upCommit(pre, etags) {
      const time = (/* @__PURE__ */ new Date()).toUTCString();
      let body = `<?xml version="1.0" encoding="UTF-8"?>
<CompleteMultipartUpload>
`;
      etags.forEach((e, i) => body += `<Part>
<PartNumber>${i + 1}</PartNumber>
<ETag>${e}</ETag>
</Part>
`);
      body += "</CompleteMultipartUpload>";
      const contentMd5 = toBase64(await digest("MD5", body));
      const callback = toBase64(
        new TextEncoder().encode(JSON.stringify({ callbackUrl: pre.data.callback.callbackUrl, callbackBody: pre.data.callback.callbackBody }))
      );
      const authKey = await uploadAuth(
        pre,
        `POST
${contentMd5}
application/xml
${time}
x-oss-callback:${callback}
x-oss-date:${time}
x-oss-user-agent:${OSS_UA}
/${pre.data.bucket}/${pre.data.obj_key}?uploadId=${pre.data.upload_id}`
      );
      const u = new URL(ossUrl(pre));
      u.searchParams.set("uploadId", pre.data.upload_id);
      const res = await ctx.fetch(u.toString(), {
        method: "POST",
        headers: {
          authorization: authKey,
          "content-md5": contentMd5,
          "content-type": "application/xml",
          referer: "https://pan.quark.cn/",
          "x-oss-callback": callback,
          "x-oss-date": time,
          "x-oss-user-agent": OSS_UA
        },
        body
      });
      if (res.status !== 200) throw new DriverError("UPSTREAM", `up status: ${res.status}, error: ${(await res.text()).slice(0, 300)}`);
      await res.body?.cancel();
    }
    const driver = {
      async init() {
        if (!c.cookie) throw new DriverError("INVALID_CONFIG", "cookie is required");
        await request("GET", "/config");
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        const size = 100;
        const query = {
          pdir_fid: id(dir),
          _size: String(size),
          _fetch_total: "1",
          fetch_all_file: "1",
          fetch_risk_file_name: "1"
        };
        if (c.orderBy && c.orderBy !== "none") query._sort = `file_type:asc,${c.orderBy}:${c.orderDirection || "asc"}`;
        for (let page = 1; ; page++) {
          query._page = String(page);
          const r = await request("GET", "/file/sort", { query });
          for (const f of r.data?.list ?? []) {
            if (c.onlyListVideoFile && f.file && f.category !== 1) continue;
            out.push(toObj(f));
          }
          if (page * size >= (r.metadata?._total ?? 0)) break;
        }
        return out;
      },
      async link(file) {
        if (transcoding() && file.extra?.category === 1 && file.size > 0) {
          const r2 = await request("POST", "/file/v2/play/project", {
            headers: { "user-agent": site.ua },
            body: { fid: id(file), resolutions: "low,normal,high,super,2k,4k", supports: "fmp4_av,m3u8,dolby_vision" }
          });
          const url2 = r2.data?.video_list?.find((v) => v.video_info?.url)?.video_info?.url;
          if (!url2) throw new DriverError("NOT_FOUND", "no link found");
          return { url: url2, expiresAt: Date.now() + 10 * 6e4 };
        }
        const r = await request("POST", "/file/download", {
          headers: { "user-agent": site.ua },
          body: { fids: [id(file)] }
        });
        const url = r.data?.[0]?.download_url;
        if (!url) throw new DriverError("UPSTREAM", "no download url");
        return {
          url,
          headers: { Cookie: c.cookie, Referer: site.referer, "User-Agent": site.ua },
          expiresAt: Date.now() + 10 * 6e4
        };
      },
      async mkdir(parent, name) {
        await request("POST", "/file", { body: { dir_init_lock: false, dir_path: "", file_name: name, pdir_fid: id(parent) } });
        await sleep(1e3);
      },
      async move(obj, dst) {
        await request("POST", "/file/move", { body: { action_type: 1, exclude_fids: [], filelist: [id(obj)], to_pdir_fid: id(dst) } });
      },
      async rename(obj, newName) {
        await request("POST", "/file/rename", { body: { fid: id(obj), file_name: newName } });
      },
      async remove(obj) {
        await request("POST", "/file/delete", { body: { action_type: 1, exclude_fids: [], filelist: [id(obj)] } });
      },
      async put(dir, file) {
        const buf = await readAll(file, MAX_PUT);
        const mime = file.mime || mimeFromName(file.name);
        const [md5, sha1] = await Promise.all([digest("MD5", buf), digest("SHA-1", buf)]);
        const now = Date.now();
        const pre = await request("POST", "/file/upload/pre", {
          body: {
            ccp_hash_update: true,
            dir_name: "",
            file_name: file.name,
            format_type: mime,
            l_created_at: now,
            l_updated_at: now,
            pdir_fid: id(dir),
            size: buf.length
          }
        });
        const hash = await request("POST", "/file/update/hash", {
          body: { md5: toHex(md5), sha1: toHex(sha1), task_id: pre.data.task_id }
        });
        if (hash.data?.finish) return;
        const partSize = pre.metadata.part_size;
        if (!(partSize > 0)) throw new DriverError("UPSTREAM", "invalid part size");
        const etags = [];
        for (let off = 0, n = 1; off < buf.length; off += partSize, n++) {
          etags.push(await upPart(pre, mime, n, buf.subarray(off, Math.min(off + partSize, buf.length))));
        }
        await upCommit(pre, etags);
        await request("POST", "/file/upload/finish", { body: { obj_key: pre.data.obj_key, task_id: pre.data.task_id } });
        await sleep(1e3);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Quark Drive (夸克网盘) or UC Drive (UC网盘) with a web cookie.": "使用网页 Cookie 访问夸克网盘或 UC网盘。", "Site": "站点", "夸克网盘 (Quark)": "夸克网盘", "UC网盘 (UC)": "UC网盘", "Cookie of pan.quark.cn (Quark) or drive.uc.cn (UC) after logging in, copied from the browser dev tools.": "登录 pan.quark.cn（夸克）或 drive.uc.cn（UC）后，从浏览器开发者工具中复制的 Cookie。", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "none": "无", "file_type": "文件类型", "file_name": "文件名", "updated_at": "更新时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Use transcoding address": "使用转码地址", "You can watch the transcoded video and support 302 redirection (Quark only).": "可观看转码后的视频，并支持 302 重定向（仅限夸克）。", "Only list video files": "仅显示视频文件" }, "en": { "夸克网盘 / UC网盘": "Quark / UC", "Quark Drive (夸克网盘) or UC Drive (UC网盘) with a web cookie.": "Quark Drive or UC Drive with a web cookie.", "夸克网盘 (Quark)": "Quark", "UC网盘 (UC)": "UC" } };
var entry_default = src_default;
export {
  entry_default as default
};
