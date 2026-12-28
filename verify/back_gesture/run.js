// 返回手勢：往回滑只退一層，不會離開 App：node verify/back_gesture/run.js（每一行都要是 OK）
// A made-up page and browser history around js/back_gesture.js. Real app: open it on a phone and swipe back.
const fs = require("fs"), path = require("path"), vm = require("vm");
let bad = 0;
const line = (name, ok, info = "") => { if (!ok) bad += 1; console.log(`${ok ? "OK " : "BAD"} ${name}${info ? `  ${info}` : ""}`); };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const SPEED = 20;

function world() {
  const on = {}, observers = [], el = {};
  const w = { view: "subjects", left: false, pressed: [] };
  const list = [{ state: null }]; let i = 0;
  const pop = () => (on.popstate || []).forEach((f) => f({}));
  const history = {
    get state() { return list[i].state; }, scrollRestoration: "auto",
    pushState(s) { list.splice(i + 1); list.push({ state: s }); i += 1; }, replaceState(s) { list[i].state = s; },
    go(n) { setTimeout(() => { if (list[i + n]) { i += n; pop(); } }, 2); }
  };
  const make = (id) => {
    const cls = new Set();
    return (el[id] = el[id] || { id, classList: { contains: (c) => cls.has(c), add: (c) => { cls.add(c); changed(); }, remove: (c) => { cls.delete(c); changed(); } }, click() { w.pressed.push(id); w.onPress?.(id); }, addEventListener() {}, querySelectorAll: () => [] });
  };
  const changed = () => observers.forEach((f) => f([]));
  ["syncStatusPopover", "avatarMenu", "examPauseOverlay"].forEach((id) => make(id).classList.add("hidden"));
  const document = {
    body: {}, getElementById: (id) => el[id] || null, querySelector: () => null, querySelectorAll: () => [],
    addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); }, dispatchEvent() {}
  };
  const window = { addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); }, UI: { confirm: async () => true } };
  const ctx = { window, document, history, performance: { now: () => performance.now() * SPEED }, KeyboardEvent: class {}, MutationObserver: class { constructor(f) { this.f = f; } observe() { observers.push(this.f); } }, setTimeout: (f, ms = 0) => setTimeout(f, ms / SPEED), clearTimeout, Promise, Number, Array, Boolean, Object };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../js/back_gesture.js"), "utf8"), ctx);
  Object.assign(w, {
    make, B: window.BackGesture, at: () => i, size: () => list.length,
    async show(v) { w.view = v; changed(); await nap(15); },
    async back() { if (i === 0) { w.left = true; return; } i -= 1; pop(); await nap(110); },
    async touch(type = "touch") { (on.pointerup || []).forEach((f) => f({ pointerType: type })); await nap(15); }
  });
  window.BackGesture.start({ getView: () => w.view });
  return w;
}

(async () => {
  const w = world(); await nap(10);
  const to = { wsBackBtn: "chapters", backToSubjectsBtn: "subjects", examsBackBtn: "subjects" };
  ["wsBackBtn", "backToSubjectsBtn", "examPaperBackBtn", "examsBackBtn", "appDrawer", "appDrawerCloseBtn", "forceUpdateOverlay"].forEach(w.make);
  w.onPress = (id) => { if (to[id]) w.show(to[id]); if (id === "appDrawerCloseBtn") w.make("appDrawer").classList.remove("open"); };
  await w.back(); line("首頁沒有東西可以退：照手機原本的做法離開", w.left); w.left = false;
  w.make("appDrawer").classList.add("open"); await nap(15); await w.back();
  line("選單開著：只收選單", w.view === "subjects" && w.pressed.join() === "appDrawerCloseBtn" && !w.left);
  await w.touch(); await w.show("chapters"); await w.show("workspace"); line("首頁、章節、題目：兩筆紀錄", w.at() === 2, String(w.at()));
  await w.touch("pen"); await w.back(); line("筆剛離開畫面：留在題目", w.view === "workspace");
  await w.touch(); line("碰一下以後補回紀錄", w.at() === 2, String(w.at())); await nap(60);
  w.make("forceUpdateOverlay").classList.add("show"); await w.back(); line("正在更新：不動", w.view === "workspace"); w.make("forceUpdateOverlay").classList.remove("show"); await w.touch(); await nap(60);
  await w.back(); line("題目回到章節", w.view === "chapters" && w.at() === 1);
  await w.back(); line("章節回到首頁", w.view === "subjects" && w.at() === 0 && !w.left);
  await w.touch(); await w.show("workspace"); await w.show("subjects"); await nap(20); line("用畫面上的按鈕回首頁：紀錄也收掉", w.at() === 0, String(w.at()));
  await w.show("examPaper"); await w.back(); await w.back(); line("考卷還沒答應離開：一直往回也不會離開 App", w.view === "examPaper" && !w.left && w.at() > 0, `${w.at()}`);
  await w.touch(); await w.B.leave(); line("重新載入以前：回到最底", w.at() === 0, String(w.at()));
  // every page the app has is known here, with a button that exists
  const src = fs.readFileSync(path.join(__dirname, "../../js/back_gesture.js"), "utf8"), app = fs.readFileSync(path.join(__dirname, "../../js/app.js"), "utf8"), html = fs.readFileSync(path.join(__dirname, "../../index.html"), "utf8");
  const views = [...app.slice(app.indexOf("const map = {", app.indexOf("function showView"))).split("};")[0].matchAll(/(\w+): "view/g)].map((m) => m[1]).filter((v) => !["login", "subjects"].includes(v));
  const missing = views.filter((v) => { const b = new RegExp(`${v}: \\{ depth: \\d, back: "(\\w+)"`).exec(src); return !b || !html.includes(`id="${b[1]}"`); });
  line("每個畫面都有登記，返回按鈕也都在", views.length > 7 && !missing.length, missing.join() || String(views.length));
  console.log(bad ? `${bad} 項不對` : "全部 OK");
  process.exit(bad ? 1 : 0);
})();
