/**
 * 練習頁工具列上的浮動計算機（Allen 選的 A 款）。
 *
 * Two parts:
 *   CalcEngine  the arithmetic, with no page in it, so verify/calculator/test.js can check it.
 *               What is typed is a list of small tokens ("2", ".", "E", "log(", ...) that is
 *               read by a small parser below. Nothing typed is ever run as code (no eval).
 *   Calculator  the window: open, close, drag, keys. It sits inside #viewWorkspace, above the
 *               question card, so a tap or a drag on it never reaches the ink or the zoom code,
 *               and the card keeps its size and place. Mock exams do not have it.
 *
 * What is shown is what is calculated: a × left out before a bracket is written in, and a number
 * in ×10ⁿ form gets brackets when it is raised to a power.
 *
 * Before "=" the running result is shown in a lighter colour (see running() below).
 */
(function (root) {
  const BIN = ["+", "-", "*", "/", "^"];
  const FUNCS = { "log(": "log", "ln(": "ln", "sqrt(": "√" };
  const MAX_TOKENS = 120;
  const isDigit = (t) => t !== undefined && t.length === 1 && t >= "0" && t <= "9";
  const isOpen = (t) => t === "(" || t in FUNCS;
  const endsValue = (t) => isDigit(t) || t === "." || t === ")" || t === "Ans";

  class CalcError extends Error {}
  const fail = (msg) => { throw new CalcError(msg); };
  const UNFINISHED = "算式還沒寫完";

  // A number starts at i: digits, one ".", then maybe E, a minus and digits. Returns where it ends.
  function literalEnd(t, i) {
    while (isDigit(t[i]) || t[i] === ".") i += 1;
    if (t[i] === "E") {
      i += 1;
      if (t[i] === "neg") i += 1;
      while (isDigit(t[i])) i += 1;
    }
    return i;
  }
  // Where the number being typed right now starts (tokens.length when none is).
  function literalStart(t) {
    let i = t.length;
    while (i > 0 && (isDigit(t[i - 1]) || t[i - 1] === "." || t[i - 1] === "E" || (t[i - 1] === "neg" && t[i - 2] === "E"))) i -= 1;
    return i;
  }

  // ------------------------------------------------------------------
  // Evaluate
  // ------------------------------------------------------------------
  // 0.1 + 0.2 − 0.3 is 0 on a calculator, not 5.55e-17: a sum that all but cancels is 0.
  function add(a, b) {
    const r = a + b;
    return Math.abs(r) < 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : r;
  }
  function power(a, b) {
    const n = Math.round(b);
    if (Math.abs(b - n) < 1e-12) b = n;
    if (a === 0 && b === 0) fail("0 的 0 次方沒有定義");
    if (a === 0 && b < 0) fail("不能除以 0");
    if (a < 0 && b !== n) fail("負數不能算小數次方");
    return Math.pow(a, b);
  }
  function applyFunc(name, v) {
    if (name === "sqrt(") { if (v < 0) fail("根號裡不能是負數"); return Math.sqrt(v); }
    if (v <= 0) fail(`${FUNCS[name]} 裡面要大於 0`);
    return name === "log(" ? Math.log10(v) : Math.log(v);
  }
  function evaluate(t, ans) {
    let i = 0;
    const check = (v) => { if (!Number.isFinite(v)) fail("數字太大，算不出來"); return v; };
    function sum() {
      let v = product();
      while (t[i] === "+" || t[i] === "-") { const op = t[i++]; const r = product(); v = check(add(v, op === "+" ? r : -r)); }
      return v;
    }
    function product() {
      let v = signed();
      while (t[i] === "*" || t[i] === "/") {
        const op = t[i++];
        const r = signed();
        if (op === "/" && r === 0) fail("不能除以 0");
        v = check(op === "*" ? v * r : v / r);
      }
      return v;
    }
    // −2² is −(2²); 2^3^2 is 2^(3²), the way it is drawn
    function signed() {
      if (t[i] === "neg") { i += 1; return -signed(); }
      const base = atom();
      if (t[i] !== "^") return base;
      i += 1;
      return check(power(base, signed()));
    }
    function atom() {
      const k = t[i];
      if (isOpen(k || "")) {
        i += 1;
        const v = sum();
        if (t[i] !== ")") fail(UNFINISHED);
        i += 1;
        return k === "(" ? v : check(applyFunc(k, v));
      }
      if (k === "Ans") { i += 1; return ans || 0; }
      if (isDigit(k)) {
        const end = literalEnd(t, i);
        const s = t.slice(i, end).join("").replace("E", "e").replace("neg", "-");
        i = end;
        if (!/^\d+\.?\d*(e-?\d+)?$/.test(s)) fail(UNFINISHED);
        return check(Number(s));
      }
      return fail(UNFINISHED);
    }
    const v = sum();
    if (i < t.length) fail(UNFINISHED);
    return v === 0 ? 0 : v;
  }

  // ------------------------------------------------------------------
  // Keys: (state, key) -> new state
  // ------------------------------------------------------------------
  const start = () => ({ tokens: [], ans: null, done: false, value: null, error: "" });

  function press(s, key) {
    const next = { ...s, error: "" };
    if (key === "AC") return { ...next, tokens: [], done: false, value: null };
    if (key === "=") return equals(next);
    const wasDone = s.done;
    // After "=", an operator goes on from the answer, ⌫ goes back to the expression, anything else starts afresh
    const before = wasDone ? (BIN.includes(key) || key === "EXP" ? ["Ans"] : key === "DEL" ? s.tokens : []) : s.tokens;
    const tokens = key === "DEL" ? before.slice(0, -1) : typed(before.slice(), key, s.ans);
    if (tokens.length > MAX_TOKENS) return { ...next, error: "算式太長了" };
    if (wasDone && key === ")") return s;
    return { ...next, tokens, done: false, value: null };
  }

  // The brackets still open are closed at the end
  function closed(t) {
    let open = 0;
    t.forEach((k) => { if (isOpen(k)) open += 1; else if (k === ")") open -= 1; });
    return t.concat(Array(open).fill(")"));
  }

  // The result so far, before "=" is pressed; null when there is none to show.
  // What is not finished at the end (an operator, an open bracket, a ×10ⁿ with no n yet) is left out:
  // 5 + 3 × gives 8. A number on its own is not a calculation, so it is not repeated. Something that
  // can't be calculated (÷ 0 on the way to ÷ 0.5) gives nothing: only "=" says what is wrong.
  function running(s) {
    if (s.done || s.error) return null;
    let n = s.tokens.length;
    while (n && !endsValue(s.tokens[n - 1])) n -= 1;
    const t = s.tokens.slice(0, n);
    if (!t.some((k) => BIN.includes(k) || k in FUNCS || k === "Ans")) return null;
    try { return evaluate(closed(t), s.ans); } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      return null;
    }
  }

  function equals(s) {
    if (s.done || !s.tokens.length) return s;
    const tokens = endsValue(s.tokens[s.tokens.length - 1]) ? closed(s.tokens) : s.tokens;
    try {
      const value = evaluate(tokens, s.ans);
      return { ...s, tokens, value, ans: value, done: true };
    } catch (e) {
      if (!(e instanceof CalcError)) throw e;
      return { ...s, error: e.message };
    }
  }

  function typed(t, key, ans) {
    const last = t[t.length - 1];
    const at = literalStart(t);
    const lit = t.slice(at);
    const hasE = lit.includes("E");
    const times = () => { if (endsValue(last)) t.push("*"); };

    if (isDigit(key)) {
      if (last === ")" || last === "Ans") t.push("*");
      const part = hasE ? lit.slice(lit.indexOf("E") + 1) : lit;
      const digits = part.filter(isDigit);
      if (digits.length === 1 && digits[0] === "0" && last === "0") t.pop(); // 05 → 5
      else if (digits.length >= (hasE ? 3 : 15)) return t;
      t.push(key);
      return t;
    }
    if (key === ".") {
      if (hasE || lit.includes(".")) return t;
      if (!lit.length) { times(); t.push("0"); }
      t.push(".");
      return t;
    }
    if (key === "EXP") {
      if (hasE) return t;
      if (lit.length) t.push("E");
      else if (endsValue(last)) t.push("*", "1", "0", "^");
      else t.push("1", "E");
      return t;
    }
    if (last === "E" || (last === "neg" && t[t.length - 2] === "E")) {
      // only the exponent's own digits or its minus can follow
      if (key === "-" && last === "E") t.push("neg");
      if (key === "+" && last === "neg") t.pop();
      return t;
    }
    if (key === "Ans") { times(); t.push("Ans"); return t; }
    if (isOpen(key)) { times(); t.push(key); return t; }
    if (key === ")") {
      const open = t.filter(isOpen).length - t.filter((k) => k === ")").length;
      if (open > 0 && endsValue(last)) t.push(")");
      return t;
    }
    if (!BIN.includes(key)) return t;

    // + − × ÷ ^
    if (last === "neg") {
      if (key === "-") return t;
      t.pop();
      if (BIN.includes(t[t.length - 1])) t[t.length - 1] = key; // 5 × − then + → 5 +
      return t;
    }
    if (last === undefined || isOpen(last)) {
      if (key === "-") t.push("neg");
      else if (last === undefined && ans !== null) t.push("Ans", key);
      return t;
    }
    if (BIN.includes(last)) {
      if (key === "-" && ["*", "/", "^"].includes(last)) t.push("neg");
      else t[t.length - 1] = key;
      return t;
    }
    if (key === "^" && hasE) { t.splice(at, 0, "("); t.push(")"); }
    t.push(key);
    return t;
  }

  // ------------------------------------------------------------------
  // Drawing the expression and the answer (HTML made only of the fixed pieces below)
  // ------------------------------------------------------------------
  const SIGN = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  const SLOT = '<sup class="calc-slot">□</sup>';

  // The part after ^ that is written small: signs, then one number / Ans / bracket, then its own ^
  function exponentEnd(t, i) {
    while (t[i] === "neg") i += 1;
    if (isOpen(t[i] || "")) {
      let depth = 0;
      for (; i < t.length; i += 1) {
        if (isOpen(t[i])) depth += 1;
        else if (t[i] === ")") { depth -= 1; if (!depth) { i += 1; break; } }
      }
    } else if (t[i] === "Ans") i += 1;
    else i = literalEnd(t, i);
    return t[i] === "^" ? exponentEnd(t, i + 1) : i;
  }

  function toHtml(t) {
    let out = "";
    for (let i = 0; i < t.length;) {
      const k = t[i];
      if (isDigit(k)) {
        const end = literalEnd(t, i);
        const lit = t.slice(i, end);
        const e = lit.indexOf("E");
        if (e < 0) out += `<span class="calc-num">${lit.join("")}</span>`;
        else {
          const exp = lit.slice(e + 1).join("").replace("neg", "−");
          out += `<span class="calc-num">${lit.slice(0, e).join("")}<small>×</small>10${/\d/.test(exp) ? `<sup>${exp}</sup>` : exp ? `<sup>${exp}□</sup>` : SLOT}</span>`;
        }
        i = end;
      } else if (k === "^") {
        const end = exponentEnd(t, i + 1);
        out += end === i + 1 ? SLOT : `<sup>${toHtml(t.slice(i + 1, end))}</sup>`;
        i = end;
      } else {
        if (SIGN[k]) out += ` <span class="calc-op">${SIGN[k]}</span> `;
        else if (k === "neg") out += "−";
        else if (k in FUNCS) out += `${FUNCS[k]}(`;
        else out += k; // ( ) Ans
        i += 1;
      }
    }
    return out;
  }

  // 10 significant digits; ×10ⁿ from 10¹⁰ up and below 0.0001. { m: mantissa, e: exponent or null }
  function round(v) {
    const r = Number(v.toPrecision(10));
    const abs = Math.abs(r);
    if (r === 0) return { m: "0", e: null };
    if (abs < 1e10 && abs >= 1e-4) return { m: String(r), e: null };
    const [m, e] = r.toExponential(9).split("e");
    return { m: String(Number(m)), e: Number(e) };
  }
  const minus = (s) => String(s).replace("-", "−");
  function valueText(v) { const r = round(v); return r.e === null ? minus(r.m) : `${minus(r.m)}×10^${minus(r.e)}`; }
  function valueHtml(v) { const r = round(v); return r.e === null ? minus(r.m) : `${minus(r.m)}×10<sup>${minus(r.e)}</sup>`; }

  const CalcEngine = { start, press, running, evaluate, toHtml, valueText, valueHtml };
  root.CalcEngine = CalcEngine;
  if (typeof module !== "undefined" && module.exports) module.exports = CalcEngine;
  if (typeof document === "undefined") return;

  // ==================================================================
  // The window
  // ==================================================================
  const POS_KEY = "quiz_calc_pos_v1"; // where it was left on this device, as shares of the free space
  const GAP = 8;
  let win = null, btn = null, exprEl = null, resEl = null;
  let calc = start();
  let pos = null; // { x: 0..1, y: 0..1 }

  const isOpenNow = () => Boolean(win) && !win.classList.contains("hidden");

  function paint() {
    exprEl.innerHTML = toHtml(calc.tokens);
    exprEl.classList.remove("small");
    if (exprEl.scrollHeight > exprEl.clientHeight + 1) exprEl.classList.add("small");
    exprEl.scrollTop = exprEl.scrollHeight; // a very long one shows its end
    const soFar = running(calc);
    resEl.classList.toggle("error", Boolean(calc.error));
    resEl.classList.toggle("running", soFar !== null);
    resEl.setAttribute("aria-live", soFar === null ? "polite" : "off"); // VoiceOver reads the answer, not every step
    resEl.innerHTML = calc.error ? calc.error : calc.done ? valueHtml(calc.value) : soFar === null ? "" : valueHtml(soFar);
  }

  // Free space for the window: below the status bar and clear of the pen toolbar when there is room.
  function bounds() {
    const w = win.offsetWidth, h = win.offsetHeight;
    // the safe areas of this device, read back from css (.calc-window scroll-margin)
    const cs = getComputedStyle(win);
    let top = parseFloat(cs.scrollMarginTop) || 14;
    let bottom = window.innerHeight - (parseFloat(cs.scrollMarginBottom) || GAP);
    const bar = document.getElementById("pencilBarWrap")?.getBoundingClientRect();
    if (bar && bar.height) {
      if (bar.top > window.innerHeight / 2) { if (bar.top - GAP - top >= h) bottom = Math.min(bottom, bar.top - GAP); }
      else if (bottom - bar.bottom - GAP >= h) top = Math.max(top, bar.bottom + GAP);
    }
    return { left: GAP, top, w: Math.max(0, window.innerWidth - 2 * GAP - w), h: Math.max(0, bottom - top - h) };
  }
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

  function place() {
    if (!isOpenNow()) return;
    const b = bounds();
    // First time: the lower corner on the side of the writing hand
    const p = pos || { x: document.body.classList.contains("hand-left") ? 0 : 1, y: 1 };
    win.style.left = `${Math.round(b.left + p.x * b.w)}px`;
    win.style.top = `${Math.round(b.top + p.y * b.h)}px`;
  }

  function open() {
    win.classList.remove("hidden");
    btn.classList.add("is-on");
    btn.setAttribute("aria-pressed", "true");
    paint();
    place();
  }
  function close() {
    if (!win) return;
    win.classList.add("hidden");
    btn.classList.remove("is-on");
    btn.setAttribute("aria-pressed", "false");
  }

  // The hand resting on the screen while the Pencil writes must not type.
  const isRestingHand = (e) => e.pointerType === "touch" && Boolean(root.QuestionInkController?.penBusy?.());

  function flash(el) {
    el.classList.add("is-pressed");
    clearTimeout(el._calcT);
    el._calcT = setTimeout(() => el.classList.remove("is-pressed"), 110);
  }

  function act(el) {
    flash(el);
    if (el.dataset.calcClose) { close(); return; }
    calc = press(calc, el.dataset.k);
    paint();
  }

  function bindKeys() {
    // Every key acts the moment it is touched, with a finger, the Pencil or a mouse. The click
    // that follows is skipped; a click with no press before it comes from a keyboard or VoiceOver.
    let pressed = false;
    win.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      if (isRestingHand(e)) return;
      const el = e.target.closest("button");
      if (el) { pressed = true; act(el); }
      else if (e.target.closest("[data-calc-drag]")) startDrag(e);
    });
    const release = () => setTimeout(() => { pressed = false; }, 60);
    win.addEventListener("pointerup", release);
    win.addEventListener("pointercancel", release);
    win.addEventListener("click", (e) => {
      const el = e.target.closest("button");
      if (el && !pressed) act(el);
    });
    // No scrolling, zooming, text selection or Scribble from a touch that starts on it
    win.addEventListener("touchstart", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    win.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  let drag = null;
  function startDrag(e) {
    if (drag) return;
    const r = win.getBoundingClientRect();
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, b: bounds() };
    try { win.setPointerCapture(e.pointerId); } catch (_) {}
    win.classList.add("dragging");
  }
  function bindDrag() {
    win.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const b = drag.b;
      pos = {
        x: b.w ? clamp01((e.clientX - drag.dx - b.left) / b.w) : 0,
        y: b.h ? clamp01((e.clientY - drag.dy - b.top) / b.h) : 0
      };
      win.style.left = `${Math.round(b.left + pos.x * b.w)}px`;
      win.style.top = `${Math.round(b.top + pos.y * b.h)}px`;
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      win.classList.remove("dragging");
      try { if (pos) localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch (_) {}
    };
    win.addEventListener("pointerup", end);
    win.addEventListener("pointercancel", end);
    win.addEventListener("lostpointercapture", end);
  }

  function init() {
    win = document.getElementById("calcWindow");
    btn = document.getElementById("dockCalc");
    if (!win || !btn) { win = null; return; }
    exprEl = win.querySelector(".calc-expr");
    resEl = win.querySelector(".calc-result");
    try {
      const p = JSON.parse(localStorage.getItem(POS_KEY) || "null");
      if (p && typeof p === "object") pos = { x: clamp01(p.x), y: clamp01(p.y) };
    } catch (_) {}

    // Toolbar button: same rule as the other toolbar buttons (the Pencil acts on touch, a finger on lift)
    const toggle = () => (isOpenNow() ? close() : open());
    let lastPenAt = 0;
    btn.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "pen" || e.button !== 0) return;
      e.preventDefault();
      lastPenAt = performance.now();
      flash(btn);
      toggle();
    });
    btn.addEventListener("click", (e) => {
      if (lastPenAt && performance.now() - lastPenAt < 450) { e.preventDefault(); return; }
      toggle();
    });

    bindKeys();
    bindDrag();
    window.addEventListener("resize", place);
  }

  root.Calculator = { open, close, isOpen: isOpenNow };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
