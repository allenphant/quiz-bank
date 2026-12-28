// 計算機測試：node verify/calculator/test.js（每一行都要 ok）
// Types real key presses into js/calculator.js and checks the answer and what is drawn.
const path = require("path");
const C = require(path.join(__dirname, "../../js/calculator.js"));

let failed = 0;
const ok = (name, v, got) => { if (!v) failed += 1; console.log((v ? "ok   " : "FAIL ") + name + (v ? "" : `   got: ${got}`)); };
// "2 * 3 =" : keys split by spaces; a run of digits and points is typed one by one
const NAMES = { log: "log(", ln: "ln(", sqrt: "sqrt(" };
const type = (keys, s = C.start()) => keys.split(" ").filter(Boolean).reduce((st, k) =>
  (/^[\d.]+$/.test(k) ? k.split("") : [NAMES[k] || k]).reduce(C.press, st), s);
const shown = (s) => (s.error ? `!${s.error}` : s.done ? C.valueText(s.value) : "");
const text = (s) => C.toHtml(s.tokens).replace(/<sup[^>]*>/g, "^{").replace(/<\/sup>/g, "}").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const calc = (keys, want, name) => { const got = shown(type(keys)); ok(`${name || keys} → ${want}`, got === want, got); };
const draws = (keys, want) => { const got = text(type(keys)); ok(`draws ${keys} as ${want}`, got === want, got); };

// --- order of operations, brackets
calc("2 + 3 * 4 =", "14");
calc("( 2 + 3 ) * 4 =", "20");
calc("8 / 4 / 2 =", "1");
calc("10 - 4 - 3 =", "3");
calc("8 / 4 * 2 =", "4");
calc("2 * 3 ^ 2 =", "18");
calc("2 ^ 3 ^ 2 =", "512");
calc("- 2 ^ 2 =", "−4");
calc("( - 2 ) ^ 2 =", "4");
calc("2 ^ - 3 =", "0.125");
calc("5 * - 3 =", "−15");
calc("5 - - 3 =", "2", "5 − − 3 (second − ignored)");
calc("0.307 / ( 5.12 * 0.1 ) =", "0.599609375", "the question Allen was shown");
calc("0.307 / ( 5.12 * 0.1 =", "0.599609375", "= closes an open bracket");
calc("( ( 1 + 2 ) * ( 3 + 4 =", "21");

// --- decimals
calc("0.1 + 0.2 =", "0.3");
calc("0.1 + 0.2 - 0.3 =", "0");
calc("1.1 * 1.1 =", "1.21");
calc(".5 + .5 =", "1");
calc("5. + 1 =", "6");
calc("1 / 3 =", "0.3333333333");
calc("2 / 3 =", "0.6666666667");
calc("1 - 0.9 =", "0.1");
calc("007 =", "7");

// --- very small and very large, ×10ⁿ
calc("1.8 EXP - 5 =", "1.8×10^−5");
calc("6.02 EXP 23 * 2 =", "1.204×10^24");
calc("1 / 2 EXP 3 =", "0.0005", "1 ÷ 2×10³ divides by the whole number");
calc("2 EXP 3 ^ 2 =", "4000000");
calc("1.8 EXP - 5 * 0.1 =", "1.8×10^−6");
calc("sqrt 1.8 EXP - 5 * 0.1 =", "0.001341640786");
calc("9999999999 =", "9999999999");
calc("9999999999 + 1 =", "1×10^10");
calc("0.0001 =", "0.0001");
calc("0.0001 / 2 =", "5×10^−5");
calc("EXP 3 =", "1000", "EXP alone starts with 1");
calc("9 EXP 999 =", "!數字太大，算不出來");
calc("10 ^ 400 =", "!數字太大，算不出來");
calc("1 EXP 200 * 1 EXP 200 =", "!數字太大，算不出來");
calc("3 EXP =", "!算式還沒寫完");
calc("3 EXP 05 =", "300000");

// --- functions
calc("log 1000 ) =", "3");
calc("log 1000 =", "3");
calc("- log 1.8 EXP - 5 ) =", "4.744727495");
calc("10 ^ - 7.4 =", "3.981071706×10^−8");
calc("ln 1 ) =", "0");
calc("ln 2 ) =", "0.6931471806");
calc("sqrt 2 ) ^ 2 - 2 =", "0");
calc("sqrt 9 ) * 2 =", "6");
calc("2 sqrt 9 ) =", "6", "2√9 is 2 × √9");
calc("8 ^ ( 1 / 3 ) =", "2");
calc("log 0 ) =", "!log 裡面要大於 0");
calc("log - 1 ) =", "!log 裡面要大於 0");
calc("ln 0 ) =", "!ln 裡面要大於 0");
calc("sqrt - 1 ) =", "!根號裡不能是負數");
calc("sqrt 0 ) =", "0");
calc("1 / 0 =", "!不能除以 0");
calc("1 / ( 2 - 2 ) =", "!不能除以 0");
calc("0 / 5 =", "0");
calc("0 ^ 0 =", "!0 的 0 次方沒有定義");
calc("0 ^ - 1 =", "!不能除以 0");
calc("( - 8 ) ^ ( 1 / 3 ) =", "!負數不能算小數次方");
calc("( - 1 ) ^ 3 =", "−1");

// --- unfinished or mistyped
calc("5 + =", "!算式還沒寫完");
calc("( =", "!算式還沒寫完");
calc("2 ^ =", "!算式還沒寫完");
calc("=", "");
calc("5 + * 2 =", "10", "+ then × keeps the last one");
calc("5 * - + 2 =", "7", "× − then + becomes +");
calc(") 5 ) =", "5", "a stray ) is ignored");
calc("1.2.3 =", "1.23", "a second point is ignored");
calc("( ) 5 =", "5", "empty brackets cannot be typed");
calc("* 5 =", "5", "× with nothing before it is ignored");

// --- what is drawn is what is calculated
draws("2 ( 3 )", "2 × (3)");
draws("( 2 ) 3", "(2) × 3");
draws("6 / 2 ( 1 + 2 )", "6 ÷ 2 × (1 + 2)");
calc("6 / 2 ( 1 + 2 ) =", "9");
draws("2 ^ 3 + 1", "2^{3} + 1");
draws("2 ^ ( 1 + 2 ) * 5", "2^{(1 + 2)} × 5");
draws("2 ^", "2^{□}");
draws("1.8 EXP - 5", "1.8×10^{−5}");
draws("1.8 EXP", "1.8×10^{□}");
draws("2 EXP 3 ^ 2", "(2×10^{3})^{2}");
draws("log 2 ^ 3 )", "log(2^{3})");
draws("2 ^ 3 ^ 2", "2^{3^{2}}");

// --- Ans, delete, clear
let s = type("2 * 3 =");
ok("after = an operator goes on from the answer", shown(type("+ 4 =", s)) === "10", shown(type("+ 4 =", s)));
ok("after = a digit starts afresh", shown(type("4 + 1 =", s)) === "5");
ok("after = xʸ works on the answer", shown(type("^ 2 =", s)) === "36");
ok("Ans in the middle", shown(type("10 - Ans =", s)) === "4");
ok("2 Ans is 2 × Ans", shown(type("2 Ans =", s)) === "12");
ok("× first uses the answer after AC", shown(type("AC * 2 =", s)) === "12");
ok("Ans keeps every digit", shown(type("* 3 =", type("1 / 3 ="))) === "1");
ok("a negative answer squared is positive", shown(type("^ 2 =", type("- 3 ="))) === "9");
ok("= twice changes nothing", shown(type("=", s)) === "6");
ok(") after = changes nothing", shown(type(")", s)) === "6");
ok("⌫ after = goes back to the expression", shown(type("DEL 4 =", s)) === "8");
ok("⌫ removes log( in one press", text(type("5 + log DEL")) === "5 +", text(type("5 + log DEL")));
ok("⌫ on nothing is fine", type("DEL").tokens.length === 0);
ok("AC clears the expression, keeps Ans", type("AC", s).tokens.length === 0 && type("AC", s).ans === 6);
s = type("1 / 0 =");
ok("an error keeps the expression to fix", text(s) === "1 ÷ 0" && shown(type("DEL 4 =", s)) === "0.25");
ok("an error does not change Ans", s.ans === null);
ok("a very long expression stops, no crash", type(Array(200).fill("1 +").join(" ")).tokens.length <= 120);

// --- the running result, shown before "=" is pressed ("" = nothing shown)
const live = (s) => { const v = C.running(s); return v === null ? "" : C.valueText(v); };
const runs = (keys, want, name) => { const got = live(type(keys)); ok(`running ${name || keys} → ${want || "nothing"}`, got === want, got); };
runs("5 + 3", "8");
runs("5 + 3 *", "8", "5 + 3 × (operator not used yet)");
runs("5 + 3 * 2", "11");
runs("0.307 / ( 5.12 * 0.1", "0.599609375", "0.307 ÷ (5.12 × 0.1 with the bracket open");
runs("0.307 / ( 5.12 *", "0.0599609375");
runs("0.307 / (", "");
runs("", "");
runs("5", "", "5 (a number alone)");
runs("- 5", "", "−5");
runs("( 5", "", "(5");
runs("5 +", "", "5 +");
runs("1.8 EXP - 5", "", "1.8×10⁻⁵ alone");
runs("2 * 1.8 EXP", "3.6", "2 × 1.8×10^□");
runs("2 * 1.8 EXP -", "3.6", "2 × 1.8×10^−□");
runs("2 * 1.8 EXP - 5", "3.6×10^−5");
runs("2 + 2 ^", "4", "2 + 2^□");
runs("2 + 2 ^ -", "4", "2 + 2^−□");
runs("2 + 2 ^ - 1", "2.5");
runs("sqrt 9", "3", "√(9");
runs("sqrt", "", "√(");
runs("5 + 1 + log", "6", "5 + 1 + log(");
runs("5 + log 100", "7");
runs("1 / 0", "", "1 ÷ 0 (no error before =)");
runs("1 / 0.", "", "1 ÷ 0.");
runs("1 / 0.5", "2");
runs("log 0", "", "log(0");
runs("sqrt - 1", "", "√(−1");
runs("10 ^ 400", "", "10^400 (too big)");
runs("2 * 3 =", "", "after = (the answer is there instead)");
runs("1 / 0 =", "", "after = with an error");
runs("2 * 3 = +", "6", "2 × 3 = then + (Ans stays in view)");
runs("2 * 3 = + 4", "10");
runs("2 * 3 = DEL", "", "2 × after ⌫ on the expression");
runs("4 + 5 * 3 DEL", "9", "4 + 5 × after ⌫");
runs("2 * 3 AC", "", "after AC");
{
  const a = type("2 * 3 ="), b = type("10 - 1", a);
  C.running(b);
  ok("the running result does not change Ans", b.ans === 6 && shown(type("AC Ans =", b)) === "6", b.ans);
}

// --- random expressions against JavaScript's own arithmetic
let seed = 7, bad = 0;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const num = () => `${rnd(90) + 1}${rnd(2) ? `.${rnd(9) + 1}` : ""}`;
const make = (d) => {
  if (!d || !rnd(4)) return num();
  const a = make(d - 1), b = make(d - 1), op = "+-*/"[rnd(4)];
  return rnd(2) ? `( ${a} ${op} ${b} )` : `${a} ${op} ${b}`;
};
for (let n = 0; n < 3000; n += 1) {
  const e = make(4), want = Function(`return ${e}`)(), got = type(`${e} =`);
  if (got.tokens.length > 118) continue;
  if (!Number.isFinite(want) || Math.abs(want) < 1e-9) continue;
  if (!got.done || Math.abs(got.value - want) > 1e-9 * Math.max(1, Math.abs(want))) { bad += 1; if (bad < 4) console.log("     ", e, want, shown(got)); }
}
ok("3000 random expressions match", bad === 0, bad);
// --- random key mashing never throws and never draws undefined / NaN
const KEYS = "0 1 2 9 . + - * / ^ ( ) log( ln( sqrt( EXP Ans DEL AC = =".split(" ");
let broke = "";
s = C.start();
for (let n = 0; n < 200000 && !broke; n += 1) {
  const k = KEYS[rnd(KEYS.length)];
  try {
    s = C.press(s, k);
    const run = C.running(s), was = JSON.stringify(s);
    const h = C.toHtml(s.tokens) + (s.done ? C.valueText(s.value) : "") + (run === null ? "" : C.valueHtml(run));
    // when "=" gives an answer it is the running result that was on the screen
    const eq = C.press(s, "=");
    if (run !== null && eq.done && eq.value !== run) broke = `${k}: ${run} before =, ${eq.value} after`;
    if (JSON.stringify(s) !== was) broke = `${k}: the running result changed something`;
    if (/undefined|NaN|Infinity|neg|\[object/.test(h)) broke = `${k}: ${h}`;
  } catch (e) { broke = `${k}: ${e.stack}`; }
}
ok("200000 random keys: no crash, nothing odd drawn", !broke, broke);

console.log(failed ? `\n${failed} FAILED` : "\nall ok");
process.exit(failed ? 1 : 0);
