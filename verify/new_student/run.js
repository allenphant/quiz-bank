#!/usr/bin/env node
/*
 * 左側選單「新增學員」的測試：真正的 App 在 jsdom 裡跑，假的學員，不登入、不連雲端。
 *   cd verify/new_student && npm install   # 第一次
 *   node verify/new_student/run.js
 * jsdom 不排版：寬度和深淺色用 preview.html 在真的瀏覽器看。
 */
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");
const { newStudentMock, fakeAccounts } = require("./mock.js");
const root = path.resolve(__dirname, "..", "..");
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
      Object.defineProperty(w, "crypto", { value: require("crypto").webcrypto });
      w.eval(`(${newStudentMock})(${JSON.stringify(role)})`);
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
const hidden = (el) => !el || Boolean(el.closest(".hidden"));

(async () => {
  const { w, d, errors, until, close } = await start("teacher");
  const $ = (s) => d.querySelector(s), $$ = (s) => [...d.querySelectorAll(s)];
  const type = (name, v) => { const e = $(`#newStudentForm [name="${name}"]`); e.value = v; e.dispatchEvent(new w.Event("input", { bubbles: true })); return e; };
  const send = () => $("#newStudentForm").dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
  const calls = fakeAccounts(w);
  const sync = w.__SYNC__;

  // 答題畫面的選單；名單故意載得慢
  const realOverview = sync.fetchAdminOverview.bind(sync);
  let letGo;
  sync.fetchAdminOverview = async () => { await new Promise((r) => { letGo = r; }); return realOverview(); };
  $(".view-screen.active .app-menu-btn").click();
  ok("管理員：答題畫面的選單有「新增學員」", !hidden($("#appDrawerNewStudentBtn")) && /新增學員/.test($("#appDrawerNewStudentBtn").textContent));
  $("#appDrawerNewStudentBtn").click();
  await until(() => $("#newStudentForm"), "表單");
  ok("按一下就到學員管理，表單已打開，選單收起來", $("#viewAdmin").classList.contains("active") && $("#adminTabTitle").textContent === "學員管理" && !$("#appDrawer").classList.contains("open"));
  ok("名單還沒來時寫載入中，不寫「還沒有學員」", /正在載入/.test($("#studentListWrap").textContent));
  ok("游標在顯示名稱", d.activeElement === $('#newStudentForm [name="display_name"]'));
  ok("預設開放科目照題庫的設定（2 科）", /2 \/ 4 科/.test($("#newStudentSubSummary").textContent), $("#newStudentSubSummary").textContent);
  const nameBox = type("display_name", "王小明");
  await until(() => letGo, "開始載入"); letGo();
  await until(() => /測試學員一/.test($("#studentListWrap").innerHTML), "名單");
  ok("名單載入後，打到一半的字和游標都還在", $('#newStudentForm [name="display_name"]') === nameBox && nameBox.value === "王小明" && d.activeElement === nameBox);
  ok("停用學員的開關有出現而且能用", (() => { const c = $("#showArchivedChk"); if (!c) return false; c.checked = true; c.dispatchEvent(new w.Event("change", { bubbles: true })); return /停用的學員/.test($("#studentListWrap").innerHTML) && $("#showArchivedChk").checked; })());
  sync.fetchAdminOverview = realOverview;

  // 填到一半時的其他動作
  const pw = $('#newStudentForm [name="password"]').value;
  await until(() => !/loading/.test($("#syncPopRefreshBtn").className), "閒置");
  $("#syncPopRefreshBtn").click(); await sleep(150);
  const sel = $("#adminSubjectSelect"); sel.value = "s3"; sel.dispatchEvent(new w.Event("change", { bubbles: true }));
  $("#adminNewStudentBtn").click(); await sleep(50);
  ok("重新整理、換篩選科目、再按一次入口，都不會清掉表單", nameBox.isConnected && nameBox.value === "王小明" && $('#newStudentForm [name="password"]').value === pw);
  sel.value = "all"; sel.dispatchEvent(new w.Event("change", { bubbles: true }));

  // 選科目
  $("#newStudentSubBtn").click();
  const third = $('#stuSubjectList input[value="s3"]'); third.checked = true; third.dispatchEvent(new w.Event("change", { bubbles: true }));
  $("#stuSubjectSaveBtn").click();
  await until(() => /3 \/ 4 科/.test($("#newStudentSubSummary").textContent), "3 科");
  $("#syncPopRefreshBtn").click(); await sleep(150);
  ok("自己選過的科目，重新整理後不會變回預設", /3 \/ 4 科/.test($("#newStudentSubSummary").textContent));

  // 帳號已經有人用
  type("email", "taken@example.com"); send(); await sleep(80);
  ok("帳號重複：說明原因，表單和字都還在", /已經有人用了/.test(d.body.textContent) && nameBox.isConnected && nameBox.value === "王小明");

  // 建立成功，但名單重新載入失敗
  const realStudents = sync.fetchStudents.bind(sync);
  sync.fetchStudents = async () => { throw new Error("Failed to fetch"); };
  type("email", "S09@Example.com"); send();
  await until(() => $(".account-result"), "結果");
  const made = calls.filter((c) => c.action === "create").pop();
  ok("送出的資料正確", made.display_name === "王小明" && made.email === "s09@example.com" && made.password === pw && made.allowed_subjects.join() === "s1,s2,s3", JSON.stringify(made));
  ok("名單沒更新時，還是看得到新帳號和密碼", $(".account-result").textContent.includes(pw) && $(".account-result").textContent.includes("s09@example.com"));
  await sleep(50);
  ok("而且不會說「建立失敗」", !/建立失敗：Failed|建立失敗：網路/.test($("#toast, .toast, body").textContent));
  sync.fetchStudents = realStudents;
  let copied = "";
  Object.defineProperty(w.navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { copied = t; } } });
  $("#newStudentCopyBtn").click(); await sleep(30);
  ok("一鍵複製帳號和密碼", copied === `帳號：s09@example.com\n密碼：${pw}`, copied);
  $("#syncPopRefreshBtn").click(); await until(() => /王小明|s09@example.com/.test($("#studentListWrap").innerHTML), "名單有新學員");
  ok("重新整理後名單有新學員，密碼還看得到", Boolean($(".account-result")));
  $("#newStudentDoneBtn").click();
  ok("按關閉就收掉密碼", !$(".account-result") && !$("#newStudentForm"));

  // 後台自己的選單，從別的分頁按
  $('#adminNav [data-tab="review"]').click();
  $("#mobileMenuBtn").click();
  $("#adminNewStudentBtn").click();
  ok("後台選單：從別的分頁按，跳到學員管理並打開空白表單", $("#adminTabTitle").textContent === "學員管理" && $("#newStudentForm") && $('#newStudentForm [name="display_name"]').value === "" && !$("#adminSidebar").classList.contains("mobile-open") && $('#adminNav [data-tab="students"]').classList.contains("active"));
  ok("原本的「新增學員／收起」按鈕照常", (() => { $("#newStudentToggleBtn").click(); const shut = !$("#newStudentForm"); $("#newStudentToggleBtn").click(); return shut && Boolean($("#newStudentForm")); })());
  $("#newStudentCancelBtn").click();

  // 名單整個載入失敗
  $("#adminToPracticeBtn").click();
  await until(() => $("#viewSubjects").classList.contains("active"), "答題畫面");
  sync.fetchAdminOverview = async () => { throw new Error("Failed to fetch"); };
  await sleep(100);
  $(".view-screen.active .app-menu-btn").click(); $("#appDrawerNewStudentBtn").click();
  await until(() => $("#newStudentForm"), "表單"); await sleep(100);
  ok("名單載入失敗時表單照樣能用", $("#newStudentForm") && $("#viewAdmin").classList.contains("active"));
  ok("沒有程式錯誤", !errors.length, errors.join(" | "));
  close();

  for (const role of ["student", "editor"]) {
    const s = await start(role);
    s.d.querySelector(".view-screen.active .app-menu-btn").click();
    ok(`${role}：選單裡看不到「新增學員」`, s.d.querySelector("#appDrawer").classList.contains("open") && hidden(s.d.querySelector("#appDrawerNewStudentBtn")));
    s.d.querySelector("#appDrawerNewStudentBtn").click(); await sleep(150);
    ok(`${role}：就算硬按也不會進後台`, !s.d.querySelector("#viewAdmin").classList.contains("active") && !s.d.querySelector("#newStudentForm"));
    s.close();
  }
  console.log(failed ? `\n${failed} 項沒過` : "\n全部通過");
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
