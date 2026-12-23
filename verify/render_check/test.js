#!/usr/bin/env node
// 公式檢查的自我測試：node verify/render_check/test.js（先 npm install）
// 每個「壞」的例子都要被抓到，「好」的例子一個都不能報。
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const katex = require("katex");

const repo = path.resolve(__dirname, "..", "..");
const win = { katex };
const ctx = { window: win, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(repo, "js", "formatter.js"), "utf8"), ctx);
const F = win.ChemFormat;

const bad = [
  ["KaTeX 語法錯", "$\\frac{1}$"],
  ["不支援的寫法", "$\\text{°C·kg/mol}$ 與 $\\foo$"],
  ["沒有 $ 的指令", "已知 \\frac{1}{2} 倍"],
  ["沒有 $ 的希臘字母", "溫差 \\Delta T 很小"],
  ["落單的 $ 開頭", "常數 $K_f 與水有關"],
  ["落單的 $ 結尾", "常數 K_f$ 與水有關"],
  ["純文字下標", "凝固點 T_f 下降"],
  ["純文字多字母下標", "外壓 P_ext = 1 atm"],
  ["純文字大括號下標", "n_{y} 莫耳"],
  ["純文字次方", "濃度 10^{-3} M"],
  ["純文字平方", "面積 x^2"],
];
const good = [
  ["正常公式", "$\\Delta T_f = K_f \\times m \\times i$"],
  ["區塊公式", "$$P_{\\text{總}} = P_A + P_B$$"],
  ["中點單位（v.117 修過）", "$1.86^\\circ\\text{C·kg/mol}$"],
  ["HTML 下標", "H<sub>2</sub>O 與 CO<sub>2</sub>"],
  ["題號、欄位名", "見 ch3_solution_q01、single_choice、v4_full"],
  ["跳脫的錢字號", "價格 \\$5 元"],
  ["網址", "參考 https://example.com/a_b/c^d"],
  ["舊式分數", "[[ 1 / 2 ]] 倍"],
  ["中文全形符號", "溶液濃度（mol/kg）＝溶質莫耳數 ÷ 溶劑公斤數"],
  ["空字串", ""],
];

let fail = 0;
for (const [name, s] of bad) {
  const r = F.findMathErrors(s);
  if (!r.length) { fail++; console.log(`✗ 沒抓到（${name}）：${s}`); }
}
for (const [name, s] of good) {
  const r = F.findMathErrors(s);
  if (r.length) { fail++; console.log(`✗ 誤報（${name}）：${s} → ${r.map((e) => e.expr).join("、")}`); }
}

// Whole-question rules: svg, "at", quality_tier and ids are skipped; answer_text is
// checked only when there is no solution.final_answer (the app shows one or the other).
const q = {
  id: "t_q01",
  stem_html: "$T_f$",
  answer_text: "u_A",
  solution: {
    final_answer: "$u_A$",
    quality_tier: "v4_full",
    figures: [{ at: "step_1", svg: "<svg><text>T_B</text></svg>", caption: "$T_B$" }],
    core_formulas: [{ latex: "\\Delta T_b = K_b m" }]
  }
};
const qErr = F.questionMathErrors(q);
if (qErr.length) { fail++; console.log(`✗ 整題誤報：${JSON.stringify(qErr)}`); }
const q2 = { ...q, solution: { ...q.solution, final_answer: "" } };
if (!F.questionMathErrors(q2).some((e) => e.field === "answer_text")) {
  fail++; console.log("✗ 沒有 final_answer 時，answer_text 的 u_A 沒被抓到");
}

const total = bad.length + good.length + 2;
console.log(fail ? `\n${fail} / ${total} 個測試失敗` : `OK：${total} 個測試全部通過`);
process.exit(fail ? 1 : 0);
