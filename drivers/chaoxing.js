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
var fileBody = (file) => sizedBody(file.stream, file.size);

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/chaoxing/src/index.ts
var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) quark-cloud-drive/2.5.20 Chrome/100.0.4896.160 Electron/18.3.5.4-b478491100 Safari/537.36 Channel/pckk_other_ch";
var BASE_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var REFERER = "https://chaoxing.com/";
var API = "https://groupweb.chaoxing.com";
var DOWNLOAD_API = "https://noteyd.chaoxing.com";
var UPLOAD_CONFIG_URL = "https://noteyd.chaoxing.com/pc/files/getUploadConfig";
var UPLOAD_URL = "https://pan-yz.chaoxing.com/upload";
var LOGIN_URL = "https://passport2.chaoxing.com/fanyalogin";
var TRANSFER_KEY = "u2oh6Vu^HWe4_AES";
var COOKIE_TTL = 12 * 3600;
async function encryptByAes(message, key) {
  const k = new TextEncoder().encode(key);
  const ck = await crypto.subtle.importKey("raw", k, "AES-CBC", false, ["encrypt"]);
  const ct = await crypto.subtle.encrypt({ name: "AES-CBC", iv: k.slice(0, 16) }, ck, new TextEncoder().encode(message));
  return toBase64(ct);
}
function goQueryEscape(s) {
  let out = "";
  for (const b of new TextEncoder().encode(s)) {
    const ch = String.fromCharCode(b);
    if (/[A-Za-z0-9\-_.~]/.test(ch)) out += ch;
    else if (b === 32) out += "+";
    else out += "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }
  return out;
}
var intStr = (v) => {
  const n = typeof v === "number" ? v : parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) ? n : 0;
};
function parseUploadDate(v) {
  if (typeof v === "number") return v || void 0;
  const s = String(v ?? "");
  if (/^-?\d+$/.test(s)) return +s || void 0;
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)) : void 0;
}
function fileToObj(f) {
  const c = f.content ?? {};
  if (c.folderName) {
    return { id: String(f.id), name: c.folderName, size: 0, isDir: true, modified: f.inserttime || void 0 };
  }
  const fileId = c.fileId || c.objectId || "";
  const name = String(c.name ?? "");
  return {
    id: `${f.id}$${fileId}`,
    name,
    size: intStr(c.size),
    isDir: false,
    modified: parseUploadDate(c.uploadDate),
    mime: mimeFromName(name)
  };
}
var PARAM_FIELDS = [
  ["disableOpt", false],
  ["resid", 0],
  ["crc", ""],
  ["puid", 0],
  ["isfile", false],
  ["pantype", ""],
  ["size", 0],
  ["name", ""],
  ["objectId", ""],
  ["restype", ""],
  ["uploadDate", 0],
  ["modifyDate", 0],
  ["uploadDateFormat", ""],
  ["residstr", ""],
  ["suffix", ""],
  ["preview", ""],
  ["thumbnail", ""],
  ["creator", 0],
  ["duration", 0],
  ["isImg", false],
  ["previewUrl", ""],
  ["filetype", ""],
  ["filepath", ""],
  ["sort", 0],
  ["topsort", 0],
  ["resTypeValue", 0],
  ["extinfo", ""]
];
var src_default = defineDriver({
  manifest: {
    name: "chaoxing",
    displayName: "超星小组盘",
    version: "1.0.0",
    sdk: 1,
    description: "超星 (ChaoXing) group drive. Single file limit 2 GB, no total quota.",
    openlist: ["ChaoXingGroupDrive"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "userName", label: "用户名", type: "string", required: true, help: "超星用户名" },
      { key: "password", label: "密码", type: "password", required: true },
      {
        key: "bbsid",
        label: "bbsid",
        type: "string",
        required: true,
        help: "登录超星后进入个人空间 → 小组，新建小组并点进去，URL 中的 bbsid 参数"
      },
      { key: "rootFolderId", label: "根文件夹 ID", type: "string", default: "-1" },
      { key: "cookie", label: "Cookie", type: "password", help: "可不填，程序会自动登录获取" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    async function login() {
      const form = new FormData();
      form.append("uname", await encryptByAes(c.userName, TRANSFER_KEY));
      form.append("password", await encryptByAes(c.password, TRANSFER_KEY));
      form.append("t", "true");
      const res = await ctx.fetch(LOGIN_URL, { method: "POST", body: form });
      await res.body?.cancel();
      const cookies = res.headers.getSetCookie().map((s) => s.split(";")[0].trim()).filter((s) => s.includes("="));
      if (!cookies.length) throw new DriverError("UNAUTHORIZED", "login failed: no cookie returned (wrong username/password?)");
      return cookies.join("; ");
    }
    let inflight = null;
    async function cookie(force = false) {
      if (!force) {
        const cached = await ctx.state.get("cookie");
        if (cached) return cached;
      }
      inflight ??= (async () => {
        let ck;
        try {
          ck = await login();
        } catch (e) {
          if (!c.cookie) throw e;
          ctx.log.warn("chaoxing login failed, using the configured cookie");
          ck = c.cookie;
        }
        await ctx.state.set("cookie", ck, COOKIE_TTL);
        if (ck !== c.cookie) await ctx.saveConfig({ cookie: ck });
        return ck;
      })().finally(() => inflight = null);
      return inflight;
    }
    async function request(url, query, method = "GET", ua = BASE_UA) {
      const u = new URL(url);
      if (query) for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
      for (let attempt = 0; ; attempt++) {
        const res = await ctx.fetch(u.toString(), {
          method,
          headers: {
            cookie: await cookie(attempt > 0),
            accept: "application/json, text/plain, */*",
            referer: REFERER,
            "user-agent": ua
          }
        });
        const text = await res.text();
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        try {
          return JSON.parse(text);
        } catch {
          if (attempt === 0) continue;
          throw new DriverError("UNAUTHORIZED", "unexpected non-JSON response (cookie expired?)");
        }
      }
    }
    const api = (path, query) => request(API + path, query);
    const check = (r, ok) => {
      if (!ok) throw new DriverError("UPSTREAM", `error:${typeof r.msg === "string" ? r.msg : JSON.stringify(r.msg ?? r.result)}`);
    };
    const recId = (o) => (o.id ?? "").split("$")[0];
    async function getFiles(parent) {
      const folders = await api("/pc/resource/getResourceList", { bbsid: c.bbsid, folderId: parent, recType: "1" });
      if (folders.result !== 1) throw new DriverError("UPSTREAM", `error code is:${folders.result}`);
      const files = await api("/pc/resource/getResourceList", { bbsid: c.bbsid, folderId: parent, recType: "2" });
      return [...folders.list ?? [], ...files.list ?? []];
    }
    async function remove(obj) {
      const r = obj.isDir ? await api("/pc/resource/deleteResourceFolder", { bbsid: c.bbsid, folderIds: obj.id ?? "" }) : await api("/pc/resource/deleteResourceFile", { bbsid: c.bbsid, recIds: recId(obj) });
      check(r, r.result === 1);
    }
    const driver = {
      async init() {
        await cookie();
      },
      async root() {
        return { id: c.rootFolderId || "-1", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        return (await getFiles(dir.id ?? "-1")).map(fileToObj);
      },
      async link(file) {
        const fileId = (file.id ?? "").split("$")[1];
        if (!fileId) throw new DriverError("NOT_FOUND", "file id missing");
        const r = await request(`${DOWNLOAD_API}/screen/note_note/files/status/${encodeURIComponent(fileId)}`, void 0, "POST", UA);
        if (!r.download) throw new DriverError("UPSTREAM", `no download url: ${r.msg ?? ""}`);
        return {
          url: r.download,
          headers: { cookie: await cookie(), referer: REFERER, "user-agent": UA },
          expiresAt: Date.now() + 10 * 6e4
        };
      },
      async mkdir(parent, name) {
        const r = await api("/pc/resource/addResourceFolder", { bbsid: c.bbsid, name, pid: parent.id ?? "-1" });
        check(r, r.result === 1);
      },
      async move(obj, dst) {
        const q = obj.isDir ? { bbsid: c.bbsid, folderIds: obj.id ?? "", targetId: dst.id ?? "-1" } : { bbsid: c.bbsid, recIds: recId(obj), targetId: dst.id ?? "-1" };
        const r = await api("/pc/resource/moveResource", q);
        check(r, r.status === true);
      },
      async rename(obj, newName) {
        if (!obj.isDir) throw new DriverError("NOT_SUPPORTED", "此网盘不支持修改文件名");
        const r = await api("/pc/resource/updateResourceFolderName", { bbsid: c.bbsid, folderId: obj.id ?? "", name: newName });
        check(r, r.result === 1);
      },
      remove,
      async put(dir, file) {
        const pid = dir.id ?? "-1";
        const existing = (await getFiles(pid)).map(fileToObj).find((o) => !o.isDir && o.name === file.name);
        const cfg = await request(UPLOAD_CONFIG_URL);
        if (cfg.result !== 1) throw new DriverError("UPSTREAM", "get upload data error");
        const token = String(cfg.msg?.token ?? "");
        const puid = String(cfg.msg?.puid ?? 0);
        const { body: data, size } = await fileBody(file);
        const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
        const esc = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
        const enc2 = new TextEncoder();
        const head = enc2.encode(
          `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${esc(file.name)}"\r
Content-Type: application/octet-stream\r
\r
`
        );
        const tail = enc2.encode(
          `\r
--${boundary}\r
Content-Disposition: form-data; name="_token"\r
\r
${token}\r
--${boundary}\r
Content-Disposition: form-data; name="puid"\r
\r
${puid}\r
--${boundary}--\r
`
        );
        const fl = new FixedLengthStream(head.byteLength + size + tail.byteLength);
        (async () => {
          const w = fl.writable.getWriter();
          await w.write(head);
          if (data instanceof ArrayBuffer) await w.write(new Uint8Array(data));
          else {
            const reader = data.getReader();
            for (; ; ) {
              const { done, value } = await reader.read();
              if (done) break;
              await w.write(value);
            }
          }
          await w.write(tail);
          await w.close();
        })().catch((e) => fl.writable.abort(e).catch(() => {
        }));
        const res = await ctx.fetch(UPLOAD_URL, {
          method: "POST",
          headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
          body: fl.readable
        });
        const text = (await res.text()).replace(/"resid"\s*:\s*(-?\d+)/g, '"resid":"$1"');
        let up;
        try {
          up = JSON.parse(text);
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, `upload failed: ${text.slice(0, 200)}`);
        }
        if (up.msg !== "success") throw new DriverError("UPSTREAM", `upload failed: ${up.msg ?? text.slice(0, 200)}`);
        const d = up.data ?? {};
        const param = {};
        for (const [k, zero] of PARAM_FIELDS) param[k] = d[k] ?? zero;
        const params = JSON.stringify({ cataid: "100000019", key: up.objectId ?? "", param }).replace(
          /"resid":"(-?\d+)"/g,
          '"resid":$1'
        );
        const r = await api("/pc/resource/addResource", {
          bbsid: c.bbsid,
          pid,
          type: "yunpan",
          params: goQueryEscape(`[${params}]`)
        });
        check(r, r.result === 1);
        if (existing) await remove(existing);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "超星 (ChaoXing) group drive. Single file limit 2 GB, no total quota.": "超星小组网盘。单文件最大 2 GB，总容量不限。" }, "en": { "超星小组盘": "ChaoXing Group Drive", "超星 (ChaoXing) group drive. Single file limit 2 GB, no total quota.": "ChaoXing group drive. Single file limit 2 GB, no total quota.", "用户名": "Username", "超星用户名": "ChaoXing username", "密码": "Password", "登录超星后进入个人空间 → 小组，新建小组并点进去，URL 中的 bbsid 参数": "After logging in to ChaoXing, open Personal space → Groups, create a group and open it: this is the bbsid parameter in the URL", "根文件夹 ID": "Root folder ID", "可不填，程序会自动登录获取": "Optional; obtained automatically by logging in" } };
var entry_default = src_default;
export {
  entry_default as default
};
