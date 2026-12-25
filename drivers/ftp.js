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

// packages/sdk/src/crypto.ts
var enc = new TextEncoder();
var Digest = crypto.DigestStream;

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/ftp/src/charset.ts
var UTF8 = /^(|utf-?8|unicode-1-1-utf-8)$/i;
function charset(label) {
  const te = new TextEncoder();
  if (UTF8.test(label.trim())) {
    const td2 = new TextDecoder();
    return { utf8: true, decode: (b) => td2.decode(b), encode: (s) => te.encode(s) };
  }
  let td;
  try {
    td = new TextDecoder(label.trim());
  } catch {
    throw new DriverError("INVALID_CONFIG", `unsupported encoding "${label}"`);
  }
  let table = null;
  const build = () => {
    const m = /* @__PURE__ */ new Map();
    const one = new Uint8Array(1);
    for (let b = 128; b <= 255; b++) {
      one[0] = b;
      const c = td.decode(one);
      if (c.length === 1 && c !== "�") m.set(c, [b]);
    }
    const two = new Uint8Array(2);
    for (let a = 129; a <= 254; a++) {
      two[0] = a;
      for (let b = 64; b <= 254; b++) {
        two[1] = b;
        const c = td.decode(two);
        if ([...c].length === 1 && c !== "�" && !m.has(c)) m.set(c, [a, b]);
      }
    }
    return m;
  };
  return {
    utf8: false,
    decode: (b) => td.decode(b),
    encode(s) {
      const out = [];
      for (const ch of s) {
        const cp = ch.codePointAt(0);
        if (cp < 128) {
          out.push(cp);
          continue;
        }
        table ??= build();
        const bytes = table.get(ch);
        if (!bytes) throw new DriverError("NOT_SUPPORTED", `character "${ch}" cannot be encoded as ${label}`);
        out.push(...bytes);
      }
      return new Uint8Array(out);
    }
  };
}

// scripts/sockets.ts
import net from "node:net";
import tls from "node:tls";
function webStreams(sock, opened) {
  const readable = new ReadableStream({
    start(ctrl) {
      let over = false;
      const finish = (how) => {
        if (!over) how();
        over = true;
      };
      sock.on("data", (chunk) => {
        if (over) return;
        ctrl.enqueue(new Uint8Array(chunk));
        if ((ctrl.desiredSize ?? 0) <= 0) sock.pause();
      });
      sock.once("end", () => finish(() => ctrl.close()));
      sock.once("error", (err) => finish(() => ctrl.error(err)));
      sock.once("close", () => finish(() => ctrl.error(new Error("connection closed"))));
    },
    pull: () => void sock.resume(),
    cancel: () => void sock.destroy()
  });
  const writable = new WritableStream({
    write: (chunk) => new Promise((resolve, reject) => void sock.write(chunk, (err) => err ? reject(err) : resolve())),
    async close() {
      await opened;
      await new Promise((resolve, reject) => {
        sock.once("error", reject);
        sock.end(() => resolve());
      });
    },
    abort: () => void sock.destroy()
  });
  return { readable, writable };
}
var NodeSocket = class _NodeSocket {
  constructor(sock, ready) {
    this.sock = sock;
    this.opened = new Promise((resolve, reject) => {
      if (!ready) return resolve({});
      sock.once(ready, () => resolve({}));
      sock.once("error", reject);
      sock.once("close", () => reject(new Error("connection closed")));
    });
    this.opened.catch(() => {
    });
    this.closed = new Promise((resolve) => sock.once("close", () => resolve()));
    sock.on("error", () => {
    });
    const web = webStreams(sock, this.opened);
    this.readable = web.readable;
    this.writable = web.writable;
  }
  sock;
  readable;
  writable;
  opened;
  closed;
  startTls(o) {
    for (const ev of ["data", "readable", "end", "pause", "resume"]) this.sock.removeAllListeners(ev);
    const servername = o?.expectedServerHostname;
    return new _NodeSocket(tls.connect({ socket: this.sock, servername: servername && !net.isIP(servername) ? servername : void 0 }), "secureConnect");
  }
  async close() {
    this.sock.destroy();
  }
};
function connect(addr, o = {}) {
  const base = { host: addr.hostname, port: addr.port, allowHalfOpen: o.allowHalfOpen };
  return o.secureTransport === "on" ? new NodeSocket(tls.connect({ ...base, servername: net.isIP(addr.hostname) ? void 0 : addr.hostname }), "secureConnect") : new NodeSocket(net.connect(base), "connect");
}

// plugins/ftp/src/client.ts
var ascii = new TextEncoder();
var latin = (b) => String.fromCharCode(...b);
function concat(a, b) {
  if (!a.length) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
}
function ftpError(r, what) {
  const msg = `${what}: ${r.code} ${r.text}`;
  if (r.code === 530) return new DriverError("UNAUTHORIZED", msg);
  if (r.code === 550 || r.code === 450) {
    if (/exist/i.test(r.text) && !/not exist|no such/i.test(r.text)) return new DriverError("ALREADY_EXISTS", msg);
    if (/permission|denied|not allowed/i.test(r.text)) return new DriverError("FORBIDDEN", msg);
    return new DriverError("NOT_FOUND", msg);
  }
  if (r.code === 552) return new DriverError("FORBIDDEN", msg);
  if (r.code === 421) return new DriverError("RATE_LIMITED", msg);
  if (r.code === 500 || r.code === 502 || r.code === 504) return new DriverError("NOT_SUPPORTED", msg);
  return new DriverError("UPSTREAM", msg);
}
var FtpConn = class _FtpConn {
  constructor(o) {
    this.o = o;
  }
  o;
  sock;
  reader;
  writer;
  buf = new Uint8Array(0);
  epsv = true;
  /** A transfer is in progress and its final 226 reply is still unread. */
  pendingFinal = false;
  /** Server advertised MLST/MLSD in FEAT. */
  mlsd = false;
  static async open(o) {
    const c = new _FtpConn(o);
    try {
      await c.login();
    } catch (e) {
      c.close();
      throw e;
    }
    return c;
  }
  attach(s) {
    this.sock = s;
    this.reader = s.readable.getReader();
    this.writer = s.writable.getWriter();
  }
  async login() {
    const { host, port, tls: tls2 } = this.o;
    const secureTransport = tls2 === "implicit" ? "on" : tls2 === "explicit" ? "starttls" : "off";
    try {
      this.attach(await (this.o.connect ?? connect)({ hostname: host, port }, { secureTransport, allowHalfOpen: false }));
      await this.sock.opened;
    } catch (e) {
      throw new DriverError("UPSTREAM", `cannot connect to ${host}:${port}: ${e instanceof Error ? e.message : e}`);
    }
    let r = await this.read();
    if (r.code !== 220) throw ftpError(r, "greeting");
    if (tls2 === "explicit") {
      r = await this.cmd("AUTH TLS");
      if (r.code !== 234) throw ftpError(r, "AUTH TLS");
      this.reader.releaseLock();
      this.writer.releaseLock();
      this.attach(this.sock.startTls({ expectedServerHostname: host }));
    }
    r = await this.cmd("USER", this.o.username || "anonymous");
    if (r.code === 331 || r.code === 332) r = await this.cmd("PASS", this.o.password);
    if (r.code !== 230 && r.code !== 202) throw ftpError(r, "login");
    if (tls2 !== "off") {
      await this.cmd("PBSZ 0");
      r = await this.cmd("PROT P");
      if (r.code !== 200) throw ftpError(r, "PROT P");
    }
    r = await this.cmd("FEAT");
    if (r.code === 211) {
      const feats = r.lines.map((l) => latin(l).trim().toUpperCase());
      this.mlsd = feats.some((f) => f.startsWith("MLST"));
      if (this.o.cs.utf8 && feats.some((f) => f === "UTF8")) await this.cmd("OPTS UTF8 ON");
    }
    r = await this.cmd("TYPE I");
    if (r.code !== 200) throw ftpError(r, "TYPE I");
  }
  async readLine() {
    for (; ; ) {
      const i = this.buf.indexOf(10);
      if (i >= 0) {
        const line = this.buf.subarray(0, i > 0 && this.buf[i - 1] === 13 ? i - 1 : i);
        this.buf = this.buf.subarray(i + 1);
        return line;
      }
      const { done, value } = await this.reader.read();
      if (done) throw new DriverError("UPSTREAM", "FTP control connection closed");
      this.buf = concat(this.buf, value);
    }
  }
  /** Read one (possibly multi-line) reply. */
  async read() {
    const first = await this.readLine();
    const head = latin(first.subarray(0, 4));
    const code = Number(head.slice(0, 3));
    if (!Number.isInteger(code)) throw new DriverError("UPSTREAM", "malformed FTP reply");
    const lines = [];
    if (head[3] === "-") {
      for (; ; ) {
        const l = await this.readLine();
        if (latin(l.subarray(0, 4)) === `${code} `) break;
        lines.push(l);
      }
    }
    return { code, text: this.o.cs.decode(first.subarray(4)).trim(), lines };
  }
  /** Send a command (`arg` is encoded with the configured charset) and read the reply. */
  async cmd(verb, arg) {
    await this.send(verb, arg);
    return this.read();
  }
  async send(verb, arg) {
    if (arg !== void 0 && /[\r\n]/.test(arg)) throw new DriverError("INVALID_CONFIG", "line breaks are not allowed in FTP paths");
    let line = ascii.encode(verb);
    if (arg !== void 0) line = concat(concat(line, ascii.encode(" ")), this.o.cs.encode(arg));
    await this.writer.write(concat(line, ascii.encode("\r\n")));
  }
  /** Open a passive data connection (EPSV, falling back to PASV). */
  async dataSocket() {
    let port = 0;
    if (this.epsv) {
      const r = await this.cmd("EPSV");
      const m = /\(([^\d])\1\1(\d+)\1\)/.exec(r.text);
      if (r.code === 229 && m) port = Number(m[2]);
      else this.epsv = false;
    }
    if (!port) {
      const r = await this.cmd("PASV");
      const m = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(r.text);
      if (r.code !== 227 || !m) throw ftpError(r, "PASV");
      port = Number(m[5]) * 256 + Number(m[6]);
    }
    return (this.o.connect ?? connect)({ hostname: this.o.host, port }, { secureTransport: this.o.tls === "off" ? "off" : "on", allowHalfOpen: true });
  }
  /**
   * Run a transfer command over a fresh data connection. Returns the data socket once the
   * server accepted the command (1xx); the caller must call `finish()` after the transfer.
   */
  async transfer(verb, arg, rest) {
    const data = await this.dataSocket();
    try {
      if (rest) {
        const r2 = await this.cmd("REST", String(rest));
        if (r2.code !== 350) throw ftpError(r2, "REST");
      }
      const r = await this.cmd(verb, arg);
      if (r.code === 226 || r.code === 250) {
        this.pendingFinal = false;
        return data;
      }
      if (r.code !== 125 && r.code !== 150) throw ftpError(r, verb);
      this.pendingFinal = true;
      return data;
    } catch (e) {
      data.close().catch(() => {
      });
      throw e;
    }
  }
  /** Read the final reply of a transfer. */
  async finish(what) {
    if (!this.pendingFinal) return;
    this.pendingFinal = false;
    const r = await this.read();
    if (r.code !== 226 && r.code !== 250) throw ftpError(r, what);
  }
  /** Read a whole data connection into memory (used for listings only). */
  async readAll(verb, arg) {
    const data = await this.transfer(verb, arg);
    let out = new Uint8Array(0);
    try {
      const rd = data.readable.getReader();
      for (; ; ) {
        const { done, value } = await rd.read();
        if (done) break;
        out = concat(out, value);
      }
    } finally {
      data.close().catch(() => {
      });
    }
    await this.finish(verb);
    return out;
  }
  /** List a directory (absolute path, or the current directory when `path` is undefined). */
  async list(path) {
    const raw = await this.readAll(this.mlsd ? "MLSD" : "LIST", path);
    const out = [];
    for (const line of splitLines(raw)) {
      const e = this.mlsd ? parseMlsx(this.o.cs.decode(line)) : parseList(this.o.cs.decode(line));
      if (e && e.name !== "." && e.name !== ".." && !e.name.includes("/")) out.push(e);
    }
    return out;
  }
  /** Stat a single path via MLST. Returns null if it does not exist, undefined if MLST is unavailable. */
  async stat(path) {
    if (!this.mlsd) return void 0;
    const r = await this.cmd("MLST", path);
    if (r.code === 550) return null;
    if (r.code !== 250) return void 0;
    for (const l of r.lines) {
      const e = parseMlsx(this.o.cs.decode(l).replace(/^ /, ""));
      if (e) return e;
    }
    return void 0;
  }
  async ok(verb, arg, codes) {
    const r = await this.cmd(verb, arg);
    if (!codes.includes(r.code)) throw ftpError(r, verb);
  }
  close() {
    this.writer?.write(ascii.encode("QUIT\r\n")).catch(() => {
    });
    this.sock?.close().catch(() => {
    });
  }
};
function* splitLines(b) {
  let start = 0;
  for (let i = 0; i <= b.length; i++) {
    if (i === b.length || b[i] === 10) {
      let end = i;
      if (end > start && b[end - 1] === 13) end--;
      if (end > start) yield b.subarray(start, end);
      start = i + 1;
    }
  }
}
function parseMlsx(line) {
  const sp = line.indexOf(" ");
  if (sp < 0) return null;
  const facts = {};
  for (const f of line.slice(0, sp).split(";")) {
    const eq = f.indexOf("=");
    if (eq > 0) facts[f.slice(0, eq).toLowerCase()] = f.slice(eq + 1);
  }
  const type = (facts.type ?? "").toLowerCase();
  if (type === "cdir" || type === "pdir") return null;
  let name = line.slice(sp + 1);
  name = name.slice(name.lastIndexOf("/") + 1) || name;
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,3}))?/.exec(facts.modify ?? "");
  return {
    name,
    size: Number(facts.size ?? facts.sizd ?? 0) || 0,
    isDir: type === "dir",
    modified: m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], m[7] ? Number(m[7].padEnd(3, "0")) : 0) : void 0
  };
}
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
function parseList(line) {
  const unix = /^([-dlbcpsD])\S{9}\S*\s+.*?(\d+)\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{1,2}:\d{2}|\d{4})\s+(.+)$/.exec(line);
  if (unix) {
    const mon = MONTHS.indexOf(unix[3].toLowerCase());
    if (mon < 0) return null;
    const day = Number(unix[4]);
    let modified;
    if (unix[5].includes(":")) {
      const [h, mi] = unix[5].split(":").map(Number);
      const now = /* @__PURE__ */ new Date();
      modified = Date.UTC(now.getUTCFullYear(), mon, day, h, mi);
      if (modified > now.getTime() + 864e5) modified = Date.UTC(now.getUTCFullYear() - 1, mon, day, h, mi);
    } else modified = Date.UTC(Number(unix[5]), mon, day);
    let name = unix[6];
    if (unix[1] === "l") {
      const arrow = name.indexOf(" -> ");
      if (arrow >= 0) name = name.slice(0, arrow);
    }
    return { name, size: Number(unix[2]), isDir: unix[1] === "d" || unix[1] === "D", modified };
  }
  const dos = /^(\d{2})-(\d{2})-(\d{2,4})\s+(\d{1,2}):(\d{2})\s*([AP]M)?\s+(<DIR>|\d+)\s+(.+)$/i.exec(line);
  if (dos) {
    let year = Number(dos[3]);
    if (year < 100) year += year < 70 ? 2e3 : 1900;
    let h = Number(dos[4]) % 12;
    if (!dos[6]) h = Number(dos[4]);
    else if (dos[6].toUpperCase() === "PM") h += 12;
    const isDir = dos[7].toUpperCase() === "<DIR>";
    return {
      name: dos[8],
      size: isDir ? 0 : Number(dos[7]),
      isDir,
      modified: Date.UTC(year, Number(dos[1]) - 1, Number(dos[2]), h, Number(dos[5]))
    };
  }
  return null;
}

// plugins/ftp/src/index.ts
var src_default = defineDriver({
  manifest: {
    name: "ftp",
    displayName: "FTP",
    version: "1.0.0",
    sdk: 1,
    description: "FTP / FTPS server via Cloudflare TCP sockets. The server must be reachable from the public Internet: Workers cannot connect to private or LAN IP addresses.",
    openlist: ["FTP"],
    capabilities: { mkdir: true, rename: true, move: true, remove: true, upload: true, range: true },
    defaultDownloadMode: "proxy",
    config: [
      {
        key: "address",
        label: "Address",
        type: "string",
        required: true,
        placeholder: "ftp.example.com:21",
        help: "host[:port]. Must be a public host — Cloudflare Workers cannot reach private/LAN IPs (10.x, 192.168.x, 127.x…). Passive mode only; the PASV address is ignored and the control host is reused."
      },
      { key: "encoding", label: "Encoding", type: "string", required: true, default: "UTF-8", help: "Filename charset of the server, e.g. UTF-8, GBK, Big5, Shift_JIS." },
      { key: "username", label: "Username", type: "string", required: true },
      { key: "password", label: "Password", type: "password", required: true },
      {
        key: "tls",
        label: "TLS",
        type: "select",
        default: "off",
        options: [
          { label: "None (plain FTP)", value: "off" },
          { label: "Explicit (AUTH TLS)", value: "explicit" },
          { label: "Implicit (FTPS, usually port 990)", value: "implicit" }
        ],
        help: "With TLS, data connections use PROT P. Servers that require TLS session reuse on data connections (e.g. vsftpd require_ssl_reuse=YES) are not supported."
      },
      { key: "cwdList", label: "CWD before list", type: "boolean", default: false, help: "enter directory before listing" },
      { key: "rootFolderPath", label: "Root folder path", type: "string", default: "/" }
    ]
  },
  create(ctx) {
    const cs = charset(ctx.config.encoding ?? "");
    const addr = (ctx.config.address ?? "").trim().replace(/^ftps?:\/\//i, "").replace(/\/.*$/, "");
    const m = /^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/.exec(addr);
    if (!m) throw new DriverError("INVALID_CONFIG", "invalid address");
    const tls2 = ctx.config.tls === "explicit" || ctx.config.tls === "implicit" ? ctx.config.tls : "off";
    const opts = {
      connect: ctx.connect,
      host: m[1].replace(/^\[|\]$/g, ""),
      port: m[2] ? Number(m[2]) : tls2 === "implicit" ? 990 : 21,
      username: ctx.config.username,
      password: ctx.config.password,
      tls: tls2,
      cs
    };
    const root = "/" + (ctx.config.rootFolderPath ?? "/").replace(/^\/+|\/+$/g, "");
    const full = (p) => root === "/" ? p : p === "/" ? root : root + p;
    const pathOf = (o) => full(o.path ?? "/");
    const join = (dir, name) => (dir === "/" ? "" : dir) + "/" + name;
    const parentOf = (p) => p.slice(0, p.lastIndexOf("/")) || "/";
    async function withConn(fn) {
      const c = await FtpConn.open(opts);
      try {
        return await fn(c);
      } finally {
        c.close();
      }
    }
    const toObj = (e) => ({
      name: e.name,
      size: e.isDir ? 0 : e.size,
      isDir: e.isDir,
      modified: e.modified,
      mime: e.isDir ? void 0 : mimeFromName(e.name)
    });
    async function listOn(c, dir) {
      if (!ctx.config.cwdList) return c.list(dir);
      await c.ok("CWD", dir, [250, 200]);
      return c.list();
    }
    async function removeTree(c, dir) {
      for (const e of await listOn(c, dir)) {
        const p = join(dir, e.name);
        if (e.isDir) await removeTree(c, p);
        else await c.ok("DELE", p, [250, 200]);
      }
      await c.ok("RMD", dir, [250, 200]);
    }
    async function renameOn(c, from, to) {
      const r = await c.cmd("RNFR", from);
      if (r.code !== 350) throw ftpError(r, "RNFR");
      await c.ok("RNTO", to, [250, 200]);
    }
    const driver = {
      async init() {
        await withConn(async (c) => {
          if (root !== "/") await c.ok("CWD", root, [250, 200]);
        });
      },
      async list(dir) {
        return withConn(async (c) => (await listOn(c, pathOf(dir))).map(toObj));
      },
      async get(path) {
        if (path === "/") return { name: "", size: 0, isDir: true };
        const p = full(path);
        const name = path.slice(path.lastIndexOf("/") + 1);
        return withConn(async (c) => {
          const st = await c.stat(p);
          if (st === null) return null;
          if (st) return { ...toObj(st), name };
          let entries;
          try {
            entries = await listOn(c, parentOf(p));
          } catch (e) {
            if (e instanceof DriverError && e.code === "NOT_FOUND") return null;
            throw e;
          }
          const hit = entries.find((e) => e.name === name);
          return hit ? toObj(hit) : null;
        });
      },
      async link(file, args) {
        const total = file.size;
        const offset = Math.min(args.range?.offset ?? 0, total);
        const length = args.range?.length !== void 0 ? Math.min(args.range.length, total - offset) : total - offset;
        const c = await FtpConn.open(opts);
        let data;
        try {
          data = await c.transfer("RETR", pathOf(file), offset || void 0);
        } catch (e) {
          c.close();
          throw e;
        }
        const reader = data.readable.getReader();
        let left = length;
        const done = () => {
          reader.releaseLock();
          data.close().catch(() => {
          });
          c.close();
        };
        const body = new ReadableStream({
          async pull(ctrl) {
            if (left <= 0) {
              ctrl.close();
              done();
              return;
            }
            const { done: eof, value } = await reader.read();
            if (eof) {
              if (left > 0) ctrl.error(new DriverError("UPSTREAM", "FTP transfer ended early"));
              else ctrl.close();
              done();
              return;
            }
            const chunk = value.length > left ? value.subarray(0, left) : value;
            left -= chunk.length;
            ctrl.enqueue(chunk);
          },
          cancel() {
            done();
          }
        });
        return {
          body,
          size: length,
          contentType: mimeFromName(file.name),
          range: args.range ? { offset, length, total } : void 0
        };
      },
      async mkdir(parent, name) {
        await withConn((c) => c.ok("MKD", join(pathOf(parent), name), [257, 250]));
      },
      async rename(obj, newName) {
        const p = pathOf(obj);
        await withConn((c) => renameOn(c, p, join(parentOf(p), newName)));
      },
      async move(obj, dstDir) {
        await withConn((c) => renameOn(c, pathOf(obj), join(pathOf(dstDir), obj.name)));
      },
      async remove(obj) {
        await withConn((c) => obj.isDir ? removeTree(c, pathOf(obj)) : c.ok("DELE", pathOf(obj), [250, 200]));
      },
      async put(dir, file) {
        await withConn(async (c) => {
          const data = await c.transfer("STOR", join(pathOf(dir), file.name));
          try {
            await file.stream.pipeTo(data.writable);
          } finally {
            data.close().catch(() => {
            });
          }
          await c.finish("STOR");
        });
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "FTP / FTPS server via Cloudflare TCP sockets. The server must be reachable from the public Internet: Workers cannot connect to private or LAN IP addresses.": "FTP / FTPS 服务器，必须能从本服务器访问。", "Address": "地址", "host[:port]. Must be a public host — Cloudflare Workers cannot reach private/LAN IPs (10.x, 192.168.x, 127.x…). Passive mode only; the PASV address is ignored and the control host is reused.": "主机[:端口]。仅支持被动模式；忽略服务器返回的 PASV 地址，始终使用此处的主机。", "Encoding": "编码", "Filename charset of the server, e.g. UTF-8, GBK, Big5, Shift_JIS.": "服务器的文件名编码，例如 UTF-8、GBK、Big5、Shift_JIS。", "Username": "用户名", "Password": "密码", "With TLS, data connections use PROT P. Servers that require TLS session reuse on data connections (e.g. vsftpd require_ssl_reuse=YES) are not supported.": "启用 TLS 时，数据连接使用 PROT P。不支持要求数据连接复用 TLS 会话的服务器（例如 vsftpd 的 require_ssl_reuse=YES）。", "None (plain FTP)": "不加密（普通 FTP）", "Explicit (AUTH TLS)": "显式加密（AUTH TLS）", "Implicit (FTPS, usually port 990)": "隐式加密（FTPS，通常为 990 端口）", "CWD before list": "列目录前先进入目录", "enter directory before listing": "列目录前先进入该目录（CWD）", "Root folder path": "根文件夹路径" }, "en": { "FTP / FTPS server via Cloudflare TCP sockets. The server must be reachable from the public Internet: Workers cannot connect to private or LAN IP addresses.": "FTP / FTPS server. It must be reachable from this server.", "host[:port]. Must be a public host — Cloudflare Workers cannot reach private/LAN IPs (10.x, 192.168.x, 127.x…). Passive mode only; the PASV address is ignored and the control host is reused.": "host[:port]. Passive mode only; the PASV address is ignored and the control host is reused." } };
var entry_default = src_default;
export {
  entry_default as default
};
