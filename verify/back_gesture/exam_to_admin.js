#!/usr/bin/env node
/*
 * 管理員看完學員的模擬考卷，要回得到管理後台：真正的 App 在 jsdom 裡跑，假的學員和考卷，不登入、不連雲端。
 *   cd verify/new_student && npm install   # 第一次（共用那裡的 jsdom）
 *   node verify/back_gesture/exam_to_admin.js [App 資料夾，預設是這個 repo]
 * 考卷上的兩個按鈕、模擬考列表的按鈕、往回滑，四條路都走一次。每一行都要是 ok（約 10 秒）。
 * 往回滑用 history.back() 代替：手機邊緣的手勢本身要在真的裝置上試。
 */
const fs = require("fs");
const net = require("net");
const path = require("path");
const { JSDOM, VirtualConsole } = require(require.resolve("jsdom", { paths: [path.join(__dirname, "../new_student")] }));
const { newStudentMock } = require("../new_student/mock.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));

let failed = 0;
const ok = (name, cond, more = "") => { if (!cond) failed += 1; console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : `  ${more}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Nothing may leave this computer: any connection is stopped and counted.
const outside = [];
net.Socket.prototype.connect = function (...args) { outside.push(JSON.stringify(args[0])); throw new Error("測試不連網路"); };
// An error inside a button's async handler ends up here, not in the page.
let errors = [];
process.on("unhandledRejection", (e) => errors.push(`${e?.name}: ${e?.message}`));

function examMock() {
  const m = window.__QUIZ_MOCK__;
  m.bundle.mock_exams = [{ id: "e1", subject_id: "s1", title: "測試考卷", subtitle: "", time_limit_minutes: 10, total_points: 100, sort_order: 1, is_active: true, sections: [{ title: "測試大題", items: [{ question_id: "t1", points: 100 }] }] }];
  m.examSessions = [{ id: 1, client_session_id: "exam_e1_test", user_id: "x1", exam_id: "e1", attempt_no: 1, status: "submitted", started_at: "2026-12-01T01:00:00Z", submitted_at: "2026-12-01T01:05:00Z", updated_at: "2026-12-01T01:05:00Z", duration_seconds: 300, overtime_seconds: 0, objective_score: 0, subjective_score: 50, total_score: 50, max_score: 100, item_results: {}, strokes_by_question: {} }];
}

async function start() {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => { if (!/Not implemented/.test(e.message)) errors.push(e.detail?.message || e.message); });
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/<link[^>]+rel="stylesheet"[^>]*>/g, "").replace(/\?v=[\d.]+/g, "");
  const dom = new JSDOM(html, {
    url: "file://" + root + "/index.html", runScripts: "dangerously", resources: "usable", pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} });
      w.scrollTo = () => {};
      w.Element.prototype.scrollIntoView = () => {};
      const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (() => ({ width: 10, addColorStop() {} }))), set: (t, k, v) => { t[k] = v; return true; } });
      w.HTMLCanvasElement.prototype.getContext = () => g;
      class Obs { observe() {} unobserve() {} disconnect() {} }
      w.ResizeObserver = Obs;
      w.IntersectionObserver = Obs;
      Object.defineProperty(w, "crypto", { value: require("crypto").webcrypto });
      w.eval(`(${newStudentMock})("teacher"); (${examMock})()`);
    }
  });
  const w = dom.window, d = w.document;
  const until = async (fn, ms = 5000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(20); }
    return null;
  };
  const need = async (fn, what) => { const v = await until(fn, 10000); if (!v) throw new Error(`沒等到 ${what}；${errors.join(" | ")}`); return v; };
  await need(() => d.querySelector(".enter-sub-btn"), "首頁");
  return { w, d, until, need };
}

(async () => {
  const active = (d) => d.querySelector(".view-screen.active")?.id;
  const ways = [
    ["考卷上的「返回管理儀表板」", ({ d }) => d.getElementById("examReturnAdminBtn").click()],
    ["考卷左上角的「返回」", ({ d }) => d.getElementById("examPaperBackBtn").click()],
    ["模擬考列表的「返回管理儀表板」", async ({ w, d, need }) => {
      await w.__MOCK_EXAM__.openLobby({ originView: "subjects", subjectId: null });
      await need(() => active(d) === "viewExams", "模擬考列表");
      d.getElementById("examsReturnAdminBtn").click();
    }],
    ["往回滑", async ({ w, need }) => {
      await need(() => w.history.state?.qbDepth === 3, "考卷的返回紀錄");
      w.history.back();
    }]
  ];
  for (const [name, leave] of ways) {
    errors = [];
    const app = await start();
    const { w, d, until, need } = app;
    d.getElementById("avatarMenuSwitchBtn").click();
    (await need(() => d.querySelector('[data-inspect-exam-cid="exam_e1_test"]'), "後台的模擬考紀錄")).click();
    await need(() => active(d) === "viewExamPaper" && w.__SYNC__.viewingStudentId === "x1", "學員的考卷");
    await need(() => !d.querySelector("#adminContent .is-loading"), "考卷開好");
    d.getElementById("adminContent").innerHTML = ""; // what shows next has to be drawn again
    await leave(app);
    const back = await until(() => active(d) === "viewAdmin" && d.querySelector("#adminContent [data-inspect-exam-cid]"));
    ok(`${name}：回到管理後台，資料也載好`, back && w.__SYNC__.viewingStudentId === null, `停在 ${active(d)}；${errors.join(" | ")}`);
    if (back && name === "往回滑") {
      await sleep(1500);
      ok("往回滑只退到後台，不會再往外退", active(d) === "viewAdmin" && w.BackGesture.depth() === 1 && w.history.state?.qbDepth === 1, `${active(d)} ${w.BackGesture.depth()} ${JSON.stringify(w.history.state)}`);
    }
    ok(`${name}：沒有程式錯誤`, !errors.length, errors.join(" | "));
    w.close();
  }
  ok("沒有連到外面", !outside.length, outside.join(" | "));
  console.log(failed ? `\n${failed} 項沒過` : "\n全部通過");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
