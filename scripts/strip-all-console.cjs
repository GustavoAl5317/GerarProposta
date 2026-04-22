/**
 * Remove console.log/warn/error/info/debug calls from js/*.js
 * Keeps only: console.log("[ListaVersão] Envio da versão:", ...) in docs.js
 */
const fs = require("fs");
const path = require("path");

const jsDir = path.join(__dirname, "..", "js");

function findCallEnd(s, openParenIdx) {
  let i = openParenIdx + 1;
  let depth = 1;
  while (i < s.length && depth > 0) {
    const c = s[i];
    if (c === "/" && s[i + 1] === "/") {
      i += 2;
      while (i < s.length && s[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && s[i + 1] === "*") {
      i += 2;
      while (i < s.length - 1 && !(s[i] === "*" && s[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = c;
      i++;
      while (i < s.length) {
        if (s[i] === "\\") {
          i += 2;
          continue;
        }
        if (s[i] === q) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === "`") {
      i++;
      while (i < s.length) {
        if (s[i] === "\\") {
          i += 2;
          continue;
        }
        if (s[i] === "`") {
          i++;
          break;
        }
        if (s[i] === "$" && s[i + 1] === "{") {
          i += 2;
          let b = 1;
          while (i < s.length && b > 0) {
            if (s[i] === "{") b++;
            else if (s[i] === "}") b--;
            i++;
          }
          continue;
        }
        i++;
      }
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")") depth--;
    i++;
  }
  return i;
}

function stripConsoles(content, basename) {
  const re =
    /\bconsole\.(log|warn|error|info|debug|group|groupCollapsed|groupEnd|table)\s*\(/g;
  let out = "";
  let last = 0;
  let m;
  while ((m = re.exec(content)) !== null) {
    const absStart = m.index;
    if (absStart < last) break;
    out += content.slice(last, absStart);
    const openParen = absStart + m[0].length - 1;
    const afterParen = findCallEnd(content, openParen);
    const callText = content.slice(absStart, afterParen);
    const keep =
      basename === "docs.js" && callText.indexOf("[ListaVersão] Envio da versão") !== -1;
    if (keep) {
      let end = afterParen;
      while (end < content.length && /\s/.test(content[end])) end++;
      if (content[end] === ";") end++;
      out += content.slice(absStart, end);
      last = end;
    } else {
      last = afterParen;
      while (last < content.length && /\s/.test(content[last])) last++;
      if (content[last] === ";") last++;
    }
  }
  out += content.slice(last);
  return out;
}

const files = fs.readdirSync(jsDir).filter((f) => f.endsWith(".js"));
for (const f of files) {
  const p = path.join(jsDir, f);
  const before = fs.readFileSync(p, "utf8");
  const after = stripConsoles(before, f);
  if (after !== before) {
    fs.writeFileSync(p, after);
    process.stderr.write("stripped: " + f + "\n");
  }
}
