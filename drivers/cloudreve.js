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
function encodePath(p) {
  return p.split("/").map((s) => encodeURIComponent(s)).join("/");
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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/cloudreve/src/index.ts
var DEFAULT_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var LOGIN_PATH = "/user/session";
var SUPPORTED_POLICIES = ["local", "remote", "onedrive", "s3"];
var src_default = defineDriver({
  manifest: {
    name: "cloudreve",
    displayName: "Cloudreve",
    version: "1.0.0",
    sdk: 1,
    description: "Cloudreve V3 server (/api/v3).",
    openlist: ["Cloudreve"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "address", label: "Address", type: "url", required: true, placeholder: "https://cloudreve.example.com" },
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "/" },
      { key: "username", label: "Username", type: "string" },
      { key: "password", label: "Password", type: "password" },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        help: "Value of the `cloudreve-session` cookie. Required when the site's login needs a captcha; otherwise username/password is enough."
      },
      { key: "customUA", label: "Custom User-Agent", type: "string" },
      {
        key: "enableThumbAndFolderSize",
        label: "Enable thumbnails and folder size",
        type: "boolean",
        default: false,
        help: "Costs one extra request per entry when listing."
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const address = (c.address ?? "").trim().replace(/\/+$/, "");
    if (!address) throw new DriverError("INVALID_CONFIG", "address is required");
    const rootPath = normalizePath(c.rootFolderPath || "/");
    const ua = () => c.customUA || DEFAULT_UA;
    const hasCreds = () => !!(c.username && c.password);
    const SESSION_KEY = "session";
    let loginInflight = null;
    async function getCookie() {
      const s = await ctx.state.get(SESSION_KEY);
      if (s && s.base === (c.cookie ?? "")) return s.value;
      return c.cookie ?? "";
    }
    const setCookie = (value) => ctx.state.set(SESSION_KEY, { base: c.cookie ?? "", value });
    function sessionFrom(res) {
      for (const sc of res.headers.getSetCookie()) {
        const m = /^\s*cloudreve-session=([^;]*)/.exec(sc);
        if (m) return m[1];
      }
      return void 0;
    }
    function codeError(code, msg) {
      const m = msg || `code ${code}`;
      if (code === 401) return new DriverError("UNAUTHORIZED", m);
      if (code === 403) return new DriverError("FORBIDDEN", m);
      if (code === 404 || code === 40016) return new DriverError("NOT_FOUND", m);
      if (code === 409 || code === 40004) return new DriverError("ALREADY_EXISTS", m);
      return new DriverError("UPSTREAM", m);
    }
    async function request(method, path, opts = {}) {
      const retryAuth = opts.retryAuth !== false;
      for (let attempt = 0; ; attempt++) {
        const headers = {
          cookie: "cloudreve-session=" + await getCookie(),
          accept: "application/json, text/plain, */*",
          "user-agent": ua(),
          ...opts.headers
        };
        let body = opts.body;
        if (opts.json !== void 0) {
          headers["content-type"] = "application/json";
          body = JSON.stringify(opts.json);
        }
        const res = await ctx.fetch(address + "/api/v3" + path, { method, headers, body });
        const text = await res.text();
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
        let r;
        try {
          r = JSON.parse(text);
        } catch {
          throw new DriverError("UPSTREAM", `invalid response from ${path}`);
        }
        if (r.code !== 0) {
          if (r.code === 401 && path !== LOGIN_PATH && attempt === 0 && retryAuth && hasCreds()) {
            await login();
            continue;
          }
          throw codeError(r.code, r.msg);
        }
        const sess = sessionFrom(res);
        if (sess) await setCookie(sess);
        return r.data;
      }
    }
    function login() {
      loginInflight ??= (async () => {
        if (!hasCreds()) throw new DriverError("UNAUTHORIZED", "session expired and no username/password configured");
        const site = await request("GET", "/site/config");
        if (site?.loginCaptcha)
          throw new DriverError("UNAUTHORIZED", "this site requires a login captcha; set the Cookie field (cloudreve-session) instead");
        await request("POST", LOGIN_PATH, { json: { username: c.username, Password: c.password, captchaCode: "" } });
      })().finally(() => loginInflight = null);
      return loginInflight;
    }
    const full = (o) => joinPath(rootPath, o.path ?? "/");
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const convertSrc = (o) => ({ dirs: o.isDir ? [id(o)] : [], items: o.isDir ? [] : [id(o)] });
    const getDirectory = (p) => request("GET", "/directory" + encodePath(p));
    async function thumb(fileId) {
      const res = await ctx.fetch(`${address}/api/v3/file/thumb/${encodeURIComponent(fileId)}`, {
        redirect: "manual",
        headers: {
          cookie: "cloudreve-session=" + await getCookie(),
          accept: "image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
          "user-agent": ua()
        }
      });
      await res.body?.cancel();
      const loc = res.headers.get("location");
      if (!loc) return void 0;
      return loc.startsWith("/") ? address + loc : loc;
    }
    async function toObj(f) {
      const isDir = f.type === "dir";
      let size = f.size;
      let thumbUrl;
      if (c.enableThumbAndFolderSize) {
        if (isDir) {
          const p = await request("GET", `/object/property/${encodeURIComponent(f.id)}?is_folder=true`);
          size = p?.size ?? 0;
        } else {
          thumbUrl = await thumb(f.id);
        }
      }
      return {
        id: f.id,
        name: f.name,
        size: size ?? 0,
        isDir,
        modified: f.date ? Date.parse(f.date) : void 0,
        created: f.create_date ? Date.parse(f.create_date) : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: thumbUrl
      };
    }
    async function createSession(dir, name, size) {
      const dirPath = full(dir);
      const r = await getDirectory(dirPath);
      const policy = r.policy?.type ?? "";
      if (!SUPPORTED_POLICIES.includes(policy))
        throw new DriverError("NOT_SUPPORTED", `upload to storage policy "${policy}" is not supported`);
      const u = await request("PUT", "/file/upload", {
        json: { path: dirPath, size, name, policy_id: r.policy.id, last_modified: Date.now() }
      });
      const chunkSize = u.chunkSize > 0 ? u.chunkSize : Math.max(size, 1);
      return { ...u, chunkSize, policy, size };
    }
    const deleteSession = (sessionID) => request("DELETE", "/file/upload/" + encodeURIComponent(sessionID)).catch(() => void 0);
    async function readResp(res, what) {
      const text = await res.text();
      if (res.status !== 200) throw errorFromStatus(res.status, `${what}: ${text.slice(0, 300)}`);
      let r;
      try {
        r = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `${what}: invalid response`);
      }
      if (r.code !== 0) throw codeError(r.code, r.msg);
    }
    async function uploadChunk(s, index, body, size) {
      const buffered = body instanceof Uint8Array;
      const once = async () => {
        const payload = buffered ? body : (await sizedBody(body, size)).body;
        switch (s.policy) {
          case "local":
            await request("POST", `/file/upload/${encodeURIComponent(s.sessionID)}/${index}`, {
              body: payload,
              headers: { "content-type": "application/octet-stream" },
              retryAuth: buffered
            });
            return "";
          case "remote": {
            const res = await ctx.fetch(`${s.uploadURLs[0]}?chunk=${index}`, {
              method: "POST",
              body: payload,
              headers: { authorization: s.credential ?? "", "user-agent": ua() }
            });
            await readResp(res, "slave upload");
            return "";
          }
          case "onedrive": {
            const start = index * s.chunkSize;
            const res = await ctx.fetch(s.uploadURLs[0], {
              method: "PUT",
              body: payload,
              headers: { "content-range": `bytes ${start}-${start + size - 1}/${s.size}`, "user-agent": ua() }
            });
            const text = await res.text();
            if (res.status !== 200 && res.status !== 201 && res.status !== 202)
              throw errorFromStatus(res.status, `onedrive upload: ${text.slice(0, 300)}`);
            return "";
          }
          case "s3": {
            const url = s.uploadURLs?.[index];
            if (!url) throw new DriverError("UPSTREAM", `no upload URL for part ${index + 1}`);
            const res = await ctx.fetch(url, { method: "PUT", body: payload, headers: { "user-agent": ua() } });
            const etag = res.headers.get("etag");
            await res.body?.cancel();
            if (res.status !== 200) throw errorFromStatus(res.status, `s3 upload: HTTP ${res.status}`);
            if (!etag) throw new DriverError("UPSTREAM", "failed to get ETag from header");
            return etag;
          }
        }
        throw new DriverError("NOT_SUPPORTED", `storage policy "${s.policy}"`);
      };
      if (!buffered) return once();
      for (let attempt = 1; ; attempt++) {
        try {
          return await once();
        } catch (e) {
          if (attempt >= 3 || e instanceof DriverError && (e.code === "UNAUTHORIZED" || e.code === "FORBIDDEN" || e.code === "NOT_SUPPORTED")) throw e;
          await new Promise((r) => setTimeout(r, 1e3 * 2 ** (attempt - 1)));
        }
      }
    }
    async function finish(s, etags) {
      if (s.policy === "onedrive") {
        await request("POST", "/callback/onedrive/finish/" + encodeURIComponent(s.sessionID), {
          body: "{}",
          headers: { "content-type": "application/json" }
        });
      } else if (s.policy === "s3") {
        const xml = "<CompleteMultipartUpload>" + etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e}</ETag></Part>`).join("") + "</CompleteMultipartUpload>";
        if (!s.completeURL) throw new DriverError("UPSTREAM", "missing completeURL");
        const res = await ctx.fetch(s.completeURL, {
          method: "POST",
          body: xml,
          headers: { "content-type": "application/xml", "user-agent": ua() }
        });
        const text = await res.text();
        if (res.status !== 200) throw errorFromStatus(res.status, `s3 complete: ${text.slice(0, 300)}`);
        await request("GET", "/callback/s3/" + encodeURIComponent(s.sessionID));
      }
    }
    const stateKey = (uploadId) => "upload:" + uploadId;
    async function loadSession(uploadId) {
      const s = await ctx.state.get(stateKey(uploadId));
      if (!s) throw new DriverError("NOT_FOUND", "upload session expired");
      return s;
    }
    const driver = {
      async init() {
        if (!await getCookie()) {
          if (!hasCreds()) throw new DriverError("INVALID_CONFIG", "set either username/password or cookie");
          await login();
        }
      },
      async list(dir) {
        const r = await getDirectory(full(dir));
        return Promise.all((r.objects ?? []).map(toObj));
      },
      async link(file) {
        let url = await request("PUT", "/file/download/" + encodeURIComponent(id(file)));
        if (url.startsWith("/api")) url = address + url;
        return { url, headers: { referer: address, "user-agent": ua() } };
      },
      async mkdir(parent, name) {
        await request("PUT", "/directory", { json: { path: joinPath(full(parent), name) } });
      },
      async rename(obj, newName) {
        await request("PATCH", "/object/rename", { json: { action: "rename", new_name: newName, src: convertSrc(obj) } });
      },
      async move(obj, dstDir) {
        await request("PATCH", "/object", {
          json: { action: "move", src_dir: dirname(full(obj)), dst: full(dstDir), src: convertSrc(obj) }
        });
      },
      async copy(obj, dstDir) {
        await request("POST", "/object/copy", { json: { src_dir: dirname(full(obj)), dst: full(dstDir), src: convertSrc(obj) } });
      },
      async remove(obj) {
        await request("DELETE", "/object", { json: convertSrc(obj) });
      },
      async put(dir, file) {
        let stream = file.stream;
        let size = file.size;
        if (size < 0) {
          const buf = await new Response(stream).arrayBuffer();
          size = buf.byteLength;
          stream = new Response(buf).body;
        }
        if (size === 0) {
          await stream.cancel();
          await request("POST", "/file/create", { json: { path: joinPath(full(dir), file.name) } });
          return;
        }
        const s = await createSession(dir, file.name, size);
        try {
          const etags = [];
          let index = 0;
          for await (const chunk of chunkStream(stream, s.chunkSize)) {
            etags.push(await uploadChunk(s, index++, chunk, chunk.byteLength));
          }
          await finish(s, etags);
        } catch (e) {
          await deleteSession(s.sessionID);
          throw e;
        }
      },
      multipart: {
        async init(dir, name, size) {
          if (size <= 0) throw new DriverError("NOT_SUPPORTED", "multipart upload needs a known, non-zero size");
          const s = await createSession(dir, name, size);
          const ttl = s.expires > 0 ? Math.max(60, s.expires - Math.floor(Date.now() / 1e3)) : 86400;
          await ctx.state.set(stateKey(s.sessionID), s, Math.min(ttl, 86400));
          return { uploadId: s.sessionID, partSize: s.chunkSize };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const s = await loadSession(uploadId);
          return { etag: await uploadChunk(s, partNumber - 1, body, size) };
        },
        async complete(_dir, _name, uploadId, parts) {
          const s = await loadSession(uploadId);
          const etags = [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => p.etag);
          try {
            await finish(s, etags);
          } catch (e) {
            await deleteSession(s.sessionID);
            throw e;
          } finally {
            await ctx.state.delete(stateKey(uploadId));
          }
        },
        async abort(_dir, _name, uploadId) {
          await ctx.state.delete(stateKey(uploadId));
          await deleteSession(uploadId);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Cloudreve V3 server (/api/v3).": "Cloudreve V3 服务器（/api/v3）。", "Address": "地址", "Root folder path": "根文件夹路径", "Username": "用户名", "Password": "密码", "Value of the `cloudreve-session` cookie. Required when the site's login needs a captcha; otherwise username/password is enough.": "`cloudreve-session` Cookie 的值。站点登录需要验证码时必填，否则填写用户名和密码即可。", "Custom User-Agent": "自定义 User-Agent", "Enable thumbnails and folder size": "启用缩略图和文件夹大小", "Costs one extra request per entry when listing.": "列目录时每个条目会多一次请求。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
