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
function encodePath(p) {
  return p.split("/").map((s) => encodeURIComponent(s)).join("/");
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

// packages/sdk/src/index.ts
function defineDriver(plugin) {
  return plugin;
}

// plugins/onedrive-sharelink/src/index.ts
var UA = "Mozilla/5.0 (Macintosh; Apple macOS 26_1_0) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36 Chrome/142.0.0.0 OpenList/425.6.30";
var ACCEPT_LANGUAGE = "zh-CN,zh;q=0.9,en;q=0.8,en-GB;q=0.7,en-US;q=0.6";
var HEADER_TTL = 25 * 60 * 1e3;
var DRIVE_TOKEN_TTL = 20 * 60 * 1e3;
var DIRECT_LINK_TTL = 20 * 60 * 1e3;
var SIMPLE_UPLOAD_LIMIT = 250 * 1024 * 1024;
var UPLOAD_CHUNK = 10 * 1024 * 1024;
var GRAPHQL_QUERY = "query (\n        $listServerRelativeUrl: String!,$renderListDataAsStreamParameters: RenderListDataAsStreamParameters!,$renderListDataAsStreamQueryString: String!\n        )\n      {\n      \n      legacy {\n      \n      renderListDataAsStream(\n      listServerRelativeUrl: $listServerRelativeUrl,\n      parameters: $renderListDataAsStreamParameters,\n      queryString: $renderListDataAsStreamQueryString\n      )\n    }\n      \n      \n  perf {\n    executionTime\n    overheadTime\n    parsingTime\n    queryCount\n    validationTime\n    resolvers {\n      name\n      queryCount\n      resolveTime\n      waitTime\n    }\n  }\n    }";
function queryEscape(s) {
  return encodeURIComponent(s).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, "+");
}
function queryUnescape(s) {
  return decodeURIComponent(s.replace(/\+/g, " "));
}
var spEscape = (s) => queryEscape(s).replace(/_/g, "%5F").replace(/-/g, "%2D");
function decodeEntities(s) {
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function findTags(html, tag) {
  const out = [];
  const re = new RegExp(`<${tag}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, "gi");
  for (let m; m = re.exec(html); ) {
    const attrs = {};
    const ar = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    for (let a; a = ar.exec(m[1]); ) attrs[a[1].toLowerCase()] = decodeEntities(a[2] ?? a[3] ?? a[4] ?? "");
    out.push(attrs);
  }
  return out;
}
function cookiesOf(res, only) {
  return res.headers.getSetCookie().map((c) => c.split(";")[0].trim()).filter((c) => c && (!only || c.startsWith(only + "="))).join("; ");
}
var src_default = defineDriver({
  manifest: {
    name: "onedrive-sharelink",
    displayName: "OneDrive Sharelink",
    version: "1.0.0",
    sdk: 1,
    description: "Mount a OneDrive for Business / SharePoint folder share link (optionally password protected).",
    openlist: ["Onedrive Sharelink"],
    capabilities: { mkdir: true, upload: true, multipart: true, range: true },
    defaultDownloadMode: "redirect",
    config: [
      { key: "url", label: "Share link URL", type: "url", required: true, help: "A OneDrive for Business / SharePoint folder share link (`https://xxx-my.sharepoint.com/:f:/g/personal/…`)." },
      { key: "password", label: "Share link password", type: "password", default: "" },
      { key: "rootPath", label: "Root folder path", type: "string", default: "/" }
    ]
  },
  create(ctx) {
    const c = ctx.config;
    if (!c.url) throw new DriverError("INVALID_CONFIG", "url is required");
    let shareUrl;
    try {
      shareUrl = new URL(c.url);
    } catch {
      throw new DriverError("INVALID_CONFIG", "invalid share link URL");
    }
    const isSharepoint = !c.url.includes("-my");
    const rootPath = normalizePath(c.rootPath || "/");
    const fullPath = (p) => normalizePath(rootPath + "/" + p);
    const baseHeaders = () => ({ "user-agent": UA, "accept-language": ACCEPT_LANGUAGE });
    async function cookiesWithPassword() {
      const page = await ctx.fetch(c.url, { headers: baseHeaders() });
      const html = await page.text();
      let viewstate = "";
      let eventvalidation = "";
      let postAction = "";
      for (const a of findTags(html, "input")) {
        if (a.id === "__VIEWSTATE") viewstate = a.value ?? "";
        else if (a.id === "__EVENTVALIDATION") eventvalidation = a.value ?? "";
      }
      for (const a of findTags(html, "form")) if (a.id === "inputForm") postAction = a.action ?? "";
      const res = await ctx.fetch(`${shareUrl.protocol}//${shareUrl.host}${postAction}`, {
        method: "POST",
        redirect: "manual",
        headers: { ...baseHeaders(), "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          txtPassword: c.password,
          __EVENTVALIDATION: eventvalidation,
          __VIEWSTATE: viewstate,
          __VIEWSTATEENCRYPTED: ""
        }).toString()
      });
      await res.body?.cancel();
      const fedAuth = cookiesOf(res, "FedAuth");
      if (!fedAuth) throw new DriverError("UNAUTHORIZED", "wrong password");
      return fedAuth + ";";
    }
    async function fetchHeaders() {
      const h = baseHeaders();
      if (!c.password) {
        const res = await ctx.fetch(c.url, { headers: h, redirect: "manual" });
        await res.body?.cancel();
        const location = res.headers.get("location");
        if (!location) throw new DriverError("UNAUTHORIZED", "password protected link. Please provide password");
        h.cookie = cookiesOf(res);
        h.referer = location;
        h.authority = new URL(location, c.url).host;
      } else {
        h.cookie = await cookiesWithPassword();
        h.referer = c.url;
        h.authority = shareUrl.host;
      }
      await ctx.state.set("headers", { v: h, at: Date.now() }, 2 * 3600);
      return h;
    }
    let headersInflight = null;
    const refreshHeaders = () => headersInflight ??= fetchHeaders().finally(() => headersInflight = null);
    async function validHeaders() {
      const cached = await ctx.state.get("headers");
      if (cached && Date.now() - cached.at < HEADER_TTL) return cached.v;
      try {
        return await refreshHeaders();
      } catch (e) {
        if (cached) return cached.v;
        throw e;
      }
    }
    async function resolveShare(headers) {
      const res = await ctx.fetch(c.url, { headers: c.password ? headers : baseHeaders(), redirect: "manual" });
      await res.body?.cancel();
      const redirectUrl = res.headers.get("location") ?? "";
      if (!redirectUrl) throw new DriverError("UPSTREAM", "share link did not return a redirect URL");
      let downloadLinkPrefix;
      if (isSharepoint) {
        const page = await ctx.fetch(redirectUrl, { headers, redirect: "manual" });
        const body = await page.text();
        const m = /templateUrl":"(.*?)"/.exec(body);
        if (!m) throw new DriverError("UPSTREAM", "templateUrl not found in share page");
        let template = m[1];
        try {
          template = JSON.parse(`"${template}"`);
        } catch {
        }
        const q = template.indexOf("?id=");
        if (q < 0) throw new DriverError("UPSTREAM", "unexpected templateUrl in share page");
        template = template.slice(0, q);
        template = template.slice(0, template.lastIndexOf("/"));
        downloadLinkPrefix = template + "/download.aspx?UniqueId=";
      } else {
        downloadLinkPrefix = redirectUrl.slice(0, redirectUrl.lastIndexOf("/")) + "/download.aspx?UniqueId=";
      }
      const rootFolder = queryUnescape(new URLSearchParams(redirectUrl.slice(redirectUrl.indexOf("?") + 1)).get("id") ?? "");
      await ctx.state.set("dlPrefix", downloadLinkPrefix);
      return { redirectUrl, downloadLinkPrefix, rootFolder };
    }
    async function getFiles(path, retried = false) {
      const headers = retried ? await refreshHeaders() : await validHeaders();
      try {
        return await getFilesWith(headers, path);
      } catch (e) {
        if (retried || e instanceof DriverError && e.code !== "UNAUTHORIZED" && e.code !== "FORBIDDEN" && e.code !== "UPSTREAM") throw e;
        return getFiles(path, true);
      }
    }
    async function getFilesWith(headers, path) {
      const { redirectUrl, rootFolder: root } = await resolveShare(headers);
      const relativePath = root.split("Documents")[0] + "Documents";
      const relativeUrl = spEscape(relativePath);
      const rootFolder = path !== "/" ? root + path : root;
      const rootFolderUrl = spEscape(rootFolder);
      const apiBase = redirectUrl.split("/").slice(0, -3).join("/");
      const postHeaders = { ...headers, "content-type": "application/json;odata=verbose" };
      const body = JSON.stringify({
        query: GRAPHQL_QUERY,
        variables: {
          listServerRelativeUrl: relativePath,
          renderListDataAsStreamParameters: {
            renderOptions: 5707527,
            allowMultipleValueFilterForTaxonomyFields: true,
            addRequiredFields: true,
            folderServerRelativeUrl: rootFolder
          },
          renderListDataAsStreamQueryString: `@a1='${relativeUrl}'&RootFolder=${rootFolderUrl}&TryNewExperienceSingle=TRUE`
        }
      });
      const res = await ctx.fetch(apiBase + "/_api/v2.1/graphql", { method: "POST", headers: postHeaders, body });
      const text = await res.text();
      if (!res.ok) throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
      const data = JSON.parse(text);
      const stream = data.data?.legacy?.renderListDataAsStream;
      const items = [...stream?.ListData?.Row ?? []];
      let nextHref = stream?.ListData?.NextHref ?? "";
      if (nextHref) {
        const pageBody = JSON.stringify({
          parameters: {
            __metadata: { type: "SP.RenderListDataParameters" },
            RenderOptions: 1216519,
            ViewXml: stream?.ViewMetadata?.ListViewXml ?? "",
            AllowMultipleValueFilterForTaxonomyFields: true,
            AddRequiredFields: true
          }
        });
        while (nextHref) {
          const href = `${nextHref}&@a1=%27${relativeUrl}%27&TryNewExperienceSingle=TRUE`;
          const r = await ctx.fetch(`${apiBase}/_api/web/GetListUsingPath(DecodedUrl=@a1)/RenderListDataAsStream${href}`, {
            method: "POST",
            headers: postHeaders,
            body: pageBody
          });
          const t = await r.text();
          if (!r.ok) throw errorFromStatus(r.status, t.slice(0, 300) || r.statusText);
          const page = JSON.parse(t);
          items.push(...page.ListData?.Row ?? []);
          nextHref = page.ListData?.NextHref ?? "";
        }
      }
      return items;
    }
    async function fetchDriveCtx() {
      const headers = await validHeaders();
      const res = await ctx.fetch(c.url, { headers, redirect: "manual" });
      await res.body?.cancel();
      const redirectUrl = res.headers.get("location");
      if (!redirectUrl) throw new DriverError("UPSTREAM", "share link did not return redirect URL");
      const page = await ctx.fetch(redirectUrl, { headers });
      const body = await page.text();
      if (!page.ok) throw errorFromStatus(page.status, "onedrive page request failed");
      const m = /var _spPageContextInfo=(\{[\s\S]*?\});_spPageContextInfo/.exec(body);
      if (!m) throw new DriverError("UPSTREAM", "failed to find _spPageContextInfo");
      const info = JSON.parse(m[1]);
      const driveUrl = info.driveInfo?.[".driveUrl"];
      const token = info.driveInfo?.[".driveAccessToken"];
      if (!driveUrl) throw new DriverError("UPSTREAM", "failed to get drive URL from page context");
      if (!token) throw new DriverError("FORBIDDEN", "failed to get drive access token from page context");
      const d = { driveUrl, token, rootPath: driveRootPath(redirectUrl, info.listUrl ?? "") };
      await ctx.state.set("drive", { v: d, at: Date.now() }, 2 * 3600);
      return d;
    }
    let driveInflight = null;
    async function driveCtx(force = false) {
      const cached = await ctx.state.get("drive");
      if (!force && cached && Date.now() - cached.at < DRIVE_TOKEN_TTL) return cached.v;
      try {
        return await (driveInflight ??= fetchDriveCtx().finally(() => driveInflight = null));
      } catch (e) {
        if (cached && !force) return cached.v;
        throw e;
      }
    }
    const drivePathUrl = (d, path) => {
      const p = normalizePath(d.rootPath + "/" + fullPath(path));
      return p === "/" ? `${d.driveUrl}/root` : `${d.driveUrl}/root:${encodePath(p)}:`;
    };
    const withToken = (raw, token) => {
      const u = new URL(raw);
      u.searchParams.set("access_token", token.replace(/^access_token=/, ""));
      return u.toString();
    };
    async function driveJson(method, build, body) {
      for (let attempt = 0; ; attempt++) {
        const d = await driveCtx(attempt > 0);
        const headers = { accept: "application/json;odata.metadata=minimal" };
        if (body !== void 0) headers["content-type"] = "application/json";
        const res = await ctx.fetch(withToken(build(d), d.token), {
          method,
          headers,
          body: body === void 0 ? void 0 : JSON.stringify(body)
        });
        const text = await res.text();
        if (res.ok) return text ? JSON.parse(text) : void 0;
        if (attempt === 0 && res.status === 401) continue;
        throw errorFromStatus(res.status, text.slice(0, 300) || res.statusText);
      }
    }
    async function folderSizes(path) {
      const sizes = /* @__PURE__ */ new Map();
      const d = await driveCtx();
      let next = drivePathUrl(d, path) + "/children?$select=name,size,folder";
      while (next) {
        const url = next;
        const r = await driveJson("GET", () => url);
        for (const i of r.value) if (i.folder != null) sizes.set(i.name, i.size ?? 0);
        next = r["@odata.nextLink"] ?? "";
      }
      return sizes;
    }
    async function createSession(path) {
      const r = await driveJson("POST", (d) => drivePathUrl(d, path) + "/createUploadSession", {
        item: { "@microsoft.graph.conflictBehavior": "rename" }
      });
      if (!r?.uploadUrl) throw new DriverError("UPSTREAM", "failed to get upload URL from response");
      return r.uploadUrl;
    }
    async function putFragment(uploadUrl, body, start, size, total) {
      const headers = { "content-length": String(size) };
      if (total > 0) headers["content-range"] = `bytes ${start}-${start + size - 1}/${total}`;
      const res = await ctx.fetch(uploadUrl, { method: "PUT", headers, body });
      if (res.status !== 200 && res.status !== 201 && res.status !== 202) {
        throw errorFromStatus(res.status, (await res.text()).slice(0, 300) || "upload chunk failed");
      }
      await res.body?.cancel();
    }
    async function directUrl(file, rawUrl, headers) {
      const spItemUrl = file.extra?.spItemUrl;
      if (spItemUrl) {
        const res2 = await ctx.fetch(spItemUrl, { headers: { ...headers, accept: "application/json;odata.metadata=minimal" }, redirect: "manual" });
        if (res2.ok) {
          const data = await res2.json().catch(() => ({}));
          if (data["@content.downloadUrl"]) return data["@content.downloadUrl"];
        } else await res2.body?.cancel();
      }
      const contentUrl = file.extra?.contentDownloadUrl;
      if (contentUrl) return contentUrl;
      const res = await ctx.fetch(rawUrl, { headers, redirect: "manual" });
      await res.body?.cancel();
      const location = res.headers.get("location");
      return location ? new URL(location, rawUrl).toString() : null;
    }
    const driver = {
      async init() {
        await refreshHeaders();
      },
      async list(dir) {
        const path = fullPath(dir.path ?? "/");
        const items = await getFiles(path);
        let sizes = /* @__PURE__ */ new Map();
        try {
          sizes = await folderSizes(dir.path ?? "/");
        } catch {
        }
        return items.map((i) => {
          const name = i.FileLeafRef ?? "";
          const isDir = Number(i.FSObjType) === 1;
          return {
            id: i.UniqueId,
            name,
            size: (isDir ? sizes.get(name) : void 0) ?? (parseInt(i.File_x0020_Size ?? "", 10) || 0),
            isDir,
            modified: i["Modified."] ? Date.parse(i["Modified."]) || void 0 : void 0,
            extra: { spItemUrl: i[".spItemUrl"], contentDownloadUrl: i["@content.downloadUrl"] }
          };
        });
      },
      async link(file) {
        const id = file.id ?? "";
        if (id.length < 2) throw new DriverError("NOT_FOUND", "file id missing");
        const headers = await validHeaders();
        const prefix = await ctx.state.get("dlPrefix") ?? (await resolveShare(headers)).downloadLinkPrefix;
        const url = prefix + id.slice(1, -1);
        const direct = await directUrl(file, url, headers).catch(() => null);
        if (direct) return { url: direct, expiresAt: Date.now() + DIRECT_LINK_TTL };
        return { url, headers };
      },
      async mkdir(parent, name) {
        await driveJson("POST", (d) => drivePathUrl(d, parent.path ?? "/") + "/children", {
          name,
          folder: {},
          "@microsoft.graph.conflictBehavior": "fail"
        });
      },
      async put(dir, file) {
        const path = (dir.path ?? "/") + "/" + file.name;
        const { body, size } = await fileBody(file);
        if (size <= SIMPLE_UPLOAD_LIMIT) {
          const d = await driveCtx();
          const res = await ctx.fetch(withToken(drivePathUrl(d, path) + "/content", d.token), {
            method: "PUT",
            headers: { "content-length": String(size) },
            body
          });
          if (res.status !== 200 && res.status !== 201) throw errorFromStatus(res.status, (await res.text()).slice(0, 300) || "failed to upload content");
          await res.body?.cancel();
          return;
        }
        const uploadUrl = await createSession(path);
        const stream = body instanceof ReadableStream ? body : new Response(body).body;
        let offset = 0;
        for await (const chunk of chunkStream(stream, UPLOAD_CHUNK)) {
          await putFragment(uploadUrl, chunk, offset, chunk.byteLength, size);
          offset += chunk.byteLength;
        }
      },
      // Sequential upload session; uploadId = "<size>|<uploadUrl>".
      multipart: {
        async init(dir, name, size) {
          const url = await createSession((dir.path ?? "/") + "/" + name);
          return { uploadId: `${size}|${url}`, partSize: UPLOAD_CHUNK };
        },
        async part(_dir, _name, uploadId, partNumber, body, size) {
          const i = uploadId.indexOf("|");
          const total = Number(uploadId.slice(0, i));
          await putFragment(uploadId.slice(i + 1), (await sizedBody(body, size)).body, (partNumber - 1) * UPLOAD_CHUNK, size, total);
          return { etag: String(partNumber) };
        },
        async complete() {
        },
        async abort(_dir, _name, uploadId) {
          await ctx.fetch(uploadId.slice(uploadId.indexOf("|") + 1), { method: "DELETE" }).catch(() => {
          });
        }
      }
    };
    return driver;
  }
});
function driveRootPath(redirectUrl, listUrl) {
  let id;
  try {
    id = new URL(redirectUrl).searchParams.get("id");
  } catch {
    return "/";
  }
  if (!id || !listUrl || id === listUrl) return "/";
  const base = listUrl.replace(/\/+$/, "");
  return id.startsWith(base + "/") ? normalizePath(id.slice(base.length)) : "/";
}

// entry.js
src_default.manifest.texts = { "zh": { "OneDrive Sharelink": "OneDrive 分享链接", "Mount a OneDrive for Business / SharePoint folder share link (optionally password protected).": "挂载 OneDrive 商业版 / SharePoint 的文件夹分享链接（支持密码保护）。", "Share link URL": "分享链接", "A OneDrive for Business / SharePoint folder share link (`https://xxx-my.sharepoint.com/:f:/g/personal/…`).": "OneDrive 商业版 / SharePoint 的文件夹分享链接（`https://xxx-my.sharepoint.com/:f:/g/personal/…`）。", "Share link password": "分享链接密码", "Root folder path": "根文件夹路径" }, "en": {} };
var entry_default = src_default;
export {
  entry_default as default
};
