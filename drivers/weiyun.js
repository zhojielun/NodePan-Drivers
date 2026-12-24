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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/weiyun/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var SORT = { name: 1, updated_at: 2, size: 3 };
var ms = (v) => v === void 0 || v === "" ? void 0 : Number(v) || void 0;
function parseCookies(s) {
  const m = /* @__PURE__ */ new Map();
  for (const part of (s ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && v) m.set(k, v);
    else if (k) m.delete(k);
  }
  return m;
}
var cookieString = (m) => [...m].map(([k, v]) => `${k}=${v}`).join(";");
function errFor(code, msg) {
  if (code === 1019 || code === 1020 || code === 1026 || code === 1119 || code === 1121) return new DriverError("NOT_FOUND", msg);
  if (code === 1051) return new DriverError("ALREADY_EXISTS", msg);
  if (code === 190050 || code === 190051 || code === 190065 || code === 1118 || code === 1915) return new DriverError("UNAUTHORIZED", msg);
  if (code === 190054 || code === 1905) return new DriverError("RATE_LIMITED", msg);
  return new DriverError("UPSTREAM", msg);
}
var src_default = defineDriver({
  manifest: {
    name: "weiyun",
    displayName: "腾讯微云",
    version: "1.0.0",
    sdk: 1,
    description: "Tencent WeiYun (weiyun.com) via its web API.",
    openlist: ["WeiYun"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      { key: "rootFolderId", label: "Root folder id", type: "string", help: "dir_key of the root folder; empty = the main directory" },
      {
        key: "cookies",
        label: "Cookies",
        type: "password",
        required: true,
        help: "The full Cookie header of www.weiyun.com after logging in with QQ or WeChat in a browser (QR login cannot run here)."
      },
      { key: "orderBy", label: "Order by", type: "select", default: "name", options: ["name", "size", "updated_at"].map((v) => ({ label: v, value: v })) },
      { key: "orderDirection", label: "Order direction", type: "select", default: "asc", options: ["asc", "desc"].map((v) => ({ label: v, value: v })) }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    let rootObj = null;
    let refreshing = null;
    async function jar() {
      const s = await ctx.state.get("cookies");
      return parseCookies(s && s.base === c.cookies ? s.cookies : c.cookies);
    }
    async function absorb(res) {
      const set = res.headers.getSetCookie();
      if (!set.length) return;
      const m = await jar();
      for (const line of set) {
        const first = line.split(";")[0];
        const i = first.indexOf("=");
        if (i <= 0) continue;
        const k = first.slice(0, i).trim();
        const v = first.slice(i + 1).trim();
        if (v && !/max-age=0|expires=thu, 01 jan 1970/i.test(line)) m.set(k, v);
        else m.delete(k);
      }
      await ctx.state.set("cookies", { base: c.cookies, cookies: cookieString(m) });
    }
    function loginType(m) {
      const wyUf = m.get("wy_uf") ?? "";
      if (wyUf === "2" && m.get("weiyun_wx_openid")) return "weixin_openid";
      if (wyUf === "2" && m.get("weiyun_qq_openid")) return "qq_openid";
      if (wyUf === "1") return "weixin";
      if (wyUf === "0" || wyUf === "") return "qq";
      return "unknown";
    }
    function tokenInfo(m) {
      switch (loginType(m)) {
        case "weixin":
          return {
            token_type: 1,
            openid: m.get("openid") ?? "",
            open_appid: m.get("wy_appid") ?? "",
            access_token: m.get("access_token") ?? "",
            login_key_type: 192,
            login_key_value: m.get("access_token") ?? ""
          };
        case "qq":
          return { token_type: 0, login_key_type: 27, login_key_value: m.get("p_skey") ?? "", openid: "" };
        case "weixin_openid":
        case "qq_openid":
          return { token_type: 3, login_key_type: 1540 };
        default:
          return {};
      }
    }
    async function refreshCtoken() {
      const res = await ctx.fetch("https://www.weiyun.com/disk", {
        redirect: "manual",
        headers: { "user-agent": UA, cookie: cookieString(await jar()) }
      });
      await absorb(res);
      await res.body?.cancel();
      return !(res.status >= 300 && res.status < 400);
    }
    async function weixinRefresh() {
      const m = await jar();
      const u = new URL("https://api.weixin.qq.com/sns/oauth2/refresh_token");
      u.searchParams.set("grant_type", "refresh_token");
      u.searchParams.set("appid", m.get("wy_appid") ?? "");
      u.searchParams.set("refresh_token", m.get("refresh_token") ?? "");
      const res = await ctx.fetch(u.toString(), { headers: { "user-agent": UA } });
      const d = await res.json().catch(() => ({}));
      if (d.errcode) throw new DriverError("UNAUTHORIZED", `weixin refresh token: ${d.errcode} ${d.errmsg ?? ""}`);
      for (const [k, v] of [["openid", d.openid], ["access_token", d.access_token], ["refresh_token", d.refresh_token]])
        if (m.has(k)) m.set(k, v ?? "");
      const merged = cookieString(parseCookies(cookieString(m)));
      await ctx.saveConfig({ cookies: merged });
      await ctx.state.set("cookies", { base: merged, cookies: merged });
    }
    function relogin() {
      refreshing ??= (async () => {
        if (await refreshCtoken()) return;
        const t = loginType(await jar());
        if (t === "weixin" || t === "weixin_openid") {
          await weixinRefresh();
          if (await refreshCtoken()) return;
        }
        throw new DriverError("UNAUTHORIZED", "the login cookie is invalid, please login in again");
      })().finally(() => refreshing = null);
      return refreshing;
    }
    async function call(protocol, name, cmd, data, retry = true) {
      const m = await jar();
      const ti = tokenInfo(m);
      let wxOpenid = ti.openid;
      if (wxOpenid === "" || wxOpenid === void 0) wxOpenid = ti.minico_openid;
      const header = {
        seq: Math.floor(Date.now() / 1e3),
        cmd,
        wx_openid: wxOpenid ?? null,
        qq_openid: ti.qq_openid ?? null,
        user_flag: ti.token_type ?? null,
        env_id: ti.env_id ?? null,
        type: 1,
        appid: 30013,
        version: 3,
        major_version: 3,
        minor_version: 3,
        fix_version: 3
      };
      const body = {
        ReqMsg_body: {
          ext_req_head: { token_info: ti, language_info: { language_type: 2052 } },
          [`.weiyun.${name}MsgReq_body`]: data
        }
      };
      const u = new URL(`https://www.weiyun.com/webapp/json/${protocol}/${name}`);
      u.searchParams.set("g_tk", m.get("wyctoken") ?? "");
      u.searchParams.set("cmd", String(cmd));
      const res = await ctx.fetch(u.toString(), {
        method: "POST",
        headers: { "user-agent": UA, "content-type": "application/json", accept: "application/json", cookie: cookieString(m) },
        body: JSON.stringify({ req_header: JSON.stringify(header), req_body: JSON.stringify(body) })
      });
      await absorb(res);
      const text = await res.text();
      if (res.status === 403 && retry) {
        await relogin();
        return call(protocol, name, cmd, data, false);
      }
      if (res.status !== 200) throw errorFromStatus(res.status === 403 ? 401 : res.status, `${name}: ${text.slice(0, 200)}`);
      let r;
      try {
        r = JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `${name}: invalid response`);
      }
      const h = r.data?.rsp_header;
      if (h && h.retcode) throw errFor(h.retcode, `${name}: errcode ${h.retcode}, ${h.retmsg ?? ""}`);
      if (r.ret) throw errFor(r.ret, `${name}: errcode ${r.ret}, ${r.msg ?? ""}`);
      return r.data?.rsp_body?.RspMsg_body ?? {};
    }
    const qdiskClient = (name, cmd, data) => call("weiyunQdiskClient", name, cmd, data);
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    const pkey = (o) => o.extra?.pdirKey ?? "";
    const ppkey = (o) => o.extra?.ppdirKey ?? "";
    const folderObj = (f, parent) => ({
      id: f.dir_key,
      name: f.dir_name,
      size: 0,
      isDir: true,
      modified: ms(f.dir_mtime),
      created: ms(f.dir_ctime),
      extra: { pdirKey: id(parent), ppdirKey: pkey(parent) }
    });
    const fileObj = (f, parent) => ({
      id: f.file_id,
      name: f.filename,
      size: Number(f.file_size) || 0,
      isDir: false,
      modified: ms(f.file_mtime),
      created: ms(f.file_ctime),
      mime: mimeFromName(f.filename),
      thumb: f.ext_info?.thumb_url || void 0,
      hash: f.file_sha ? { sha1: f.file_sha.toLowerCase() } : void 0,
      extra: { pdirKey: id(parent), ppdirKey: pkey(parent) }
    });
    const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== ""));
    const fileParam = (o) => strip({ ppdir_key: ppkey(o), pdir_key: pkey(o), file_id: id(o), filename: o.name });
    const folderParam = (o) => strip({ ppdir_key: ppkey(o), pdir_key: pkey(o), dir_key: id(o), dir_name: o.name });
    const driver = {
      async init() {
        await relogin();
        let rootId = c.rootFolderId;
        if (!rootId) rootId = (await qdiskClient("DiskUserInfoGet", 2201, {
          is_get_upload_flow_flag: false,
          is_get_high_speed_flow_info: false,
          is_get_weiyun_flag: false,
          is_get_space_clean_info: false,
          is_get_user_reward_info: false
        })).main_dir_key;
        const r = await call("weiyunFileLibClient", "LibDirPathGet", 26150, { dir_key: rootId });
        const items = r.items ?? [];
        if (!items.length) throw new DriverError("INVALID_CONFIG", "invalid directory ID");
        const f = items[items.length - 1];
        rootObj = {
          id: f.dir_key,
          name: "",
          size: 0,
          isDir: true,
          modified: ms(f.dir_mtime),
          created: ms(f.dir_ctime),
          extra: { pdirKey: f.pdir_key, ppdirKey: "" }
        };
      },
      async root() {
        if (!rootObj) throw new DriverError("INTERNAL", "driver not initialised");
        return rootObj;
      },
      async list(dir) {
        const out = [];
        for (; ; ) {
          const d = await call("weiyunQdisk", "DiskDirList", 2208, {
            dir_key: id(dir),
            start: out.length,
            count: 500,
            sort_field: SORT[c.orderBy] ?? 1,
            reverse_order: c.orderDirection === "desc",
            get_type: 0,
            get_abstract_url: false,
            get_dir_detail_info: false
          });
          const dirs = d.dir_list ?? [];
          const files = d.file_list ?? [];
          for (const f of dirs) out.push(folderObj(f, dir));
          for (const f of files) out.push(fileObj(f, dir));
          if (d.finish_flag || dirs.length + files.length === 0) return out;
        }
      },
      async link(file) {
        const r = await qdiskClient(
          "DiskFileBatchDownload",
          2402,
          { file_list: [strip({ pdir_key: pkey(file), file_id: id(file) })], download_type: 0 }
        );
        const d = r.file_list?.[0];
        if (!d?.download_url) throw errFor(d?.retcode ?? 0, `download: ${d?.retcode ?? ""} ${d?.retmsg ?? "no download url"}`);
        return { url: d.download_url, headers: { cookie: `${d.cookie_name}=${d.cookie_value}` } };
      },
      async mkdir(parent, name) {
        const f = await qdiskClient("DiskDirCreate", 2614, {
          ppdir_key: pkey(parent),
          pdir_key: id(parent),
          dir_name: name,
          file_exist_option: 2,
          create_type: 1
        });
        return folderObj({ ...f, dir_name: f.dir_name || name }, parent);
      },
      async rename(obj, newName) {
        if (obj.isDir)
          await qdiskClient("DiskDirAttrModify", 2615, {
            ppdir_key: ppkey(obj),
            pdir_key: pkey(obj),
            dir_key: id(obj),
            src_dir_name: obj.name,
            dst_dir_name: newName
          });
        else
          await qdiskClient("DiskFileRename", 2605, {
            ppdir_key: ppkey(obj),
            pdir_key: pkey(obj),
            file_id: id(obj),
            src_filename: obj.name,
            filename: newName
          });
      },
      async move(obj, dst) {
        await qdiskClient("DiskDirFileBatchMove", 2618, {
          src_ppdir_key: ppkey(obj),
          src_pdir_key: pkey(obj),
          ...obj.isDir ? { dir_list: [folderParam(obj)] } : { file_list: [fileParam(obj)] },
          dst_ppdir_key: pkey(dst),
          dst_pdir_key: id(dst)
        });
      },
      async remove(obj) {
        await qdiskClient("DiskDirFileBatchDeleteEx", 2509, obj.isDir ? { dir_list: [folderParam(obj)] } : { file_list: [fileParam(obj)] });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Tencent WeiYun (weiyun.com) via its web API.": "通过网页版 API 访问腾讯微云（weiyun.com）。", "Root folder id": "根文件夹 ID", "dir_key of the root folder; empty = the main directory": "根文件夹的 dir_key；留空表示主目录", "The full Cookie header of www.weiyun.com after logging in with QQ or WeChat in a browser (QR login cannot run here).": "在浏览器用 QQ 或微信登录 www.weiyun.com 后，复制完整的 Cookie 请求头（此处无法扫码登录）。", "Order by": "排序依据", "name": "名称", "size": "大小", "updated_at": "更新时间", "Order direction": "排序方向", "asc": "升序", "desc": "降序" }, "en": { "腾讯微云": "Tencent WeiYun" } };
var entry_default = src_default;
export {
  entry_default as default
};
