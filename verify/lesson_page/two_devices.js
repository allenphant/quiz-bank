// 教學區筆跡在兩台裝置之間會不會蓋掉：node verify/lesson_page/two_devices.js（約 3 秒，不用裝套件）
// 同一個帳號、兩台假裝置、一個假雲端（../stale_device/world.js），跑的是真正的 js/lesson_sync.js。
const path = require("path");
const { Cloud, Device, sleep, clone } = require("../stale_device/world.js");
const root = path.resolve(__dirname, "../..");
const L = "L1";
const stroke = (name) => ({ tool: "pen", color: name, width: 2, pts: [{ y: 10.5, nx: 0.1, p: 0.5 }, { nx: 0.2, y: 20, p: 0.25 }] });

// What the page does: shows an ink, changes it, saves it, and takes over a newer one when told.
class Page {
  constructor(d) { this.d = d; }
  async start() {
    await this.d.start();
    this.l = this.d.sync.lessons;
    this.l.onInkReplaced = (id) => { this.ink = clone(this.l.adopt(id) || this.ink); };
    return this;
  }
  async open() { const got = await this.l.openInk(L); this.failed = Boolean(got.failed); this.ink = clone(got.ink) || { areas: {} }; this.ink.areas ||= {}; return this; }
  part(p) { return (this.ink.areas[p] ||= { strokes: [] }); }
  draw(p, ...names) { this.part(p).strokes.push(...names.map(stroke)); this.save(); }
  erase(p, name) { this.part(p).strokes = this.part(p).strokes.filter((s) => s.color !== name); this.save(); }
  pad(p, h) { this.part(p).pad_height = h; this.save(); }
  save() { this.l.saveInk(L, this.ink); }
  async settle() { await sleep(120); await this.d.syncNow(); }
}
async function pair() {
  const cloud = new Cloud();
  const a = await new Page(new Device(cloud, "iPad", root)).start(), b = await new Page(new Device(cloud, "phone", root)).start();
  const row = () => cloud.tables.lesson_ink?.[0];
  const ink = (p) => (row()?.ink.areas[p]?.strokes || []).map((s) => s.color).sort().join("");
  return { cloud, a, b, row, ink };
}
const shows = (page, p) => (page.ink.areas[p]?.strokes || []).map((s) => s.color).sort().join("");

const cases = {
  "兩台都開著，各寫一塊": async () => {
    const { a, b, ink } = await pair(); await a.open(); await b.open();
    a.draw("x", "a"); await a.settle(); b.draw("y", "b"); await b.settle(); await a.l.check(L); await sleep(40);
    return [ink("x") === "a" && ink("y") === "b" && shows(b, "x") === "a" && shows(a, "y") === "b", [ink("x"), ink("y"), shows(a, "y"), shows(b, "x")]];
  },
  "同一塊同時寫": async () => {
    const { a, b, ink } = await pair(); await a.open(); await b.open();
    a.draw("x", "a"); b.draw("x", "b"); await Promise.all([a.settle(), b.settle()]);
    return [ink("x") === "ab", ink("x")];
  },
  "一台離線寫完再連線": async () => {
    const { a, b, ink } = await pair(); await a.open(); a.draw("x", "a", "c"); await a.settle(); await b.open();
    b.d.setOnline(false); b.draw("x", "b"); await sleep(60);
    const waiting = b.d.sync.pendingCount;
    a.erase("x", "c"); await a.settle(); b.d.setOnline(true); await b.settle();
    return [waiting === 1 && ink("x") === "ab" && shows(b, "x") === "ab" && b.d.sync.pendingCount === 0, [waiting, ink("x"), shows(b, "x")]];
  },
  "一台擦掉、另一台加字：擦掉的不會跑回來": async () => {
    const { a, b, ink } = await pair(); await a.open(); a.draw("x", "a", "b"); await a.settle(); await b.open();
    a.erase("x", "a"); await a.settle(); b.draw("x", "c"); await b.settle();
    return [ink("x") === "bc", ink("x")];
  },
  "全部清除後另一台加字": async () => {
    const { a, b, ink } = await pair(); await a.open(); a.draw("x", "a", "b"); await a.settle(); await b.open();
    a.erase("x", "a"); a.erase("x", "b"); await a.settle(); b.draw("x", "c"); await b.settle();
    return [ink("x") === "c", ink("x")];
  },
  "寫進去了但回應遺失，之後擦掉": async () => {
    const { a, ink } = await pair(); await a.open(); a.d.net.loseNextAnswer = true;
    a.draw("x", "a", "b"); await sleep(100); a.erase("x", "a"); await a.settle();
    return [ink("x") === "b" && shows(a, "x") === "b", ink("x")];
  },
  "離線關掉 App，重開才上傳": async () => {
    const { a, b, ink } = await pair(); await a.open(); a.draw("x", "a"); await a.settle();
    a.d.setOnline(false); a.draw("x", "b"); await sleep(60); a.d.kill();
    await b.open(); b.draw("x", "c"); await b.settle();
    a.d.net.online = true; await a.start(); await a.settle(); await a.open();
    return [ink("x") === "abc" && shows(a, "x") === "abc", [ink("x"), shows(a, "x")]];
  },
  "第一次打開就離線：鎖住，不當成空白": async () => {
    const { a, b } = await pair(); await a.open(); a.draw("x", "a"); await a.settle();
    b.d.setOnline(false); await b.open();
    return [b.failed === true, b.failed];
  },
  "空白高度：只有一台改過就用那台的": async () => {
    const { a, b, row } = await pair(); await a.open(); a.draw("x", "a"); a.pad("x", 500); await a.settle(); await b.open();
    a.pad("x", 300); await a.settle(); b.draw("x", "b"); await b.settle();
    return [row().ink.areas.x.pad_height === 300, row().ink.areas.x.pad_height];
  },
  "打開看看不寫：雲端不會多一列": async () => {
    const { a, row, cloud } = await pair(); await a.open(); await a.settle();
    return [!row() && !cloud.log.some((l) => l.table === "lesson_ink"), cloud.log];
  },
  "刪除未上傳暫存": async () => {
    const { a, ink } = await pair(); await a.open(); a.draw("x", "a"); await a.settle();
    a.d.setOnline(false); a.draw("x", "b"); await sleep(60);
    await a.d.sync.clearAllPendingQueue(); a.d.setOnline(true); await a.settle(); await a.open();
    return [ink("x") === "a" && shows(a, "x") === "a", [ink("x"), shows(a, "x")]];
  },
  "換帳號：看不到上一個人的筆跡": async () => {
    const { a, cloud } = await pair(); await a.open(); a.draw("x", "a"); await a.settle();
    a.d.sync.user = { id: "u2", email: "x" }; await a.open(); a.draw("y", "z"); await a.settle();
    const rows = cloud.tables.lesson_ink;
    return [rows.length === 2 && !rows.find((r) => r.user_id === "u2").ink.areas.x && !rows.find((r) => r.user_id === "u1").ink.areas.y, rows.length];
  }
};
(async () => {
  const res = await Promise.all(Object.entries(cases).map(async ([name, fn]) => { try { return [name, ...(await fn())]; } catch (e) { return [name, false, e.stack]; } }));
  res.forEach(([name, v, got]) => console.log(`${v ? "ok  " : "FAIL"} ${name}${v ? "" : `  ${JSON.stringify(got)}`}`));
  const bad = res.filter((r) => !r[1]).length;
  console.log(bad ? `${bad} 項不對` : `${res.length} 項全部 ok`);
  process.exit(bad ? 1 : 0);
})();
