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
function toBase64(buf, url = false) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  const r = btoa(s);
  return url ? r.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : r;
}
function fromBase64(s) {
  const n = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(n + "===".slice((n.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/degoo/src/index.ts
var LOGIN_URL = "https://rest-api.degoo.com/login";
var ACCESS_TOKEN_URL = "https://rest-api.degoo.com/access-token/v2";
var API_URL = "https://production-appsync.degoo.com/graphql";
var API_KEY = "da2-vs6twz5vnjdavpqndtbzg3prra";
var FOLDER_CHECKSUM = "CgAQAg";
var USER_AGENT = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var TOKEN_REFRESH_THRESHOLD = 5 * 60 * 1e3;
var MIN_REQUEST_INTERVAL = 1e3;
var MAX_BUFFERED_UPLOAD = 90 * 1024 * 1024;
var CHECKSUM_SEED = new Uint8Array([13, 7, 2, 2, 15, 40, 75, 117, 13, 10, 19, 16, 29, 23, 3, 36]);
var Q_CHILDREN = `query GetFileChildren5($Token: String! $ParentID: String $AllParentIDs: [String] $Limit: Int! $Order: Int! $NextToken: String ) { getFileChildren5(Token: $Token ParentID: $ParentID AllParentIDs: $AllParentIDs Limit: $Limit Order: $Order NextToken: $NextToken) { Items { ID ParentID Name Category Size CreationTime LastModificationTime LastUploadTime FilePath IsInRecycleBin DeviceID MetadataID } NextToken } }`;
var Q_DEVICES = `query GetFileChildren5($Token: String! $ParentID: String $AllParentIDs: [String] $Limit: Int! $Order: Int! $NextToken: String ) { getFileChildren5(Token: $Token ParentID: $ParentID AllParentIDs: $AllParentIDs Limit: $Limit Order: $Order NextToken: $NextToken) { Items { ParentID } NextToken } }`;
var Q_OVERLAY = `query GetOverlay4($Token: String!, $ID: IDType!) { getOverlay4(Token: $Token, ID: $ID) { ID ParentID Name Category Size CreationTime LastModificationTime LastUploadTime URL FilePath IsInRecycleBin DeviceID MetadataID } }`;
var M_UPLOAD_FILE = `mutation SetUploadFile3($Token: String!, $FileInfos: [FileInfoUpload3]!) { setUploadFile3(Token: $Token, FileInfos: $FileInfos) }`;
var M_MOVE = `mutation SetMoveFile($Token: String!, $Copy: Boolean, $NewParentID: String!, $FileIDs: [String]!) { setMoveFile(Token: $Token, Copy: $Copy, NewParentID: $NewParentID, FileIDs: $FileIDs) }`;
var M_RENAME = `mutation SetRenameFile($Token: String!, $FileRenames: [FileRenameInfo]!) { setRenameFile(Token: $Token, FileRenames: $FileRenames) }`;
var M_DELETE = `mutation SetDeleteFile5($Token: String!, $IsInRecycleBin: Boolean!, $IDs: [IDType]!) { setDeleteFile5(Token: $Token, IsInRecycleBin: $IsInRecycleBin, IDs: $IDs) }`;
var Q_WRITE_AUTH = `query GetBucketWriteAuth4(
    $Token: String!
    $ParentID: String!
    $StorageUploadInfos: [StorageUploadInfo2]
  ) {
    getBucketWriteAuth4(
      Token: $Token
      ParentID: $ParentID
      StorageUploadInfos: $StorageUploadInfos
    ) {
      AuthData {
        PolicyBase64
        Signature
        BaseURL
        KeyPrefix
        AccessKey {
          Key
          Value
        }
        ACL
        AdditionalBody {
          Key
          Value
        }
      }
      Error
    }
  }`;
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function jwtExpiry(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromBase64(parts[1])));
    return typeof payload.exp === "number" ? payload.exp * 1e3 : null;
  } catch {
    return null;
  }
}
async function degooChecksum(data) {
  const buf = new Uint8Array(CHECKSUM_SEED.length + data.byteLength);
  buf.set(CHECKSUM_SEED);
  buf.set(data, CHECKSUM_SEED.length);
  const cs = new Uint8Array(await crypto.subtle.digest("SHA-1", buf));
  const out = new Uint8Array(cs.length + 4);
  out.set([10, cs.length]);
  out.set(cs, 2);
  out.set([16, 0], cs.length + 2);
  return toBase64(out).replace(/\//g, "_");
}
var ext = (name) => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
};
var src_default = defineDriver({
  manifest: {
    name: "degoo",
    displayName: "Degoo",
    version: "1.0.0",
    sdk: 1,
    description: "Degoo cloud storage through its GraphQL API.",
    openlist: ["Degoo"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0", help: "Leave 0 to detect your account root automatically." },
      { key: "username", label: "Username", type: "string", help: "Your Degoo account email" },
      { key: "password", label: "Password", type: "password", help: "Your Degoo account password" },
      { key: "refreshToken", label: "Refresh token", type: "password", help: "Refresh token for automatic token renewal, obtained automatically" },
      { key: "accessToken", label: "Access token", type: "password", help: "Access token for Degoo API, obtained automatically" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let nextSlot = 0;
    async function throttle() {
      const now = Date.now();
      const at = Math.max(now, nextSlot);
      nextSlot = at + MIN_REQUEST_INTERVAL;
      if (at > now) await sleep(at - now);
    }
    function checkHttp(res, op) {
      if (res.status === 429) throw new DriverError("RATE_LIMITED", `${op} rate limited (429), please try again later`);
      if (res.status !== 200) throw errorFromStatus(res.status === 400 ? 401 : res.status, `${op} failed: HTTP ${res.status}`);
    }
    async function accessFromRefresh(refreshToken) {
      const res = await ctx.fetch(ACCESS_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT },
        body: JSON.stringify({ RefreshToken: refreshToken })
      });
      checkHttp(res, "refresh token");
      const data = await res.json().catch(() => ({}));
      if (!data.AccessToken) throw new DriverError("UNAUTHORIZED", "empty access token received");
      return data.AccessToken;
    }
    async function refresh() {
      if (!c.refreshToken) throw new DriverError("UNAUTHORIZED", "no refresh token available");
      await ctx.saveConfig({ accessToken: await accessFromRefresh(c.refreshToken) });
    }
    async function login() {
      if (!c.username || !c.password) throw new DriverError("INVALID_CONFIG", "username or password not provided");
      const res = await ctx.fetch(LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "User-Agent": USER_AGENT, Origin: "https://app.degoo.com" },
        body: JSON.stringify({ GenerateToken: true, Username: c.username, Password: c.password })
      });
      if (res.status === 429) throw new DriverError("RATE_LIMITED", "login rate limited (429), please try again later");
      if (res.status !== 200) throw new DriverError("UNAUTHORIZED", `login failed: HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      if (data.RefreshToken) {
        await ctx.saveConfig({ accessToken: await accessFromRefresh(data.RefreshToken), refreshToken: data.RefreshToken });
      } else if (data.Token) {
        await ctx.saveConfig({ accessToken: data.Token, refreshToken: "" });
      } else {
        throw new DriverError("UNAUTHORIZED", "login failed, no valid token returned");
      }
    }
    const isExpired = () => {
      if (!c.accessToken) return true;
      const exp = jwtExpiry(c.accessToken);
      return exp === null || Date.now() + TOKEN_REFRESH_THRESHOLD > exp;
    };
    let inflight = null;
    function renew(forceLogin) {
      inflight ??= (async () => {
        if (!forceLogin && c.refreshToken) {
          try {
            return await refresh();
          } catch (e) {
            if (!c.username || !c.password) throw e;
          }
        }
        await login();
      })().finally(() => inflight = null);
      return inflight;
    }
    async function ensureValidToken() {
      if (isExpired() && (c.refreshToken || c.username && c.password)) await renew(false);
    }
    async function gql(operationName, query, vars = {}) {
      for (let attempt = 0; ; attempt++) {
        await throttle();
        await ensureValidToken();
        const res = await ctx.fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": USER_AGENT,
            "x-api-key": API_KEY,
            ...c.accessToken ? { Authorization: `Bearer ${c.accessToken}` } : {}
          },
          body: JSON.stringify({ operationName, query, variables: { Token: c.accessToken, ...vars } })
        });
        checkHttp(res, "GraphQL API");
        const data = await res.json();
        const err = data.errors?.[0];
        if (!err) return data.data;
        if (err.errorType === "Unauthorized") {
          if (attempt === 0) {
            await renew(!!(c.username && c.password));
            continue;
          }
          throw new DriverError("UNAUTHORIZED", `GraphQL API error: ${err.message ?? "unauthorized"}`);
        }
        const msg = `GraphQL API error: ${err.message ?? err.errorType ?? "unknown"}`;
        if (/not ?found/i.test(msg)) throw new DriverError("NOT_FOUND", msg);
        throw new DriverError("UPSTREAM", msg);
      }
    }
    const toObj = (s) => {
      const isDir = s.Category === 1 || s.Category === 2 || s.Category === 10;
      const created = s.CreationTime ? Date.parse(s.CreationTime) : NaN;
      const modified = s.LastModificationTime ? Number(s.LastModificationTime) : NaN;
      return {
        id: s.ID,
        name: s.Name,
        size: Number(s.Size) || 0,
        isDir,
        modified: Number.isFinite(modified) ? modified : void 0,
        created: Number.isFinite(created) ? created : void 0,
        mime: isDir ? void 0 : mimeFromName(s.Name)
      };
    };
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function setUploadFile(parentId, name, checksum, size) {
      const r = await gql("SetUploadFile3", M_UPLOAD_FILE, {
        FileInfos: [{ Checksum: checksum, CreationTime: String(Date.now()), Name: name, ParentID: parentId, Size: String(size) }]
      });
      if (!r.setUploadFile3) throw new DriverError("UPSTREAM", "setUploadFile3 failed");
    }
    async function uploadS3(auth, data, name, checksum) {
      const e = ext(name);
      const key = `${auth.KeyPrefix}${e}/${checksum}.${e}`;
      const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
      const fields = [
        ["key", key],
        ["acl", auth.ACL],
        ["policy", auth.PolicyBase64],
        ["signature", auth.Signature],
        [auth.AccessKey.Key, auth.AccessKey.Value],
        ...(auth.AdditionalBody ?? []).map((a) => [a.Key, a.Value]),
        ["Content-Type", ""]
      ];
      const esc = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      let headStr = "";
      for (const [k, v] of fields) headStr += `--${boundary}\r
Content-Disposition: form-data; name="${esc(k)}"\r
\r
${v}\r
`;
      headStr += `--${boundary}\r
Content-Disposition: form-data; name="file"; filename="${esc(key)}"\r
Content-Type: application/octet-stream\r
\r
`;
      const head = new TextEncoder().encode(headStr);
      const tail = new TextEncoder().encode(`\r
--${boundary}--\r
`);
      const total = head.byteLength + data.byteLength + tail.byteLength;
      const stream = new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(head);
          ctrl.enqueue(data);
          ctrl.enqueue(tail);
          ctrl.close();
        }
      });
      const { body } = await sizedBody(stream, total);
      const res = await ctx.fetch(auth.BaseURL, {
        method: "POST",
        headers: { "ngsw-bypass": "1", "Content-Type": `multipart/form-data; boundary=${boundary}` },
        body
      });
      const text = await res.text();
      if (res.status !== 204) throw errorFromStatus(res.status === 200 ? 502 : res.status, `upload failed with status code ${res.status}: ${text.slice(0, 200)}`);
    }
    const driver = {
      async init() {
        await ensureValidToken();
        if (!c.accessToken) throw new DriverError("INVALID_CONFIG", "provide username/password or a refresh token");
        const r = await gql("GetFileChildren5", Q_DEVICES, {
          ParentID: "0",
          Limit: 10,
          Order: 3
        });
        if ((c.rootFolderId || "0") === "0") {
          const rootId = r.getFileChildren5?.Items?.[0]?.ParentID;
          if (rootId) await ctx.saveConfig({ rootFolderId: rootId });
        }
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let nextToken = "";
        do {
          const r = await gql("GetFileChildren5", Q_CHILDREN, {
            ParentID: id(dir),
            Limit: 1e3,
            Order: 3,
            ...nextToken ? { NextToken: nextToken } : {}
          });
          for (const s of r.getFileChildren5?.Items ?? []) out.push(toObj(s));
          nextToken = r.getFileChildren5?.NextToken ?? "";
        } while (nextToken);
        return out;
      },
      async link(file) {
        const r = await gql("GetOverlay4", Q_OVERLAY, { ID: { FileID: id(file) } });
        const url = r.getOverlay4?.URL;
        if (!url) throw new DriverError("UPSTREAM", "no download url");
        return { url };
      },
      async mkdir(parent, name) {
        await gql("SetUploadFile3", M_UPLOAD_FILE, {
          FileInfos: [{ Checksum: FOLDER_CHECKSUM, Name: name, CreationTime: Date.now(), ParentID: id(parent), Size: 0 }]
        });
      },
      async move(obj, dst) {
        await gql("SetMoveFile", M_MOVE, { Copy: false, NewParentID: id(dst), FileIDs: [id(obj)] });
      },
      async rename(obj, newName) {
        await gql("SetRenameFile", M_RENAME, { FileRenames: [{ ID: id(obj), NewName: newName }] });
      },
      async remove(obj) {
        await gql("SetDeleteFile5", M_DELETE, { IsInRecycleBin: false, IDs: [{ FileID: id(obj) }] });
      },
      async put(dir, file) {
        if (file.size > MAX_BUFFERED_UPLOAD)
          throw new DriverError("NOT_SUPPORTED", `Degoo uploads need a whole-file checksum up front; files above ${MAX_BUFFERED_UPLOAD >> 20} MiB are not supported`);
        const data = new Uint8Array(await new Response(file.stream).arrayBuffer());
        if (data.byteLength > MAX_BUFFERED_UPLOAD) throw new DriverError("NOT_SUPPORTED", `file too large to buffer (> ${MAX_BUFFERED_UPLOAD >> 20} MiB)`);
        const parentId = id(dir);
        const checksum = await degooChecksum(data);
        const auths = await gql("GetBucketWriteAuth4", Q_WRITE_AUTH, {
          ParentID: parentId,
          StorageUploadInfos: [{ FileName: file.name, Checksum: checksum, Size: String(data.byteLength) }]
        });
        const auth = auths.getBucketWriteAuth4?.[0];
        if (!auth) throw new DriverError("UPSTREAM", "getBucketWriteAuth4 returned no authorization");
        if (auth.Error !== "Already exist!") {
          await uploadS3(auth.AuthData, data, file.name, checksum);
        }
        await setUploadFile(parentId, file.name, checksum, data.byteLength);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Degoo cloud storage through its GraphQL API.": "通过 GraphQL API 访问 Degoo 云存储。", "Root folder id": "根文件夹 ID", "Leave 0 to detect your account root automatically.": "填 0 则自动检测账号根目录。", "Username": "用户名", "Your Degoo account email": "你的 Degoo 账号邮箱", "Password": "密码", "Your Degoo account password": "你的 Degoo 账号密码", "Refresh token": "刷新令牌 (Refresh token)", "Refresh token for automatic token renewal, obtained automatically": "用于自动更新令牌的刷新令牌，自动获取", "Access token": "访问令牌 (Access token)", "Access token for Degoo API, obtained automatically": "Degoo API 的访问令牌，自动获取" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
