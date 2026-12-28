import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const out = resolve(root, "www");

if (existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = [
  "index.html",
  "manifest.json",
  "sw.js",
  "privacy.html",
  "terms.html",
  "icon-192.png",
  "icon-512.png"
];

for (const f of files) {
  const src = resolve(root, f);
  if (existsSync(src)) cpSync(src, resolve(out, f));
}

if (existsSync(resolve(root, "backend"))) {
  cpSync(resolve(root, "backend"), resolve(out, "backend"), { recursive: true });
}

console.log("Prepared www/ web bundle for Capacitor iOS/Android sync.");
