#!/usr/bin/env node
/*
 * 審題記錄頁（管理員後台）的測試：真正的 App 在 jsdom 裡跑，假的題目和假的審題記錄，不登入、不連雲端。
 *   cd verify/question_reviews && npm install   # 第一次
 *   node verify/question_reviews/run.js [存畫面 HTML 的資料夾]
 * 檢查數字、篩選、展開、改過要重審、看這題和返回、學生沒有入口。jsdom 不排版，所以寬度、
 * 捲動要在真的裝置上看。
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const root = path.resolve(__dirname, "..", "..");
const out = process.argv[2] || "";

function mock(role) {
  const at = "2026-12-28T16:10:00Z";
  const q = (n, extra) => ({
    id: n === 1 ? "ch3_solution_q1" : "t" + n, subject_id: "s1", chapter_id: "c1", row_id: "r1", variant_label: "", label: "測試 " + n, sort_order: n,
    question_type: "free_response", has_visual: false, tags: [], given_text: "", svg_markup: "", options: [], answer_text: "0.6", answer_keys: [],
    stem_html: `第 ${n} 題：$27\\ ^\\circ\\text{C}$ 時，把 $0.100\\ m$ 的乙酸溶於苯，測得 $\\Delta T_f = 0.307\\ ^\\circ\\text{C}$，求凡特何夫因子 $i$。`,
    is_active: true, version: 1, is_exam_only: false, review_status: "published",
    solution: { final_answer: "0.6", prerequisite_concepts: ["測試"], thinking_strategy: ["測試"], core_formulas: [], steps: [{ title: "Step 1", body: "測試" }] }, ...extra
  });
  const rec = (n, results) => results.map((r, i) => r && ({ q: n === 1 ? "ch3_solution_q1" : "t" + n, c: i + 1, r: r.replace("*", ""), changed: r.endsWith("*"), at,
    n: r.startsWith("issue") ? "和 ch3_solution_q1 同題型。題目沒寫要不要考慮離子間的交互作用，$i$ 會有兩種答案。\n第二行。" : "", s: r.startsWith("issue") ? "題目最後補「假設完全解離」。" : "" })).filter(Boolean);
  window.__QUIZ_MOCK__ = {
    user: { id: "u1", email: "test@example.com" },
    profile: { id: "u1", email: "test@example.com", display_name: "測試", role, allowed_subjects: ["s1"] },
    get remoteVersion() { return window.CHEM_CONFIG?.APP_VERSION; },
    students: [], attempts: [], revisions: [], examSessions: [],
    questionReviews: role === "teacher" ? [
      ...rec(1, ["pass", "pass", "pass", "na", "pass", "pass", "pass"]),
      ...rec(2, ["pass", "pass", "issue", "na", "pass", "pass", "pass"]),
      ...rec(3, ["pass", "pass*", "issue*", "na", "pass", "pass", "pass"]),
      ...rec(5, ["issue", "pass"])
    ] : [],
    bundle: {
      subjects: [{ id: "s1", name: "測試科目", title: "測試科目", sort_order: 1, is_active: true }],
      chapters: [{ id: "c1", subject_id: "s1", code: "第 3 章", title: "液態與溶液", subtitle: "", description: "", checks: [], overview: [], sort_order: 1, is_active: true }],
      concept_rows: [{ id: "r1", chapter_id: "c1", cat_id: 1, cat_short: "", title: "凝固點下降：ΔTf = Kf·m·i、冷卻曲線與析出純冰", summary: "", sort_order: 1, is_active: true }],
      questions: [q(1), q(2), q(3), q(4), q(5, { is_exam_only: true }), q(6, { review_status: "draft" })],
      mock_exams: []
    }
  };
}

let failed = 0;
const ok = (name, cond, more = "") => { if (!cond) failed += 1; console.log(`${cond ? "ok  " : "FAIL"} ${name}${cond ? "" : `  ${more}`}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function start(role) {
  const errors = [];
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
      w.eval(`(${mock})(${JSON.stringify(role)})`);
    }
  });
  const w = dom.window;
  const until = async (fn, what, ms = 10000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(20); }
    throw new Error(`沒等到 ${what}；${errors.join(" | ")}`);
  };
  await until(() => w.document.querySelector(".enter-sub-btn"), "首頁");
  return { w, d: w.document, errors, until, close: () => w.close() };
}

(async () => {
  const { w, d, errors, until, close } = await start("teacher");
  const $ = (s) => d.querySelector(s), $$ = (s) => [...d.querySelectorAll(s)];
  const set = (sel, v, type) => { const e = $(sel); e.value = v; e.dispatchEvent(new w.Event(type, { bubbles: true })); };
  const nums = () => $$(".ck-tile-num").map((x) => x.textContent).join(",");
  const open = async (id) => { const c = $(`[data-ck-qid="${id}"]`); if (!c.open) c.open = true; await until(() => c.querySelector(".ck-row"), `${id} 展開`); return c; };
  $("#avatarMenuSwitchBtn").click();
  await until(() => $("#adminContent .panel-card"), "後台");
  $('#adminNav [data-tab="checks"]').click();
  await until(() => $(".ck-card"), "審題記錄");
  if (out) fs.writeFileSync(path.join(out, "1.html"), $("#adminContent").innerHTML);
  ok("標題是審題記錄", $("#adminTabTitle").textContent === "審題記錄");
  ok("數字：有問題 2、還沒審完 2、通過 1", nums() === "2,2,1", nums());
  ok("只列已發行 5 題", $$(".ck-card").length === 5, $$(".ck-card").length);
  ok("改過的顯示要重審", $$('[data-ck-qid="t3"] .ck-chip.warn').length === 2);
  ok("有問題但後來改過的，不再算有問題", $$('[data-ck-qid="t3"] .ck-chip.err').length === 0);
  $('[data-ck-result="issue"]').click();
  ok("只看有問題：2 題", $$(".ck-card").length === 2);
  const c2 = await open("t2");
  ok("展開有 7 個檢查點、原因、建議和日期", c2.querySelectorAll(".ck-row").length === 7 && /兩種答案/.test(c2.textContent) && /建議怎麼改/.test(c2.textContent) && /12\/2[89] \d\d:\d\d 審/.test(c2.textContent));
  ok("原因裡的公式有排版、有換行", c2.querySelector(".ck-note .katex") && !c2.querySelector(".katex-error") && c2.querySelector(".ck-note br"));
  ok("原因裡的題號換成看得懂的位置", !/ch3_solution_q1/.test(c2.querySelector(".ck-note").textContent) && /第 1 題/.test(c2.querySelector(".ck-note").textContent), c2.querySelector(".ck-note").textContent);
  if (out) fs.writeFileSync(path.join(out, "2.html"), $("#adminContent").innerHTML);
  $('[data-ck-result="issue"]').click();
  $('[data-ck-point="3"]').click();
  ok("只看檢查點 3：有問題 1、要審 3、通過 1", nums() === "1,3,1", nums());
  $('[data-ck-point="3"]').click();
  set("#ckStatusSel", "trial", "change");
  ok("還沒發行：1 題，沒審過", $$(".ck-card").length === 1 && nums() === "0,1,0", nums());
  set("#ckStatusSel", "published", "change");
  const box = $("#ckSearchInput");
  set("#ckSearchInput", "第 4 題", "input");
  ok("搜尋，搜尋框沒有被換掉", $$(".ck-card").length === 1 && $("#ckSearchInput") === box, $$(".ck-card").length);
  set("#ckSearchInput", "", "input");
  const c5 = await open("t5");
  ok("模擬考題只有編輯，沒有看這題", !c5.querySelector("[data-ck-view]") && c5.querySelector("[data-ck-edit]"));
  c5.querySelector("[data-ck-edit]").click();
  ok("編輯會開題目視窗", $("#questionEditorModal").classList.contains("open"));
  $("#closeEditorBtn").click();
  (await open("t2")).querySelector("[data-ck-view]").click();
  await until(() => $("#questionDocStack .q-card"), "題目");
  ok("看這題會開那一題", /第 2 題/.test($("#questionDocStack .q-card").textContent));
  await sleep(400);
  $("#wsBackBtn").click();
  await until(() => $("#adminTabTitle").textContent === "審題記錄" && $(".ck-card"), "返回");
  ok("返回後回到審題記錄，剛剛那題還開著", $('[data-ck-qid="t2"]').open && $('[data-ck-qid="t2"] .ck-row'));
  ok("沒有程式錯誤", !errors.length, errors.join(" | "));
  close();

  const s = await start("student");
  await sleep(300);
  ok("學生：後台入口是藏起來的", s.d.querySelector("#avatarMenuSwitchBtn").classList.contains("hidden"));
  s.close();
  console.log(failed ? `\n${failed} 項沒過` : "\n全部通過");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
