#!/usr/bin/env node
/*
 * 公式顯示檢查：把題目裡每個公式用 App 自己的 js/formatter.js 和同版本的 KaTeX 排一次，
 * 有任何一個排不出來（學生會看到紅字），或有公式寫法留在 $ 外面根本沒被排版
 * （例如 T_f、\frac{1}{2}、落單的 $、x^2），就列出來並以 exit code 1 結束。
 *
 * 寫題、改題、匯入前一定要跑：
 *   cd verify/render_check && npm install   # 第一次
 *   node verify/render_check/check.js 題目.json 匯入.sql ...
 *
 * 讀得懂：
 *   .json  題庫 JSON（{questions:[...]}）、題目陣列、或任何含題目物件的 JSON
 *   .sql   匯入 / 修改用的 SQL：檢查每個 '...' 和 $tag$...$tag$ 字串（jsonb 會先解開）
 *   -      從 stdin 讀 JSON（例如 Supabase 查出來的題目列）
 * KaTeX 版本要和 index.html 載入的一樣（package.json 釘在 0.16.11）。
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const katex = require("katex");
const repo = path.resolve(__dirname, "..", "..");
const indexHtml = fs.readFileSync(path.join(repo, "index.html"), "utf8");
const pinned = (indexHtml.match(/katex@([\d.]+)\/dist\/katex\.min\.js/) || [])[1];
if (pinned && pinned !== katex.version) {
  console.error(`KaTeX 版本不同：App 用 ${pinned}，這裡裝的是 ${katex.version}。請改 package.json 後重新 npm install。`);
  process.exit(2);
}

const win = { katex };
const ctx = { window: win, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(repo, "js", "formatter.js"), "utf8"), ctx, { filename: "formatter.js" });
const F = win.ChemFormat;

const QUESTION_KEYS = ["stem_html", "given_text", "options", "answer_text", "solution"];
const isQuestion = (o) => o && typeof o === "object" && !Array.isArray(o) && QUESTION_KEYS.some((k) => k in o);

function checkJson(value, where, out) {
  if (isQuestion(value)) {
    const id = value.id || value.question_id || where;
    for (const e of F.questionMathErrors(value)) out.push({ where: String(id), ...e });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => checkJson(v, `${where}[${i}]`, out));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // ids, svg and the like are not text the app shows
      if (/^(id|svg|svg_markup|at|quality_tier|url|href|src)$|_id$/.test(k)) continue;
      checkJson(v, where ? `${where}.${k}` : k, out);
    }
  } else if (typeof value === "string") {
    for (const e of F.findMathErrors(value)) out.push({ where, field: "", ...e });
  }
}

// String literals of a SQL file: '...' (with '' escapes) and $tag$...$tag$.
function sqlLiterals(sql) {
  const lits = [];
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") { i = sql.indexOf("\n", i); if (i < 0) break; continue; }
    if (c === "'") {
      let j = i + 1, buf = "";
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") { buf += "'"; j += 2; continue; }
        if (sql[j] === "'") break;
        buf += sql[j++];
      }
      lits.push({ text: buf, line: sql.slice(0, i).split("\n").length });
      i = j + 1;
      continue;
    }
    if (c === "$") {
      const m = sql.slice(i).match(/^\$([A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        if (end > 0) {
          const body = sql.slice(i + tag.length, end);
          // a dollar-quoted function or DO body is SQL code, not question text
          const isCode = /;/.test(body) && /\b(begin|declare|return|returns|select|insert|update|perform)\b/i.test(body);
          if (!isCode) lits.push({ text: body, line: sql.slice(0, i).split("\n").length });
          i = end + tag.length;
          continue;
        }
      }
    }
    i++;
  }
  return lits;
}

function checkSql(sql, file, out) {
  for (const { text, line } of sqlLiterals(sql)) {
    const where = `${file}:${line}`;
    const t = text.trim();
    // SVG markup (svg_markup column) is a picture, not text with formulas
    if (/^(<\?xml|<svg\b)/i.test(t)) continue;
    if ((t.startsWith("{") || t.startsWith("[")) && t.length > 1) {
      try {
        const parsed = JSON.parse(t);
        // A jsonb literal is one column (options or solution): check all its texts.
        if (isQuestion(parsed) || Array.isArray(parsed) && parsed.some(isQuestion)) checkJson(parsed, where, out);
        else for (const e of F.questionMathErrors({ solution: parsed })) out.push({ where, ...e, field: e.field.replace(/^solution/, "jsonb") });
        continue;
      } catch (_) { /* not JSON: plain text */ }
    }
    for (const e of F.findMathErrors(text)) out.push({ where, field: "", ...e });
  }
}

const args = process.argv.slice(2);
if (!args.length) {
  console.error("用法：node verify/render_check/check.js <檔案.json|檔案.sql|-> ...");
  process.exit(2);
}
const problems = [];
for (const a of args) {
  const text = a === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(a, "utf8");
  const name = a === "-" ? "stdin" : a;
  if (/\.sql$/i.test(a)) checkSql(text, name, problems);
  else checkJson(JSON.parse(text), a === "-" ? "" : "", problems);
}
if (!problems.length) {
  console.log(`OK：${args.join(", ")} 的公式都排得出來，也沒有漏寫 $ 的公式（KaTeX ${katex.version}）`);
  process.exit(0);
}
for (const p of problems) {
  console.log(`✗ ${p.where}${p.field ? ` ${p.field}` : ""}：${p.message}\n    ${p.expr}`);
}
console.log(`\n共 ${problems.length} 個公式問題，修好再匯入。`);
process.exit(1);
