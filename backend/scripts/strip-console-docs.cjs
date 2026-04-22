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
const consoleStart =
  /^\s*console\.(log|warn|info|error|debug|groupCollapsed|groupEnd)\(/;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  const t = line.trim();

  if (/\s*if \(window\.DEBUG_(LIST_SAVE|PROPOSAL_PAYLOAD) === true\) \{/.test(line)) {
    let depth = 0;
    let j = i;
    for (; j < lines.length; j++) {
      const L = lines[j];
      const open = (L.match(/\{/g) || []).length;
      const close = (L.match(/\}/g) || []).length;
      depth += open - close;
      if (depth <= 0 && j > i) break;
    }
    i = j;
    continue;
  }

  if (consoleStart.test(line)) {
    if (t.includes("[ListaVersão] Envio da versão")) {
      out.push(line);
      continue;
    }
    if (/\);/.test(line)) {
      continue;
    }
    i++;
    while (i < lines.length && !/\);/.test(lines[i])) {
      i++;
    }
    continue;
  }

  if (t === "if (DEBUG) console.log(...args);") {
    out.push(line);
    continue;
  }

  out.push(line);
}

s = out.join("\n");
fs.writeFileSync(p, s);
const left = s.split("\n").filter((l) => /console\./.test(l));
process.stderr.write("Remaining console lines: " + left.length + "\n");
left.forEach((l) => process.stderr.write(l.trim().slice(0, 120) + "\n"));
