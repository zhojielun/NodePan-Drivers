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
  const ext2 = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  return MIME[ext2] ?? "application/octet-stream";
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

// plugins/doubao/src/crc32.ts
var TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(data, prev = 0) {
  let c = ~prev >>> 0;
  for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 255] ^ c >>> 8;
  return ~c >>> 0;
}
var crc32Hex = (data) => crc32(data).toString(16).padStart(8, "0");

// plugins/doubao/src/sign.ts
var REGION = "cn-north-1";
var UNSIGNABLE = /* @__PURE__ */ new Set(["authorization", "content-type", "content-length", "user-agent", "presigned-expires", "expect", "x-amzn-trace-id"]);
function awsEncode(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}
function canonicalQuery(params) {
  return Object.keys(params).sort().map((k) => `${awsEncode(k)}=${awsEncode(params[k])}`).join("&");
}
async function signHeaders(method, url, query, headers, body, service, cred, now = /* @__PURE__ */ new Date()) {
  const iso = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const amzDate = iso;
  const dateStamp = amzDate.slice(0, 8);
  const add = { "X-Amz-Date": amzDate };
  if (cred.sessionToken) add["X-Amz-Security-Token"] = cred.sessionToken;
  const bodyHash = await sha256Hex(body ?? "");
  if (body !== void 0) add["X-Amz-Content-Sha256"] = bodyHash;
  const all = {};
  for (const [k, v] of Object.entries({ ...headers, ...add })) {
    const lk = k.toLowerCase();
    if (lk.startsWith("x-amz-") || !UNSIGNABLE.has(lk)) all[lk] = v.trim().split(/\s+/).join(" ");
  }
  const signed = Object.keys(all).sort();
  const canonicalHeaders = signed.map((k) => `${k}:${all[k]}
`).join("");
  const signedHeaders = signed.join(";");
  const path = new URL(url).pathname || "/";
  const canonicalRequest = [method, path, canonicalQuery(query), canonicalHeaders, signedHeaders, bodyHash].join("\n");
  const scope = `${dateStamp}/${REGION}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await sha256Hex(canonicalRequest)].join("\n");
  let key = await hmac("SHA-256", "AWS4" + cred.secretAccessKey, dateStamp);
  for (const part of [REGION, service, "aws4_request"]) key = await hmac("SHA-256", key, part);
  const signature = toHex(await hmac("SHA-256", key, stringToSign));
  add.Authorization = `AWS4-HMAC-SHA256 Credential=${cred.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return add;
}

// plugins/doubao/src/index.ts
var BASE = "https://www.doubao.com";
var UA_NT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var MB = 1024 * 1024;
var DEFAULT_CHUNK = 5 * MB;
var MAX_ATTEMPTS = 3;
var DIRECTORY = 1;
var FILE = 2;
var IMAGE = 4;
var VIDEO = 6;
var AUDIO = 7;
var NODE_TYPE_NAME = {
  1: "directory",
  2: "file",
  3: "link",
  4: "image",
  5: "pages",
  6: "video",
  7: "audio",
  8: "meeting_minutes"
};
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function dataTypeOf(mime) {
  if (mime.startsWith("video/") || mime.startsWith("audio/")) return "video";
  if (mime.startsWith("image/")) return "image";
  return "file";
}
function randomString() {
  const cs = "0123456789abcdefghijklmnopqrstuvwxyz";
  const r = crypto.getRandomValues(new Uint8Array(11));
  return Array.from(r, (b) => cs[b % cs.length]).join("");
}
function ext(name) {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i);
}
async function retry(fn) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= MAX_ATTEMPTS || e instanceof DriverError && (e.code === "UNAUTHORIZED" || e.code === "FORBIDDEN")) throw e;
      await sleep(500 * 2 ** (i - 1) + Math.random() * 200);
    }
  }
}
var src_default = defineDriver({
  manifest: {
    name: "doubao",
    displayName: "豆包",
    version: "1.0.0",
    sdk: 1,
    description: "Doubao (豆包) AI cloud space, via the web API with a browser cookie.",
    openlist: ["Doubao"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "cookie",
        label: "Cookie",
        type: "text",
        secret: true,
        required: true,
        help: "Copy the full `Cookie` request header from a logged-in www.doubao.com browser session (DevTools → Network)."
      },
      {
        key: "downloadApi",
        label: "Download API",
        type: "select",
        default: "get_file_url",
        options: [
          { label: "get_file_url", value: "get_file_url" },
          { label: "get_download_info", value: "get_download_info" }
        ]
      },
      { key: "limitRate", label: "Limit rate", type: "number", default: 2, help: "limit all api request rate ([limit]r/1s)" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let nextSlot = 0;
    async function waitLimit() {
      const rate = Number(c.limitRate);
      if (!(rate > 0)) return;
      const now = Date.now();
      const at = Math.max(now, nextSlot);
      nextSlot = at + 1e3 / rate;
      if (at > now) await sleep(at - now);
    }
    async function request(path, method, body) {
      const res = await ctx.fetch(BASE + path, {
        method,
        headers: { cookie: c.cookie, "user-agent": UA, ...body !== void 0 ? { "content-type": "application/json" } : {} },
        body: body !== void 0 ? JSON.stringify(body) : void 0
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
    async function userId() {
      const cached = await ctx.state.get("user_id");
      if (cached) return cached;
      const r = await request("/passport/account/info/v2/", "GET");
      const id2 = r.data?.user_id_str || (r.data?.user_id ? String(r.data.user_id) : "");
      if (!id2 || id2 === "0") throw new DriverError("UNAUTHORIZED", `cannot read account info (cookie invalid or expired): ${r.message ?? ""}`);
      await ctx.state.set("user_id", id2, 7 * 86400);
      return id2;
    }
    async function uploadToken(force = false) {
      if (!force) {
        const cached = await ctx.state.get("upload_token");
        if (cached) return cached;
      }
      const auth = (dataType) => request("/alice/upload/auth_token", "POST", { scene: "bot_chat", data_type: dataType }).then((r) => r.data);
      const [file, image, media] = await Promise.all([
        auth("file"),
        auth("image"),
        request("/samantha/media/get_upload_token", "POST", {}).then((r) => r.data)
      ]);
      const t = { alice: { file, image }, samantha: media };
      const exp = [file.auth.expired_time, image.auth.expired_time, media.sts_token.expired_time].map((s) => s ? Date.parse(s) : NaN).filter((n) => !Number.isNaN(n));
      const ttl = exp.length ? Math.floor((Math.min(...exp) - Date.now()) / 1e3) - 120 : 1800;
      if (ttl > 60) await ctx.state.set("upload_token", t, ttl);
      return t;
    }
    const creds = (a) => ({ accessKeyId: a.access_key_id, secretAccessKey: a.secret_access_key, sessionToken: a.session_token });
    async function requestApi(url, method, dataType, tok, query, json) {
      const body = json !== void 0 ? JSON.stringify(json) : void 0;
      const headers = { "user-agent": UA_NT };
      if (method === "POST") headers["Content-Type"] = json !== void 0 ? "application/json" : "text/plain;charset=UTF-8";
      const service = dataType === "video" ? "vod" : "imagex";
      const cred = dataType === "video" ? creds(tok.samantha.sts_token) : creds(tok.alice[dataType].auth);
      Object.assign(headers, await signHeaders(method, url, query, headers, body, service, cred));
      const qs = canonicalQuery(query);
      const res = await ctx.fetch(qs ? `${url}${url.includes("?") ? "&" : "?"}${qs}` : url, { method, headers, body });
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300));
      }
    }
    async function getUploadConfig(dataType, name, size) {
      let tok = await uploadToken();
      let refreshed = false;
      const params = () => dataType === "video" ? [
        tok.samantha.upload_info.video_host,
        {
          Action: "ApplyUploadInner",
          Version: "2020-11-19",
          SpaceName: tok.samantha.upload_info.space_name,
          FileType: "video",
          IsInner: "1",
          NeedFallback: "true",
          FileSize: String(size),
          s: randomString()
        }
      ] : [
        "https://" + tok.alice[dataType].upload_host,
        {
          Action: "ApplyImageUpload",
          Version: "2018-08-01",
          ServiceId: tok.alice[dataType].service_id,
          NeedFallback: "true",
          FileSize: String(size),
          FileExtension: ext(name),
          s: randomString()
        }
      ];
      for (let attempt = 1; ; attempt++) {
        const [url, query] = params();
        const r = await requestApi(
          url,
          "GET",
          dataType,
          tok,
          query
        );
        const err = r.ResponseMetadata?.Error;
        if (!err?.Code) {
          if (!r.Result?.InnerUploadAddress?.UploadNodes?.length) throw new DriverError("UPSTREAM", "get upload_config: no upload node returned");
          return r.Result;
        }
        if (err.CodeN === 100028 && !refreshed) {
          tok = await uploadToken(true);
          refreshed = true;
          continue;
        }
        if (attempt >= MAX_ATTEMPTS) throw new DriverError("UPSTREAM", `get upload_config failed: ${err.Message ?? err.Code}`);
        await sleep(500 * 2 ** (attempt - 1));
      }
    }
    async function newSession(dataType, mime, name, size) {
      const cfg = await getUploadConfig(dataType, name, size);
      const node = cfg.InnerUploadAddress.UploadNodes[0];
      const store = node.StoreInfos[0];
      return {
        dataType,
        mime,
        size,
        uploadUrl: `https://${node.UploadHost}/upload/v1/${store.StoreUri}`,
        storeUri: store.StoreUri,
        auth: store.Auth,
        sessionKey: node.SessionKey,
        key: dataType === "video" ? node.Vid : store.StoreUri,
        partSize: cfg.InnerUploadAddress.AdvanceOption?.SliceSize || DEFAULT_CHUNK
      };
    }
    async function tosHeaders(s, contentType) {
      return {
        Referer: BASE + "/",
        Origin: BASE,
        "User-Agent": UA_NT,
        "X-Storage-U": await userId(),
        Authorization: s.auth,
        "Content-Type": contentType
      };
    }
    async function tosPost(s, query, headers, body) {
      const u = new URL(s.uploadUrl);
      for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
      const res = await ctx.fetch(u.toString(), { method: "POST", headers, body });
      const text = await res.text();
      let d;
      try {
        d = JSON.parse(text);
      } catch {
        throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 300));
      }
      return d;
    }
    async function uploadBytes(s, data, query) {
      const crc = crc32Hex(data);
      const headers = {
        ...await tosHeaders(s, "application/octet-stream"),
        "Content-Crc32": crc,
        "Content-Disposition": `attachment; filename=${awsEncode(s.storeUri).replace(/%20/g, "+")}`
      };
      await retry(async () => {
        const d = await tosPost(s, query, headers, data);
        if (d.code !== 2e3) throw new DriverError("UPSTREAM", `upload part failed: ${d.message ?? ""}`);
        if (d.data?.crc32 !== crc) throw new DriverError("UPSTREAM", `upload part failed: crc32 mismatch, expected ${crc}, got ${d.data?.crc32}`);
      });
      return crc;
    }
    async function initMultipart(s) {
      return retry(async () => {
        const d = await tosPost(s, { uploadmode: "part", phase: "init" }, await tosHeaders(s, "text/plain;charset=UTF-8"));
        if (d.code !== 2e3 || !d.data?.uploadid) throw new DriverError("UPSTREAM", `init upload failed: ${d.message ?? ""}`);
        return d.data.uploadid;
      });
    }
    async function finishMultipart(s, crcs) {
      const body = crcs.map((crc, i) => `${i + 1}:${crc}`).join(",");
      await retry(async () => {
        const d = await tosPost(s, { uploadid: s.uploadId, phase: "finish", uploadmode: "part" }, await tosHeaders(s, "text/plain;charset=UTF-8"), body);
        if (d.code !== 2e3 && d.code !== 4024) throw new DriverError("UPSTREAM", `finish upload failed: ${d.message ?? ""}`);
      });
      await retry(async () => {
        const tok = await uploadToken();
        const r = await requestApi(
          tok.samantha.upload_info.video_host,
          "POST",
          "video",
          tok,
          { Action: "CommitUploadInner", Version: "2020-11-19", SpaceName: tok.samantha.upload_info.space_name },
          { SessionKey: s.sessionKey, Functions: [] }
        );
        if (r.ResponseMetadata?.Error?.Code) throw new DriverError("UPSTREAM", `commit upload failed: ${r.ResponseMetadata.Error.Message ?? r.ResponseMetadata.Error.Code}`);
      });
    }
    async function registerNode(s, dir, name) {
      const nodeType = s.dataType === "video" ? s.mime.startsWith("audio/") ? AUDIO : VIDEO : s.dataType === "image" ? IMAGE : FILE;
      const localId = crypto.randomUUID();
      const r = await retry(
        () => request("/samantha/aispace/upload_node", "POST", {
          node_list: [{ local_id: localId, parent_id: id(dir), name, key: s.key, node_content: {}, node_type: nodeType, size: s.size }],
          request_id: localId
        })
      );
      const n = r.data?.node_list?.[0];
      return {
        id: n?.id,
        name: n?.name ?? name,
        size: s.size,
        isDir: false,
        mime: mimeFromName(name),
        extra: { key: n?.key ?? s.key, nodeType: n?.node_type ?? nodeType, parentId: id(dir) }
      };
    }
    const id = (o) => {
      if (o.id === void 0) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const toObj = (f) => {
      const isDir = f.node_type === DIRECTORY;
      return {
        id: f.id,
        name: f.name,
        size: f.size ?? 0,
        isDir,
        modified: f.update_time ? f.update_time * 1e3 : void 0,
        created: f.create_time ? f.create_time * 1e3 : void 0,
        mime: isDir ? void 0 : mimeFromName(f.name),
        extra: { key: f.key, nodeType: f.node_type, parentId: f.parent_id }
      };
    };
    const sessionKey = (uploadId) => `upload:${uploadId}`;
    const driver = {
      async init() {
        await userId();
        await uploadToken();
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        await waitLimit();
        const out = [];
        const seen = /* @__PURE__ */ new Set();
        let cursor = "";
        for (; ; ) {
          const body = { node_id: id(dir) };
          if (cursor) {
            body.cursor = cursor;
            body.size = 50;
          } else body.need_full_path = false;
          const r = await request("/samantha/aispace/node_info", "POST", body);
          for (const f of r.data?.children ?? []) out.push(toObj(f));
          const next = r.data?.next_cursor ?? "-1";
          if (next === "-1" || next === "" || seen.has(next)) break;
          seen.add(next);
          cursor = next;
        }
        return out;
      },
      async link(file) {
        await waitLimit();
        const key = String(file.extra?.key ?? "");
        const nodeType = Number(file.extra?.nodeType ?? FILE);
        let url;
        if (c.downloadApi === "get_download_info") {
          const r = await request("/samantha/aispace/get_download_info", "POST", {
            requests: [{ node_id: id(file) }]
          });
          url = r.data?.download_infos?.[0]?.main_url;
        } else if (nodeType === VIDEO || nodeType === AUDIO) {
          const r = await request("/samantha/media/get_play_info", "POST", { key, node_id: id(file) });
          url = r.data?.original_media_info?.main_url;
        } else {
          const r = await request("/alice/message/get_file_url", "POST", {
            uris: [key],
            type: NODE_TYPE_NAME[nodeType]
          });
          url = r.data?.file_urls?.[0]?.main_url;
        }
        if (!url) throw new DriverError("UPSTREAM", "no download url returned");
        return { url, headers: { "user-agent": UA_NT }, expiresAt: Date.now() + 10 * 60 * 1e3 };
      },
      async mkdir(parent, name) {
        await waitLimit();
        const r = await request("/samantha/aispace/upload_node", "POST", {
          node_list: [{ local_id: crypto.randomUUID(), name, parent_id: id(parent), node_type: DIRECTORY }]
        });
        const n = r.data?.node_list?.[0];
        if (n?.id) return { id: n.id, name: n.name ?? name, size: 0, isDir: true, extra: { nodeType: DIRECTORY, parentId: id(parent) } };
      },
      async rename(obj, newName) {
        await waitLimit();
        await request("/samantha/aispace/rename_node", "POST", { node_id: id(obj), node_name: newName });
      },
      async move(obj, dst) {
        await waitLimit();
        await request("/samantha/aispace/move_node", "POST", {
          node_list: [{ id: id(obj) }],
          current_parent_id: String(obj.extra?.parentId ?? ""),
          target_parent_id: id(dst)
        });
      },
      async remove(obj) {
        await waitLimit();
        await request("/samantha/aispace/delete_node", "POST", { node_list: [{ id: id(obj) }] });
      },
      async put(dir, file) {
        await waitLimit();
        const mime = file.mime || mimeFromName(file.name);
        let stream = file.stream;
        let size = file.size;
        if (size < 0) {
          const buf = new Uint8Array(await new Response(stream).arrayBuffer());
          size = buf.byteLength;
          stream = new Response(buf).body;
        }
        const s = await newSession(dataTypeOf(mime), mime, file.name, size);
        if (size <= MB) {
          await uploadBytes(s, new Uint8Array(await new Response(stream).arrayBuffer()), {});
          return registerNode(s, dir, file.name);
        }
        s.uploadId = await initMultipart(s);
        const crcs = [];
        let part = 0;
        for await (const chunk of chunkStream(stream, s.partSize)) {
          part++;
          crcs.push(await uploadBytes(s, chunk, { uploadid: s.uploadId, part_number: String(part), phase: "transfer" }));
        }
        await finishMultipart(s, crcs);
        return registerNode(s, dir, file.name);
      },
      // uploadId is a random key into ctx.state holding the upload Session; etag = part CRC32.
      multipart: {
        async init(_dir, name, size, mime) {
          await waitLimit();
          const m = mime || mimeFromName(name);
          const s = await newSession(dataTypeOf(m), m, name, size);
          s.uploadId = await initMultipart(s);
          const uploadId = crypto.randomUUID();
          await ctx.state.set(sessionKey(uploadId), s, 86400);
          return { uploadId, partSize: s.partSize };
        },
        async part(_dir, _name, uploadId, partNumber, body) {
          const s = await ctx.state.get(sessionKey(uploadId));
          if (!s?.uploadId) throw new DriverError("NOT_FOUND", "upload session expired");
          const data = new Uint8Array(await new Response(body).arrayBuffer());
          const crc = await uploadBytes(s, data, { uploadid: s.uploadId, part_number: String(partNumber), phase: "transfer" });
          return { etag: crc };
        },
        async complete(dir, name, uploadId, parts) {
          const s = await ctx.state.get(sessionKey(uploadId));
          if (!s?.uploadId) throw new DriverError("NOT_FOUND", "upload session expired");
          const crcs = [...parts].sort((a, b) => a.partNumber - b.partNumber).map((p) => p.etag);
          await finishMultipart(s, crcs);
          const obj = await registerNode(s, dir, name);
          await ctx.state.delete(sessionKey(uploadId));
          return obj;
        },
        async abort(_dir, _name, uploadId) {
          await ctx.state.delete(sessionKey(uploadId));
        }
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Doubao (豆包) AI cloud space, via the web API with a browser cookie.": "通过网页版 API 和浏览器 Cookie 访问豆包 AI 云空间。", "Root folder id": "根文件夹 ID", "Copy the full `Cookie` request header from a logged-in www.doubao.com browser session (DevTools → Network).": "从已登录 www.doubao.com 的浏览器中复制完整的 `Cookie` 请求头（开发者工具 → 网络）。", "Download API": "下载 API", "Limit rate": "请求限速", "limit all api request rate ([limit]r/1s)": "限制所有 API 的请求频率（每秒 [limit] 次）" }, "en": { "豆包": "Doubao", "Doubao (豆包) AI cloud space, via the web API with a browser cookie.": "Doubao AI cloud space, via the web API with a browser cookie." } };
var entry_default = src_default;
export {
  entry_default as default
};
