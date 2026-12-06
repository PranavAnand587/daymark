import { readdir, writeFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const staticPath = fileURLToPath(new URL("../.next/static/", import.meta.url));
const publicPath = fileURLToPath(new URL("../public/", import.meta.url));

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  }));
  return files.flat();
}

const assets = (await walk(staticPath)).map((path) => `/_next/static/${relative(staticPath, path).split(sep).join("/")}`);
await writeFile(join(publicPath, "precache-assets.json"), JSON.stringify(assets));
