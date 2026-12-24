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
function fromHex(hex) {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/aliyundrive/src/secp256k1.ts
var P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
var N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
var GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
var GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
var mod = (a, m) => {
  const r = a % m;
  return r >= 0n ? r : r + m;
};
function inv(a, m) {
  let [lo, hi] = [mod(a, m), m];
  let [x0, x1] = [1n, 0n];
  while (lo > 1n) {
    const q = hi / lo;
    [lo, hi] = [hi - q * lo, lo];
    [x0, x1] = [x1 - q * x0, x0];
  }
  return mod(x0, m);
}
function dbl([x, y, z]) {
  if (z === 0n || y === 0n) return [0n, 1n, 0n];
  const yy = mod(y * y, P);
  const s = mod(4n * x * yy, P);
  const m = mod(3n * x * x, P);
  const x3 = mod(m * m - 2n * s, P);
  const y3 = mod(m * (s - x3) - 8n * yy * yy, P);
  const z3 = mod(2n * y * z, P);
  return [x3, y3, z3];
}
function add(p, q) {
  if (p[2] === 0n) return q;
  if (q[2] === 0n) return p;
  const z1z1 = mod(p[2] * p[2], P);
  const z2z2 = mod(q[2] * q[2], P);
  const u1 = mod(p[0] * z2z2, P);
  const u2 = mod(q[0] * z1z1, P);
  const s1 = mod(p[1] * q[2] * z2z2, P);
  const s2 = mod(q[1] * p[2] * z1z1, P);
  if (u1 === u2) return s1 === s2 ? dbl(p) : [0n, 1n, 0n];
  const h = mod(u2 - u1, P);
  const r = mod(s2 - s1, P);
  const hh = mod(h * h, P);
  const hhh = mod(h * hh, P);
  const v = mod(u1 * hh, P);
  const x3 = mod(r * r - hhh - 2n * v, P);
  const y3 = mod(r * (v - x3) - s1 * hhh, P);
  const z3 = mod(h * p[2] * q[2], P);
  return [x3, y3, z3];
}
function mulG(k) {
  let acc = [0n, 1n, 0n];
  let base = [GX, GY, 1n];
  while (k > 0n) {
    if (k & 1n) acc = add(acc, base);
    base = dbl(base);
    k >>= 1n;
  }
  const zi = inv(acc[2], P);
  const zi2 = mod(zi * zi, P);
  return [mod(acc[0] * zi2, P), mod(acc[1] * zi2 * zi, P)];
}
var toBig = (b) => b.length ? BigInt("0x" + toHex(b)) : 0n;
var to32 = (x) => fromHex(x.toString(16).padStart(64, "0"));
function publicKeyHex(privHex) {
  const [x, y] = mulG(toBig(fromHex(privHex)));
  return x.toString(16).padStart(64, "0") + y.toString(16).padStart(64, "0");
}
var concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
};
async function signHex(privHex, digest2) {
  const d = toBig(fromHex(privHex));
  const z = mod(toBig(digest2), N);
  const x = to32(d);
  const h1 = to32(z);
  let v = new Uint8Array(32).fill(1);
  let k = new Uint8Array(32);
  k = await hmac("SHA-256", k, concat(v, [0], x, h1));
  v = await hmac("SHA-256", k, v);
  k = await hmac("SHA-256", k, concat(v, [1], x, h1));
  v = await hmac("SHA-256", k, v);
  for (; ; ) {
    v = await hmac("SHA-256", k, v);
    const kk = toBig(v);
    if (kk > 0n && kk < N) {
      const [rx, ry] = mulG(kk);
      const r = mod(rx, N);
      if (r !== 0n) {
        let s = mod(inv(kk, N) * (z + r * d), N);
        if (s !== 0n) {
          let rec = (ry & 1n ? 1 : 0) | (rx >= N ? 2 : 0);
          if (s > N >> 1n) {
            s = N - s;
            rec ^= 1;
          }
          return toHex(to32(r)) + toHex(to32(s)) + rec.toString(16).padStart(2, "0");
        }
      }
    }
    k = await hmac("SHA-256", k, concat(v, [0]));
    v = await hmac("SHA-256", k, v);
  }
}

// plugins/aliyundrive/src/index.ts
var API = "https://api.alipan.com";
var SECP_APP_ID = "5dde4e1bdf9e4966b387ba58f4b3fdc3";
var PUT_PART = 10 * 1024 * 1024;
var MP_PART = 32 * 1024 * 1024;
var URL_GROUP = 64;
var src_default = defineDriver({
  manifest: {
    name: "aliyundrive",
    displayName: "阿里云盘",
    version: "1.0.0",
    sdk: 1,
    description: "Aliyun Drive (阿里云盘) through the web API with refresh token. Deprecated upstream; prefer aliyundrive-open.",
    openlist: ["Aliyundrive"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        required: true,
        help: "Web refresh token: log in at www.alipan.com and copy `refresh_token` from localStorage `token`."
      },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "root" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "name",
        options: ["name", "size", "updated_at", "created_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "ASC",
        options: ["ASC", "DESC"].map((v) => ({ label: v, value: v }))
      },
      { key: "internalUpload", label: "Internal upload", type: "boolean", default: false, help: "Upload through Aliyun internal OSS endpoints (only works inside Aliyun networks)." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let session = null;
    let tokenInflight = null;
    let sessionInflight = null;
    async function refreshAccessToken() {
      const res = await ctx.fetch("https://auth.alipan.com/v2/account/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ refresh_token: c.refreshToken, grant_type: "refresh_token" })
      });
      const data = await res.json().catch(() => ({}));
      if (data.code || !data.refresh_token || !data.access_token) {
        throw new DriverError("UNAUTHORIZED", `failed to refresh token: ${data.message || data.code || `HTTP ${res.status}`}`);
      }
      await ctx.state.set("access_token", data.access_token, Math.max(60, Math.min(data.expires_in ?? 7200, 7200) - 300));
      if (data.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: data.refresh_token });
      return data.access_token;
    }
    async function accessToken(force = false) {
      if (!force) {
        const cached = await ctx.state.get("access_token");
        if (cached) return cached;
      }
      tokenInflight ??= refreshAccessToken().finally(() => tokenInflight = null);
      return tokenInflight;
    }
    async function makeSignature(s) {
      const digest2 = fromHex(await sha256Hex(`${SECP_APP_ID}:${s.deviceId}:${s.userId}:0`));
      return signHex(s.privHex, digest2);
    }
    async function createSession() {
      const s = session;
      await call("/users/v1/users/device/create_session", {
        deviceName: "samsung",
        modelName: "SM-G9810",
        nonce: 0,
        pubKey: publicKeyHex(s.privHex),
        refreshToken: c.refreshToken
      }, false);
    }
    async function call(uri, body = {}, sessionRetry = true) {
      let tokenRetried = false;
      let sessionRetries = 0;
      for (; ; ) {
        const headers = {
          authorization: "Bearer	" + await accessToken(false),
          "content-type": "application/json",
          origin: "https://www.alipan.com",
          referer: "https://alipan.com/",
          "x-request-id": crypto.randomUUID(),
          "x-canary": "client=Android,app=adrive,version=v4.1.0",
          "x-signature": session?.signature ?? "",
          "x-device-id": session?.deviceId ?? ""
        };
        const res = await ctx.fetch(uri.startsWith("https://") ? uri : API + uri, { method: "POST", headers, body: JSON.stringify(body) });
        const text = await res.text();
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        }
        const code = res.ok ? "" : data?.code ?? "";
        if (!code) {
          if (!res.ok) throw errorFromStatus(res.status, res.statusText);
          return data;
        }
        if (code === "AccessTokenInvalid" && !tokenRetried) {
          tokenRetried = true;
          await accessToken(true);
          continue;
        }
        if (code === "DeviceSessionSignatureInvalid" && sessionRetry && session && sessionRetries < 3) {
          sessionRetries++;
          sessionInflight ??= createSession().finally(() => sessionInflight = null);
          await sessionInflight;
          continue;
        }
        const msg = `${code}: ${data.message ?? ""}`;
        if (code === "AccessTokenInvalid" || code === "DeviceSessionSignatureInvalid") throw new DriverError("UNAUTHORIZED", msg);
        if (code.startsWith("NotFound")) throw new DriverError("NOT_FOUND", msg);
        if (code.startsWith("AlreadyExist")) throw new DriverError("ALREADY_EXISTS", msg);
        if (code === "TooManyRequests") throw new DriverError("RATE_LIMITED", msg);
        if (code.startsWith("ForbiddenNoPermission") || code === "QuotaExhausted.Drive") throw new DriverError("FORBIDDEN", msg);
        throw errorFromStatus(res.status, msg);
      }
    }
    const sess = () => {
      if (!session) throw new DriverError("INTERNAL", "driver not initialised");
      return session;
    };
    const toObj = (f) => {
      const isDir = f.type === "folder";
      return {
        id: f.file_id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: f.updated_at ? Date.parse(f.updated_at) : void 0,
        created: f.created_at ? Date.parse(f.created_at) : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: f.thumbnail || void 0
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function batch(src, dst, url) {
      const driveId = sess().driveId;
      const r = await call("/v3/batch", {
        requests: [
          {
            headers: { "Content-Type": "application/json" },
            method: "POST",
            id: id(src),
            body: { drive_id: driveId, file_id: id(src), to_drive_id: driveId, to_parent_file_id: id(dst) },
            url
          }
        ],
        resource: "file"
      });
      const item = r.responses?.[0];
      const status = item?.status ?? 0;
      if (status >= 100 && status < 400) return;
      const code = item?.body?.code ?? "";
      const msg = `${code}: ${item?.body?.message ?? ""}`;
      if (code.startsWith("AlreadyExist")) throw new DriverError("ALREADY_EXISTS", msg);
      throw errorFromStatus(status || 502, msg);
    }
    async function createUpload(dir, name, size, partSize) {
      const count = Math.ceil(size / partSize);
      return call("/adrive/v2/file/createWithFolders", {
        check_name_mode: "overwrite",
        drive_id: sess().driveId,
        name,
        parent_file_id: id(dir),
        part_info_list: Array.from({ length: count }, (_, i) => ({ part_number: i + 1 })),
        size,
        type: "file",
        content_hash_name: "none",
        proof_version: "v1"
      });
    }
    const partUrl = (p) => c.internalUpload && p.internal_upload_url ? p.internal_upload_url : p.upload_url;
    async function putPart(url, body, length) {
      const res = await ctx.fetch(url, { method: "PUT", headers: { "content-length": String(length) }, body });
      if (!res.ok && res.status !== 409) {
        throw new DriverError("UPSTREAM", `part upload failed: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
      }
    }
    async function complete(fileId, uploadId) {
      const r = await call("/v2/file/complete", { drive_id: sess().driveId, file_id: fileId, upload_id: uploadId });
      if (r.file_id !== fileId) throw new DriverError("UPSTREAM", "upload complete failed");
      return toObj(r);
    }
    const driver = {
      async init() {
        const u = await call("/v2/user/get", {}, false);
        if (!u.user_id || !u.default_drive_id) throw new DriverError("UPSTREAM", "failed to get user info");
        const deviceId = await sha256Hex(u.user_id);
        const base = { userId: u.user_id, driveId: u.default_drive_id, deviceId, privHex: deviceId };
        const key = `signature:${deviceId}`;
        let signature = await ctx.state.get(key);
        if (!signature) {
          signature = await makeSignature(base);
          await ctx.state.set(key, signature);
        }
        session = { ...base, signature };
      },
      async root() {
        return { id: c.rootFolderId || "root", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let marker = "";
        do {
          const r = await call("/v2/file/list", {
            drive_id: sess().driveId,
            fields: "*",
            image_thumbnail_process: "image/resize,w_400/format,jpeg",
            image_url_process: "image/resize,w_1920/format,jpeg",
            limit: 200,
            marker,
            order_by: c.orderBy,
            order_direction: c.orderDirection,
            parent_file_id: id(dir),
            video_thumbnail_process: "video/snapshot,t_0,f_jpg,ar_auto,w_300",
            url_expire_sec: 14400
          });
          for (const f of r.items ?? []) out.push(toObj(f));
          marker = r.next_marker;
        } while (marker);
        return out;
      },
      async link(file) {
        const r = await call("/v2/file/get_download_url", {
          drive_id: sess().driveId,
          file_id: id(file),
          expire_sec: 14400
        });
        if (!r.url) throw new DriverError("UPSTREAM", "no download url");
        const exp = r.expiration ? Date.parse(r.expiration) : NaN;
        return {
          url: r.url,
          headers: { Referer: "https://www.alipan.com/" },
          expiresAt: Number.isFinite(exp) ? exp - 6e4 : Date.now() + 36e5
        };
      },
      async mkdir(parent, name) {
        const r = await call("/adrive/v2/file/createWithFolders", {
          check_name_mode: "refuse",
          drive_id: sess().driveId,
          name,
          parent_file_id: id(parent),
          type: "folder"
        });
        if (r.exist) throw new DriverError("ALREADY_EXISTS", `${name} already exists`);
      },
      async rename(obj, newName) {
        return toObj(
          await call("/v3/file/update", { check_name_mode: "refuse", drive_id: sess().driveId, file_id: id(obj), name: newName })
        );
      },
      async move(obj, dst) {
        await batch(obj, dst, "/file/move");
      },
      async copy(obj, dst) {
        await batch(obj, dst, "/file/copy");
      },
      async remove(obj) {
        await call("/v2/recyclebin/trash", { drive_id: sess().driveId, file_id: id(obj) });
      },
      async put(dir, file) {
        const { body: sized, size } = await fileBody(file);
        const stream = new Response(sized).body;
        const created = await createUpload(dir, file.name, size, PUT_PART);
        const parts = created.part_info_list ?? [];
        let n = 0;
        for await (const chunk of chunkStream(stream, PUT_PART)) {
          const p = parts[n++];
          if (!p) throw new DriverError("UPSTREAM", "upstream returned too few upload urls");
          await putPart(partUrl(p), chunk, chunk.byteLength);
        }
        if (n === 0 && parts[0]) await putPart(partUrl(parts[0]), new Uint8Array(0), 0);
        return complete(created.file_id, created.upload_id);
      },
      // uploadId = "<file_id>|<upload_id>"; part URLs are kept in ctx.state in groups.
      multipart: {
        async init(dir, name, size) {
          const r = await createUpload(dir, name, size, MP_PART);
          const urls = (r.part_info_list ?? []).map(partUrl);
          for (let g = 0; g * URL_GROUP < urls.length; g++) {
            await ctx.state.set(`mp:${r.file_id}:${g}`, urls.slice(g * URL_GROUP, (g + 1) * URL_GROUP), 86400);
          }
          return { uploadId: `${r.file_id}|${r.upload_id}`, partSize: MP_PART };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const [fileId] = uploadId.split("|");
          const i = partNumber - 1;
          const group = await ctx.state.get(`mp:${fileId}:${Math.floor(i / URL_GROUP)}`);
          const url = group?.[i % URL_GROUP];
          if (!url) throw new DriverError("NOT_FOUND", "upload session expired or unknown part");
          const fl = await sizedBody(body, size);
          await putPart(url, fl.body, size);
          return { etag: String(partNumber) };
        },
        async complete(_dir, _name, uploadId, parts) {
          const [fileId, up] = uploadId.split("|");
          const obj = await complete(fileId, up);
          const groups = Math.ceil(Math.max(1, parts.length) / URL_GROUP);
          for (let g = 0; g < groups; g++) await ctx.state.delete(`mp:${fileId}:${g}`);
          return obj;
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Aliyun Drive (阿里云盘) through the web API with refresh token. Deprecated upstream; prefer aliyundrive-open.": "通过网页版 API 和刷新令牌访问阿里云盘。上游已不推荐，建议使用“阿里云盘 Open”。", "Refresh token": "刷新令牌 (Refresh token)", "Web refresh token: log in at www.alipan.com and copy `refresh_token` from localStorage `token`.": "网页版刷新令牌：登录 www.alipan.com，从 localStorage 的 `token` 中复制 `refresh_token`。", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "name": "名称", "size": "大小", "updated_at": "更新时间", "created_at": "创建时间", "Order direction": "排序方向", "ASC": "升序", "DESC": "降序", "Internal upload": "内网上传", "Upload through Aliyun internal OSS endpoints (only works inside Aliyun networks).": "通过阿里云内网 OSS 地址上传（仅在阿里云内网中有效）。" }, "en": { "阿里云盘": "Aliyun Drive", "Aliyun Drive (阿里云盘) through the web API with refresh token. Deprecated upstream; prefer aliyundrive-open.": "Aliyun Drive through the web API with refresh token. Deprecated upstream; prefer Aliyun Drive Open." } };
var entry_default = src_default;
export {
  entry_default as default
};
