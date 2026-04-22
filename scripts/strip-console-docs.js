const fs = require("fs");
const path = require("path");
const p = path.join(__dirname, "..", "js", "docs.js");
let s = fs.readFileSync(p, "utf8");

const replacement =
  '      console.log("[ListaVersão] Envio da versão:", JSON.stringify({ iblockId: versionListId, elementCode: uniqueCode, fields: fieldsForApi }));';

s = s.replace(
  /console\.log\("\[ListaVersão\] PAYLOAD FINAL lists\.element\.add:",\s*JSON\.stringify\(fieldsForApi\)\);/,
  replacement
);

const lines = s.split("\n");
const out = [];
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const t = line.trim();
  if (
    t.startsWith("console.log(") ||
    t.startsWith("console.warn(") ||
    t.startsWith("console.info(") ||
    t.startsWith("console.error(") ||
    t.startsWith("console.debug(") ||
    t.startsWith("console.groupCollapsed(") ||
    t.startsWith("console.groupEnd(")
  ) {
    if (t.includes("[ListaVersão] Envio da versão")) {
      out.push(line);
    }
    continue;
  }
  if (/\sif \(window\.DEBUG_(LIST_SAVE|PROPOSAL_PAYLOAD) === true\) \{/.test(line)) {
    let depth = 0;
    let j = i;
    let block = "";
    for (; j < lines.length; j++) {
      const L = lines[j];
      block += L + "\n";
      const open = (L.match(/\{/g) || []).length;
      const close = (L.match(/\}/g) || []).length;
      depth += open - close;
      if (depth <= 0 && j > i) break;
    }
    i = j;
    continue;
  }
  out.push(line);
}

s = out.join("\n");
fs.writeFileSync(p, s);
const left = s.split("\n").filter((l) => /console\./.test(l));
console.error("Remaining console lines:", left.length);
left.slice(0, 30).forEach((l) => console.error(l.trim().slice(0, 100)));
