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
  // 2026-12-28：打成一般文字的數學（Allen「還有些題目的Katex 還有錯」）
  ["純文字乘除算式", "（已知：246×760 / 88.0 ≒ 2124）"],
  ["斜線分數", "密度約為 N₂ 的 11/7 倍"],
  ["純文字根號", "再除以 √N"],
  ["純文字約等於", "X = 1/11，ΔP ≈ 2.27"],
  ["文字下標字元", "v₀ 是初速"],
  ["HTML 下標", "H<sub>2</sub>O 與 CO<sub>2</sub>"],
  ["HTML 上標", "濃度 1.0×10<sup>−3</sup>"],
  ["純文字希臘字母", "α 粒子穿過金箔"],
  ["帶下標的變數", "ΔTb = Kb·m·i"],
  ["物理的摩擦係數", "μs = 0.30、μk = 0.20"],
  ["化學：化學式", "NaCl 與 HCl 都是", "chem"],
  ["化學：數字加氣壓單位", "總壓為 88.0 mmHg", "chem"],
  ["化學：溫度", "在 27℃ 時", "chem"],
  ["化學：數字加單位", "取 0.95 g 溶於 100 mL 水", "chem"],
  ["化學：分壓變數", "PA = 160、PB = 60", "chem"],
  ["化學：等式", "原子量 O = 16", "chem"],
  ["生物：化學式", "放出 CO₂ 與 H₂O", "sci"],
];
const good = [
  ["正常公式", "$\\Delta T_f = K_f \\times m \\times i$"],
  ["區塊公式", "$$P_{\\text{總}} = P_A + P_B$$"],
  ["中點單位（v.117 修過）", "$1.86^\\circ\\text{C·kg/mol}$"],
  ["題號、欄位名", "見 ch3_solution_q01、single_choice、v4_full"],
  ["跳脫的錢字號", "價格 \\$5 元"],
  ["網址", "參考 https://example.com/a_b/c^d"],
  ["舊式分數", "[[ 1 / 2 ]] 倍"],
  ["中文全形符號", "溶液濃度（mol/kg）＝溶質莫耳數 ÷ 溶劑公斤數"],
  ["空字串", ""],
  // 2026-12-28：這些不是錯
  ["化學：鍵結", "C=C 雙鍵與 C–H 單鍵", "chem"],
  ["化學：pH", "pH = 7 的溶液", "chem"],
  ["化學：沒有數字的單位", "R 的單位（atm·L/(mol·K)）與比熱（J/(g·°C)）", "chem"],
  ["化學：每秒", "也就是 1/s", "chem"],
  ["化學：單位的次方", "密度（g/cm³）與 cm<sup>2</sup>", "chem"],
  ["化學：選項代號", "(A)(B)(C) 都對", "chem"],
  ["化學：一般縮寫", "Step 1｜看 DNA、ATP 與 CFC", "chem"],
  ["化學：已排版", "$\\text{CO}_2$ 在 $27^\\circ\\text{C}$ 是 $88.0\\ \\text{mmHg}$", "chem"],
  ["物理：數字加單位", "a = 3.0 m/s²、長 5 cm、kg·m/s"],
  ["物理：化學式不算", "NaCl 溶液的電阻"],
  ["日期", "2026/12/28 公布"],
  ["比例", "比為 1 : 3"],
];

let fail = 0;
for (const [name, s, subject] of bad) {
  const r = F.findMathErrors(s, subject);
  if (!r.length) { fail++; console.log(`✗ 沒抓到（${name}）：${s}`); }
}
for (const [name, s, subject] of good) {
  const r = F.findMathErrors(s, subject);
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

// Chemistry rules follow the question's subject (subject_id, else id).
if (!F.questionMathErrors({ id: "ch3_solution_q999", stem_html: "在 27℃ 時" }).length) {
  fail++; console.log("✗ 化學題的 27℃ 沒被抓到");
}
if (F.questionMathErrors({ id: "ph4_newton_q999", subject_id: "physics_1", stem_html: "在 27℃ 時" }).length) {
  fail++; console.log("✗ 物理題的 27℃ 被誤報");
}

const total = bad.length + good.length + 4;
console.log(fail ? `\n${fail} / ${total} 個測試失敗` : `OK：${total} 個測試全部通過`);
process.exit(fail ? 1 : 0);
