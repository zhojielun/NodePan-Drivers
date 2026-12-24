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
function basename(p) {
  const n = normalizePath(p);
  return n.slice(n.lastIndexOf("/") + 1);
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
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));
async function hmac(algo, key, data) {
  const k = await crypto.subtle.importKey("raw", bytes(key), { name: "HMAC", hash: algo }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, bytes(data)));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/halalcloud-open/src/cid.ts
var MH = {
  17: "SHA-1",
  18: "SHA-256",
  19: "SHA-512"
};
function varint(n) {
  const out = [];
  while (n >= 128) {
    out.push(n & 127 | 128);
    n = Math.floor(n / 128);
  }
  out.push(n);
  return out;
}
var B32 = "abcdefghijklmnopqrstuvwxyz234567";
function base32(bytes2) {
  let out = "";
  let bits = 0;
  let value = 0;
  for (const b of bytes2) {
    value = value << 8 | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[value >>> bits - 5 & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[value << 5 - bits & 31];
  return out;
}
async function cidV1(data, codec, mhType) {
  const algo = MH[mhType];
  if (!algo) throw new DriverError("NOT_SUPPORTED", `unsupported block hash type 0x${mhType.toString(16)}`);
  const digest2 = new Uint8Array(await crypto.subtle.digest(algo, data));
  const head = [...varint(1), ...varint(codec), ...varint(mhType), ...varint(digest2.length)];
  const all = new Uint8Array(head.length + digest2.length);
  all.set(head);
  all.set(digest2, head.length);
  return "b" + base32(all);
}

// plugins/halalcloud-open/src/index.ts
var enc2 = new TextEncoder();
var SLICE_RETRIES = 3;
var PART_TARGET = 32 * 1024 * 1024;
var num = (v) => Number(v ?? 0) || 0;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var src_default = defineDriver({
  manifest: {
    name: "halalcloud-open",
    displayName: "HalalCloud Open",
    version: "1.0.0",
    sdk: 1,
    description: "HalalCloud (2dland) through the open platform API.",
    openlist: ["HalalCloudOpen"],
    capabilities: { mkdir: true, rename: true, move: true, copy: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "/" },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        help: "If using a personal API approach, the RefreshToken is not required."
      },
      { key: "uploadThread", label: "Upload threads", type: "number", default: 3, help: "1 <= thread <= 32 (uploads run sequentially in Workers)" },
      { key: "clientId", label: "Client ID", type: "string", required: true },
      { key: "clientSecret", label: "Client secret", type: "password", required: true },
      { key: "host", label: "Host", type: "string", default: "openapi.2dland.cn" },
      { key: "timeout", label: "Timeout", type: "number", default: 60, help: "timeout in seconds" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const host = () => c.host || "openapi.2dland.cn";
    const timeoutMs = () => (c.timeout > 0 ? c.timeout : 60) * 1e3;
    let inflight = null;
    async function sign(method, path, body, accessToken) {
      const now = /* @__PURE__ */ new Date();
      const ts = now.toISOString().replace(/\.\d{3}Z$/, "Z");
      const date = ts.slice(0, 10);
      const nonce = (BigInt(now.getTime()) * 1000000n + BigInt(Math.floor(Math.random() * 1e6))).toString(36);
      const headers = {
        host: host(),
        "x-hl-nonce": nonce,
        "x-hl-timestamp": ts,
        "other-header": "other-value",
        "content-type": "application/json; charset=utf-8"
      };
      const signed = Object.keys(headers).sort();
      const canonicalHeaders = signed.map((k) => `${k}:${headers[k]}
`).join("");
      const signedHeaders = signed.join(";");
      const canonicalRequest = [method, path, "", canonicalHeaders, signedHeaders, await sha256Hex(body)].join("\n");
      const scope = `${date}/${accessToken}/hl6_request`;
      const stringToSign = ["HL6-HMAC-SHA256", ts, scope, await sha256Hex(canonicalRequest)].join("\n");
      const kDate = await hmac("SHA-256", enc2.encode("HL6" + c.clientSecret), date);
      const kToken = await hmac("SHA-256", kDate, accessToken);
      const kSign = await hmac("SHA-256", kToken, "hl6_request");
      const signature = toHex(await hmac("SHA-256", kSign, stringToSign));
      headers.authorization = `HL6-HMAC-SHA256 Credential=${c.clientId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
      delete headers.host;
      return headers;
    }
    async function raw(path, body, accessToken) {
      const json = JSON.stringify(body ?? {});
      const res = await ctx.fetch(`https://${host()}${path}`, {
        method: "POST",
        headers: await sign("POST", path, json, accessToken),
        body: json,
        signal: AbortSignal.timeout(timeoutMs())
      });
      return { status: res.status, text: await res.text() };
    }
    function apiError(status, text) {
      let msg = text.slice(0, 300);
      try {
        const e = JSON.parse(text);
        if (e.code || e.message) msg = `[${e.code ?? ""}] ${e.message ?? ""}`;
      } catch {
      }
      return errorFromStatus(status, msg);
    }
    async function refresh() {
      const rt = c.refreshToken;
      if (!rt) throw new DriverError("UNAUTHORIZED", "refresh token is empty");
      const r = await raw("/v6/oauth/refresh_token", { refresh_token: rt, grant_type: "refresh_token", client_id: c.clientId }, await ctx.state.get("access_token") ?? "");
      if (r.status < 200 || r.status >= 300) {
        const e = apiError(r.status, r.text);
        throw new DriverError("UNAUTHORIZED", `failed to refresh token: ${e.detail}`);
      }
      const data = JSON.parse(r.text);
      if (!data.access_token) throw new DriverError("UNAUTHORIZED", "failed to refresh token: empty access token");
      await ctx.state.set("access_token", data.access_token, Math.max(60, (num(data.expires_in) || 3600) - 120));
      if (data.refresh_token && data.refresh_token !== rt) await ctx.saveConfig({ refreshToken: data.refresh_token });
      return data.access_token;
    }
    async function api(path, body) {
      let token = await ctx.state.get("access_token") ?? "";
      for (let attempt = 0; ; attempt++) {
        const r = await raw(path, body, token);
        if (r.status === 401 && attempt === 0 && c.refreshToken) {
          inflight ??= refresh().finally(() => inflight = null);
          token = await inflight;
          continue;
        }
        if (r.status < 200 || r.status >= 300) throw apiError(r.status, r.text);
        return r.text ? JSON.parse(r.text) : {};
      }
    }
    const rootPath = () => joinPath(c.rootFolderPath || "/");
    const upPath = (o) => typeof o.extra?.path === "string" ? o.extra.path : joinPath(rootPath(), o.path ?? "/");
    const toObj = (f) => {
      const name = f.name || basename(f.path ?? "");
      const isDir = !!f.dir;
      return {
        id: f.identity || void 0,
        name,
        size: num(f.size),
        isDir,
        modified: num(f.update_ts) || void 0,
        created: num(f.create_ts) || void 0,
        mime: isDir ? void 0 : mimeFromName(name),
        extra: f.path ? { path: f.path } : void 0
      };
    };
    async function createTask(path, size) {
      const t = await api("/v6/userfile/create_upload_task", { path, size: size > 0 ? String(size) : void 0 });
      return {
        created: !!t.created,
        address: t.upload_address ?? "",
        task: t.task ?? "",
        blockSize: num(t.block_size),
        codec: num(t.block_codec) > 0 ? num(t.block_codec) : 85,
        mhType: num(t.block_hash_type) > 0 ? num(t.block_hash_type) : 18
      };
    }
    async function postSlice(s, block) {
      const cid = await cidV1(block, s.codec, s.mhType);
      const url = `${s.address}/${s.task}/${cid}`;
      let last = "";
      for (let i = 0; i < SLICE_RETRIES; i++) {
        if (i > 0) await sleep(2e3 * i);
        const head = await ctx.fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(3e4) }).catch((e) => e);
        if (head instanceof Error) {
          last = head.message;
          continue;
        }
        const exists = await head.text();
        if (head.status !== 200) {
          last = `HTTP ${head.status}`;
          continue;
        }
        if (exists.trim() === "true") return cid;
        const res = await ctx.fetch(url, {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/octet-stream" },
          body: block
        }).catch((e) => e);
        if (res instanceof Error) {
          last = res.message;
          continue;
        }
        const text = await res.text();
        if (res.status === 200 || res.status === 201) return cid;
        last = `HTTP ${res.status}: ${text.slice(0, 200)}`;
      }
      throw new DriverError("UPSTREAM", `upload file slice failed after ${SLICE_RETRIES} times: ${last}`);
    }
    async function postBlocks(s, stream) {
      const cids = [];
      for await (const block of chunkStream(stream, s.blockSize)) cids.push(await postSlice(s, block));
      return cids;
    }
    async function makeFile(s, cids) {
      let last = "";
      for (let i = 0; i < SLICE_RETRIES; i++) {
        if (i > 0) await sleep(2e3 * i);
        const res = await ctx.fetch(`${s.address}/${s.task}`, {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(cids)
        });
        const text = await res.text();
        if (res.status === 200 || res.status === 201) {
          const f = JSON.parse(text);
          return toObj({ identity: f.identity, path: f.path, size: f.size });
        }
        last = `HTTP ${res.status}: ${text.slice(0, 200)}`;
        if (text.includes("not found")) break;
      }
      throw new DriverError("UPSTREAM", `mk file slice failed: ${last}`);
    }
    const checkSession = (s) => {
      if (!s.address || !s.task || s.blockSize <= 0) throw new DriverError("UPSTREAM", "invalid upload task returned by server");
    };
    const driver = {
      async init() {
        await api("/v6/user/get", {});
      },
      async root() {
        return { name: "", size: 0, isDir: true, extra: { path: rootPath() } };
      },
      async list(dir) {
        const out = [];
        let token = "";
        do {
          const r = await api("/v6/userfile/list", {
            parent: { path: upPath(dir) },
            list_info: { limit: "100", token: token || void 0 }
          });
          for (const f of r.files ?? []) out.push(toObj(f));
          token = r.list_info?.token ?? "";
        } while (token);
        return out;
      },
      async link(file) {
        const r = await api(
          "/v6/userfile/get_direct_download_address",
          file.id ? { identity: file.id } : { path: upPath(file) }
        );
        if (!r.download_address) throw new DriverError("UPSTREAM", "no download address");
        const exp = num(r.expire_at);
        return { url: r.download_address, expiresAt: exp > 0 ? exp : Date.now() + 36e5 };
      },
      async mkdir(parent, name) {
        await api("/v6/userfile/create", { path: upPath(parent), name });
      },
      async move(obj, dst) {
        await api("/v6/userfile/move", { source: [{ path: upPath(obj) }], dest: { path: upPath(dst) } });
      },
      async rename(obj, newName) {
        await api("/v6/userfile/rename", { path: upPath(obj), name: newName });
      },
      async copy(obj, dst) {
        await api("/v6/userfile/copy", {
          source: [obj.id ? { identity: obj.id } : { path: upPath(obj) }],
          dest: dst.id ? { identity: dst.id } : { path: upPath(dst) }
        });
      },
      async remove(obj) {
        await api("/v6/userfile/delete", { source: [{ identity: obj.id, path: upPath(obj) }] });
      },
      async put(dir, file) {
        const s = await createTask(joinPath(upPath(dir), file.name), Math.max(0, file.size));
        if (s.created) {
          await file.stream.cancel();
          return;
        }
        checkSession(s);
        return makeFile(s, await postBlocks(s, file.stream));
      },
      // uploadId = JSON Session; each part's etag = comma-joined block CIDs.
      multipart: {
        async init(dir, name, size) {
          const s = await createTask(joinPath(upPath(dir), name), size);
          if (!s.created) checkSession(s);
          const partSize = s.blockSize > 0 ? Math.max(1, Math.floor(PART_TARGET / s.blockSize)) * s.blockSize : PART_TARGET;
          return { uploadId: JSON.stringify(s), partSize };
        },
        async part(_dir, _name, uploadId, _partNumber, body) {
          const s = JSON.parse(uploadId);
          if (s.created) {
            await body.cancel();
            return { etag: "" };
          }
          return { etag: (await postBlocks(s, body)).join(",") };
        },
        async complete(_dir, _name, uploadId, parts) {
          const s = JSON.parse(uploadId);
          if (s.created) return;
          const cids = [...parts].sort((a, b) => a.partNumber - b.partNumber).flatMap((p) => p.etag ? p.etag.split(",") : []);
          return makeFile(s, cids);
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "HalalCloud (2dland) through the open platform API.": "通过开放平台 API 访问 HalalCloud（2dland）。", "Root folder path": "根文件夹路径", "Refresh token": "刷新令牌 (Refresh token)", "If using a personal API approach, the RefreshToken is not required.": "使用个人 API 方式时，无需填写刷新令牌。", "Upload threads": "上传线程数", "1 <= thread <= 32 (uploads run sequentially in Workers)": "1 到 32 之间（此处按顺序上传）", "Client ID": "客户端 ID", "Client secret": "客户端密钥", "Host": "主机", "Timeout": "超时时间", "timeout in seconds": "超时时间，单位为秒" }, "en": { "1 <= thread <= 32 (uploads run sequentially in Workers)": "1 <= thread <= 32 (uploads run sequentially here)" } };
var entry_default = src_default;
export {
  entry_default as default
};
