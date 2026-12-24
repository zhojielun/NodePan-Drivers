/**
 * Regenerates the "Native drivers" table in DRIVERS.md from the driver manifests.
 * Usage: pnpm run docs
 */
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = join(import.meta.dirname, "..");
const docPath = join(root, "DRIVERS.md");
const rows: string[] = [];
for (const dir of readdirSync(join(root, "plugins")).sort()) {
  const entry = join(root, "plugins", dir, "src/index.ts");
  if (!existsSync(entry)) continue;
  let m: any;
  try {
    m = (await import(pathToFileURL(entry).href)).default.manifest;
  } catch {
    // Workers-only imports: read the essentials from source instead.
    const src = readFileSync(entry, "utf8");
    m = { name: dir, displayName: /displayName:\s*"([^"]+)"/.exec(src)?.[1] ?? dir, capabilities: {}, openlist: [/openlist:\s*\["([^"]+)"/.exec(src)?.[1]].filter(Boolean), defaultDownloadMode: /defaultDownloadMode:\s*"(\w+)"/.exec(src)?.[1] };
    for (const c of ["mkdir", "upload", "multipart"]) m.capabilities[c] = new RegExp(`${c}:\\s*true`).test(src);
  }
  const c = m.capabilities ?? {};
  const write = c.upload || c.mkdir || c.remove ? "✅" : "read-only";
  rows.push(
    `| \`${m.name}\` | ${m.displayName} | ${write} | ${c.multipart ? "✅" : "–"} | ${m.defaultDownloadMode ?? "proxy"} | ${(m.openlist ?? []).map((o: string) => `\`${o}\``).join(", ") || "–"} |`,
  );
}
const table = `## Native drivers

${rows.length} drivers, generated from their manifests by \`pnpm run docs\`. "Multipart" = files larger than the
Worker request limit can be uploaded in parts. Links that need custom headers are always proxied, whatever the default.

| Driver | Name | Write | Multipart | Default download | OpenList equivalent |
|---|---|---|---|---|---|
${rows.join("\n")}

`;
const doc = readFileSync(docPath, "utf8");
const start = doc.indexOf("## Native drivers");
const end = doc.indexOf("## OpenList driver matrix");
writeFileSync(docPath, doc.slice(0, start) + table + doc.slice(end));
console.log(`DRIVERS.md: ${rows.length} drivers`);
