// 學生測試找到的問題，修好以後不要再壞回來：node verify/student_fixes/run.js [App 資料夾，預設是這個 repo]
// 個人資料的答對率、選擇題核對後的代幣存檔、沒有題目的章節、工具列和登入頁的文字。每一行都要是 OK。
const fs = require("fs"), path = require("path"), vm = require("vm");
const { Cloud, Device, UID } = require("../stale_device/world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
let bad = 0;
const line = (name, ok, info = "") => { if (!ok) bad += 1; console.log(`${ok ? "OK " : "BAD"} ${name}${info ? `  ${info}` : ""}`); };

// ---- 答對率
function stats({ attempts = {}, sessions = [], events = null }) {
  const win = { ChemFormat: { escapeHtml: String } };
  vm.runInNewContext(read("js/profile.js"), { window: win, document: { getElementById: () => null }, console, Intl, Date, Map, Set });
  const qs = new Map("abcdef".split("").map((id) => [id, { id, chapter_id: id < "d" ? "c1" : "c2" }]));
  const p = Object.create(win.ProfilePage.prototype);
  p.sync = { catalog: { byQuestionId: qs, byChapterId: new Map() } };
  p.d = { isAttemptDone: (a) => typeof a.is_correct === "boolean" || a.review_status === "mastered", tokenBalance: () => 0 };
  p.data = { attempts, sessions, tokens: null, activity: events && { events } };
  const s = p.stats(), chart = p.chapterChartHtml();
  return { s: `${s.correctCount}/${s.judgedCount} 寫過 ${s.doneCount}`, chart: [...chart.matchAll(/<span>(\d+\/\d+) 題/g)].map((m) => m[1]).join(" ") };
}
const T = (n) => `2026-12-24T0${n}:00:00Z`;
const att = (id, ok, at, more = {}) => ({ [id]: { question_id: id, is_correct: ok, updated_at: at, ...more } });
const paper = (at, r) => ({ submitted_at: at, item_results: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, { is_correct: v }])) });
const ev = (id, at, source = "practice") => ({ question_id: id, answered_at: at, source });
const want = (name, input, s, chart) => { const r = stats(input); line(name, r.s === s && (chart === undefined || r.chart === chart), `${r.s} | ${r.chart}`); };
want("模擬考答對的也算", { attempts: att("b", false, T(1)), sessions: [paper(T(1), { a: true, b: false, c: true })], events: [ev("b", T(1))] }, "2/3 寫過 3", "2/3");
want("練習和模擬考合在一起，各章分開", { attempts: { ...att("d", true, T(1)), ...att("e", false, T(1)) }, sessions: [paper(T(2), { a: true, b: false })], events: [ev("d", T(1)), ev("e", T(1))] }, "2/4 寫過 4", "1/2 1/2");
want("考錯，後來重練答對：算對", { attempts: att("a", true, T(5)), sessions: [paper(T(1), { a: false })], events: [ev("a", T(1)), ev("a", T(5))] }, "1/1 寫過 1", "1/1");
want("第二次考對，之後只是打開錯題：還是算對", { attempts: att("a", false, T(6)), sessions: [paper(T(1), { a: false }), paper(T(4), { a: true })], events: [ev("a", T(1))] }, "1/1 寫過 1", "1/1");
want("第二次考錯：算錯", { attempts: att("a", false, T(4)), sessions: [paper(T(1), { a: true }), paper(T(4), { a: false })], events: [ev("a", T(4))] }, "0/1 寫過 1", "0/1");
want("手寫題還沒自評：不算", { sessions: [paper(T(1), { a: true, b: null })], events: [] }, "1/1 寫過 1", "1/1");
want("離線時照紀錄的時間", { attempts: att("a", false, T(1)), sessions: [paper(T(4), { a: true })] }, "1/1 寫過 1", "1/1");
want("已掌握但沒有對錯：算寫過，不算答對率", { attempts: att("a", null, T(1), { review_status: "mastered" }), events: [] }, "0/0 寫過 1", "");
want("學生看不到的題目不算", { sessions: [paper(T(1), { zz: true })], events: [] }, "0/0 寫過 0", "");

// ---- 核對後的存檔要拿得到時間，硬幣才會飛（js/app.js 的 celebrateAnswerToken 等這個）
(async () => {
  const app = read("js/app.js");
  const from = app.indexOf("if (!att.is_revealed && !forceHide) {");
  const body = app.slice(from, app.indexOf("celebrateAnswerToken(", from));
  const seconds = body.indexOf('timeTracker.setPhase("review")'), mark = body.indexOf("att.is_revealed = true"), save = body.indexOf("scheduleSaveAttempt");
  line("核對時先記秒數，再記對錯，最後存檔", seconds >= 0 && seconds < mark && mark < save);

  const Q = { id: "q1", subject_id: "s", chapter_id: "c" };
  const cloud = new Cloud(), d = new Device(cloud, "iPad", root);
  await d.start(); await d.open(Q); d.pick(Q, ["B"]); await d.syncNow();
  const a = d.att(Q);
  // 照 App 的順序做一次：秒數那次存檔先排進去，對錯那次馬上存
  const steps = {
    seconds: () => { a.solve_seconds = (a.solve_seconds || 0) + 9; d.sync.scheduleSaveAttempt(Q, a); },
    mark: () => { a.is_revealed = true; a.is_correct = true; }
  };
  (seconds < mark ? ["seconds", "mark"] : ["mark", "seconds"]).forEach((k) => steps[k]());
  const savedAt = await d.sync.scheduleSaveAttempt(Q, a, { immediate: true });
  const row = cloud.attempt(UID, Q.id);
  line("核對的存檔有回傳時間，對錯和秒數一起到雲端", Boolean(savedAt) && row.is_revealed && row.is_correct === true && row.solve_seconds >= 9, `savedAt=${savedAt} solve=${row.solve_seconds}`);

  // ---- 沒有題目的章節
  const fn = (name) => { const i = app.indexOf(`function ${name}(`); return i < 0 ? "" : app.slice(i, app.indexOf("\n  }\n", i) + 4); };
  const ctx = { state: { attempts: {} }, isAttemptDone: (x) => Boolean(x) };
  vm.runInNewContext(`${fn("chapterHasQuestions")}\n${fn("getChapterResumePoint")}\nthis.has = typeof chapterHasQuestions === "function" ? chapterHasQuestions : (c) => c.rows.length > 0; this.resume = getChapterResumePoint;`, ctx);
  const ch = (...n) => ({ rows: n.map((k, i) => ({ questions: Array.from({ length: k }, (_, j) => ({ id: `${i}-${j}` })) })) });
  line("4 組都沒有題目：不能進去", ctx.has(ch(0, 0, 0, 0)) === false);
  line("有一組有題目：可以進去", ctx.has(ch(0, 2)) === true);
  line("第一組沒有題目：從有題目的那組開始", ctx.resume(ch(0, 2)).rowIdx === 1);
  line("一般的章節：從第一組開始", ctx.resume(ch(3, 2)).rowIdx === 0 && ctx.resume(ch(3, 2)).variantIdx === 0);

  // ---- 錯題本按鈕和詳解
  const m = { isInMistakeBook: (x) => Boolean(x.bookmarked) };
  vm.runInNewContext(`${fn("hasAttemptWork")}\n${fn("canMarkMastered")}\nthis.can = canMarkMastered;`, m);
  line("空白的題目不能標記已攻克", m.can({ bookmarked: true }) === false);
  line("寫過、在錯題本裡：可以標記", m.can({ bookmarked: true, has_strokes: true }) === true && m.can({ has_strokes: true }) === false);
  line("按星號、標記已攻克不會整組重畫", !/(toggleQuestionBookmark|markQuestionMastered)\(q, \(\) => renderWorkspace\(\)\)/.test(app));
  line("補選答案後，確認的那句話會更新", /classList\.toggle\("selected"[^]{0,200}paintRevealConfirm\(\)/.test(app));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Taipei" });
  const count = (t) => { const c = { sync: { readLocalJson: () => t }, Date, Number }; vm.runInNewContext(`${fn("vocabCountHtml")}\nthis.h = vocabCountHtml();`, c); return c.h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); };
  line("每日單字卡片：昨天寫完不算今天", count({ day: "2020-01-01", left: 0 }) === "5 題 / 天" && count(null) === "5 題 / 天");
  line("每日單字卡片：剩幾題、寫完了", count({ day: today, left: 2 }) === "2 今天還剩" && /今天寫完了/.test(count({ day: today, left: 0 })), count({ day: today, left: 0 }));

  // ---- 文字
  const html = read("index.html"), css = read("css/style.css");
  line("離線橫幅在深色模式不透明", (css.match(/linear-gradient\(var\(--(warn|info|err)-bg\), var\(--\1-bg\)\), var\(--surface\); \/\*/g) || []).length === 3);
  line("兩個工具列的手指開關，手機上有自己的字", (html.match(/<span class="dock-phone-only">手指寫字<\/span>/g) || []).length === 2);
  line("登入頁不拿帳號當範例", /id="loginEmail"[^>]*placeholder="老師給你的代號，或完整 Email"/.test(html));
  console.log(bad ? `${bad} 個不對` : "全部 OK");
  process.exit(bad ? 1 : 0);
})();
