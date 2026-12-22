// Makes a test page per edit in studio/test/edits: node pages.mjs <out folder> <fonts address>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
const [, , out, fonts] = process.argv;
mkdirSync(out, { recursive: true });
const engine = readFileSync(new URL("../../public/studio/engine.js", import.meta.url), "utf8").replace(/<\/script/g, "<\\/script");
const dir = new URL("./edits/", import.meta.url);
for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
  const edit = readFileSync(new URL(f, dir), "utf8");
  const ms = JSON.parse(edit).testMs ?? 8000;
  writeFileSync(`${out}/${f.replace(".json", ".html")}`, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}#root{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head><body data-test-ms="${ms}"><div id="root"></div><script>window.__STUDIO_FONTS=${JSON.stringify(fonts)};window.__EDIT=${edit.replace(/</g, "\\u003c")}</script><script>${engine}</script></body></html>`);
}
