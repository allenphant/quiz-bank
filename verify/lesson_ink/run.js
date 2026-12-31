// 教學區手寫的測試： cd verify/lesson_ink && npm install，然後 node verify/lesson_ink/run.js
// Loads the App's real js/canvas.js, js/lesson.js and js/lesson_ink.js with a made-up lesson and a simple
// made-up layout (every open part is 100 px tall, one under the other). Simulation only, not a real iPad.
const fs = require("fs");
const path = require("path");
const { JSDOM } = require(process.env.JSDOM_PATH || "jsdom");
const root = path.join(__dirname, "../..");

const lesson = {
  title: "測試單元", lead: "說明",
  sections: [
    { id: "s1", title: "第一段", blocks: [
      { id: "b1", type: "text", body: "文字" },
      { id: "b2", type: "example", question: "題目", steps: [{ title: "一", body: "算" }], answer: "1" },
      { id: "b3", type: "ask", question: "問", answer: "答" }] },
    { id: "s2", title: "第二段", blocks: [
      { id: "b1", type: "frames", title: "步驟", frames: [{ title: "甲", body: "1" }, { title: "乙", body: "2" }] },
      { id: "b2", type: "note", title: "注意", body: "字" }] }
  ],
  recap: ["重點"]
};

const PART = 100;
let room = 820;
const dom = new JSDOM("<!doctype html><html><body><div id='lesson'></div></body></html>", { runScripts: "outside-only", pretendToBeVisual: true });
const w = dom.window;
const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === "getImageData" ? () => ({ data: [255, 255, 255, 255] }) : k === "measureText" ? () => ({ width: 1 }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
w.HTMLCanvasElement.prototype.getContext = () => ctx;
w.HTMLElement.prototype.setPointerCapture = function () {};
w.HTMLElement.prototype.releasePointerCapture = function () {};
const hiddenNow = (el) => Boolean(el.closest("[hidden]")) || (el.closest(".ls-read") && el.matches(".ls-blank-stage"));
const heightOf = (el) => (hiddenNow(el) ? 0 : el.matches("[data-ls-blank]") ? parseFloat(el.firstElementChild.style.height) || 0 : PART);
const scaleNow = () => Number((w.document.querySelector(".ls-page")?.style.transform.match(/[\d.]+/) || [1])[0]);
const topOf = (el) => { let y = 0; for (const s of w.document.querySelectorAll(".ls-ink")) { if (s === el) return y; y += heightOf(s); } return y; };
Object.defineProperty(w.HTMLElement.prototype, "clientWidth", { get() { return this.id === "lesson" ? room : 0; } });
Object.defineProperty(w.HTMLElement.prototype, "offsetWidth", { get() { return this.matches(".ls-ink") && !hiddenNow(this) ? (this.closest(".ls-read") ? room : 792) : 0; } });
Object.defineProperty(w.HTMLElement.prototype, "offsetHeight", { get() { return this.matches(".ls-ink") ? heightOf(this) : this.matches(".ls-page") ? 2000 : 0; } });
w.HTMLElement.prototype.getBoundingClientRect = function () {
  const k = scaleNow(), t = topOf(this) * k, h = this.offsetHeight * k, wd = this.offsetWidth * k;
  return { left: 0, right: wd, width: wd, top: t, bottom: t + h, height: h, x: 0, y: t };
};
w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
w.ChemFormat = { escapeHtml: String, formatRichText: (s) => String(s ?? ""), sanitizeSvg: (s) => s || "" };
for (const f of ["js/option_layout.js", "js/canvas.js", "js/lesson.js", "js/lesson_ink.js"]) w.eval(fs.readFileSync(path.join(root, f), "utf8"));

const el = w.document.getElementById("lesson");
const tool = { mode: "pen", eraserMode: "stroke", laserMode: "trail", color: "#dc2626", width: 2.4, fingerDraw: false };
let ink, last = null, wantPaper = false;
const fit = () => { const l = w.LessonView.fit(el, { paper: wantPaper }); ink?.setLayout(l); return l; };
const open = (content, data) => {
  ink?.destroy(); ink = null;
  el.innerHTML = w.LessonView.html(content, w.ChemFormat);
  w.LessonView.fit(el, { paper: wantPaper });
  ink = w.LessonInk.mount(el, { key: "t", data, getToolState: () => tool, onChange: (d) => { last = JSON.parse(JSON.stringify(d)); } });
  fit();
};
w.LessonView.bind(el, { onResize: () => fit(), onMoreSpace: (id) => ink.addSpace(id) });

let pid = 10;
const fire = (target, type, x, y, kind, id) => {
  const e = new w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: kind }, width: { value: 1 }, height: { value: 1 }, pressure: { value: 0.5 }, getCoalescedEvents: { value: () => [] } });
  target.dispatchEvent(e);
  return e;
};
const part = (id) => el.querySelector(`[data-ls-ink="${id}"]`);
// a stroke from (x, y) inside a part, dy px down (y in the part's own px)
const write = (id, { kind = "pen", x = 100, y = 30, dx = 60, dy = 10, on = null } = {}) => {
  const s = part(id), r = s.getBoundingClientRect(), k = scaleNow(), n = ++pid;
  const X = (i) => r.left + (x + dx * i / 8) * k, Y = (i) => r.top + (y + dy * i / 8) * k;
  const e = fire(on || s, "pointerdown", X(0), Y(0), kind, n);
  for (let i = 1; i <= 8; i++) fire(s, "pointermove", X(i), Y(i), kind, n);
  fire(s, "pointerup", X(8), Y(8), kind, n);
  return e.defaultPrevented;
};
const count = (id) => ink.areas.get(id).strokes.length;
const total = () => [...ink.areas.values()].reduce((a, c) => a + c.strokes.length, 0);
let bad = 0, n = 0;
const ok = (name, v, got = "") => { n++; if (!v) bad++; console.log(`${v ? "ok  " : "FAIL"} ${name}${v ? "" : `  (${JSON.stringify(got)})`}`); };

open(lesson, null);
ok("every part has one ink area, ids are unique", ink.areas.size === el.querySelectorAll("[data-ls-ink]").length && ink.areas.size === 14, [...ink.areas.keys()]);
ok("wide screen: paper at full size", fit().paper && scaleNow() === 1);

ok("the Pencil writes on a paragraph and the page does not scroll", write("s1.b1") && count("s1.b1") === 1, count("s1.b1"));
ok("it is saved under that part", last.areas["s1.b1"]?.strokes.length === 1 && last.width === 792, last);
ok("the place is right", Math.abs(last.areas["s1.b1"].strokes[0].pts[0].nx - 100 / 792) < 0.002 && Math.abs(last.areas["s1.b1"].strokes[0].pts[0].y - 30) < 0.2, last.areas["s1.b1"].strokes[0].pts[0]);
ok("a finger scrolls and does not write", !write("s1.b1", { kind: "touch" }) && count("s1.b1") === 1);
tool.fingerDraw = true; ink.setFingerDraw(true);
w.QuestionInkController.penBusy = () => false; // the pen has been up for a while
ok("with 手指寫字 on, a finger writes", write("s1.b1", { kind: "touch" }) && count("s1.b1") === 2, count("s1.b1"));
tool.fingerDraw = false; ink.setFingerDraw(false);

const foldBtn = part("s1.b2").querySelector("[data-ls-fold]");
ok("the Pencil on 打開算法 presses it, it does not write", !write("s1.b2", { on: foldBtn }) && count("s1.b2") === 0);
ok("the Pencil beside the button writes", write("s1.b2", { x: 400, y: 80 }) && count("s1.b2") === 1);
ok("a closed answer has no ink area to hit", ink.areas.get("s1.b2.a").stageAcceptsPen() === false);
write("s1.b3");
const before = JSON.stringify(last.areas["s1.b3"]);
foldBtn.click();
ok("打開算法 opens it", !part("s1.b2.a").closest("[hidden]") && foldBtn.textContent === "收起算法");
write("s1.b2.a");
ok("the Pencil writes on the opened answer", count("s1.b2.a") === 1);
ok("ink below the answer is unchanged", JSON.stringify(last.areas["s1.b3"]) === before);
foldBtn.click(); foldBtn.click();
ok("closing and opening keeps the answer's ink", count("s1.b2.a") === 1 && part("s1.b2.a").querySelector("canvas").height > 0);

write("s2.b1.1");
el.querySelector('[data-ls-go="1"]').click();
ok("next picture shows", part("s2.b1.1").hidden && !part("s2.b1.2").hidden);
write("s2.b1.2"); write("s2.b1.2", { y: 60 });
el.querySelector('[data-ls-go="-1"]').click();
ok("each picture keeps its own ink", count("s2.b1.1") === 1 && count("s2.b1.2") === 2 && !part("s2.b1.1").hidden);

const c0 = total();
write("s1.b1", { y: 80, dy: 60 });
ok("a stroke across two parts is kept in both", total() === c0 + 2, total() - c0);
ink.undo();
ok("one 復原 takes all of it back", total() === c0, total() - c0);
ink.redo();
ok("one 重做 brings it back", total() === c0 + 2);

const more = el.querySelector('[data-ls-more="s1.blank"]');
more.click();
ok("加一塊空白 gives 160 px", part("s1.blank").offsetHeight === 160, part("s1.blank").offsetHeight);
write("s1.blank", { y: 120 });
ok("the Pencil writes there, height is saved", last.areas["s1.blank"].strokes.length === 1 && last.areas["s1.blank"].pad_height === 160, last.areas["s1.blank"]);

tool.mode = "eraser";
write("s1.b3", { y: 30 });
ok("the eraser removes a stroke", count("s1.b3") === 0, count("s1.b3"));
tool.mode = "pen";
ink.undo();
ok("復原 brings it back", count("s1.b3") === 1);

const saved = JSON.parse(JSON.stringify(ink.collect()));
const all = total();
open(lesson, saved);
ok("leaving and coming back shows the same ink", JSON.stringify(ink.collect()) === JSON.stringify(saved) && total() === all, [total(), all]);
ok("the blank space comes back too", part("s1.blank").offsetHeight === 160);

ink.clear();
ok("清除 empties the unit", total() === 0 && !ink.hasInk() && last.areas["s1.b1"] === undefined, total());
ink.undo();
ok("one 復原 brings the whole unit back", total() === all, [total(), all]);

const longer = JSON.parse(JSON.stringify(lesson));
longer.sections[0].blocks.unshift({ id: "b9", type: "text", body: "新加的" });
longer.sections[1].blocks.pop();
write("s2.b2");
const keep = JSON.parse(JSON.stringify(ink.collect()));
open(longer, keep);
ok("content added above: ink stays with its own part", count("s1.b9") === 0 && count("s1.b1") === keep.areas["s1.b1"].strokes.length);
ok("a part taken out: its ink stays in the saved data", JSON.stringify(ink.collect().areas["s2.b2"]) === JSON.stringify(keep.areas["s2.b2"]) && Boolean(keep.areas["s2.b2"]));

open(lesson, null);
room = 744;
ok("iPad mini: the paper shrinks to fit", fit().paper && scaleNow() < 0.93 && scaleNow() > 0.9, scaleNow());
write("s1.b1");
ok("ink lands where the Pencil is, on the shrunk page too", Math.abs(last.areas["s1.b1"].strokes[0].pts[0].nx - 100 / 792) < 0.002 && Math.abs(last.areas["s1.b1"].strokes[0].pts[0].y - 30) < 0.2, last.areas["s1.b1"].strokes[0].pts[0]);

room = 390;
ok("phone: reflows for reading", !fit().paper && el.querySelector(".ls-page").classList.contains("ls-read") && scaleNow() === 1);
ok("phone, reading: nothing writes, the ink is kept", !write("s1.b1") && count("s1.b1") === 1);
wantPaper = true;
ok("phone, 手寫版面: the paper at phone width", fit().paper && scaleNow() < 0.5 && !el.querySelector(".ls-page").classList.contains("ls-read"), scaleNow());
ok("and it writes", write("s1.b1") && count("s1.b1") === 2);

console.log(bad ? `\n${bad} of ${n} FAILED` : `\nall ${n} ok`);
process.exit(bad ? 1 : 0);
