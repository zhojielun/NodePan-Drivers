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

// plugins/autoindex/src/html.ts
var VOID = /* @__PURE__ */ new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "keygen", "link", "meta", "param", "source", "track", "wbr"]);
var RAW_TEXT = /* @__PURE__ */ new Set(["script", "style", "xmp", "iframe", "noembed", "noframes", "noscript", "plaintext"]);
var RCDATA = /* @__PURE__ */ new Set(["textarea", "title"]);
var HEAD_TAGS = /* @__PURE__ */ new Set(["base", "basefont", "bgsound", "link", "meta", "noframes", "script", "style", "template", "title"]);
var CLOSES_P = /* @__PURE__ */ new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "center",
  "details",
  "dialog",
  "dir",
  "div",
  "dl",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "header",
  "hgroup",
  "hr",
  "main",
  "menu",
  "nav",
  "ol",
  "p",
  "pre",
  "listing",
  "section",
  "summary",
  "table",
  "ul",
  "xmp",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "dd",
  "dt",
  "plaintext"
]);
var HEADINGS = /* @__PURE__ */ new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
var SPECIAL = /* @__PURE__ */ new Set([
  "address",
  "applet",
  "area",
  "article",
  "aside",
  "base",
  "basefont",
  "bgsound",
  "blockquote",
  "body",
  "br",
  "button",
  "caption",
  "center",
  "col",
  "colgroup",
  "dd",
  "details",
  "dir",
  "div",
  "dl",
  "dt",
  "embed",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "frame",
  "frameset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hgroup",
  "hr",
  "html",
  "iframe",
  "img",
  "input",
  "li",
  "link",
  "listing",
  "main",
  "marquee",
  "menu",
  "meta",
  "nav",
  "noembed",
  "noframes",
  "noscript",
  "object",
  "ol",
  "p",
  "param",
  "plaintext",
  "pre",
  "script",
  "section",
  "select",
  "source",
  "style",
  "summary",
  "table",
  "tbody",
  "td",
  "template",
  "textarea",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "track",
  "ul",
  "wbr",
  "xmp"
]);
var TABLE_PARTS = /* @__PURE__ */ new Set(["table", "tbody", "thead", "tfoot", "tr", "td", "th", "caption"]);
var SCOPE = /* @__PURE__ */ new Set(["html", "table", "td", "th", "caption", "template", "applet", "marquee", "object"]);
var BUTTON_SCOPE = /* @__PURE__ */ new Set([...SCOPE, "button"]);
var ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
  times: "×",
  divide: "÷",
  deg: "°",
  plusmn: "±",
  sect: "§",
  para: "¶",
  bull: "•",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  iexcl: "¡",
  iquest: "¿",
  shy: "­",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  harr: "↔",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  aacute: "á",
  ccedil: "ç"
};
function decodeEntities(s) {
  if (!s.includes("&")) return s;
  return s.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);?/g, (m, e) => {
    if (e[0] === "#") {
      const cp = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!cp || cp > 1114111) return "�";
      return String.fromCodePoint(cp);
    }
    return ENTITIES[e] ?? m;
  });
}
function mk(type, name = "", data = "") {
  return { type, name, data, parent: null, children: [], attrs: [], order: 0 };
}
function parseHTML(src) {
  const doc = mk("document");
  let html = null;
  let head = null;
  let body = null;
  let stack = [doc];
  const cur = () => stack[stack.length - 1];
  const append = (parent, n2) => {
    n2.parent = parent;
    parent.children.push(n2);
  };
  const ensureHtml = () => {
    if (!html) {
      html = mk("element", "html");
      append(doc, html);
      stack = [doc, html];
    }
    return html;
  };
  const ensureHead = () => {
    if (!head) {
      head = mk("element", "head");
      append(ensureHtml(), head);
    }
    return head;
  };
  const ensureBody = () => {
    if (!body) {
      ensureHead();
      body = mk("element", "body");
      append(html, body);
      stack = [doc, html, body];
    }
    return body;
  };
  const mergeAttrs = (el, attrs) => {
    for (const [k, v] of attrs) {
      if (!el.attrs.some((a) => a.name === k)) {
        const a = mk("attribute", k, v);
        a.parent = el;
        el.attrs.push(a);
      }
    }
  };
  const addText = (text) => {
    if (!text) return;
    if (!body) {
      if (!/\S/.test(text)) {
        if (cur() === head) appendText(head, text);
        return;
      }
      ensureBody();
    }
    appendText(cur(), text);
  };
  const appendText = (parent, text) => {
    const last = parent.children[parent.children.length - 1];
    if (last && last.type === "text") last.data += text;
    else append(parent, mk("text", "", text));
  };
  const inScope = (name, boundaries) => {
    for (let i2 = stack.length - 1; i2 > 0; i2--) {
      const n2 = stack[i2].name;
      if (n2 === name) return true;
      if (boundaries.has(n2)) return false;
    }
    return false;
  };
  const popUntil = (name) => {
    while (stack.length > 1) {
      const n2 = stack.pop();
      if (n2.name === name) break;
    }
  };
  const popWhile = (names) => {
    while (stack.length > 3 && names.has(cur().name)) stack.pop();
  };
  const openEl = (name, attrs) => {
    const el = mk("element", name);
    mergeAttrs(el, attrs);
    append(cur(), el);
    stack.push(el);
    return el;
  };
  const inForeign = () => stack.some((n2) => n2.name === "svg" || n2.name === "math");
  const startTag = (name, attrs, selfClosing) => {
    if (name === "html") {
      mergeAttrs(ensureHtml(), attrs);
      return null;
    }
    if (!body) {
      if (name === "head") {
        mergeAttrs(ensureHead(), attrs);
        stack = [doc, html, head];
        return null;
      }
      if (HEAD_TAGS.has(name)) {
        const h = ensureHead();
        const el2 = mk("element", name);
        mergeAttrs(el2, attrs);
        append(h, el2);
        return el2;
      }
      if (name === "body") {
        mergeAttrs(ensureBody(), attrs);
        return null;
      }
      ensureBody();
    } else if (name === "body") {
      mergeAttrs(body, attrs);
      return null;
    } else if (name === "head") {
      return null;
    }
    if (CLOSES_P.has(name) && inScope("p", BUTTON_SCOPE)) popUntil("p");
    if (HEADINGS.has(name) && HEADINGS.has(cur().name)) stack.pop();
    if (name === "li" || name === "dd" || name === "dt") {
      const group = name === "li" ? ["li"] : ["dd", "dt"];
      for (let i2 = stack.length - 1; i2 > 2; i2--) {
        const n2 = stack[i2].name;
        if (group.includes(n2)) {
          popUntil(n2);
          break;
        }
        if (SPECIAL.has(n2) && n2 !== "address" && n2 !== "div" && n2 !== "p") break;
      }
    }
    if (name === "option" && cur().name === "option") stack.pop();
    if (name === "optgroup") popWhile(/* @__PURE__ */ new Set(["option", "optgroup"]));
    if (name === "a" && inScope("a", SCOPE)) popUntil("a");
    if (name === "tbody" || name === "thead" || name === "tfoot" || name === "caption" || name === "colgroup") {
      if (inScope("table", /* @__PURE__ */ new Set(["html"]))) popWhile(/* @__PURE__ */ new Set(["tr", "td", "th", "tbody", "thead", "tfoot", "caption", "colgroup"]));
    }
    if (name === "tr" && inScope("table", /* @__PURE__ */ new Set(["html"]))) {
      popWhile(/* @__PURE__ */ new Set(["td", "th", "tr", "caption"]));
      if (cur().name === "table") openEl("tbody", []);
    }
    if ((name === "td" || name === "th") && inScope("table", /* @__PURE__ */ new Set(["html"]))) {
      popWhile(/* @__PURE__ */ new Set(["td", "th"]));
      if (cur().name === "table") openEl("tbody", []);
      if (["tbody", "thead", "tfoot"].includes(cur().name)) openEl("tr", []);
    }
    const el = openEl(name, attrs);
    if (VOID.has(name) || selfClosing && inForeign()) stack.pop();
    return el;
  };
  const endTag = (name) => {
    if (name === "html" || name === "body") return;
    if (name === "head") {
      if (cur() === head) stack.pop();
      return;
    }
    const boundaries = TABLE_PARTS.has(name) ? /* @__PURE__ */ new Set(["html", "table", "template"]) : SCOPE;
    for (let i2 = stack.length - 1; i2 > 0; i2--) {
      const n2 = stack[i2];
      if (n2.name === name) {
        stack.length = i2;
        return;
      }
      if (n2 === body || boundaries.has(n2.name)) return;
    }
  };
  let i = 0;
  const n = src.length;
  let textStart = 0;
  let stripNewline = false;
  const flushText = (end) => {
    if (end > textStart) {
      let t = decodeEntities(src.slice(textStart, end));
      if (stripNewline && t[0] === "\n") t = t.slice(1);
      addText(t);
    }
    stripNewline = false;
  };
  while (i < n) {
    const lt = src.indexOf("<", i);
    if (lt < 0) break;
    const c = src[lt + 1] ?? "";
    if (src.startsWith("<!--", lt)) {
      flushText(lt);
      const end = src.indexOf("-->", lt + 4);
      const data = src.slice(lt + 4, end < 0 ? n : end);
      const parent = html ? cur() : doc;
      append(parent, mk("comment", "", data));
      i = textStart = end < 0 ? n : end + 3;
      continue;
    }
    if (c === "!" || c === "?") {
      flushText(lt);
      const end = src.indexOf(">", lt);
      i = textStart = end < 0 ? n : end + 1;
      continue;
    }
    if (c === "/" && /[a-zA-Z]/.test(src[lt + 2] ?? "")) {
      flushText(lt);
      const m = /^<\/([^\s/>]+)[^>]*>?/.exec(src.slice(lt, lt + 512)) ?? ["</", ""];
      endTag(m[1].toLowerCase());
      const end = src.indexOf(">", lt);
      i = textStart = end < 0 ? n : end + 1;
      continue;
    }
    if (!/[a-zA-Z]/.test(c)) {
      i = lt + 1;
      continue;
    }
    flushText(lt);
    let j = lt + 1;
    while (j < n && !/[\s/>]/.test(src[j])) j++;
    const name = src.slice(lt + 1, j).toLowerCase();
    const attrs = [];
    let selfClosing = false;
    for (; ; ) {
      while (j < n && /[\s/]/.test(src[j])) {
        if (src[j] === "/" && src[j + 1] === ">") selfClosing = true;
        j++;
      }
      if (j >= n || src[j] === ">") break;
      let k = j;
      while (k < n && !/[\s/>=]/.test(src[k])) k++;
      if (k === j) k++;
      const an = src.slice(j, k).toLowerCase();
      j = k;
      while (j < n && /\s/.test(src[j])) j++;
      let av = "";
      if (src[j] === "=") {
        j++;
        while (j < n && /\s/.test(src[j])) j++;
        const q = src[j];
        if (q === '"' || q === "'") {
          const end = src.indexOf(q, j + 1);
          av = src.slice(j + 1, end < 0 ? n : end);
          j = end < 0 ? n : end + 1;
        } else {
          k = j;
          while (k < n && !/[\s>]/.test(src[k])) k++;
          av = src.slice(j, k);
          j = k;
        }
      }
      if (!attrs.some((a) => a[0] === an)) attrs.push([an, decodeEntities(av)]);
    }
    i = textStart = j + 1;
    const el = startTag(name, attrs, selfClosing);
    if (el && (RAW_TEXT.has(name) || RCDATA.has(name))) {
      const re = new RegExp(`</${name}[\\s/>]`, "i");
      const rest = name === "plaintext" ? -1 : src.slice(i).search(re);
      const end = rest < 0 ? n : i + rest;
      let text = src.slice(i, end);
      if (RCDATA.has(name)) text = decodeEntities(text);
      if (name === "textarea" && text[0] === "\n") text = text.slice(1);
      if (text) append(el, mk("text", "", text));
      if (stack[stack.length - 1] === el) stack.pop();
      const close = end < n ? src.indexOf(">", end) : -1;
      i = textStart = close < 0 ? n : close + 1;
    } else if (el && (name === "pre" || name === "listing")) {
      stripNewline = true;
    }
  }
  flushText(n);
  ensureBody();
  let order = 0;
  const number = (node) => {
    node.order = order++;
    for (const a of node.attrs) a.order = order++;
    for (const c of node.children) number(c);
  };
  number(doc);
  return doc;
}
function stringValue(node) {
  if (node.type === "text" || node.type === "comment" || node.type === "attribute") return node.data;
  let s = "";
  const walk = (x) => {
    for (const c of x.children) {
      if (c.type === "text") s += c.data;
      else if (c.type === "element") walk(c);
    }
  };
  walk(node);
  return s;
}

// plugins/autoindex/src/xpath.ts
var AXES = /* @__PURE__ */ new Set([
  "ancestor",
  "ancestor-or-self",
  "attribute",
  "child",
  "descendant",
  "descendant-or-self",
  "following",
  "following-sibling",
  "namespace",
  "parent",
  "preceding",
  "preceding-sibling",
  "self"
]);
var NODE_TYPES = /* @__PURE__ */ new Set(["comment", "text", "processing-instruction", "node"]);
function lex(src) {
  const out = [];
  let i = 0;
  const prevAllowsOperator = () => {
    const p = out[out.length - 1];
    if (!p) return false;
    if (p.t === "op") return [")", "]", ".", ".."].includes(p.v);
    if (p.t === "axis" || p.t === "fn" || p.t === "nodetype") return false;
    return p.v !== "@";
  };
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["//", "!=", "<=", ">=", "::", ".."].includes(two)) {
      if (two === "::") throw new Error(`unexpected '::' at ${i}`);
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if (c === "." && /\d/.test(src[i + 1] ?? "")) {
      const m2 = /^\.\d+/.exec(src.slice(i));
      out.push({ t: "num", v: m2[0] });
      i += m2[0].length;
      continue;
    }
    if ("()[]@,|+-=<>/.$".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    if (c === "*") {
      out.push(prevAllowsOperator() ? { t: "op", v: "mul" } : { t: "name", v: "*" });
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1);
      if (end < 0) throw new Error("unterminated string literal");
      out.push({ t: "str", v: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (/\d/.test(c)) {
      const m2 = /^\d+(\.\d*)?/.exec(src.slice(i));
      out.push({ t: "num", v: m2[0] });
      i += m2[0].length;
      continue;
    }
    const m = /^[A-Za-z_À-￿][\w.\-·À-￿]*(:(\*|[A-Za-z_À-￿][\w.\-·À-￿]*))?/.exec(src.slice(i));
    if (!m) throw new Error(`unexpected character '${c}' at ${i}`);
    const name = m[0];
    i += name.length;
    if (prevAllowsOperator() && ["and", "or", "div", "mod"].includes(name)) {
      out.push({ t: "op", v: name });
      continue;
    }
    let j = i;
    while (/\s/.test(src[j] ?? "")) j++;
    if (src.startsWith("::", j) && AXES.has(name)) {
      out.push({ t: "axis", v: name });
      i = j + 2;
      continue;
    }
    if (src[j] === "(") {
      out.push({ t: NODE_TYPES.has(name) ? "nodetype" : "fn", v: name });
      continue;
    }
    out.push({ t: "name", v: name });
  }
  return out;
}
function compile(src) {
  const toks = lex(src);
  let p = 0;
  const peek = (o = 0) => toks[p + o];
  const isOp = (v, o = 0) => peek(o)?.t === "op" && peek(o).v === v;
  const expect = (v) => {
    if (!isOp(v)) throw new Error(`expected '${v}'${peek() ? ` near '${peek().v}'` : " at end"}`);
    p++;
  };
  const binary = (next, ops) => () => {
    let l = next();
    while (peek()?.t === "op" && ops.includes(peek().v)) {
      const op = toks[p++].v;
      l = { k: "bin", op, l, r: next() };
    }
    return l;
  };
  const unary = () => {
    if (isOp("-")) {
      p++;
      return { k: "neg", e: unary() };
    }
    return union();
  };
  const mult = binary(unary, ["mul", "div", "mod"]);
  const add = binary(mult, ["+", "-"]);
  const rel = binary(add, ["<", ">", "<=", ">="]);
  const eq = binary(rel, ["=", "!="]);
  const and = binary(eq, ["and"]);
  const or = binary(and, ["or"]);
  function union() {
    let l = pathExpr();
    while (isOp("|")) {
      p++;
      l = { k: "bin", op: "|", l, r: pathExpr() };
    }
    return l;
  }
  function startsStep() {
    const t = peek();
    if (!t) return false;
    if (t.t === "name" || t.t === "axis" || t.t === "nodetype") return true;
    return t.t === "op" && (t.v === "@" || t.v === "." || t.v === "..");
  }
  function pathExpr() {
    const t = peek();
    if (!t) throw new Error("unexpected end of expression");
    if (t.t === "op" && (t.v === "/" || t.v === "//")) {
      p++;
      const steps = [];
      if (t.v === "//") {
        steps.push(dosStep());
        steps.push(...relPath());
      } else if (startsStep()) {
        steps.push(...relPath());
      }
      return { k: "path", abs: true, steps };
    }
    if (startsStep()) return { k: "path", abs: false, steps: relPath() };
    let e = primary();
    const preds = [];
    while (isOp("[")) preds.push(predicate());
    if (preds.length) e = { k: "filter", e, preds };
    if (isOp("/") || isOp("//")) {
      const steps = [];
      if (toks[p++].v === "//") steps.push(dosStep());
      steps.push(...relPath());
      return { k: "path", abs: false, steps, filter: e };
    }
    return e;
  }
  function dosStep() {
    return { axis: "descendant-or-self", test: { kind: "type", type: "node" }, preds: [] };
  }
  function relPath() {
    const steps = [step()];
    while (isOp("/") || isOp("//")) {
      if (toks[p++].v === "//") steps.push(dosStep());
      steps.push(step());
    }
    return steps;
  }
  function step() {
    if (isOp(".")) {
      p++;
      return { axis: "self", test: { kind: "type", type: "node" }, preds: [] };
    }
    if (isOp("..")) {
      p++;
      return { axis: "parent", test: { kind: "type", type: "node" }, preds: [] };
    }
    let axis = "child";
    if (isOp("@")) {
      p++;
      axis = "attribute";
    } else if (peek()?.t === "axis") {
      axis = toks[p++].v;
    }
    const t = toks[p++];
    if (!t) throw new Error("expected node test");
    let test;
    if (t.t === "name") test = t.v === "*" ? { kind: "any" } : { kind: "name", name: t.v };
    else if (t.t === "nodetype") {
      expect("(");
      if (peek()?.t === "str") p++;
      expect(")");
      test = { kind: "type", type: t.v };
    } else throw new Error(`unexpected '${t.v}' in location step`);
    const preds = [];
    while (isOp("[")) preds.push(predicate());
    return { axis, test, preds };
  }
  function predicate() {
    expect("[");
    const e = or();
    expect("]");
    return e;
  }
  function primary() {
    const t = toks[p++];
    if (!t) throw new Error("unexpected end of expression");
    if (t.t === "num") return { k: "num", v: Number(t.v) };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "op" && t.v === "(") {
      const e = or();
      expect(")");
      return e;
    }
    if (t.t === "fn") {
      expect("(");
      const args = [];
      if (!isOp(")")) {
        args.push(or());
        while (isOp(",")) {
          p++;
          args.push(or());
        }
      }
      expect(")");
      if (!(t.v in FUNCS)) throw new Error(`unknown function ${t.v}()`);
      return { k: "fn", name: t.v, args };
    }
    if (t.t === "op" && t.v === "$") throw new Error("variables are not supported");
    throw new Error(`unexpected '${t.v}'`);
  }
  const ast = or();
  if (p < toks.length) throw new Error(`unexpected '${toks[p].v}'`);
  return ast;
}
function evaluate(ast, node) {
  return ev(ast, { node, pos: 1, size: 1 });
}
var docOrder = (nodes) => {
  const seen = /* @__PURE__ */ new Set();
  return nodes.filter((n) => seen.has(n) ? false : (seen.add(n), true)).sort((a, b) => a.order - b.order);
};
function rootOf(n) {
  while (n.parent) n = n.parent;
  return n;
}
function descendants(n, out) {
  for (const c of n.children) {
    out.push(c);
    descendants(c, out);
  }
}
var REVERSE = /* @__PURE__ */ new Set(["ancestor", "ancestor-or-self", "preceding", "preceding-sibling"]);
function axisNodes(n, axis) {
  const out = [];
  switch (axis) {
    case "child":
      return n.type === "attribute" ? [] : n.children.slice();
    case "attribute":
      return n.attrs.slice();
    case "self":
      return [n];
    case "parent":
      return n.parent ? [n.parent] : [];
    case "descendant":
      if (n.type !== "attribute") descendants(n, out);
      return out;
    case "descendant-or-self":
      out.push(n);
      if (n.type !== "attribute") descendants(n, out);
      return out;
    case "ancestor":
    case "ancestor-or-self": {
      if (axis === "ancestor-or-self") out.push(n);
      for (let p = n.parent; p; p = p.parent) out.push(p);
      return out;
    }
    case "following-sibling":
    case "preceding-sibling": {
      if (!n.parent || n.type === "attribute") return [];
      const sib = n.parent.children;
      const i = sib.indexOf(n);
      return axis === "following-sibling" ? sib.slice(i + 1) : sib.slice(0, i).reverse();
    }
    case "following": {
      const all = [];
      descendants(rootOf(n), all);
      const desc = /* @__PURE__ */ new Set();
      if (n.type !== "attribute") {
        const d = [];
        descendants(n, d);
        d.forEach((x) => desc.add(x));
      }
      return all.filter((x) => x.order > n.order && !desc.has(x));
    }
    case "preceding": {
      const all = [];
      descendants(rootOf(n), all);
      const anc = /* @__PURE__ */ new Set();
      for (let p = n.parent; p; p = p.parent) anc.add(p);
      return all.filter((x) => x.order < n.order && !anc.has(x)).reverse();
    }
    default:
      return [];
  }
}
function matches(n, step) {
  const principal = step.axis === "attribute" ? "attribute" : "element";
  const t = step.test;
  if (t.kind === "any") return n.type === principal;
  if (t.kind === "name") {
    if (n.type !== principal) return false;
    if (t.name.endsWith(":*")) return true;
    return n.name === t.name || n.name === t.name.slice(t.name.indexOf(":") + 1);
  }
  switch (t.type) {
    case "node":
      return true;
    case "text":
      return n.type === "text";
    case "comment":
      return n.type === "comment";
    default:
      return false;
  }
}
function applyPreds(nodes, preds) {
  for (const pr of preds) {
    const size = nodes.length;
    nodes = nodes.filter((node, i) => {
      const v = ev(pr, { node, pos: i + 1, size });
      return typeof v === "number" ? v === i + 1 : toBool(v);
    });
  }
  return nodes;
}
function evalSteps(start, steps) {
  let cur = start;
  for (const step of steps) {
    const next = [];
    for (const n of cur) {
      let nodes = axisNodes(n, step.axis).filter((x) => matches(x, step));
      nodes = applyPreds(nodes, step.preds);
      next.push(...nodes);
    }
    cur = REVERSE.has(step.axis) || cur.length > 1 ? docOrder(next) : next;
  }
  return cur;
}
function ev(a, c) {
  switch (a.k) {
    case "num":
      return a.v;
    case "str":
      return a.v;
    case "neg":
      return -toNum(ev(a.e, c));
    case "filter": {
      const v = ev(a.e, c);
      if (!Array.isArray(v)) throw new Error("predicate applied to a non-node-set");
      return applyPreds(docOrder(v), a.preds);
    }
    case "path": {
      let start;
      if (a.filter) {
        const v = ev(a.filter, c);
        if (!Array.isArray(v)) throw new Error("path applied to a non-node-set");
        start = v;
      } else start = [a.abs ? rootOf(c.node) : c.node];
      return evalSteps(start, a.steps);
    }
    case "fn":
      return FUNCS[a.name](c, a.args);
    case "bin": {
      if (a.op === "or") return toBool(ev(a.l, c)) || toBool(ev(a.r, c));
      if (a.op === "and") return toBool(ev(a.l, c)) && toBool(ev(a.r, c));
      const l = ev(a.l, c);
      const r = ev(a.r, c);
      switch (a.op) {
        case "|":
          if (!Array.isArray(l) || !Array.isArray(r)) throw new Error("union of non-node-sets");
          return docOrder([...l, ...r]);
        case "+":
          return toNum(l) + toNum(r);
        case "-":
          return toNum(l) - toNum(r);
        case "mul":
          return toNum(l) * toNum(r);
        case "div":
          return toNum(l) / toNum(r);
        case "mod":
          return toNum(l) % toNum(r);
        default:
          return compare(a.op, l, r);
      }
    }
  }
}
function cmpAtoms(op, a, b) {
  if (op === "=" || op === "!=") {
    let eq;
    if (typeof a === "boolean" || typeof b === "boolean") eq = toBool(a) === toBool(b);
    else if (typeof a === "number" || typeof b === "number") eq = toNum(a) === toNum(b);
    else eq = a === b;
    return op === "=" ? eq : !eq;
  }
  const x = toNum(a);
  const y = toNum(b);
  return op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y;
}
function compare(op, l, r) {
  if (Array.isArray(l) && Array.isArray(r)) {
    const rs = r.map(stringValue);
    return l.some((n) => rs.some((s) => cmpAtoms(op, stringValue(n), s)));
  }
  if (Array.isArray(l) || Array.isArray(r)) {
    const nodes = Array.isArray(l) ? l : r;
    const other = Array.isArray(l) ? r : l;
    if (typeof other === "boolean") return cmpAtoms(op, Array.isArray(l) ? toBool(l) : other, Array.isArray(l) ? other : toBool(r));
    return nodes.some((n) => {
      const sv = typeof other === "number" ? toNum(stringValue(n)) : stringValue(n);
      return Array.isArray(l) ? cmpAtoms(op, sv, other) : cmpAtoms(op, other, sv);
    });
  }
  return cmpAtoms(op, l, r);
}
function toStr(v) {
  if (Array.isArray(v)) return v.length ? stringValue(v[0]) : "";
  if (typeof v === "number") {
    if (Number.isNaN(v)) return "NaN";
    if (!Number.isFinite(v)) return v > 0 ? "Infinity" : "-Infinity";
    return Number.isInteger(v) ? v.toFixed(0) : String(v);
  }
  if (typeof v === "boolean") return v ? "true" : "false";
  return v;
}
function toNum(v) {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = toStr(v).trim();
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : NaN;
}
function toBool(v) {
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "number") return v !== 0 && !Number.isNaN(v);
  if (typeof v === "string") return v.length > 0;
  return v;
}
var arg = (c, args, i) => ev(args[i], c);
var strArg = (c, args, i) => args[i] ? toStr(ev(args[i], c)) : stringValue(c.node);
var nodesArg = (c, args, i) => {
  const v = ev(args[i], c);
  if (!Array.isArray(v)) throw new Error("argument is not a node-set");
  return v;
};
var xpathRound = (x) => Number.isNaN(x) || !Number.isFinite(x) ? x : Math.floor(x + 0.5);
var FUNCS = {
  last: (c) => c.size,
  position: (c) => c.pos,
  count: (c, a) => nodesArg(c, a, 0).length,
  "local-name": (c, a) => {
    const n = a[0] ? nodesArg(c, a, 0)[0] : c.node;
    return n && (n.type === "element" || n.type === "attribute") ? n.name.slice(n.name.indexOf(":") + 1) : "";
  },
  name: (c, a) => {
    const n = a[0] ? nodesArg(c, a, 0)[0] : c.node;
    return n && (n.type === "element" || n.type === "attribute") ? n.name : "";
  },
  "namespace-uri": () => "",
  string: (c, a) => a[0] ? toStr(arg(c, a, 0)) : stringValue(c.node),
  concat: (c, a) => a.map((_, i) => toStr(arg(c, a, i))).join(""),
  "starts-with": (c, a) => strArg(c, a, 0).startsWith(strArg(c, a, 1)),
  "ends-with": (c, a) => strArg(c, a, 0).endsWith(strArg(c, a, 1)),
  contains: (c, a) => strArg(c, a, 0).includes(strArg(c, a, 1)),
  "substring-before": (c, a) => {
    const s = strArg(c, a, 0);
    const i = s.indexOf(strArg(c, a, 1));
    return i < 0 ? "" : s.slice(0, i);
  },
  "substring-after": (c, a) => {
    const s = strArg(c, a, 0);
    const t = strArg(c, a, 1);
    const i = s.indexOf(t);
    return i < 0 ? "" : s.slice(i + t.length);
  },
  substring: (c, a) => {
    const chars = [...strArg(c, a, 0)];
    const start = xpathRound(toNum(arg(c, a, 1)));
    const end = a[2] ? start + xpathRound(toNum(arg(c, a, 2))) : Infinity;
    return chars.filter((_, i) => i + 1 >= start && i + 1 < end).join("");
  },
  "string-length": (c, a) => [...strArg(c, a, 0)].length,
  "normalize-space": (c, a) => strArg(c, a, 0).trim().replace(/\s+/g, " "),
  translate: (c, a) => {
    const from = [...strArg(c, a, 1)];
    const to = [...strArg(c, a, 2)];
    return [...strArg(c, a, 0)].map((ch) => {
      const i = from.indexOf(ch);
      return i < 0 ? ch : to[i] ?? "";
    }).join("");
  },
  "lower-case": (c, a) => strArg(c, a, 0).toLowerCase(),
  "upper-case": (c, a) => strArg(c, a, 0).toUpperCase(),
  matches: (c, a) => new RegExp(strArg(c, a, 1)).test(strArg(c, a, 0)),
  replace: (c, a) => strArg(c, a, 0).replace(new RegExp(strArg(c, a, 1), "g"), strArg(c, a, 2).replace(/\$(\d)/g, "$$$1")),
  "string-join": (c, a) => nodesArg(c, a, 0).map(stringValue).join(strArg(c, a, 1)),
  boolean: (c, a) => toBool(arg(c, a, 0)),
  not: (c, a) => !toBool(arg(c, a, 0)),
  true: () => true,
  false: () => false,
  lang: () => false,
  number: (c, a) => a[0] ? toNum(arg(c, a, 0)) : toNum(stringValue(c.node)),
  sum: (c, a) => nodesArg(c, a, 0).reduce((s, n) => s + toNum(stringValue(n)), 0),
  floor: (c, a) => Math.floor(toNum(arg(c, a, 0))),
  ceiling: (c, a) => Math.ceil(toNum(arg(c, a, 0))),
  round: (c, a) => xpathRound(toNum(arg(c, a, 0)))
};

// plugins/autoindex/src/gotime.ts
var MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
var DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function nextStdChunk(layout) {
  for (let i = 0; i < layout.length; i++) {
    const c = layout[i];
    const rest = layout.slice(i);
    const ret = (std, len) => [layout.slice(0, i), std, layout.slice(i + len)];
    switch (c) {
      case "J":
        if (rest.startsWith("Jan")) return rest.startsWith("January") ? ret("LongMonth", 7) : ret("Month", 3);
        break;
      case "M":
        if (rest.startsWith("Mon")) return rest.startsWith("Monday") ? ret("LongWeekDay", 6) : ret("WeekDay", 3);
        if (rest.startsWith("MST")) return ret("TZ", 3);
        break;
      case "0":
        if (/^0[1-6]/.test(rest)) {
          return ret(["ZeroMonth", "ZeroDay", "ZeroHour12", "ZeroMinute", "ZeroSecond", "Year"][Number(rest[1]) - 1], 2);
        }
        if (rest.startsWith("002")) return ret("ZeroYearDay", 3);
        break;
      case "1":
        return rest.startsWith("15") ? ret("Hour", 2) : ret("NumMonth", 1);
      case "2":
        return rest.startsWith("2006") ? ret("LongYear", 4) : ret("Day", 1);
      case "_":
        if (rest.startsWith("_2")) {
          if (rest.startsWith("_2006")) return [layout.slice(0, i + 1), "LongYear", layout.slice(i + 5)];
          return ret("UnderDay", 2);
        }
        if (rest.startsWith("__2")) return ret("UnderYearDay", 3);
        break;
      case "3":
        return ret("Hour12", 1);
      case "4":
        return ret("Minute", 1);
      case "5":
        return ret("Second", 1);
      case "P":
        if (rest.startsWith("PM")) return ret("PM", 2);
        break;
      case "p":
        if (rest.startsWith("pm")) return ret("pm", 2);
        break;
      case "-":
        if (rest.startsWith("-070000")) return ret("NumSecondsTz", 7);
        if (rest.startsWith("-07:00:00")) return ret("NumColonSecondsTZ", 9);
        if (rest.startsWith("-0700")) return ret("NumTZ", 5);
        if (rest.startsWith("-07:00")) return ret("NumColonTZ", 6);
        if (rest.startsWith("-07")) return ret("NumShortTZ", 3);
        break;
      case "Z":
        if (rest.startsWith("Z070000")) return ret("ISO8601SecondsTZ", 7);
        if (rest.startsWith("Z07:00:00")) return ret("ISO8601ColonSecondsTZ", 9);
        if (rest.startsWith("Z0700")) return ret("ISO8601TZ", 5);
        if (rest.startsWith("Z07:00")) return ret("ISO8601ColonTZ", 6);
        if (rest.startsWith("Z07")) return ret("ISO8601ShortTZ", 3);
        break;
      case ".":
      case ",":
        if (rest[1] === "0" || rest[1] === "9") {
          const ch = rest[1];
          let j = 1;
          while (rest[j] === ch) j++;
          if (!/\d/.test(rest[j] ?? "")) return ret({ frac: j - 1, nines: ch === "9" }, j);
        }
        break;
    }
  }
  return [layout, null, ""];
}
function lookup(names, v, short) {
  const low = v.toLowerCase();
  for (let i = 0; i < names.length; i++) {
    const n = short ? names[i].slice(0, 3) : names[i];
    if (low.startsWith(n)) return [i, v.slice(n.length)];
  }
  throw new Error("bad name");
}
function getnum(v, fixed, digits = 2) {
  const m = (fixed ? new RegExp(`^\\d{${digits}}`) : new RegExp(`^\\d{1,${digits}}`)).exec(v);
  if (!m) throw new Error("bad number");
  return [Number(m[0]), v.slice(m[0].length)];
}
function parseGoTime(value, layout) {
  let v = value;
  let year = 1, month = 1, day = 1, hour = 0, min = 0, sec = 0, ms = 0, yday = -1;
  let pm = null;
  let offset = 0;
  for (; ; ) {
    const [prefix, std, suffix] = nextStdChunk(layout);
    if (!v.startsWith(prefix)) throw new Error(`cannot parse "${v}" as "${prefix}"`);
    v = v.slice(prefix.length);
    if (std === null) {
      if (v.length) throw new Error(`extra text: "${v}"`);
      break;
    }
    layout = suffix;
    if (typeof std === "object") {
      const m = (std.nines ? /^[.,]\d*/ : new RegExp(`^[.,]\\d{${std.frac}}`)).exec(v);
      if (!m) throw new Error("bad fraction");
      ms = Math.round(Number("0." + (m[0].slice(1) || "0")) * 1e3);
      v = v.slice(m[0].length);
      continue;
    }
    switch (std) {
      case "LongYear": {
        const m = /^\d{4}/.exec(v);
        if (!m) throw new Error("bad year");
        year = Number(m[0]);
        v = v.slice(4);
        break;
      }
      case "Year": {
        let y;
        [y, v] = getnum(v, true);
        year = y >= 69 ? 1900 + y : 2e3 + y;
        break;
      }
      case "LongMonth":
        [month, v] = lookup(MONTHS, v, false);
        month++;
        break;
      case "Month":
        [month, v] = lookup(MONTHS, v, true);
        month++;
        break;
      case "NumMonth":
      case "ZeroMonth":
        [month, v] = getnum(v, std === "ZeroMonth");
        break;
      case "LongWeekDay":
        v = lookup(DAYS, v, false)[1];
        break;
      case "WeekDay":
        v = lookup(DAYS, v, true)[1];
        break;
      case "Day":
      case "UnderDay":
      case "ZeroDay":
        if (std === "UnderDay" && v[0] === " ") v = v.slice(1);
        [day, v] = getnum(v, std === "ZeroDay");
        break;
      case "UnderYearDay":
      case "ZeroYearDay":
        if (std === "UnderYearDay") v = v.replace(/^ {1,2}/, "");
        [yday, v] = getnum(v, std === "ZeroYearDay", 3);
        break;
      case "Hour":
        [hour, v] = getnum(v, false);
        break;
      case "Hour12":
      case "ZeroHour12":
        [hour, v] = getnum(v, std === "ZeroHour12");
        break;
      case "Minute":
      case "ZeroMinute":
        [min, v] = getnum(v, std === "ZeroMinute");
        break;
      case "Second":
      case "ZeroSecond": {
        [sec, v] = getnum(v, std === "ZeroSecond");
        const m = /^[.,]\d+/.exec(v);
        if (m && typeof nextStdChunk(layout)[1] !== "object") {
          ms = Math.round(Number("0." + m[0].slice(1)) * 1e3);
          v = v.slice(m[0].length);
        }
        break;
      }
      case "PM":
      case "pm": {
        const s = v.slice(0, 2).toUpperCase();
        if (s !== "AM" && s !== "PM") throw new Error("bad AM/PM");
        pm = s === "PM";
        v = v.slice(2);
        break;
      }
      case "TZ": {
        if (v.startsWith("UTC")) {
          v = v.slice(3);
          break;
        }
        const m = /^[A-Z]{3,5}([+-]\d+)?/.exec(v);
        if (!m) throw new Error("bad time zone");
        v = v.slice(m[0].length);
        break;
      }
      default: {
        if (std.startsWith("ISO8601") && v[0] === "Z") {
          v = v.slice(1);
          break;
        }
        const colon = std.includes("Colon");
        const short = std.includes("Short");
        const secs = std.includes("Seconds") || std === "NumSecondsTz";
        const re = new RegExp(`^([+-])(\\d\\d)${short ? "" : colon ? ":(\\d\\d)" : "(\\d\\d)"}${secs ? colon ? ":(\\d\\d)" : "(\\d\\d)" : ""}`);
        const m = re.exec(v);
        if (!m) throw new Error("bad time zone offset");
        offset = (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0));
        v = v.slice(m[0].length);
      }
    }
  }
  if (pm !== null) {
    if (hour > 12) throw new Error("bad hour");
    if (pm && hour < 12) hour += 12;
    if (!pm && hour === 12) hour = 0;
  }
  if (yday >= 0) {
    const d = new Date(Date.UTC(year, 0, yday));
    month = d.getUTCMonth() + 1;
    day = d.getUTCDate();
  }
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || min > 59 || sec > 59) throw new Error("value out of range");
  return Date.UTC(year, month - 1, day, hour, min, sec, ms) - offset * 1e3;
}

// plugins/autoindex/src/index.ts
var USER_AGENT = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var UNITS = {
  "": 1,
  b: 1,
  byte: 1,
  bytes: 1,
  k: 2 ** 10,
  kb: 2 ** 10,
  kib: 2 ** 10,
  m: 2 ** 20,
  mb: 2 ** 20,
  mib: 2 ** 20,
  g: 2 ** 30,
  gb: 2 ** 30,
  gib: 2 ** 30,
  t: 2 ** 40,
  tb: 2 ** 40,
  tib: 2 ** 40,
  p: 2 ** 50,
  pb: 2 ** 50,
  pib: 2 ** 50
};
var EmptyResult = class extends Error {
};
function parseString(v) {
  if (typeof v === "string") {
    if (!v) throw new EmptyResult("empty result");
    return v;
  }
  if (!Array.isArray(v)) throw new Error("unsupported evaluating result");
  if (!v.length) throw new Error("no matched nodes");
  const s = stringValue(v[0]);
  if (!s) throw new EmptyResult("empty result");
  return s;
}
function parseSize(v) {
  if (typeof v === "number") return [Math.trunc(v), false];
  let s;
  try {
    s = parseString(v);
  } catch (e) {
    if (e instanceof EmptyResult) return [0, false];
    throw e;
  }
  s = s.trim();
  if (s === "-") return [0, false];
  let i = s.length - 1;
  while (i >= 0 && !(s[i] >= "0" && s[i] <= "9")) i--;
  const nbs = i >= 0 ? s.slice(0, i + 1).trim() : "";
  const unit = (i >= 0 ? s.slice(i + 1) : s).trim().toLowerCase();
  let mul = UNITS[unit];
  let exact = mul === 1;
  if (mul === void 0) mul = 1;
  if (/^[+-]?\d+$/.test(nbs)) return [Number(nbs) * mul, exact];
  const f = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(nbs) ? Number(nbs) : NaN;
  if (Number.isNaN(f)) throw new Error(`failed to convert ${nbs} to number`);
  exact = false;
  return [Math.trunc(f * mul), exact];
}
var src_default = defineDriver({
  manifest: {
    name: "autoindex",
    displayName: "AutoIndex",
    version: "1.0.0",
    sdk: 1,
    description: "Any HTML directory listing, parsed with configurable XPath expressions (read-only).",
    openlist: ["AutoIndex"],
    capabilities: { range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "url", label: "URL", type: "string", required: true, placeholder: "https://mirror.example.com/pub/" },
      { key: "itemXPath", label: "Item XPath", type: "string", required: true, placeholder: "//pre/a", help: "Selects one node per directory entry." },
      { key: "nameXPath", label: "Name XPath", type: "string", required: true, placeholder: "@href", help: "Evaluated on each item. A trailing `/` marks a directory; the raw value is appended to the directory URL." },
      { key: "modifiedXPath", label: "Modified XPath", type: "string", help: "Evaluated on each item, e.g. `normalize-space(substring-before(following-sibling::text()[1], '  '))`." },
      { key: "sizeXPath", label: "Size XPath", type: "string", help: "Evaluated on each item. Units like `1.5M`, `20 KiB` are understood." },
      { key: "ignoreFileNames", label: "Ignore file names", type: "text", default: ".\n..\nParent Directory\nUp", help: "One name per line." },
      { key: "modifiedTimeFormat", label: "Modified time format", type: "string", default: "02-Jan-2006 15:04", help: "Must be based on the time point Mon Jan 2 15:04:05 -0700 MST 2006" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    const comp = (expr, what) => {
      try {
        return compile(expr);
      } catch (e) {
        throw new DriverError("INVALID_CONFIG", `failed to compile ${what} XPath: ${e.message}`);
      }
    };
    if (!c.url) throw new DriverError("INVALID_CONFIG", "url is required");
    const itemX = comp(c.itemXPath ?? "", "Item");
    const nameX = comp(c.nameXPath ?? "", "Name");
    const modX = c.modifiedXPath ? comp(c.modifiedXPath, "Modified") : void 0;
    const sizeX = c.sizeXPath ? comp(c.sizeXPath, "Size") : void 0;
    const ignores = new Set((c.ignoreFileNames ?? "").split("\n").map((s) => s.trim()).filter(Boolean));
    const format = c.modifiedTimeFormat || "02-Jan-2006 15:04";
    const normalizedUrl = () => {
      let u = c.url.trim();
      if (!u.endsWith("/")) u += "/";
      if (!u.includes("://")) u = "https://" + u;
      return u;
    };
    const urlOf = (path, isDir) => {
      const rel = path.replace(/^\/+/, "");
      return normalizedUrl() + rel + (isDir && rel ? "/" : "");
    };
    const driver = {
      async init() {
        const u = normalizedUrl();
        if (u !== c.url) await ctx.saveConfig({ url: u });
      },
      async list(dir) {
        const url = urlOf(dir.path ?? "/", true);
        const res = await ctx.fetch(url, { headers: { "user-agent": USER_AGENT } });
        if (!res.ok) {
          await res.body?.cancel();
          throw errorFromStatus(res.status, `failed to get url [${url}]`);
        }
        const doc = parseHTML(await res.text());
        const items = evaluate(itemX, doc);
        if (!Array.isArray(items)) throw new DriverError("INVALID_CONFIG", "Item XPath must select nodes");
        const out = [];
        const seen = /* @__PURE__ */ new Set();
        for (const item of items) {
          let nameFull;
          try {
            nameFull = parseString(evaluate(nameX, item)).trim();
          } catch {
            continue;
          }
          const isDir = nameFull.endsWith("/");
          const name = isDir ? nameFull.slice(0, -1) : nameFull;
          if (ignores.has(name)) continue;
          if (!name || name.includes("/") || name === "." || name === ".." || seen.has(name)) continue;
          seen.add(name);
          let size = 0;
          let modified;
          if (sizeX) {
            try {
              size = parseSize(evaluate(sizeX, item))[0];
            } catch {
              size = 0;
            }
          }
          if (modX) {
            try {
              modified = parseGoTime(parseString(evaluate(modX, item)).trim(), format);
            } catch {
              modified = void 0;
            }
          }
          out.push({ name, isDir, size: isDir ? 0 : size, modified, mime: isDir ? void 0 : mimeFromName(name) });
        }
        return out;
      },
      async link(file) {
        return { url: urlOf(file.path ?? "/", false) };
      }
    };
    return driver;
  }
});

// entry.js
src_default.manifest.texts = { "zh": { "AutoIndex": "AutoIndex 目录索引", "Any HTML directory listing, parsed with configurable XPath expressions (read-only).": "任意 HTML 目录列表页，用可配置的 XPath 表达式解析（只读）。", "URL": "网址", "Item XPath": "条目 XPath", "Selects one node per directory entry.": "每个目录条目对应一个节点。", "Name XPath": "名称 XPath", "Evaluated on each item. A trailing `/` marks a directory; the raw value is appended to the directory URL.": "对每个条目求值。末尾的 `/` 表示文件夹；原始值会拼接到目录网址之后。", "Modified XPath": "修改时间 XPath", "Evaluated on each item, e.g. `normalize-space(substring-before(following-sibling::text()[1], '  '))`.": "对每个条目求值，例如 `normalize-space(substring-before(following-sibling::text()[1], '  '))`。", "Size XPath": "大小 XPath", "Evaluated on each item. Units like `1.5M`, `20 KiB` are understood.": "对每个条目求值。可识别 `1.5M`、`20 KiB` 等单位。", "Ignore file names": "忽略的文件名", "One name per line.": "每行一个名称。", "Modified time format": "修改时间格式", "Must be based on the time point Mon Jan 2 15:04:05 -0700 MST 2006": "必须以时间点 Mon Jan 2 15:04:05 -0700 MST 2006 为基准书写" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
