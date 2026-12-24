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
var md5Hex = async (d) => toHex(await digest("MD5", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/terabox/src/index.ts
var UA = "terabox;1.37.0.7;PC;PC-Windows;10.0.22631;WindowsTeraBox";
var DEFAULT_BASE = "https://www.terabox.com";
var DEFAULT_PREFIX = "jp";
var MB = 1024 * 1024;
var INITIAL_CHUNK = 4 * MB;
var INITIAL_THRESHOLD = 4 * 1024 * MB;
var PLACEHOLDER_MD5 = ["5910a591dd8fc18c32a8f3df4fdc1761", "a5fc157d78e6ad1c7e114b056c92821e"];
function chunkSizeFor(size) {
  let chunk = INITIAL_CHUNK;
  let threshold = INITIAL_THRESHOLD;
  if (size < chunk) return size;
  while (size > threshold) {
    chunk *= 2;
    threshold *= 2;
  }
  return chunk;
}
function sign(s1, s2) {
  const a = new Array(256);
  const p = new Array(256);
  const v = s1.length;
  for (let q = 0; q < 256; q++) {
    a[q] = s1.charCodeAt(q % v) & 255;
    p[q] = q;
  }
  for (let u = 0, q = 0; q < 256; q++) {
    u = (u + p[q] + a[q]) % 256;
    [p[q], p[u]] = [p[u], p[q]];
  }
  const o = new Uint8Array(s2.length);
  for (let i = 0, u = 0, q = 0; q < s2.length; q++) {
    i = (i + 1) % 256;
    u = (u + p[i]) % 256;
    [p[i], p[u]] = [p[u], p[i]];
    const k = p[(p[i] + p[u]) % 256];
    o[q] = s2.charCodeAt(q) & 255 ^ k;
  }
  return toBase64(o);
}
var encodeURIComponentGo = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
function getStrBetween(raw, start, end) {
  const i = raw.indexOf(start);
  if (i < 0) return "";
  const j = raw.indexOf(end, i + start.length);
  return j < 0 ? "" : raw.slice(i + start.length, j);
}
var src_default = defineDriver({
  manifest: {
    name: "terabox",
    displayName: "TeraBox",
    version: "1.0.0",
    sdk: 1,
    description: "TeraBox through its web API (cookie login).",
    openlist: ["Terabox"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootPath", label: "Root folder path", type: "string", default: "/" },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        required: true,
        help: "Log in at www.terabox.com in a browser and copy the whole `Cookie` request header (must include `ndus`)."
      },
      {
        key: "downloadApi",
        label: "Download API",
        type: "select",
        default: "official",
        options: ["official", "crack"].map((v) => ({ label: v, value: v }))
      },
      { key: "orderBy", label: "Order by", type: "select", default: "name", options: ["name", "time", "size"].map((v) => ({ label: v, value: v })) },
      { key: "orderDirection", label: "Order direction", type: "select", default: "asc", options: ["asc", "desc"].map((v) => ({ label: v, value: v })) }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const rootPath = normalizePath(c.rootPath || "/");
    const prefix = async () => await ctx.state.get("url_domain_prefix") || DEFAULT_PREFIX;
    const baseUrl = async () => {
      const p = await ctx.state.get("url_domain_prefix");
      return p ? `https://${p}.terabox.com` : DEFAULT_BASE;
    };
    const headers = (base) => ({
      cookie: c.cookie,
      accept: "application/json, text/plain, */*",
      referer: base,
      "user-agent": UA,
      "x-requested-with": "XMLHttpRequest"
    });
    let jsTokenInflight = null;
    async function resetJsToken() {
      jsTokenInflight ??= (async () => {
        const base = await baseUrl();
        const res = await ctx.fetch(base, { headers: headers(base) });
        const html = await res.text();
        const token = getStrBetween(html, "`function%20fn%28a%29%7Bwindow.jsToken%20%3D%20a%7D%3Bfn%28%22", "%22%29`");
        if (!token) throw new DriverError("UNAUTHORIZED", `jsToken not found in TeraBox home page (HTTP ${res.status}); check the cookie`);
        await ctx.state.set("js_token", token, 6 * 3600);
        return token;
      })().finally(() => jsTokenInflight = null);
      return jsTokenInflight;
    }
    async function request(path, method, params = {}, body, noRetry = false) {
      for (let hops = 0; ; hops++) {
        const base = await baseUrl();
        const u = new URL(path.startsWith("https://") ? path : base + path);
        const jsToken = await ctx.state.get("js_token") ?? "";
        const q = { app_id: "250528", web: "1", channel: "dubox", clienttype: "0", jsToken, ...params };
        for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
        const h = headers(base);
        let reqBody;
        if (body?.form) {
          h["content-type"] = "application/x-www-form-urlencoded";
          reqBody = new URLSearchParams(body.form).toString();
        } else if (body?.raw !== void 0) {
          h["content-type"] = "application/x-www-form-urlencoded";
          reqBody = body.raw;
        } else if (body?.multipart) {
          const fd = new FormData();
          fd.append(body.multipart.field, new Blob([body.multipart.data]), body.multipart.name);
          reqBody = fd;
        }
        const res = await ctx.fetch(u.toString(), { method, headers: h, body: reqBody });
        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200));
        }
        const errno = Number(data?.errno ?? 0);
        if (errno === 4000023 || errno === 450016) {
          await resetJsToken();
          if (!noRetry) {
            noRetry = true;
            continue;
          }
        } else if (errno === -6) {
          const p = res.headers.get("url-domain-prefix");
          if (p && hops < 3 && p !== await ctx.state.get("url_domain_prefix")) {
            await ctx.state.set("url_domain_prefix", p);
            continue;
          }
        }
        return data;
      }
    }
    function check(data, what) {
      const errno = Number(data?.errno ?? 0);
      if (errno === 0) return;
      const msg = `${what}: errno ${errno}`;
      if (errno === 9e3) throw new DriverError("FORBIDDEN", "terabox is not yet available in this area");
      if (errno === -6 || errno === 4000023 || errno === 450016) throw new DriverError("UNAUTHORIZED", `${msg} (cookie invalid or expired)`);
      if (errno === -9 || errno === 31066) throw new DriverError("NOT_FOUND", msg);
      if (errno === -8 || errno === 31061) throw new DriverError("ALREADY_EXISTS", msg);
      throw new DriverError("UPSTREAM", msg);
    }
    const full = (p) => normalizePath(rootPath + "/" + p);
    const pathOf = (o) => full(o.path ?? "/");
    const child = (dir, name) => full(`${dir.path ?? "/"}/${name}`);
    const toObj = (f) => {
      const isDir = f.isdir === 1;
      return {
        id: String(f.fs_id),
        name: f.server_filename,
        size: f.size ?? 0,
        isDir,
        modified: f.server_mtime ? f.server_mtime * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.server_filename),
        thumb: f.thumbs?.url3 || void 0,
        extra: { path: f.path }
      };
    };
    async function manage(opera, filelist) {
      const raw = `async=0&filelist=${encodeURIComponentGo(JSON.stringify(filelist))}&ondup=newcopy`;
      check(await request("/api/filemanager", "POST", { onnest: "fail", opera }, { raw }), `filemanager ${opera}`);
    }
    async function linkOfficial(file) {
      const info = await request("/api/home/info", "GET");
      check(info, "home/info");
      const signStr = sign(String(info?.data?.sign3 ?? ""), String(info?.data?.sign1 ?? ""));
      const r = await request("/api/download", "GET", {
        type: "dlink",
        fidlist: `[${file.id}]`,
        sign: signStr,
        vip: "2",
        timestamp: String(Math.floor(Date.now() / 1e3))
      });
      const dlink = r?.dlink?.[0]?.dlink;
      if (!dlink) throw new DriverError("UPSTREAM", `fid ${file.id} no dlink found, errno: ${r?.errno}`);
      const res = await ctx.fetch(dlink, { headers: { cookie: c.cookie, "user-agent": UA }, redirect: "manual" });
      await res.body?.cancel();
      const loc = res.headers.get("location");
      if (!loc) throw new DriverError("UPSTREAM", `dlink did not redirect (HTTP ${res.status})`);
      return loc;
    }
    async function linkCrack(file) {
      const r = await request("/api/filemetas", "GET", { target: JSON.stringify([pathOf(file)]), dlink: "1", origin: "dlna" });
      check(r, "filemetas");
      const dlink = r?.info?.[0]?.dlink;
      if (!dlink) throw new DriverError("UPSTREAM", "no dlink returned");
      return dlink;
    }
    async function locateUpload() {
      const res = await ctx.fetch(`https://${await prefix()}-data.terabox.com/rest/2.0/pcs/file?method=locateupload`);
      const d = await res.json().catch(() => ({}));
      if (!d.host) throw new DriverError("UPSTREAM", `locateupload failed (HTTP ${res.status})`);
      return d.host;
    }
    async function precreate(dirPath, path, size, mtime) {
      const r = await request("/api/precreate", "POST", {}, {
        form: {
          path,
          autoinit: "1",
          target_path: dirPath,
          block_list: JSON.stringify(size > INITIAL_CHUNK ? PLACEHOLDER_MD5 : PLACEHOLDER_MD5.slice(0, 1)),
          local_mtime: mtime,
          file_limit_switch_v34: "true"
        }
      });
      if (Number(r?.errno ?? 0) !== 0) throw new DriverError("UPSTREAM", `[terabox] failed to precreate file, errno: ${r?.errno}`);
      return r.return_type === 2 ? null : String(r.uploadid);
    }
    async function uploadChunk(host, path, uploadId, partseq, name, data) {
      const local = await md5Hex(data);
      let last = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        const r = await request(
          `https://${host}/rest/2.0/pcs/superfile2`,
          "POST",
          { method: "upload", path: encodeURIComponentGo(path), uploadid: uploadId, partseq: String(partseq) },
          { multipart: { field: "file", name, data } }
        ).catch((e) => {
          last = e instanceof Error ? e.message : String(e);
          return null;
        });
        if (r?.md5 === local) return local;
        if (r) last = `MD5 mismatch or error (errno ${r.errno ?? "?"})`;
      }
      throw new DriverError("UPSTREAM", `chunk ${partseq} upload failed: ${last}`);
    }
    async function createFile(dirPath, path, size, uploadId, md5s, mtime) {
      const r = await request("/api/create", "POST", { isdir: "0", rtype: "1" }, {
        form: { path, size: String(size), uploadid: uploadId, target_path: dirPath, block_list: JSON.stringify(md5s), local_mtime: mtime }
      });
      if (Number(r?.errno ?? 0) !== 0) throw new DriverError("UPSTREAM", `[terabox] failed to create file, errno: ${r?.errno}`);
    }
    const nowSec = () => String(Math.floor(Date.now() / 1e3));
    const driver = {
      async init() {
        const r = await request("/api/check/login", "GET");
        const errno = Number(r?.errno ?? 0);
        if (errno === 9e3) throw new DriverError("FORBIDDEN", "terabox is not yet available in this area");
        if (errno !== 0) throw new DriverError("UNAUTHORIZED", "failed to check login status according to cookie");
      },
      async list(dir) {
        const out = [];
        const params = { dir: pathOf(dir), num: "100" };
        if (c.orderBy) {
          params.order = c.orderBy;
          if (c.orderDirection === "desc") params.desc = "1";
        }
        for (let page = 1; ; page++) {
          const r = await request("/api/list", "GET", { ...params, page: String(page) });
          check(r, "list");
          const list = r?.list ?? [];
          if (list.length === 0) break;
          for (const f of list) out.push(toObj(f));
        }
        return out;
      },
      async link(file) {
        const url = c.downloadApi === "crack" ? await linkCrack(file) : await linkOfficial(file);
        return { url, headers: { "user-agent": UA }, expiresAt: Date.now() + 30 * 60 * 1e3 };
      },
      async mkdir(parent, name) {
        const r = await request("/api/create", "POST", { a: "commit" }, { form: { path: child(parent, name), isdir: "1", block_list: "[]" } });
        check(r, "mkdir");
      },
      async rename(obj, newName) {
        await manage("rename", [{ path: pathOf(obj), newname: newName }]);
      },
      async move(obj, dst) {
        await manage("move", [{ path: pathOf(obj), dest: pathOf(dst), newname: obj.name }]);
      },
      async copy(obj, dst) {
        await manage("copy", [{ path: pathOf(obj), dest: pathOf(dst), newname: obj.name }]);
      },
      async remove(obj) {
        await manage("delete", [pathOf(obj)]);
      },
      async put(dir, file) {
        const { body, size } = await fileBody(file);
        const host = await locateUpload();
        const dirPath = pathOf(dir);
        const path = child(dir, file.name);
        const mtime = nowSec();
        const uploadId = await precreate(dirPath, path, size, mtime);
        if (uploadId === null) {
          if (!(body instanceof ArrayBuffer)) await body.cancel();
          return;
        }
        const stream = body instanceof ArrayBuffer ? new Response(body).body : body;
        const md5s = [];
        let seq = 0;
        if (size > 0) {
          for await (const chunk of chunkStream(stream, chunkSizeFor(size))) md5s.push(await uploadChunk(host, path, uploadId, seq++, file.name, chunk));
        }
        await createFile(dirPath, path, size, uploadId, md5s, mtime);
      },
      // uploadId = JSON [size, upload host, terabox uploadid, local_mtime]; etag = chunk MD5.
      multipart: {
        async init(dir, name, size) {
          const host = await locateUpload();
          const mtime = nowSec();
          const id = await precreate(pathOf(dir), child(dir, name), size, mtime);
          if (id === null) throw new DriverError("UPSTREAM", "server reported the file already exists (rapid upload); nothing to upload");
          return { uploadId: JSON.stringify([size, host, id, mtime]), partSize: chunkSizeFor(size) || INITIAL_CHUNK };
        },
        async part(dir, name, uploadId, partNumber, body) {
          const [, host, id] = JSON.parse(uploadId);
          const data = new Uint8Array(await new Response(body).arrayBuffer());
          return { etag: await uploadChunk(host, child(dir, name), id, partNumber - 1, name, data) };
        },
        async complete(dir, name, uploadId, parts) {
          const [size, , id, mtime] = JSON.parse(uploadId);
          const md5s = [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => p.etag);
          await createFile(pathOf(dir), child(dir, name), size, id, md5s, mtime);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "TeraBox through its web API (cookie login).": "通过网页版 API 访问 TeraBox（Cookie 登录）。", "Root folder path": "根文件夹路径", "Log in at www.terabox.com in a browser and copy the whole `Cookie` request header (must include `ndus`).": "在浏览器登录 www.terabox.com，复制完整的 `Cookie` 请求头（必须包含 `ndus`）。", "Download API": "下载 API", "official": "官方链接 (official)", "crack": "解析链接 (crack)", "Order by": "排序依据", "name": "名称", "time": "时间", "size": "大小", "Order direction": "排序方向", "asc": "升序", "desc": "降序" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
