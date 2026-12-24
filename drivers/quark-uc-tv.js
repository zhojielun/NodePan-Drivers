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
async function digest(algo, data) {
  return new Uint8Array(await crypto.subtle.digest(algo, bytes(data)));
}
var md5Hex = async (d) => toHex(await digest("MD5", d));
var sha256Hex = async (d) => toHex(await digest("SHA-256", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/quark-uc-tv/src/index.ts
var SITES = {
  quark: {
    api: "https://open-api-drive.quark.cn",
    clientId: "d3194e61504e493eb6222857bccfed94",
    signKey: "kw2dvtd7p4t3pjl2d9ed9yc8yej8kw2d",
    appVer: "1.8.2.2",
    channel: "GENERAL",
    codeApi: "http://api.extscreen.com/quarkdrive"
  },
  uc: {
    api: "https://open-api-drive.uc.cn",
    clientId: "5acf882d27b74502b7040b0c65519aa7",
    signKey: "l3srvtd7p42l0d0x1u8d7yc8ye9kki4d",
    appVer: "1.7.2.2",
    channel: "UCTVOFFICIALWEB",
    codeApi: "http://api.extscreen.com/ucdrive"
  }
};
var UA = "Mozilla/5.0 (Linux; U; Android 13; zh-cn; M2004J7AC Build/UKQ1.231108.001) AppleWebKit/533.1 (KHTML, like Gecko) Mobile Safari/533.1";
var DEVICE = {
  device_brand: "Xiaomi",
  platform: "tv",
  device_name: "M2004J7AC",
  device_model: "M2004J7AC",
  build_device: "M2004J7AC",
  build_product: "M2004J7AC",
  device_gpu: "Adreno (TM) 550",
  activity_rect: "{}"
};
var src_default = defineDriver({
  manifest: {
    name: "quark-uc-tv",
    displayName: "夸克网盘 TV / UC网盘 TV",
    version: "1.0.0",
    sdk: 1,
    description: "Quark Drive or UC Drive through the TV app API (QR code login).",
    openlist: ["QuarkTV", "UCTV"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      {
        key: "site",
        label: "Site",
        type: "select",
        required: true,
        default: "quark",
        options: [
          { label: "夸克网盘 TV (QuarkTV)", value: "quark" },
          { label: "UC网盘 TV (UCTV)", value: "uc" }
        ]
      },
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "0" },
      {
        key: "orderBy",
        label: "Order by",
        type: "select",
        default: "updated_at",
        options: ["file_name", "updated_at"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "orderDirection",
        label: "Order direction",
        type: "select",
        default: "desc",
        options: ["asc", "desc"].map((v) => ({ label: v, value: v }))
      },
      {
        key: "refreshToken",
        label: "Refresh token",
        type: "password",
        default: "",
        help: "Leave empty to log in by QR code: saving the mount shows a QR code (data URL) in the error; scan it with the Quark/UC app, then reload."
      },
      { key: "deviceId", label: "Device id", type: "string", default: "", help: "Generated automatically; it is part of the login." },
      { key: "queryToken", label: "Query token", type: "string", secret: false, default: "", help: "don't edit (QR login state; clear it to get a new QR code)" },
      {
        key: "linkMethod",
        label: "Video link method",
        type: "select",
        required: true,
        default: "download",
        options: [
          { label: "download (source file)", value: "download" },
          { label: "streaming (transcoded)", value: "streaming" }
        ]
      }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const site = SITES[c.site] ?? SITES.quark;
    let refreshInflight = null;
    async function sign(method, path) {
      const tm = String(Date.now());
      return {
        tm,
        token: await sha256Hex(`${method}&${path}&${tm}&${site.signKey}`),
        reqId: await md5Hex(c.deviceId + tm)
      };
    }
    async function tokenByTV(value, isRefresh) {
      const s = await sign("POST", "/token");
      const body = { req_id: s.reqId, app_ver: site.appVer, device_id: c.deviceId, ...DEVICE, channel: site.channel };
      body[isRefresh ? "refresh_token" : "code"] = value;
      const res = await ctx.fetch(site.codeApi + "/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body)
      });
      const r = await res.json().catch(() => ({}));
      if (r.code !== 200) throw new DriverError("UNAUTHORIZED", `token request failed: ${r.message ?? `HTTP ${res.status}`}`);
      if (!r.data?.refresh_token || !r.data.access_token) throw new DriverError("UNAUTHORIZED", "refresh token is empty");
      if (r.data.refresh_token !== c.refreshToken) await ctx.saveConfig({ refreshToken: r.data.refresh_token });
      await ctx.state.set("access_token", r.data.access_token, Math.max(60, (r.data.expires_in ?? 3600) - 120));
      return r.data.access_token;
    }
    async function accessToken(force = false) {
      if (!force) {
        const t = await ctx.state.get("access_token");
        if (t) return t;
      }
      refreshInflight ??= tokenByTV(c.refreshToken, true).finally(() => refreshInflight = null);
      return refreshInflight;
    }
    async function request(path, query, auth = true) {
      for (let attempt = 0; ; attempt++) {
        const s = await sign("GET", path);
        const u = new URL(site.api + path);
        const params = {
          req_id: s.reqId,
          access_token: auth ? await accessToken() : "",
          app_ver: site.appVer,
          device_id: c.deviceId,
          ...DEVICE,
          channel: site.channel,
          ...query
        };
        for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
        const res = await ctx.fetch(u.toString(), {
          headers: {
            accept: "application/json, text/plain, */*",
            "user-agent": UA,
            "x-pan-tm": s.tm,
            "x-pan-token": s.token,
            "x-pan-client-id": site.clientId
          }
        });
        const text = await res.text();
        let data = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          throw errorFromStatus(res.ok ? 502 : res.status, text.slice(0, 200) || res.statusText);
        }
        const status = Number(data?.status ?? 0);
        const errno = Number(data?.errno ?? 0);
        const info = data?.error_info ?? "";
        const lower = info.trim().toLowerCase();
        const tokenInvalid = status === -1 && (errno === 10001 || errno === 11001) || lower !== "" && (lower.includes("access token") || lower.includes("access_token") || lower.includes("token无效") || lower.includes("token 无效"));
        if (tokenInvalid && auth) {
          if (attempt > 0) throw new DriverError("UNAUTHORIZED", info || "access token invalid");
          await accessToken(true);
          continue;
        }
        if (!res.ok || status >= 400 || errno !== 0) {
          throw errorFromStatus(status >= 400 ? status : res.status >= 400 ? res.status : 502, info || `errno ${errno}`);
        }
        return data;
      }
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const toObj = (f) => {
      const isDir = f.isdir === 1;
      return {
        id: f.fid,
        name: f.filename,
        size: f.size ?? 0,
        isDir,
        modified: f.updated_at || void 0,
        created: f.created_at || void 0,
        mime: isDir ? void 0 : mimeFromName(f.filename),
        thumb: f.thumbnail_url || void 0,
        extra: { category: f.category }
      };
    };
    const driver = {
      async init() {
        if (!c.deviceId) await ctx.saveConfig({ deviceId: await md5Hex((/* @__PURE__ */ new Date()).toString() + Math.random()) });
        if (!c.refreshToken) {
          if (!c.queryToken) {
            const r2 = await request(
              "/oauth/authorize",
              { auth_type: "code", client_id: site.clientId, scope: "netdisk", qrcode: "1", qr_width: "460", qr_height: "460" },
              false
            );
            if (r2.query_token) await ctx.saveConfig({ queryToken: r2.query_token });
            throw new DriverError(
              "UNAUTHORIZED",
              `need verify: scan this QR code with the ${c.site === "uc" ? "UC" : "Quark"} app (open the data URL in a browser), then reload: data:image/jpeg;base64,${r2.qr_data ?? ""}`
            );
          }
          const r = await request("/oauth/code", { client_id: site.clientId, scope: "netdisk", query_token: c.queryToken }, false);
          if (!r.code) throw new DriverError("UNAUTHORIZED", "QR code not confirmed yet (clear the query token to get a new QR code)");
          await tokenByTV(r.code, false);
        }
        await request("/user", { method: "user_info" });
      },
      async root() {
        return { id: c.rootFolderId || "0", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        const seen = /* @__PURE__ */ new Set();
        const pageSize = 100;
        for (let pageIndex = 0; ; pageIndex++) {
          const r = await request("/file", {
            method: "list",
            parent_fid: id(dir),
            order_by: c.orderBy === "file_name" ? "1" : "3",
            desc: c.orderDirection === "asc" ? "0" : "1",
            category: "",
            source: "",
            ex_source: "",
            list_all: "0",
            page_size: String(pageSize),
            page_index: String(pageIndex)
          });
          for (const f of r.data?.files ?? []) {
            if (seen.has(f.fid)) continue;
            seen.add(f.fid);
            out.push(toObj(f));
          }
          if (pageIndex * pageSize >= (r.data?.total_count ?? 0)) break;
        }
        return out;
      },
      async link(file) {
        const common = { group_by: "source", fid: id(file), resolution: "low,normal,high,super,2k,4k", support: "dolby_vision" };
        if (c.linkMethod === "streaming" && file.extra?.category === 1 && file.size > 0) {
          const r2 = await request("/file", { method: "streaming", ...common });
          const url = r2.data?.video_info?.find((v) => v.url)?.url;
          if (!url) throw new DriverError("NOT_FOUND", "no link found");
          return { url, expiresAt: Date.now() + 10 * 6e4 };
        }
        const r = await request("/file", { method: "download", ...common });
        if (!r.data?.download_url) throw new DriverError("UPSTREAM", "no download url");
        return { url: r.data.download_url, expiresAt: Date.now() + 10 * 6e4 };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Quark Drive or UC Drive through the TV app API (QR code login).": "通过 TV 应用 API 访问夸克网盘或 UC网盘（扫码登录）。", "Site": "站点", "夸克网盘 TV (QuarkTV)": "夸克网盘 TV", "UC网盘 TV (UCTV)": "UC网盘 TV", "Root folder id": "根文件夹 ID", "Order by": "排序依据", "file_name": "文件名", "updated_at": "更新时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序", "Refresh token": "刷新令牌 (Refresh token)", "Leave empty to log in by QR code: saving the mount shows a QR code (data URL) in the error; scan it with the Quark/UC app, then reload.": "留空则使用扫码登录：保存挂载后，错误信息中会显示二维码（data URL），用夸克 / UC App 扫码，然后重新加载。", "Device id": "设备 ID", "Generated automatically; it is part of the login.": "自动生成，属于登录信息的一部分。", "Query token": "查询令牌 (Query token)", "don't edit (QR login state; clear it to get a new QR code)": "请勿修改（扫码登录状态；清空可获取新的二维码）", "Video link method": "视频链接方式", "download (source file)": "下载（原文件）", "streaming (transcoded)": "流式播放（转码）" }, "en": { "夸克网盘 TV / UC网盘 TV": "Quark TV / UC TV", "夸克网盘 TV (QuarkTV)": "Quark TV", "UC网盘 TV (UCTV)": "UC TV" } };
var entry_default = src_default;
export {
  entry_default as default
};
