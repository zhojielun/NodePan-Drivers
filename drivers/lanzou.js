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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/lanzou/src/html.ts
var DAY = 864e5;
var timeSplitReg = /([0-9.]*)\s*([一-龥]+)/;
function mustParseTime(str) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const t = Date.parse(`${str}T00:00:00+08:00`);
    if (!Number.isNaN(t)) return t;
  }
  const now = Date.now();
  const m = timeSplitReg.exec(str);
  if (!m) return now;
  const i = parseInt(m[1], 10) || 0;
  switch (m[2]) {
    case "秒前":
      return now - i * 1e3;
    case "分钟前":
      return now - i * 6e4;
    case "小时前":
      return now - i * 36e5;
    case "天前":
      return now - i * DAY;
    case "昨天":
      return now - DAY;
    case "前天":
      return now - 2 * DAY;
  }
  return now;
}
var sizeSplitReg = /([0-9.]+)\s*([bkm]+)/i;
function sizeStrToNumber(size) {
  const m = sizeSplitReg.exec(size ?? "");
  if (!m) return 0;
  const s = parseFloat(m[1]) || 0;
  switch (m[2][0].toUpperCase()) {
    case "B":
      return Math.trunc(s);
    case "K":
      return Math.trunc(s * 1024);
    case "M":
      return Math.trunc(s * 1024 * 1024);
  }
  return 0;
}
function removeNotes(html) {
  return html.replace(/<!--.*?-->|[^:]\/\/.*|\/\*.*?\*\//g, (b) => b.slice(1, 3) === "//" ? b.slice(0, 1) : "\n");
}
function removeJSComment(data) {
  let out = "";
  let inComment = false;
  let inLine = false;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (inLine && (v === "\n" || v === "\r")) {
      inLine = false;
      out += v;
      continue;
    }
    if (inComment && v === "*" && data[i + 1] === "/") {
      inComment = false;
      i++;
      continue;
    }
    if (inComment || inLine) continue;
    if (v === "/" && i + 1 < data.length) {
      const n = data[i + 1];
      if (n === "*") {
        inComment = true;
        i++;
        continue;
      }
      if (n === "/") {
        inLine = true;
        i++;
        continue;
      }
    }
    out += v;
  }
  return out;
}
var ACW_BOX = [6, 28, 34, 31, 33, 18, 30, 23, 9, 8, 19, 38, 17, 24, 0, 5, 32, 21, 10, 22, 25, 14, 15, 3, 16, 27, 13, 35, 2, 29, 11, 26, 4, 36, 1, 39, 37, 7, 20, 12];
var ACW_MASK = "3000176000856006061501533003690027800375";
function calcAcwScV2(html) {
  const m = /arg1='([0-9A-Z]+)'/.exec(html);
  if (!m) throw new Error("acw_sc__v2: arg1 not found");
  const arg1 = m[1];
  const box = new Array(arg1.length).fill("\0");
  ACW_BOX.forEach((j, i) => {
    if (j < box.length && i < arg1.length) box[j] = arg1[i];
  });
  const a = fromHex(box.join(""));
  const b = fromHex(ACW_MASK);
  const n = Math.min(a.length, b.length);
  const r = new Uint8Array(n);
  for (let i = 0; i < n; i++) r[i] = a[i] ^ b[i];
  return toHex(r);
}
var escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function findJSVar(key, data) {
  const re = new RegExp(`var\\s+${escapeRe(key)}\\s*=\\s*['"]?([^'"]*)['"]?\\s*;`, "g");
  const all = [...data.matchAll(re)];
  if (!all.length) return "";
  for (let i = all.length - 1; i >= 0; i--) if (all[i][1]) return all[i][1];
  return all[all.length - 1][1];
}
function findJSFunctionIndex(data) {
  const out = [];
  for (const m of data.matchAll(/function[^{]+/gi)) {
    const start = m.index;
    const from = start + m[0].length;
    let count = 0;
    for (let i = from; i < data.length; i++) {
      const v = data[i];
      if (v === " " && count === 0) continue;
      if (v === "{") count++;
      if (v === "}") count--;
      if (count === 0) {
        out.push([start, i + 1]);
        break;
      }
    }
  }
  return out;
}
function getJSFunctionByName(html, name) {
  const re = new RegExp(`function\\s+${escapeRe(name)}[()\\s]+{`);
  for (const [s, e] of findJSFunctionIndex(html)) {
    const body = html.slice(s, e);
    if (re.test(body)) return body;
  }
  throw new Error(`function ${name} not found`);
}
var isDigits = (s) => /^\d*$/.test(s);
function htmlJsonToMap(html) {
  const m = /data[:\s]+({[^}]+})/.exec(html);
  if (!m) throw new Error("data object not found");
  const param = {};
  for (const kv of m[1].matchAll(/'(.+?)':('?([^' },]*)'?)/g)) {
    const [, k, raw, v] = kv;
    param[k] = !v || raw.includes("'") || isDigits(raw) ? v : findJSVar(v, html);
  }
  return param;
}
function parseFnPage(page) {
  const m = /var\s+domain[12]\s*=\s*'([^']*(?:ajaxfile|ajaxm)\.php\?file=(\d+)[^']*)'/.exec(page);
  if (!m) return null;
  const sign = /var\s+wp_sign\s*=\s*'([^']*)'/.exec(page);
  const ajaxdata = /var\s+ajaxdata\s*=\s*'([^']*)'/.exec(page);
  if (!sign || !ajaxdata) return null;
  return {
    url: m[1],
    form: { action: "downprocess", websignkey: ajaxdata[1], signs: ajaxdata[1], sign: sign[1], websign: "2", kd: "1", ves: "1" }
  };
}
function expirationFromUrl(url) {
  const m = /e=(\d+)/.exec(url);
  return m ? Number(m[1]) * 1e3 : void 0;
}

// plugins/lanzou/src/index.ts
var BASE_UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var DEFAULT_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.39 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.39";
var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
var CookieExpired = class extends DriverError {
  constructor() {
    super("UNAUTHORIZED", "lanzou cookie expired");
  }
};
var src_default = defineDriver({
  manifest: {
    name: "lanzou",
    displayName: "蓝奏云",
    version: "1.0.0",
    sdk: 1,
    description: "Lanzou cloud (蓝奏云): web console with cookie/account, or a public share link.",
    openlist: ["Lanzou"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "type",
        label: "Type",
        type: "select",
        default: "cookie",
        options: [
          { label: "account", value: "account" },
          { label: "cookie", value: "cookie" },
          { label: "url", value: "url" }
        ],
        help: "account/cookie: your own drive (read/write). url: browse a share link (read only)."
      },
      { key: "account", label: "Account", type: "string" },
      { key: "password", label: "Password", type: "password" },
      {
        key: "cookie",
        label: "Cookie",
        type: "password",
        help: "about 15 days valid, ignore if shareUrl is used. Copy the Cookie header of pc.woozooo.com after logging in."
      },
      {
        key: "rootFolderId",
        label: "Root folder id",
        type: "string",
        default: "-1",
        help: "cookie/account: folder id (-1 = root). url: the share id, e.g. `iXXXXXX` from https://xxx.lanzoui.com/iXXXXXX"
      },
      { key: "sharePassword", label: "Share password", type: "password" },
      { key: "baseUrl", label: "Base URL", type: "url", required: true, default: "https://pc.woozooo.com", help: "basic URL for file operation" },
      { key: "shareUrl", label: "Share URL", type: "url", required: true, default: "https://pan.lanzoui.com", help: "used to get the sharing page" },
      { key: "userAgent", label: "User agent", type: "string", required: true, default: DEFAULT_UA }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const ua = () => c.userAgent || DEFAULT_UA;
    const isConsole = () => c.type === "cookie" || c.type === "account";
    let uid = "";
    let vei = "";
    async function cookie() {
      if (c.type === "account") return await ctx.state.get("cookie") ?? "";
      return c.cookie ?? "";
    }
    async function request(url, o = {}) {
      let vs = "";
      const base = o.cookie ?? await cookie();
      for (let retry = 0; retry < 3; retry++) {
        let ck;
        if (o.cookie === void 0 && url.includes("/file/")) ck = (base ? base + "; " : "") + "down_ip=1";
        else ck = base;
        if (vs) ck = (ck ? ck + "; " : "") + "acw_sc__v2=" + vs;
        const headers = { referer: "https://pc.woozooo.com", "user-agent": ua() };
        if (ck) headers.cookie = ck;
        const u = new URL(url);
        for (const [k, v] of Object.entries(o.query ?? {})) u.searchParams.set(k, v);
        let body;
        if (o.form) {
          headers["content-type"] = "application/x-www-form-urlencoded";
          body = new URLSearchParams(o.form).toString();
        }
        const res = await ctx.fetch(u.toString(), { method: o.method ?? "GET", headers, body });
        const text = await res.text();
        if (text.includes("acw_sc__v2")) {
          vs = acw(text);
          continue;
        }
        if (!res.ok) throw new DriverError(res.status === 404 ? "NOT_FOUND" : "UPSTREAM", `lanzou: HTTP ${res.status}`);
        return text;
      }
      throw new DriverError("UPSTREAM", "acw_sc__v2 validation error");
    }
    function acw(text) {
      try {
        return calcAcwScV2(text);
      } catch (e) {
        throw new DriverError("UPSTREAM", e.message);
      }
    }
    function parseJson(text) {
      try {
        return JSON.parse(text);
      } catch {
        throw new DriverError("UPSTREAM", `lanzou: unexpected response ${text.slice(0, 200)}`);
      }
    }
    async function rawPost(url, o) {
      let data;
      for (let i = 0; i <= 3; i++) {
        data = parseJson(await request(url, { ...o, method: "POST" }));
        if (Number(data?.zt) !== 4 || i === 3) break;
        await sleep(1e3);
      }
      switch (Number(data?.zt)) {
        case 1:
        case 2:
        case 4:
          return data;
        case 9:
          throw new CookieExpired();
        default: {
          const info = String(data?.inf || data?.info || "unknown error");
          if (info.includes("不存在")) throw new DriverError("NOT_FOUND", info);
          throw new DriverError("UPSTREAM", info);
        }
      }
    }
    async function post(url, o) {
      try {
        return await rawPost(url, o);
      } catch (e) {
        if (!(e instanceof CookieExpired) || c.type !== "account") throw e;
        await login();
        return rawPost(url, o);
      }
    }
    const doupload = (form) => post(c.baseUrl + "/doupload.php", { query: { uid, vei }, form });
    async function login() {
      if (!c.account || !c.password) throw new DriverError("INVALID_CONFIG", "account and password are required");
      let vs = "";
      for (let retry = 0; retry < 3; retry++) {
        const headers = { "user-agent": BASE_UA, "content-type": "application/x-www-form-urlencoded" };
        if (vs) headers.cookie = "acw_sc__v2=" + vs;
        const res = await ctx.fetch("https://up.woozooo.com/mlogin.php", {
          method: "POST",
          redirect: "manual",
          headers,
          body: new URLSearchParams({
            task: "3",
            uid: c.account,
            pwd: c.password,
            setSessionId: "",
            setSig: "",
            setScene: "",
            setTocen: "",
            formhash: ""
          }).toString()
        });
        const text = await res.text();
        if (text.includes("acw_sc__v2")) {
          vs = acw(text);
          continue;
        }
        let zt = 0;
        let info = "";
        try {
          const j = JSON.parse(text);
          zt = Number(j.zt);
          info = String(j.info ?? j.inf ?? "");
        } catch {
        }
        if (zt !== 1) throw new DriverError("UNAUTHORIZED", `lanzou login failed${info ? ": " + info : ""}`);
        const ck = res.headers.getSetCookie().map((s) => s.split(";")[0].trim()).filter(Boolean).join(";");
        await ctx.state.set("cookie", ck, 14 * 86400);
        return;
      }
      throw new DriverError("UPSTREAM", "acw_sc__v2 validation error");
    }
    async function loadVeiAndUid() {
      const html = await request("https://pc.woozooo.com/mydisk.php", { query: { item: "files", action: "index" } });
      const m = /uid=([^'"&;]+)/.exec(html);
      if (!m) throw new DriverError("UNAUTHORIZED", "lanzou: uid not found (cookie invalid or expired?)");
      uid = m[1];
      try {
        vei = htmlJsonToMap(removeNotes(html)).vei ?? "";
      } catch {
        throw new DriverError("UPSTREAM", "lanzou: vei not found");
      }
    }
    const consoleObj = (f) => {
      const isDir = !!f.fol_id;
      const name = (isDir ? f.name : f.name_all) ?? "";
      const t = mustParseTime(f.time ?? "");
      return {
        id: isDir ? f.fol_id : f.id,
        name,
        size: isDir ? 0 : sizeStrToNumber(f.size),
        isDir,
        modified: t,
        created: t,
        mime: isDir ? void 0 : mimeFromName(name)
      };
    };
    const textArray = (r) => Array.isArray(r?.text) ? r.text : [];
    async function listConsole(folderId) {
      const folders = textArray(await doupload({ task: "47", folder_id: folderId }));
      const files = [];
      for (let pg = 1; ; pg++) {
        const page = textArray(await doupload({ task: "5", folder_id: folderId, pg: String(pg) }));
        if (!page.length) break;
        files.push(...page);
      }
      return [...folders, ...files].map(consoleObj);
    }
    async function getShareHtml(shareId) {
      const page = removeNotes(await request(`${c.shareUrl}/${shareId}`));
      if (page.includes("取消分享")) throw new DriverError("NOT_FOUND", "file sharing cancellation");
      if (page.includes("文件不存在")) throw new DriverError("NOT_FOUND", "file does not exist");
      return page;
    }
    const isFileReg = /class="fileinfo"|id="file"|文件描述/;
    const nameFindReg = /<title>(.+?) - 蓝奏云<\/title>|id="filenajax">(.+?)<\/div>|var filename = '(.+?)';|<div style="font-size.+?>([^<>].+?)<\/div>|<div class="filethetext".+?>([^<>]+?)<\/div>/;
    const sizeFindReg = /大小\W*([0-9.]+\s*[bkm]+)/i;
    const timeFindReg = /\d+\s*[秒天分小][钟时]?前|[昨前]天|\d{4}-\d{2}-\d{2}/;
    const findFileIDReg = /'\/ajax(?:file|m)\.php\?file=(\d+)'/;
    const wrap = (f) => {
      try {
        return f();
      } catch (e) {
        if (e instanceof DriverError) throw e;
        throw new DriverError("UPSTREAM", `lanzou page parse failed: ${e.message}`);
      }
    };
    async function fileByShare(shareId, pwd, page) {
      const data = removeJSComment(removeNotes(page ?? await getShareHtml(shareId)));
      const file = { id: shareId, name: "", size: "", time: "", pwd: "", url: "" };
      let resp;
      if (data.includes("pwdload") || data.includes("passwddiv")) {
        const fn = wrap(() => getJSFunctionByName(data, "down_p"));
        const param = wrap(() => htmlJsonToMap(fn));
        param.p = pwd;
        const m = findFileIDReg.exec(fn);
        if (!m) throw new DriverError("UPSTREAM", "lanzou: file id not found");
        resp = await post(c.shareUrl + m[0].slice(1, -1), { form: param });
        file.name = String(resp.inf ?? "");
        file.pwd = pwd;
      } else {
        const iframe = /<iframe.*?src="(.+?)"/.exec(data);
        if (!iframe) throw new DriverError("UPSTREAM", "lanzou: file page param not found");
        const next = removeNotes(await request(c.shareUrl + iframe[1]));
        const m = findFileIDReg.exec(next);
        if (m) {
          const param = wrap(() => htmlJsonToMap(next));
          resp = await post(c.shareUrl + m[0].slice(1, -1), { form: param });
        } else {
          const fnp = parseFnPage(next);
          if (!fnp) throw new DriverError("UPSTREAM", "lanzou: file id not found");
          if (!/^https?:\/\//.test(fnp.url)) fnp.url = new URL(fnp.url, c.shareUrl).toString();
          resp = await post(fnp.url, { form: fnp.form });
        }
        const names = nameFindReg.exec(data);
        if (names) file.name = names.slice(1).find((n) => n) ?? "";
      }
      const baseUrl = `${resp.dom}/file`;
      const downloadUrl = `${baseUrl}/${resp.url}`;
      const sizes = sizeFindReg.exec(data);
      if (sizes) file.size = sizes[1];
      file.time = timeFindReg.exec(data)?.[0] ?? "";
      let vs = "";
      let res;
      let body = "";
      for (let i = 0; i < 3; i++) {
        res = await ctx.fetch(downloadUrl, {
          redirect: "manual",
          headers: {
            "accept-language": "zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6",
            referer: baseUrl,
            "user-agent": BASE_UA,
            cookie: "down_ip=1" + (vs ? "; acw_sc__v2=" + vs : "")
          }
        });
        if (res.status === 302) {
          await res.body?.cancel();
          break;
        }
        body = await res.text();
        if (body.includes("acw_sc__v2")) {
          vs = acw(body);
          continue;
        }
        break;
      }
      file.url = res?.headers.get("location") ?? "";
      if (res?.status !== 302) {
        const param = wrap(() => htmlJsonToMap(body));
        param.el = "2";
        await sleep(2e3);
        let r;
        for (let i = 0; i < 3; i++) {
          const text = await request(`${baseUrl}/ajax.php`, {
            method: "POST",
            form: param,
            cookie: "down_ip=1" + (vs ? "; acw_sc__v2=" + vs : "")
          });
          if (text.includes("acw_sc__v2")) {
            vs = acw(text);
            await sleep(2e3);
            continue;
          }
          r = parseJson(text);
          break;
        }
        file.url = String(r?.url ?? "");
      }
      if (!file.url) throw new DriverError("UPSTREAM", "lanzou: no download url");
      return file;
    }
    const shareFileObj = (f) => {
      const t = mustParseTime(f.time ?? "");
      return {
        id: f.id,
        name: f.name,
        size: sizeStrToNumber(f.size),
        isDir: false,
        modified: t,
        created: t,
        mime: mimeFromName(f.name),
        extra: { pwd: f.pwd }
      };
    };
    async function folderByShare(pwd, page) {
      const form = wrap(() => htmlJsonToMap(page));
      const out = [];
      for (const m of page.matchAll(/(?:folderlink|mbxfolder).+href="\/(.+?)"(?:.+filename")?>(.+?)</gi)) {
        out.push({ id: m[1], name: m[2], size: 0, isDir: true, extra: { pwd: "" } });
      }
      form.pwd = pwd;
      for (let pg = 1; ; pg++) {
        form.pg = String(pg);
        const items = textArray(await post(c.shareUrl + "/filemoreajax.php", { form }));
        if (!items.length) break;
        for (const f of items) out.push(shareFileObj({ id: f.id, name: f.name_all, size: f.size, time: f.time, pwd }));
        await sleep(1e3);
      }
      return out;
    }
    async function listShare(shareId, pwd) {
      const page = await getShareHtml(shareId);
      if (!isFileReg.test(page)) return folderByShare(pwd, page);
      const f = await fileByShare(shareId, pwd, page);
      return [shareFileObj(f)];
    }
    function consoleOnly(op) {
      if (!isConsole()) throw new DriverError("NOT_SUPPORTED", `${op} is not supported in share-link mode`);
    }
    const id = (o) => {
      if (!o.id) throw new DriverError("INTERNAL", `object ${o.path ?? o.name} has no id`);
      return o.id;
    };
    async function multipartBody(fields, fileField, file) {
      const boundary = "----cfpan" + crypto.randomUUID().replace(/-/g, "");
      const enc2 = new TextEncoder();
      const q = (s) => s.replace(/["\r\n]/g, (ch) => encodeURIComponent(ch));
      let head = "";
      for (const [k, v] of Object.entries(fields)) head += `--${boundary}\r
Content-Disposition: form-data; name="${q(k)}"\r
\r
${v}\r
`;
      head += `--${boundary}\r
Content-Disposition: form-data; name="${fileField}"; filename="${q(file.name)}"\r
Content-Type: ${file.mime || "application/octet-stream"}\r
\r
`;
      const pre = enc2.encode(head);
      const post2 = enc2.encode(`\r
--${boundary}--\r
`);
      const { body, size } = await fileBody(file);
      const total = pre.length + size + post2.length;
      const fl = new FixedLengthStream(total);
      (async () => {
        const w = fl.writable.getWriter();
        await w.write(pre);
        if (body instanceof ArrayBuffer) await w.write(new Uint8Array(body));
        else {
          const r = body.getReader();
          for (; ; ) {
            const { done, value } = await r.read();
            if (done) break;
            await w.write(value);
          }
        }
        await w.write(post2);
        await w.close();
      })().catch((e) => fl.writable.abort(e).catch(() => {
      }));
      return { body: fl.readable, contentType: `multipart/form-data; boundary=${boundary}`, length: total };
    }
    const driver = {
      async init() {
        if (!isConsole()) return;
        if (c.type === "account" && !await ctx.state.get("cookie")) await login();
        try {
          await loadVeiAndUid();
        } catch (e) {
          if (c.type !== "account") throw e;
          await login();
          await loadVeiAndUid();
        }
      },
      async root() {
        return { id: c.rootFolderId || (isConsole() ? "-1" : ""), name: "", size: 0, isDir: true };
      },
      async list(dir) {
        if (isConsole()) return listConsole(id(dir));
        return listShare(id(dir), c.sharePassword ?? "");
      },
      async link(file) {
        let shareId;
        let pwd;
        if (isConsole()) {
          const r = await doupload({ task: "22", file_id: id(file) });
          shareId = String(r?.info?.f_id ?? "");
          pwd = String(r?.info?.pwd ?? "");
          if (!shareId) throw new DriverError("UPSTREAM", "lanzou: share id not found");
        } else {
          shareId = id(file);
          pwd = String(file.extra?.pwd ?? "");
        }
        const f = await fileByShare(shareId, pwd);
        return { url: f.url, headers: { "user-agent": ua() }, expiresAt: expirationFromUrl(f.url) };
      },
      async mkdir(parent, name) {
        consoleOnly("mkdir");
        const r = await doupload({ task: "2", parent_id: id(parent), folder_name: name, folder_description: "" });
        return { id: String(r.text ?? ""), name, size: 0, isDir: true };
      },
      async move(obj, dst) {
        consoleOnly("move");
        if (obj.isDir) throw new DriverError("NOT_SUPPORTED", "lanzou cannot move folders");
        await doupload({ task: "20", folder_id: id(dst), file_id: id(obj) });
      },
      async rename(obj, newName) {
        consoleOnly("rename");
        if (obj.isDir) throw new DriverError("NOT_SUPPORTED", "lanzou cannot rename folders");
        await doupload({ task: "46", file_id: id(obj), file_name: newName, type: "2" });
      },
      async remove(obj) {
        consoleOnly("remove");
        await doupload(obj.isDir ? { task: "3", folder_id: id(obj) } : { task: "6", file_id: id(obj) });
      },
      async put(dir, file) {
        consoleOnly("upload");
        const mp = await multipartBody(
          { task: "1", vie: "2", ve: "2", id: "WU_FILE_0", name: file.name, folder_id_bb_n: id(dir) },
          "upload_file",
          file
        );
        const ck = await cookie();
        const headers = {
          referer: "https://pc.woozooo.com",
          "user-agent": ua(),
          "content-type": mp.contentType,
          "content-length": String(mp.length)
        };
        if (ck) headers.cookie = ck;
        const res = await ctx.fetch(c.baseUrl + "/html5up.php", { method: "POST", headers, body: mp.body });
        const text = await res.text();
        if (text.includes("acw_sc__v2")) throw new DriverError("RATE_LIMITED", "lanzou anti-bot challenge during upload, retry later");
        const data = parseJson(text);
        const zt = Number(data?.zt);
        if (zt === 9) throw new CookieExpired();
        if (zt !== 1 && zt !== 2 && zt !== 4) throw new DriverError("UPSTREAM", String(data?.inf || data?.info || "upload failed"));
        const item = textArray(data)[0];
        return item ? consoleObj(item) : void 0;
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "Lanzou cloud (蓝奏云): web console with cookie/account, or a public share link.": "蓝奏云：使用 Cookie 或账号登录网页控制台，或访问公开分享链接。", "Type": "类型", "account/cookie: your own drive (read/write). url: browse a share link (read only).": "account/cookie：你自己的网盘（可读写）。url：浏览分享链接（只读）。", "account": "账号密码", "cookie": "Cookie", "url": "分享链接", "Account": "账号", "Password": "密码", "about 15 days valid, ignore if shareUrl is used. Copy the Cookie header of pc.woozooo.com after logging in.": "有效期约 15 天，使用分享链接时无需填写。登录 pc.woozooo.com 后复制 Cookie 请求头。", "Root folder id": "根文件夹 ID", "cookie/account: folder id (-1 = root). url: the share id, e.g. `iXXXXXX` from https://xxx.lanzoui.com/iXXXXXX": "cookie/account 模式：文件夹 ID（-1 为根目录）。url 模式：分享 ID，例如 https://xxx.lanzoui.com/iXXXXXX 中的 `iXXXXXX`", "Share password": "分享密码", "Base URL": "接口地址", "basic URL for file operation": "文件操作使用的接口地址", "Share URL": "分享链接", "used to get the sharing page": "用于获取分享页面", "User agent": "User-Agent" }, "en": { "蓝奏云": "Lanzou Cloud", "Lanzou cloud (蓝奏云): web console with cookie/account, or a public share link.": "Lanzou cloud: web console with cookie/account, or a public share link." } };
var entry_default = src_default;
export {
  entry_default as default
};
