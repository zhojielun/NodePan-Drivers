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
var sha1Hex = async (d) => toHex(await digest("SHA-1", d));

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/pikpak-share/src/index.ts
var API = "https://api-drive.mypikpak.net/drive/v1";
var PLATFORMS = {
  android: {
    clientId: "YNxT9w7GMdWvEOKa",
    clientSecret: "dbw2OtmVEeuUvIptb1Coyg",
    clientVersion: "1.53.2",
    packageName: "com.pikcloud.pikpak",
    sdkVersion: "2.0.6.206003",
    algorithms: [
      "SOP04dGzk0TNO7t7t9ekDbAmx+eq0OI1ovEx",
      "nVBjhYiND4hZ2NCGyV5beamIr7k6ifAsAbl",
      "Ddjpt5B/Cit6EDq2a6cXgxY9lkEIOw4yC1GDF28KrA",
      "VVCogcmSNIVvgV6U+AochorydiSymi68YVNGiz",
      "u5ujk5sM62gpJOsB/1Gu/zsfgfZO",
      "dXYIiBOAHZgzSruaQ2Nhrqc2im",
      "z5jUTBSIpBN9g4qSJGlidNAutX6",
      "KJE2oveZ34du/g1tiimm"
    ]
  },
  web: {
    clientId: "YUMx5nI8ZU8Ap8pm",
    clientSecret: "dbw2OtmVEeuUvIptb1Coyg",
    clientVersion: "2.0.0",
    packageName: "mypikpak.com",
    sdkVersion: "8.0.3",
    algorithms: [
      "C9qPpZLN8ucRTaTiUMWYS9cQvWOE",
      "+r6CQVxjzJV6LCV",
      "F",
      "pFJRC",
      "9WXYIDGrwTCz2OiVlgZa90qpECPD6olt",
      "/750aCr4lm/Sly/c",
      "RB+DT/gZCrbV",
      "",
      "CyLsf7hdkIRxRm215hl",
      "7xHvLi2tOYP0Y92b",
      "ZGTXXxu8E/MIWaEDB+Sm/",
      "1UI3",
      "E7fP5Pfijd+7K+t6Tg/NhuLq0eEUVChpJSkrKxpO",
      "ihtqpG6FMt65+Xk+tWUH2",
      "NhXXU9rg4XXdzo7u5o"
    ],
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36"
  },
  pc: {
    clientId: "YvtoWO6GNHiuCl7x",
    clientSecret: "1NIH5R1IEe2pAxZE3hv3uA",
    clientVersion: "undefined",
    packageName: "mypikpak.com",
    sdkVersion: "8.0.3",
    algorithms: [
      "KHBJ07an7ROXDoK7Db",
      "G6n399rSWkl7WcQmw5rpQInurc1DkLmLJqE",
      "JZD1A3M4x+jBFN62hkr7VDhkkZxb9g3rWqRZqFAAb",
      "fQnw/AmSlbbI91Ik15gpddGgyU7U",
      "/Dv9JdPYSj3sHiWjouR95NTQff",
      "yGx2zuTjbWENZqecNI+edrQgqmZKP",
      "ljrbSzdHLwbqcRn",
      "lSHAsqCkGDGxQqqwrVu",
      "TsWXI81fD1",
      "vk7hBjawK/rOSrSWajtbMk95nfgf3"
    ],
    userAgent: "MainWindow Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) PikPak/2.6.11.4955 Chrome/100.0.4896.160 Electron/18.3.15 Safari/537.36"
  }
};
var action = (method, url) => method + ":" + (/:\/\/[^/]+((\/[^/\s?#]+)*)/.exec(url)?.[1] ?? "");
var src_default = defineDriver({
  manifest: {
    name: "pikpak-share",
    displayName: "PikPak 分享",
    version: "1.0.0",
    sdk: 1,
    description: "Browse a PikPak share link (read-only).",
    openlist: ["PikPakShare"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", default: "" },
      { key: "shareId", label: "Share id", type: "string", required: true, help: "The id in https://mypikpak.com/s/<share id>" },
      { key: "sharePwd", label: "Share password", type: "password" },
      {
        key: "platform",
        label: "Platform",
        type: "select",
        required: true,
        default: "web",
        options: [
          { label: "android", value: "android" },
          { label: "web", value: "web" },
          { label: "pc", value: "pc" }
        ]
      },
      { key: "deviceId", label: "Device id", type: "string", default: "", help: "Generated and saved automatically when empty." },
      { key: "useTransCodingAddress", label: "Use transcoding address", type: "boolean", required: true, default: false }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const pf = PLATFORMS[c.platform] ?? PLATFORMS.web;
    let deviceId = "";
    let userAgent = pf.userAgent ?? "";
    const captchaToken = async () => await ctx.state.get("captcha_token") ?? "";
    const passCodeToken = async () => await ctx.state.get("pass_code_token") ?? "";
    async function request(url, method, r = {}, retried = false) {
      const headers = {
        "user-agent": userAgent,
        "x-client-id": pf.clientId,
        "x-device-id": deviceId,
        "x-captcha-token": await captchaToken()
      };
      let body;
      if (r.body !== void 0) {
        headers["content-type"] = "application/json";
        body = JSON.stringify(r.body);
      }
      const qs = r.query ? "?" + new URLSearchParams(r.query).toString() : "";
      const res = await ctx.fetch(url + qs, { method, headers, body });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
        throw new DriverError("UPSTREAM", `invalid response: ${text.slice(0, 200)}`);
      }
      const code = Number(data?.error_code ?? 0) || 0;
      if (code === 9 && !retried && !url.includes("/v1/shield/captcha/")) {
        await refreshCaptcha(action(method, url));
        return request(url, method, r, true);
      }
      if (code === 10) throw new DriverError("RATE_LIMITED", String(data.error_description ?? "too frequent"));
      if (code !== 0) {
        const error = String(data.error ?? "");
        throw new DriverError(code === 9 ? "UNAUTHORIZED" : error.includes("not_found") ? "NOT_FOUND" : "UPSTREAM", `error_code=${code} error=${error} ${data.error_description ?? ""}`.trim());
      }
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300));
      return data;
    }
    async function refreshCaptcha(act) {
      const timestamp = String(Date.now());
      let str = pf.clientId + pf.clientVersion + pf.packageName + deviceId + timestamp;
      for (const a of pf.algorithms) str = await md5Hex(str + a);
      const r = await request("https://user.mypikpak.net/v1/shield/captcha/init", "POST", {
        body: {
          action: act,
          captcha_token: await captchaToken(),
          client_id: pf.clientId,
          device_id: deviceId,
          meta: { client_version: pf.clientVersion, package_name: pf.packageName, user_id: "", timestamp, captcha_sign: "1." + str },
          redirect_uri: ""
        }
      });
      await ctx.state.set("captcha_token", r.captcha_token ?? "", r.expires_in && r.expires_in > 60 ? r.expires_in : void 0);
    }
    async function getSharePassToken() {
      const r = await request(API + "/share", "GET", {
        query: { share_id: c.shareId, pass_code: c.sharePwd ?? "", thumbnail_size: "SIZE_LARGE", limit: "100" }
      });
      const token = r.pass_code_token ?? "";
      await ctx.state.set("pass_code_token", token);
      return token;
    }
    const toObj = (f) => {
      const isDir = f.kind === "drive#folder";
      const t = f.modified_time ? Date.parse(f.modified_time) : NaN;
      return {
        id: f.id,
        name: f.name,
        size: Number(f.size) || 0,
        isDir,
        modified: Number.isNaN(t) ? void 0 : t,
        mime: isDir ? void 0 : mimeFromName(f.name),
        thumb: f.thumbnail_link || void 0
      };
    };
    const driver = {
      async init() {
        if (!c.shareId) throw new DriverError("INVALID_CONFIG", "share id is required");
        deviceId = c.deviceId || await md5Hex(c.shareId + (c.sharePwd ?? "") + (/* @__PURE__ */ new Date()).toString());
        if (deviceId !== c.deviceId) await ctx.saveConfig({ deviceId });
        if (c.platform === "android") {
          const sign = `div101.${deviceId}${await md5Hex(await sha1Hex(deviceId + pf.packageName + "1appkey"))}`;
          const app = pf.packageName;
          userAgent = `ANDROID-${app}/${pf.clientVersion} protocolVersion/200 accesstype/ clientid/${pf.clientId} clientversion/${pf.clientVersion} action_type/ networktype/WIFI sessionid/ deviceid/${deviceId} providername/NONE devicesign/${sign} refresh_token/ sdkversion/${pf.sdkVersion} datetime/${Date.now()} usrno/ appname/android-${app} session_origin/ grant_type/ appid/ clientip/ devicename/Xiaomi_M2004j7ac osversion/13 platformversion/10 accessmode/ devicemodel/M2004J7AC `;
        }
        await refreshCaptcha(action("GET", API + "/share:batch_file_info"));
        if (c.sharePwd) await getSharePassToken();
      },
      async root() {
        return { id: c.rootFolderId ?? "", name: "", size: 0, isDir: true };
      },
      async list(dir) {
        const out = [];
        let pageToken = "";
        let retriedPass = false;
        for (; ; ) {
          const r = await request(API + "/share/detail", "GET", {
            query: {
              parent_id: dir.id ?? "",
              share_id: c.shareId,
              thumbnail_size: "SIZE_LARGE",
              with_audit: "true",
              limit: "100",
              filters: `{"phase":{"eq":"PHASE_TYPE_COMPLETE"},"trashed":{"eq":false}}`,
              page_token: pageToken,
              pass_code_token: await passCodeToken()
            }
          });
          if (r.share_status !== "OK") {
            if ((r.share_status === "PASS_CODE_EMPTY" || r.share_status === "PASS_CODE_ERROR") && !retriedPass) {
              retriedPass = true;
              await getSharePassToken();
              out.length = 0;
              pageToken = "";
              continue;
            }
            throw new DriverError(r.share_status?.startsWith("PASS_CODE") ? "FORBIDDEN" : "UPSTREAM", r.share_status_text || r.share_status || "share unavailable");
          }
          for (const f of r.files ?? []) out.push(toObj(f));
          pageToken = r.next_page_token ?? "";
          if (!pageToken) return out;
        }
      },
      async link(file) {
        const r = await request(API + "/share/file_info", "GET", {
          query: { share_id: c.shareId, file_id: file.id ?? "", pass_code_token: await passCodeToken() }
        });
        const info = r.file_info;
        let url = info?.web_content_link ?? "";
        const medias = info?.medias ?? [];
        if (!url && medias.length > 0) url = (c.useTransCodingAddress && medias.length > 1 ? medias[1] : medias[0]).link?.url ?? "";
        if (!url) throw new DriverError("UPSTREAM", "no download link returned");
        return { url };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Browse a PikPak share link (read-only).": "浏览 PikPak 分享链接（只读）。", "Root folder id": "根文件夹 ID", "Share id": "分享 ID", "The id in https://mypikpak.com/s/<share id>": "https://mypikpak.com/s/<分享 ID> 中的 ID", "Share password": "分享密码", "Platform": "平台", "android": "安卓 (android)", "web": "网页 (web)", "pc": "电脑端 (pc)", "Device id": "设备 ID", "Generated and saved automatically when empty.": "留空则自动生成并保存。", "Use transcoding address": "使用转码地址" }, "en": { "PikPak 分享": "PikPak Share" } };
var entry_default = src_default;
export {
  entry_default as default
};
