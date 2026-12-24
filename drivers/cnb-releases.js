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
var notSupported = (op) => new DriverError("NOT_SUPPORTED", `${op} is not supported by this storage`);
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

// plugins/cnb-releases/src/form.ts
var enc2 = new TextEncoder();
var escapeQuotes = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
async function multipartFileBody(file, fields = [], fieldName = "file") {
  let stream = file.stream;
  let size = file.size;
  if (size < 0) {
    const buf = await new Response(stream).arrayBuffer();
    size = buf.byteLength;
    stream = new Response(buf).body;
  }
  const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
  let head = "";
  for (const [k, v] of fields) head += `--${boundary}\r
Content-Disposition: form-data; name="${escapeQuotes(k)}"\r
\r
${v}\r
`;
  head += `--${boundary}\r
Content-Disposition: form-data; name="${escapeQuotes(fieldName)}"; filename="${escapeQuotes(file.name)}"\r
Content-Type: application/octet-stream\r
\r
`;
  const headBytes = enc2.encode(head);
  const tailBytes = enc2.encode(`\r
--${boundary}--\r
`);
  const fl = new FixedLengthStream(headBytes.length + size + tailBytes.length);
  const writer = fl.writable.getWriter();
  (async () => {
    await writer.write(headBytes);
    const reader = stream.getReader();
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      await writer.write(value);
    }
    await writer.write(tailBytes);
    await writer.close();
  })().catch((e) => writer.abort(e).catch(() => {
  }));
  return { body: fl.readable, contentType: `multipart/form-data; boundary=${boundary}`, fileSize: size };
}

// plugins/cnb-releases/src/index.ts
var API = "https://api.cnb.cool";
var USER_AGENT = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var time = (s) => Date.parse(s) || void 0;
var src_default = defineDriver({
  manifest: {
    name: "cnb-releases",
    displayName: "CNB Releases",
    version: "1.0.0",
    sdk: 1,
    description: "Release assets of a cnb.cool repository.",
    openlist: ["CNB Releases"],
    capabilities: { mkdir: true, rename: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder ID", type: "string", default: "", help: "Leave empty to list all releases; a release id shows only that release." },
      { key: "repo", label: "Repo", type: "string", required: true, placeholder: "group/repo" },
      { key: "token", label: "Token", type: "password", required: true, help: "CNB access token with repository release permissions." },
      { key: "useTagName", label: "Use tag name", type: "boolean", default: false, help: "Use tag name instead of release name." },
      { key: "defaultBranch", label: "Default branch", type: "string", default: "main", help: "Default branch for new releases." }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const repoPath = c.repo.split("/").map((s) => encodeURIComponent(s)).join("/");
    async function request(method, path, body) {
      const url = path.startsWith("http") ? path : API + path;
      const headers = {
        accept: "application/json",
        authorization: `Bearer ${c.token}`,
        "user-agent": USER_AGENT
      };
      let payload;
      if (body?.json !== void 0) {
        headers["content-type"] = "application/json";
        payload = JSON.stringify(body.json);
      } else if (body?.form) {
        headers["content-type"] = "application/x-www-form-urlencoded";
        payload = new URLSearchParams(body.form).toString();
      }
      const res = await ctx.fetch(url, { method, headers, body: payload });
      const text = await res.text();
      if (res.status !== 200 && res.status !== 201 && res.status !== 204) {
        throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
      }
      return text ? JSON.parse(text) : void 0;
    }
    const driver = {
      async root() {
        return { id: c.rootFolderId ?? "", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        if (!dir.id) {
          const releases = await request("GET", `/${repoPath}/-/releases`);
          return releases.map((r2) => ({
            id: r2.id,
            name: c.useTagName ? r2.tag_name : r2.name,
            size: (r2.assets ?? []).reduce((n, a) => n + a.size, 0),
            isDir: true,
            created: time(r2.created_at),
            modified: time(r2.updated_at)
          }));
        }
        const r = await request("GET", `/${repoPath}/-/releases/${encodeURIComponent(dir.id)}`);
        return (r.assets ?? []).map(
          (a) => ({
            id: a.id,
            name: a.name,
            size: a.size,
            isDir: false,
            created: time(a.created_at),
            modified: time(a.updated_at),
            mime: mimeFromName(a.name),
            extra: { path: a.path, parentId: dir.id }
          })
        );
      },
      async link(file) {
        const path = file.extra?.path;
        if (!path) throw new DriverError("NOT_FOUND", "asset path unknown");
        return { url: "https://cnb.cool" + path };
      },
      async mkdir(parent, name) {
        if (parent.id) throw notSupported("creating folders inside a release");
        await request("POST", `/${repoPath}/-/releases`, {
          json: { name, tag_name: name, target_commitish: c.defaultBranch || "main" }
        });
      },
      async rename(obj, newName) {
        if (!obj.isDir || c.useTagName) throw notSupported("renaming assets or tag-named releases");
        await request("PATCH", `/${repoPath}/-/releases/${encodeURIComponent(obj.id ?? "")}`, { form: { name: newName } });
      },
      async remove(obj) {
        if (obj.isDir) {
          await request("DELETE", `/${repoPath}/-/releases/${encodeURIComponent(obj.id ?? "")}`);
          return;
        }
        const parentId = obj.extra?.parentId;
        if (!parentId) throw new DriverError("INTERNAL", "unable to get release ID");
        await request("DELETE", `/${repoPath}/-/releases/${encodeURIComponent(parentId)}/assets/${encodeURIComponent(obj.id ?? "")}`);
      },
      async put(dir, file) {
        if (!dir.id) throw notSupported("uploading outside a release");
        const form = await multipartFileBody(file);
        const info = await request("POST", `/${repoPath}/-/releases/${encodeURIComponent(dir.id)}/asset-upload-url`, {
          json: { asset_name: file.name, overwrite: true, size: form.fileSize }
        });
        const res = await ctx.fetch(info.upload_url, {
          method: "POST",
          headers: { "content-type": form.contentType, "user-agent": USER_AGENT },
          body: form.body,
          signal: AbortSignal.timeout((info.expires_in_sec + 1) * 1e3)
        });
        if (res.status !== 204) {
          const text = await res.text();
          throw errorFromStatus(res.status, `upload file failed: ${text.slice(0, 300) || res.statusText}`);
        }
        await request("POST", info.verify_url);
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Release assets of a cnb.cool repository.": "cnb.cool 仓库的 Release 附件。", "Root folder ID": "根文件夹 ID", "Leave empty to list all releases; a release id shows only that release.": "留空则列出所有 Release；填写 Release ID 则只显示该版本。", "Repo": "仓库", "Token": "令牌", "CNB access token with repository release permissions.": "拥有仓库 Release 权限的 CNB 访问令牌。", "Use tag name": "使用标签名", "Use tag name instead of release name.": "使用标签名代替 Release 名称。", "Default branch": "默认分支", "Default branch for new releases.": "新建 Release 使用的默认分支。" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
