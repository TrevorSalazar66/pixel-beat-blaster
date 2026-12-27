import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const serverEntry = resolve(process.cwd(), ".output/server/index.mjs");
const outHtml = resolve(process.cwd(), ".output/public/index.html");

const mod = await import(serverEntry);
const handler = mod.default?.fetch ?? mod.fetch;
if (typeof handler !== "function") {
  throw new Error("Could not locate fetch handler in .output/server/index.mjs");
}

const res = await handler(
  new Request("http://localhost/"),
  {},
  { waitUntil() {}, passThroughOnException() {} },
);

if (!res.ok) {
  throw new Error(`Prerender failed with HTTP ${res.status}`);
}

const html = await res.text();
writeFileSync(outHtml, html, "utf-8");
console.log(`Prerendered ${outHtml} (${html.length} bytes)`);
