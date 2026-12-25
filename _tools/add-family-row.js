// Adds (or refreshes) the cross-promo "Fat City family" row inside every page footer.
// Idempotent: the row sits between <!-- fce:family --> markers.
//   node _tools/add-family-row.js            # dry run
//   node _tools/add-family-row.js --write
//   node _tools/add-family-row.js --remove --write
const fs = require("fs"), path = require("path");
const REPO = path.resolve(__dirname, "..");
const WRITE = process.argv.includes("--write"), REMOVE = process.argv.includes("--remove");
const ROW = fs.readFileSync(path.join(REPO, "_content/copy/family-row.html"), "utf8").trim();
const BLOCK = `<!-- fce:family -->\n  ${ROW}\n  <!-- /fce:family -->\n`;
const RE = /[ \t]*<!-- fce:family -->[\s\S]*?<!-- \/fce:family -->\n?/;
const SKIP = new Set(["_tools", "_content", "node_modules", ".git", ".claude"]);
let n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith(".html")) continue;
    const s = fs.readFileSync(p, "utf8");
    const i = s.indexOf("</footer>");
    if (i < 0) continue;
    let out = s.replace(RE, "");
    if (!REMOVE) { const j = out.indexOf("</footer>"); out = out.slice(0, j) + "  " + BLOCK + out.slice(j); }
    if (out !== s) { n++; console.log((WRITE ? "wrote " : "would write ") + path.relative(REPO, p)); if (WRITE) fs.writeFileSync(p, out); }
  }
})(REPO);
console.log(`${n} file(s) ${WRITE ? "changed" : "to change"}`);
