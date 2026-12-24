/**
 * Makes one JavaScript file per driver (drivers/<name>.js) and index.json, which NodePan's driver market reads.
 * Both are committed: NodePan downloads them straight from the repository.
 *
 * Usage: pnpm build
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { driverEn, driverZh } from "../texts.ts";

const root = join(import.meta.dirname, "..");
const out = join(root, "drivers");
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

/** The part of a dictionary that a manifest uses. */
function used(manifest: any, dictionary: Record<string, string>) {
  const texts = [manifest.displayName, manifest.description, ...manifest.config.flatMap((f: any) => [f.label, f.help, f.placeholder, ...(f.options ?? []).map((o: any) => o.label)])];
  return Object.fromEntries([...new Set(texts)].filter((s) => s && Object.hasOwn(dictionary, s)).map((s) => [s, dictionary[s]]));
}

async function bundle(name: string, texts: object) {
  const r = await build({
    stdin: {
      contents: `import driver from "./plugins/${name}/src/index.ts";\ndriver.manifest.texts = ${JSON.stringify(texts)};\nexport default driver;\n`,
      resolveDir: root,
      sourcefile: "entry.js",
    },
    write: false,
    bundle: true,
    charset: "utf8",
    platform: "node",
    format: "esm",
    target: "node22",
    logLevel: "warning",
    // CommonJS dependencies call require() for Node built-ins (tweetnacl).
    banner: { js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);' },
    plugins: [{ name: "cloudflare", setup: (b) => void b.onResolve({ filter: /^cloudflare:sockets$/ }, () => ({ path: join(root, "scripts/sockets.ts") })) }],
  });
  return r.outputFiles[0].contents;
}

async function manifestOf(name: string, code: Uint8Array) {
  const file = join(tmpdir(), `nodepan-driver-${process.pid}-${name}.mjs`);
  writeFileSync(file, code);
  try {
    return (await import(pathToFileURL(file).href)).default.manifest;
  } finally {
    rmSync(file);
  }
}

const drivers = await Promise.all(
  readdirSync(join(root, "plugins")).sort().map(async (name) => {
    const m = await manifestOf(name, await bundle(name, {}));
    if (m.name !== name) throw new Error(`plugins/${name}: the driver calls itself "${m.name}"`);
    const code = await bundle(name, { zh: used(m, driverZh), en: used(m, driverEn) });
    writeFileSync(join(out, `${name}.js`), code);
    const brief = { ...m, config: [] };
    const { displayName, version, description, openlist, tags, capabilities } = m;
    return { name, displayName, version, description, openlist, tags, capabilities, texts: { zh: used(brief, driverZh), en: used(brief, driverEn) }, file: `drivers/${name}.js`, sha256: createHash("sha256").update(code).digest("hex") };
  }),
);
const sdk = Number(/SDK_VERSION = (\d+)/.exec(readFileSync(join(root, "packages/sdk/src/types.ts"), "utf8"))![1]);
writeFileSync(join(root, "index.json"), JSON.stringify({ sdk, drivers }, null, 1) + "\n");
console.log(`index.json: ${drivers.length} drivers`);
