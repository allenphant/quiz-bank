// Walks the app by itself, as a student would press it, and prints what it saw. ?run=six (see RUNS below).
(() => {
  const name = new URLSearchParams(location.search).get("run");
  if (!name) return;
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const vis = (el) => Boolean(el && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
  const lines = [];
  let bad = 0;
  const say = (x) => lines.push(x);
  const ok = (label, good, info = "") => { if (!good) bad += 1; say(`${good ? "OK " : "BAD"} ${label}${info !== "" ? `  [${info}]` : ""}`); };
  async function until(fn, what, ms = /[?&]run=tour/.test(location.search) ? 9000 : 20000) {
    const t0 = Date.now();
    for (;;) {
      let v = null; try { v = fn(); } catch (_) {}
      if (v) return v;
      if (Date.now() - t0 > ms) throw new Error("waited too long for " + what);
      await nap(40);
    }
  }
  const press = async (sel, what = sel) => { const el = await until(() => { const e = typeof sel === "function" ? sel() : $(sel); return vis(e) && !e.disabled && e; }, what); el.scrollIntoView({ block: "center" }); el.click(); return el; };
  const byText = (sel, text) => () => $$(sel).find((e) => vis(e) && e.textContent.includes(text));
  const view = () => $(".view-screen.active")?.id;
  const inView = (id) => until(() => view() === id, id);
  const badge = () => { const e = $$(".avatar-coin-num").find(vis); const m = /\d+/.exec(e?.firstChild?.textContent || e?.textContent || ""); return m ? Number(m[0]) : null; };
  const cat = () => window.__SYNC__.catalog;
  const db = async (q, a) => (await window.__DRY_DB__.db.query(q, a)).rows;
  const dialog = () => $(".ui-dialog-layer .ui-dialog");
  async function home() { await until(() => window.__SYNC__?.user && cat()?.questions?.length && view(), "the app", 90000); await nap(1500); const skip = byText("button", "之後再說")(); if (skip) skip.click(); await nap(300); }
  async function chapter(subject, title) {
    const sub = window.__SYNC__.getVisibleSubjects().find((s) => s.title.includes(subject));
    await press(() => $$("#viewSubjects article").find((a) => a.textContent.includes(sub.title))?.querySelector("button"), "subject " + subject);
    await inView("viewChapters");
    return until(() => $$("#chapterGrid article").find((a) => a.textContent.includes(title)), "chapter " + title);
  }
  const pick = (c, letters) => { for (const l of letters) $(`.opt-btn[data-letter="${l}"]`, c).click(); };
  // Checks one choice question; tells what the coin badge did without leaving the page.
  async function answer(c, right) {
    const q = cat().byQuestionId.get(c.dataset.qid);
    const keys = q.answer_keys, letters = $$(".opt-btn", c).map((b) => b.dataset.letter);
    pick(c, right ? keys : [letters.find((l) => !keys.includes(l)) || keys[0]]);
    await nap(1200);
    const before = badge();
    (await press(() => $('.q-footer [data-action="reveal"]', c), "核對詳解"));
    await press(() => $('[data-action="reveal-confirm"]', c), "確定核對");
    let coin = false; const t0 = Date.now();
    while (Date.now() - t0 < 6000) { if ($(".token-fly-coin")) coin = true; if (badge() !== before && Date.now() - t0 > 2500) break; await nap(30); }
    return { q, before, after: badge(), coin, ms: Date.now() - t0 };
  }

  // ?stop=dock|ask|card: leaves the app standing at that point, for a picture.
  const stop = new URLSearchParams(location.search).get("stop");
  const stopAt = async (at) => { if (stop !== at) return; const x = byText("button", "略過")(); if (x) x.click(); await nap(400); throw { stop: true }; };

  const RUNS = {
    async six() {
      const S = window.__SYNC__;
      await home();
      // 3 empty chapter
      if (S.getVisibleSubjects().some((s) => s.id === "elective_phys_1")) {
        const a = await chapter("選修物理", "平面運動");
        ok("還沒發行的章節不能進去", $("button.enter-ch-btn", a).disabled && $("button.enter-ch-btn", a).textContent === "題目還沒開放", $("button.enter-ch-btn", a).textContent);
        await press(byText("#viewChapters button", "科目")); await inView("viewSubjects");
      }
      // 2 coin
      const a = await chapter("選修化學", "氣體");
      await press(() => $("button.enter-ch-btn", a)); await inView("viewWorkspace");
      await until(() => $$("#questionDocStack .q-doc-item .opt-btn").length, "cards"); await nap(1500);
      const choice = $$("#questionDocStack .q-doc-item").filter((c) => $("[data-reveal-confirm]", c) && cat().byQuestionId.get(c.dataset.qid)?.answer_keys?.length);
      for (const [i, right] of [[0, true], [1, false]]) {
        const r = await answer(choice[i], right);
        const want = right ? 2 : 1;
        ok(`選擇題${right ? "答對" : "答錯"}：頭貼旁的代幣馬上 +${want}`, r.after === r.before + want, `${r.before} → ${r.after}，${r.ms} ms，看到硬幣 ${r.coin}`);
        const led = await db("select amount from token_ledger where question_id=$1", [r.q.id]);
        ok("資料庫只記一次代幣", led.length === 1 && Number(led[0].amount) === want, JSON.stringify(led));
      }
      const free = $$("#questionDocStack .q-doc-item").find((c) => !$("[data-reveal-confirm]", c));
      if (free) {
        const b0 = badge();
        await press(() => $('.q-footer [data-action="reveal"]', free)); await nap(2500);
        ok("手寫題看詳解：還不給代幣", badge() === b0, `${b0} → ${badge()}`);
        await press(() => $('[data-action="self-grade"][data-result="ok"]', free)); await nap(4500);
        ok("手寫題我答對了：+2", badge() === b0 + 2, `${b0} → ${badge()}`);
      }
      const total = badge();
      // 5 finger switch
      const fin = $("#dockFinger"), wide = innerWidth > 640;
      ok(wide ? "寬螢幕的手指開關跟以前一樣" : "手機寬度看得到「手指寫字」", wide ? vis($("#dockFingerText")) && !vis($(".dock-phone-only", fin)) : /手指寫字/.test(fin.innerText), `${fin.innerText.trim()} ${Math.round(fin.offsetWidth)}x${Math.round(fin.offsetHeight)}`);
      const dockH = $("#pencilDock").offsetHeight; if (wide) ok("工具列一行", dockH < 60, dockH);
      fin.click(); await nap(200); ok("按下手指開關會打開", fin.classList.contains("active")); say("     顏色 " + getComputedStyle(fin).color + " 底 " + getComputedStyle(fin).backgroundColor); await stopAt("dock"); fin.click();
      await press(byText("#viewWorkspace button", "章節")); await inView("viewChapters");
      // 1 exam
      await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams");
      const ex = () => $$("#examsGrid article").find((x) => /模擬卷 A/.test(x.textContent));
      ok("沒有寫到一半的考卷時，不會多問", !$("[data-resume-session]", await until(ex, "exam A")));
      await press(() => $("[data-start-exam]", ex())); await inView("viewExamPaper"); await nap(800);
      ok("第一次開始：沒有跳出詢問", !dialog());
      const eCards = () => $$("#examDocStack .exam-q-slide");
      const eChoice = () => eCards().filter((c) => $(".opt-btn:not([data-subq-id])", c));
      await until(() => eChoice().length, "exam cards");
      const firstQ = eChoice()[0].dataset.qid, keys = cat().byQuestionId.get(firstQ).answer_keys;
      pick(eChoice()[0], keys); pick(eChoice()[1], [$(".opt-btn", eChoice()[1]).dataset.letter]); await nap(1500);
      const leave = async () => { await press("#examPaperBackBtn"); await until(() => view() === "viewExams" || dialog() || vis($("#examPauseOverlay")), "leaving"); if (dialog()) $("[data-ui-ok]").click(); if (vis($("#examPauseOverlay"))) $("#examPauseExitBtn").click(); await inView("viewExams"); await nap(600); };
      await leave();
      ok("寫到一半的考卷有「繼續上次測驗」", /繼續上次測驗/.test(ex().textContent));
      await press(() => $("[data-start-exam]", ex())); await until(dialog, "question");
      say("     問的話：" + dialog().innerText.replace(/\s+/g, " "));
      await stopAt("ask");
      ok("會先問一次，說出已選 2 題", /已經選了 2 題/.test(dialog().textContent));
      $("[data-ui-cancel]").click(); await nap(500);
      ok("按「先不要」：留在列表，沒有多開一份", view() === "viewExams" && (await db("select count(*)::int n from mock_exam_sessions where exam_id='ch3_mock_a' and user_id=$1", [S.user.id]))[0].n === 1);
      await press(() => $("[data-start-exam]", ex())); await until(dialog, "question"); $("[data-ui-ok]").click(); await inView("viewExamPaper"); await nap(800);
      ok("按「開始全新測驗」：空白的考卷", !$("#examDocStack .opt-btn.selected"));
      pick(eChoice()[2], [$(".opt-btn", eChoice()[2]).dataset.letter]); await nap(1500);
      await leave();
      ok("寫到一半的那份還在卡片上", /另一份寫到一半的考卷/.test(ex().textContent), $(".exam-also-open", ex())?.innerText.replace(/\s+/g, " "));
      ex().scrollIntoView(); await stopAt("card");
      await press(byText("#examsGrid button", "繼續這份")); await inView("viewExamPaper"); await nap(800);
      ok("繼續那一份：之前選的答案都在", $$("#examDocStack .opt-btn.selected").length === keys.length + 1, $$("#examDocStack .opt-btn.selected").length);
      await press("#examSubmitBtn"); await until(dialog, "hand-in question"); $("[data-ui-ok]").click();
      await until(() => $("#examDocStack .opt-btn.correct"), "marked paper"); await nap(2500);
      const done = (await db("select item_results, total_score from mock_exam_sessions where status='submitted' and user_id=$1", [S.user.id]))[0];
      const items = Object.values(typeof done.item_results === "string" ? JSON.parse(done.item_results) : done.item_results);
      const right = items.filter((r) => r.is_correct === true).length, judged = items.filter((r) => typeof r.is_correct === "boolean").length;
      say(`     交卷 ${done.total_score} 分，對 ${right} / ${judged}`);
      // 4 profile
      await press("#examPaperBackBtn"); await inView("viewExams");
      await press(() => $$(".avatar-menu-btn").find(vis)); await press(byText("button, [role=menuitem]", "個人資料")); await inView("viewProfile");
      await until(() => $(".pf-kpis"), "profile numbers"); await nap(500);
      const kpi = $(".pf-kpis").innerText.replace(/\s+/g, " "), bars = $(".pf-hbars")?.innerText.replace(/\s+/g, " ");
      const pr = free ? 3 : 2, prOk = free ? 2 : 1;
      ok("答對率把模擬考也算進去", kpi.includes(`${judged + pr} 題裡對 ${right + prOk} 題`), kpi);
      ok("各章答對率也算", bars.includes(`${right}/${judged} 題`), bars);
    }
    ,
    // The made-up teacher with a big bank: ?as=9&big=5000&run=big
    async big() {
      const S = window.__SYNC__;
      const painted = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const ms = async (label, max, fn) => {
        const t = performance.now(), r = await fn();
        await painted();
        const took = Math.round(performance.now() - t);
        ok(`${label}：${took} ms`, took < max, `上限 ${max}`);
        return r;
      };
      await until(() => window.__SYNC__?.user && cat()?.questions?.length && view(), "the app", 280000);
      const sync = window.__SYNC__;
      const real = window.fetch;
      let bytes = 0, calls = 0;
      window.fetch = async (...a) => {
        const r = await real(...a);
        if (String(a[0]?.url || a[0]).includes("/rest/v1/questions")) { calls += 1; bytes += (await r.clone().text()).length; }
        return r;
      };
      await sync._catalogSaving;
      await nap(1500);
      const raw = sync._catalogRaw;
      say(`     題庫 ${cat().questions.length} 題，${(JSON.stringify(raw.questions).length / 1048576).toFixed(1)} MB，角色 ${sync.profile.role}`);
      await ms("再看一次有沒有新題目（都沒有變）", 30000, () => sync.loadCatalog(true));
      await sync._catalogSaving;
      say(`     只收了 ${(bytes / 1024).toFixed(0)} KB，問 ${calls} 次（一次下載整份是上面的大小）`);
      const copy = await ms("從這台裝置讀出整份題庫", 4000, () => sync.readCatalogCopy());
      ok("離線那份題數一樣", copy.questions.length === cat().questions.length, copy.questions.length);
      await ms("整理題庫（每次開 App 都要做）", 1500, async () => sync.hydrateCatalog(copy));
      if (performance.memory) say(`     瀏覽器記憶體 ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB`);
      const later = byText("button", "之後再說")();
      if (later) later.click();
      if (view() !== "viewSubjects") say("     打開的畫面是 " + view());
      const row = () => $("#filterResultsList .filter-item");
      await ms("打開跨科篩選", 2500, async () => { await press(byText("#viewSubjects button", "跨科篩選")); await inView("viewFilter"); await until(row, "list"); });
      const shape = () => `${$("#filterMatchCount").textContent}，畫面 ${$$("#filterResultsList .filter-item").length} 列，條件 ${$$("#filterPanel .chip").length} 個，條件區高 ${$("#filterPanel").offsetHeight}`;
      say("     " + shape());
      await stopAt("filter");
      await ms("選一個科目", 1500, async () => byText('#filterPanel [data-fg="subjects"]', "模擬科目 3")().click());
      say("     " + shape());
      await stopAt("subject");
      await ms("開始連續練習", 6000, async () => { $("#startFilteredPracticeBtn").click(); await inView("viewWorkspace"); await until(() => vis($("#wsNextSet")), "the next-part card"); });
      ok("一批 20 題", $$("#questionDocStack .q-doc-item").length === 20, $("#wsSub").textContent);
      await nap(1000);
      const skip = byText("button", "略過")();
      if (skip) skip.click();
      await ms("下一批", 6000, async () => {
        const first = $("#questionDocStack .q-doc-item").dataset.qid;
        byText("#wsNextSet button", "下一批")().click();
        await until(() => $("#questionDocStack .q-doc-item")?.dataset.qid !== first && vis($("#wsNextSet")), "the next part");
      });
      ok("題號接著算", $("#wsSub").textContent.includes("（21 /"), $("#wsSub").textContent);
      await stopAt("part");
      await press("#wsBackBtn"); await inView("viewFilter");
      await press("#filterBackBtn"); await inView("viewSubjects");
      await press("[aria-label='開啟選單']", "menu");
      await press('[data-go="admin"]', "管理後台");
      await inView("viewAdmin");
      if (!vis($('[data-tab="questions"]'))) await press("#mobileMenuBtn", "admin menu");
      await press('[data-tab="questions"]', "題庫");
      await until(() => $("#qbSearchInput"), "question manager", 40000);
      await nap(500);
      ok("題庫管理一次 50 列", $$(".qb-edit-btn").length === 50, $$(".qb-edit-btn").length);
      await ms("題庫管理搜尋「bigq_04321」", 3000, async () => {
        const inp = $("#qbSearchInput"); inp.value = "bigq_04321"; inp.dispatchEvent(new Event("input"));
        await until(() => $$(".qb-edit-btn").length === 1, "one result");
      });
      await stopAt("manager");
    },
    // A chapter and papers that are not open yet. ?as=9&drafts=1&reset=1&run=drafts, then ?as=1&run=opened (no reset).
    async drafts() {
      const state = async () => (await db(`select (select string_agg(id, ' ' order by id) from chapters where id like 'dr_%' and is_active) ch, (select string_agg(id, ' ' order by id) from concept_rows where id like 'dr_%' and is_active) r,
        (select string_agg(id, ' ' order by id) from mock_exams where id like 'dr_%' and is_active) ex, (select string_agg(id, ' ' order by id) from questions where id like 'dr_%' and review_status = 'published') q`))[0];
      const show = (s) => [s.ch, s.r, s.ex, s.q].map((x) => x || "無").join(" | ");
      const toast = () => $$("[class*=toast]").filter(vis).map((e) => e.innerText.replace(/\s+/g, " ").trim()).filter(Boolean).pop() || "";
      const sure = async () => { await until(dialog, "question"); const t = dialog().innerText.replace(/\s+/g, " "); $("[data-ui-ok]").click(); return t; };
      await home();
      const card = () => $$("#chapterGrid article").find((a) => a.textContent.includes("新的章節"));
      const a = await chapter("選修化學", "新的章節");
      ok("老師看得到還沒打開的章節", /學生還看不到/.test(a.innerText) && !$("button.enter-ch-btn", a).disabled, a.innerText.replace(/\s+/g, " ").slice(0, 120));
      ok("備用章節不列", !$$("#chapterGrid article").some((x) => /備用/.test(x.textContent)));
      a.scrollIntoView({ block: "center" });
      await stopAt("card");
      await press(() => $("button.enter-ch-btn", a)); await inView("viewWorkspace");
      await until(() => $$("#questionDocStack .q-doc-item .opt-btn").length, "cards"); await nap(1200);
      const c = $$("#questionDocStack .q-doc-item")[0];
      const r = await answer(c, true);
      ok("試寫：可以作答、對答案，不給代幣", r.after === r.before && cat().byQuestionId.get(c.dataset.qid).id.startsWith("dr_"), `${r.before} → ${r.after}`);
      await press(byText("#viewWorkspace button", "目錄")); await until(() => $("[data-publish-row]"), "publish button"); await nap(400);
      await stopAt("toc");
      $("[data-publish-row]").click();
      say("     問的話：" + await sure()); await nap(1500);
      let s = await state();
      ok("發行一組：章節和那組一起打開，考卷沒有", s.ch === "dr_ch" && s.r?.split(" ").length === 1 && !s.ex, show(s));
      say("     提示：" + toast());
      const undo = byText("button", "復原")(); if (undo) undo.click(); await nap(1500);
      s = await state(); ok("按復原：都收回", !s.ch && !s.r && !s.q, show(s));
      $("#conceptDrawer")?.classList.remove("open");
      await press("#wsBackBtn"); await inView("viewChapters");
      await press(() => card()?.querySelector(".publish-ch-btn")); say("     問的話：" + await sure()); await nap(1800);
      s = await state();
      ok("整章發行：章節、兩組、題目到齊的考卷都打開", s.ch === "dr_ch" && s.r?.split(" ").length === 2 && s.ex === "dr_exam" && s.q?.split(" ").length === 8, show(s));
      say("     提示：" + toast());
      ok("卡片上的「學生還看不到」不見了", !/學生還看不到/.test(card().innerText));
      await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams");
      const ex = () => $$("#examsGrid article").find((x) => /現成題目/.test(x.textContent));
      ok("題目都發行、還沒打開的考卷：有按鈕", /打開這份考卷/.test((await until(ex, "paper")).innerText), $(".exam-review-row", ex())?.innerText.replace(/\s+/g, " "));
      ex().scrollIntoView({ block: "center" }); await stopAt("exam");
      await press(() => $("[data-publish-exam]", ex())); say("     問的話：" + await sure()); await nap(1200);
      s = await state(); ok("考卷打開了", s.ex === "dr_exam dr_exam2" && !/打開這份考卷/.test(ex().innerText), show(s) + "｜" + toast());
    },
    // The student after that.
    async opened() {
      await home();
      const a = await chapter("選修化學", "新的章節");
      ok("學生看到新章節，題數對", /6 題/.test(a.innerText) && !/試寫|還看不到/.test(a.innerText), a.innerText.replace(/\s+/g, " ").slice(0, 100));
      await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams");
      const names = $$("#examsGrid article h3").map((h) => h.textContent.trim());
      ok("學生看到兩份新考卷", names.filter((n) => /新章節|現成題目/.test(n)).length === 2, names.join("、"));
    },
    // Findings 7 to 22 of the first round: ?as=1&reset=1&run=findings
    async findings() {
      const S = window.__SYNC__;
      await home();
      // 15 and 21
      const v = await until(() => $("#subVocabCard"), "vocab card");
      ok("還沒寫每日單字：5 題 / 天", /5\s*題 \/ 天/.test(v.innerText));
      ok("沒有開放的歷屆試題：寫還沒開放", /還沒開放/.test($("#subPastCard").innerText), $("#subPastCard .quick-count-wrap").innerText.replace(/\s+/g, " "));
      await press("#viewSubjects .app-menu-btn", "menu"); await nap(300);
      const nav = $$("#appDrawerNav .sb-nav-btn").filter(vis).map((b) => b.innerText.trim());
      ok("選單有跨科篩選和每日單字", nav.includes("跨科篩選") && nav.includes("每日單字"), nav.join("、"));
      await press('#appDrawerNav [data-go="vocab"]'); await inView("viewVocab");
      // 14
      await press('[data-vc="rem-open"]'); await nap(1500);
      const rem = $(".vc-rem-card").innerText.replace(/\s+/g, " ");
      ok("學生看不到伺服器測試和診斷", !/伺服器|權限|背景程式|資料庫/.test(rem), rem);
      await stopAt("reminder");
      for (let i = 0; i < 5; i += 1) { await press('[data-vc="pick"]', "word " + i); await nap(1200); const nx = $('[data-vc="next"]'); if (vis(nx)) nx.click(); await nap(400); }
      await press("#viewVocab .topbar button:not(.app-menu-btn)", "vocab back"); await inView("viewSubjects"); await nap(600);
      ok("寫完五題：卡片寫今天寫完了", /今天寫完了/.test($("#subVocabCard").innerText), $("#subVocabCard .quick-count-wrap").innerText.replace(/\s+/g, " "));
      // 9, 10, 16
      const a = await chapter("選修化學", "氣體");
      await press(() => $("button.enter-ch-btn", a)); await inView("viewWorkspace");
      await until(() => $$("#questionDocStack .q-doc-item .opt-btn").length, "cards"); await nap(1200);
      const sk = byText("button", "略過")(); if (sk) sk.click(); await nap(300);
      const cards = $$("#questionDocStack .q-doc-item"), c = cards.filter((x) => $("[data-reveal-confirm]", x))[1];
      const el = () => $(`#questionDocStack .q-doc-item[data-qid="${CSS.escape(c.dataset.qid)}"]`);
      const txt = () => $("[data-reveal-confirm-text]", el()).textContent;
      await press(() => $('.q-footer [data-action="reveal"]', c));
      ok("沒選就按核對：說還沒選", /還沒選答案/.test(txt()));
      $$(".opt-btn", c)[1].click(); await nap(200);
      ok("補選之後，字跟著變", /你選的是/.test(txt()) && !/還沒選/.test(txt()), txt());
      const q = cat().byQuestionId.get(c.dataset.qid), wrong = $$(".opt-btn", c).find((b) => !q.answer_keys.includes(b.dataset.letter));
      wrong.click(); await nap(200);
      await press(() => $('[data-action="reveal-confirm"]', c)); await nap(2500);
      const mastered = () => $('[data-action="mastered"]', el());
      $('[data-assist-toggle="concept"]', c).click(); await nap(400);
      const y = scrollY, open = () => !$("[data-sol-panel]", el()).classList.contains("hidden") && !$('[data-assist-panel="concept"]', el()).classList.contains("hidden");
      ok("詳解和基礎觀念都打開了", open());
      await press(() => $('[data-action="star"]', el())); await nap(500);
      ok("按星號移出：詳解還開著，是同一張卡片", open() && el() === c && /加入錯題本/.test($('[data-action="star"]', c).innerText) && !vis(mastered()));
      byText("button", "復原")()?.click(); await nap(500);
      ok("復原：回到錯題本", open() && el() === c && /已在錯題本/.test($('[data-action="star"]', c).innerText) && vis(mastered()));
      mastered().click(); await nap(600);
      ok("標記已攻克：詳解還開著", open() && el() === c && !vis(mastered()), $("[data-q-status-badge]", c).innerText);
      byText("button", "復原")()?.click(); await nap(500);
      const saved = (await db("select bookmarked, review_status from question_attempts where question_id=$1", [q.id]))[0];
      await nap(1200);
      say("     雲端：" + JSON.stringify(saved));
      const fresh = cards.filter((x) => $("[data-reveal-confirm]", x))[2];
      $('[data-action="star"]', fresh).click(); await nap(400);
      ok("空白的題目加進錯題本：沒有「標記已攻克」", !vis($('[data-action="mastered"]', fresh)));
      $$(".opt-btn", fresh)[0].click(); await nap(400);
      ok("動筆或選了答案：按鈕出現", vis($('[data-action="mastered"]', fresh)));
      // 8
      const wide = $$(".math-block").filter((b) => vis(b) && b.scrollWidth > b.clientWidth + 2);
      say(`     畫面上太寬的算式 ${wide.length} 個`);
      if (wide[0]) { wide[0].scrollIntoView({ block: "center" }); }
      await stopAt("wide");
      // 13
      document.documentElement.setAttribute("data-theme", "dark");
      const b = $("#offlineBanner"); b.classList.remove("hidden"); b.classList.add("sync-error"); $("#offlineBannerText").textContent = "尚有 3 筆離線紀錄等待同步";
      ok("深色模式的橫幅底下有不透明的顏色", getComputedStyle(b).backgroundColor === getComputedStyle($(".q-card")).backgroundColor || !/, 0(\.\d+)?\)$/.test(getComputedStyle(b).backgroundColor), getComputedStyle(b).backgroundColor);
      await stopAt("banner");
      b.classList.add("hidden"); document.documentElement.setAttribute("data-theme", "light");
      // 7 and the exam toolbar
      await press("#wsBackBtn"); await inView("viewChapters");
      await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams");
      await press(() => $("[data-start-exam]", $$("#examsGrid article").find((x) => /模擬卷 A/.test(x.textContent)))); await inView("viewExamPaper"); await nap(1000);
      const dock = $("#examPencilDock");
      ok(innerWidth > 640 ? "考卷工具列一行" : "考卷工具列（手機可以多行）", innerWidth <= 640 || dock.offsetHeight < 60, `高 ${dock.offsetHeight} 寬 ${dock.offsetWidth} / ${dock.parentElement.clientWidth}，內容 ${dock.scrollWidth}`);
      await stopAt("examdock");
      for (const s of $$("#examDocStack .exam-q-slide")) {
        const qq = cat().byQuestionId.get(s.dataset.qid);
        if ($(".opt-btn:not([data-subq-id])", s)) for (const l of qq.answer_keys) $(`.opt-btn[data-letter="${l}"]`, s)?.click();
      }
      await nap(1500);
      const before = badge();
      await press("#examSubmitBtn"); await until(dialog, "hand-in question"); $("[data-ui-ok]").click();
      await until(() => $("#examDocStack .opt-btn.correct"), "marked paper");
      const t0 = Date.now(); while (badge() === before && Date.now() - t0 < 12000) await nap(100);
      const ses = (await db("select total_score from mock_exam_sessions where status='submitted' and user_id=$1", [S.user.id]))[0];
      ok("交卷後，代幣數字在成績頁就變了", badge() > before, `${before} → ${badge()}，${Date.now() - t0} ms，${ses.total_score} 分`);
      ok("成績頁的工具列也是一行", innerWidth <= 640 || dock.offsetHeight < 60, dock.offsetHeight);
    },
    // Long formulas in the solutions of chapter 3: ?as=1&run=wide&stop=wide
    async wide() {
      await home();
      const a = await chapter("選修化學", "液態與溶液");
      await press(() => $("button.enter-ch-btn", a)); await inView("viewWorkspace"); await nap(1500);
      const sk = byText("button", "略過")(); if (sk) sk.click();
      for (let i = 0; i < 9; i += 1) {
        $$("[data-sol-panel]").forEach((e) => e.classList.remove("hidden")); await nap(200);
        const w = $$(".math-block").filter((b) => vis(b) && b.scrollWidth > b.clientWidth + 2).sort((x, y) => y.scrollWidth - x.scrollWidth);
        say(`     第 ${i + 1} 組：太寬 ${w.length} 個，最寬 ${w[0]?.scrollWidth || 0} / ${w[0]?.clientWidth || 0}`);
        if (i === 5 && w[0] && stop) { w[0].scrollIntoView({ block: "center" }); await nap(300); await stopAt("wide"); }
        const n = byText("#wsNextSet button", "下一組")(); if (!n) break;
        const first = $("#questionDocStack .q-doc-item")?.dataset.qid; n.click(); await until(() => $("#questionDocStack .q-doc-item")?.dataset.qid !== first, "next set"); await nap(900);
      }
    },
    // A walk through every screen. ?hold=1 waits at each step for F10 (for a picture); &theme=dark for the dark colours.
    async tour() {
      const S = window.__SYNC__, par = new URLSearchParams(location.search), hold = par.get("hold") === "1", from = Number(par.get("from")) || 0;
      const rgb = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return [0, 0, 0, 0]; const p = m[1].split(/[ ,\/]+/).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; };
      const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
      function weak() {
        const out = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode()) && out.size < 14) {
          const e = n.parentElement; if (!n.data.trim() || !vis(e) || e.closest("svg,.katex,#dryOut,script,style,[disabled],option")) continue;
          const stack = []; let p = e, pic = false, op = 1;
          while (p) { const cs = getComputedStyle(p); op *= Number(cs.opacity); if (cs.backgroundImage !== "none") pic = true; const c = rgb(cs.backgroundColor); if (c[3]) stack.push(c); if (c[3] === 1) break; p = p.parentElement; }
          if (pic || op < 0.3) continue;
          let bg = [255, 255, 255, 1]; for (const c of stack.reverse()) bg = over(c, bg);
          const t = rgb(getComputedStyle(e).color); t[3] *= op; const fg = over(t, bg);
          const a = lum(fg), b = lum(bg), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          if (r < 3.2) out.add(`${r.toFixed(1)} 「${n.data.trim().slice(0, 18)}」 ${e.className.toString().slice(0, 30)}`);
        }
        return [...out];
      }
      let k = 0, skipTo = from;
      const step = async (label, fn) => {
        k += 1;
        try { await fn(); await nap(700); } catch (e) { ok(`${k} ${label}`, false, String(e.message || e).slice(0, 140)); return; }
        const a = window.__DRY_AUDIT__().filter((l) => /SIDEWAYS|OFF SCREEN|cut text|broken [1-9]|leftover formula source [1-9]/.test(l)).filter((l) => !/不會再看到 \$/.test(l)).map((l) => l.replace(/\s+/g, " ")).slice(0, 3), c = weak();
        const errs = (window.__DRY_LOG__ || []).filter((l) => /error|unhandled|refused/i.test(l.kind) && !l.told && !/ResizeObserver/.test(l.x)); errs.forEach((l) => { l.told = 1; });
        say(`${k} ${label}${a.length || c.length || errs.length ? "" : "：沒有問題"}`);
        a.forEach((x) => say("     " + x.slice(0, 200))); if (c.length) say("     字太淡：" + c.join("；")); errs.slice(0, 3).forEach((l) => { bad += 1; say(`     ${l.kind}: ${l.x.slice(0, 200)}`); });
        if (hold && k >= skipTo) { window.__TOUR_AT__ = label; document.title = "TOUR " + k + " " + label; await new Promise((r) => { const h = (e) => { if (e.key === "F10") { e.preventDefault(); window.removeEventListener("keydown", h, true); r(); } }; window.addEventListener("keydown", h, true); }); }
      };
      const back = async (v) => { for (let i = 0; i < 6 && view() !== v; i += 1) { const b = $$(`#${view()} .topbar button`).find((x) => vis(x) && !x.matches(".app-menu-btn, .sync-pill, .avatar-menu-btn") && (/Back/.test(x.id) || /返回|首頁|章節|科目|清單|歷屆/.test(x.innerText + (x.getAttribute("aria-label") || "")))); if (!b) break; b.click(); await nap(900); if (dialog()) { $("[data-ui-ok]")?.click(); await nap(600); } if (vis($("#examPauseOverlay"))) { $("#examPauseExitBtn").click(); await nap(900); } } if (view() !== v) throw new Error("still on " + view()); };
      const go = async (key, v) => { await press(() => $$(".app-menu-btn").find(vis), "menu"); await nap(300); await press(`#appDrawerNav [data-go="${key}"]`); if (v) await inView(v); };
      const noTour = async () => { await nap(1300); const s = byText("button", "略過")() || byText("button", "之後再說")(); if (s) s.click(); };
      await home();
      if (par.get("theme") === "dark") { localStorage.setItem("quiz_bank_device_settings_v1", JSON.stringify({ ...JSON.parse(localStorage.getItem("quiz_bank_device_settings_v1") || "{}"), themeMode: "dark" })); document.documentElement.setAttribute("data-theme", "dark"); }
      const cards = () => $$("#questionDocStack .q-doc-item");
      await step("首頁", async () => {});
      await step("選單", async () => { await press(() => $$(".app-menu-btn").find(vis)); });
      await step("空的錯題本", async () => { await press('#appDrawerNav [data-go="mistakes"]'); await inView("viewFilter"); });
      await step("歷屆試題", async () => { await go("past", "viewPast"); });
      await step("單字：選單進去", async () => { await go("vocab", "viewVocab"); });
      await step("空的單字本", async () => { await press('[data-vc="tab"][data-tab="book"]'); });
      await step("單字答錯", async () => { await press('[data-vc="tab"][data-tab="today"]'); await press('[data-vc="pick"]'); });
      await step("單字全部寫完", async () => { for (let i = 0; i < 6; i += 1) { const nx = $('[data-vc="next"]'); if (vis(nx)) nx.click(); await nap(500); const p = $('[data-vc="pick"]:not([disabled])'); if (vis(p)) { p.click(); await nap(900); } } });
      await step("單字本有字", async () => { await press('[data-vc="tab"][data-tab="book"]'); });
      await step("空的個人資料", async () => { await go("profile", "viewProfile"); });
      await step("商店", async () => { await go("shop"); });
      await step("更新公告", async () => { $$("#shopModal button").find((b) => /關閉|✕|×/.test(b.innerText + (b.getAttribute("aria-label") || "")))?.click(); await nap(300); await go("news"); });
      await step("設定", async () => { $$("#releaseNotesModal button").find((b) => vis(b))?.click(); await nap(300); await press(() => $$(".app-menu-btn").find(vis)); await nap(300); await press("#appDrawer .app-settings-btn"); });
      await step("設定最下面", async () => { const m = $$("[class*=settings]").filter((e) => vis(e) && e.scrollHeight > e.clientHeight + 40).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (m) m.scrollTop = 1e6; });
      await step("章節", async () => { await press(".settings-back"); await nap(500); await go("subjects", "viewSubjects"); await chapter("選修化學", "氣體"); });
      await step("第 2 章第 1 組", async () => { await press(() => $("button.enter-ch-btn", $$("#chapterGrid article").find((a) => /氣體/.test(a.textContent)))); await inView("viewWorkspace"); await until(() => cards().length, "cards"); await noTour(); });
      await step("解題思路和箭頭", async () => { $('[data-assist-toggle="hint"]', cards()[0]).click(); });
      await step("選擇題答錯看詳解", async () => { const c = cards().find((x) => $("[data-reveal-confirm]", x)); await answer(c, false); c.scrollIntoView(); });
      await step("詳解中段", async () => { const p = $$("[data-sol-panel]").find(vis); p.scrollIntoView(); });
      await step("目錄", async () => { await press(".ws-nav-toc"); });
      await step("第 3 章手寫題", async () => { $("#conceptDrawer .btn.icon-only, #conceptDrawer [aria-label*=關閉]")?.click(); await nap(400); $("#conceptDrawer").classList.remove("open"); await back("viewChapters"); await press(() => $("button.enter-ch-btn", $$("#chapterGrid article").find((a) => /液態/.test(a.textContent)))); await inView("viewWorkspace"); await until(() => cards().length, "cards"); await nap(1200); });
      await step("手寫題自評答錯", async () => { let c = cards().find((x) => !$("[data-reveal-confirm]", x)); for (let i = 0; !c && i < 8; i += 1) { const f = cards()[0].dataset.qid; byText("#wsNextSet button", "下一組")().click(); await until(() => cards()[0]?.dataset.qid !== f, "next"); await nap(900); c = cards().find((x) => !$("[data-reveal-confirm]", x)); } $('.q-footer [data-action="reveal"]', c).click(); await nap(900); await press(() => $('[data-action="self-grade"][data-result="wrong"]', c)); await nap(1500); });
      await step("錯題本有題目", async () => { await back("viewSubjects"); await go("mistakes", "viewFilter"); });
      await step("從錯題本練習", async () => { await press("#startFilteredPracticeBtn"); await nap(700); if (dialog()) { say("     問的話：" + dialog().innerText.replace(/\s+/g, " ")); $("[data-ui-ok]").click(); } await inView("viewWorkspace"); await until(() => cards().length, "cards"); await nap(900); });
      await step("開新空白重練", async () => { await press(() => $$('[data-action="new-retry"]').find(vis)); await nap(1500); if (dialog()) { say("     問的話：" + dialog().innerText.replace(/\s+/g, " ")); $("[data-ui-ok]").click(); await nap(1500); } });
      await step("重練答對", async () => { const c = cards().find((x) => $("[data-reveal-confirm]", x)); await answer(c, true); const t = await until(() => /訂正成功/.test($("#toastText")?.textContent || "") && $("#toastText").textContent, "訂正成功 toast", 6000).catch(() => ""); ok("訂正成功的代幣當場就說", Boolean(t), t); c.scrollIntoView(); });
      await step("標記已攻克之後的錯題本", async () => { await press(() => $$('[data-action="mastered"]').find(vis)); await nap(500); await back("viewFilter"); });
      await step("篩選沒有結果", async () => { await back("viewSubjects"); await press("#subFilterCard"); await inView("viewFilter"); byText("#filterPanel .chip", "多選題")()?.click(); await nap(200); byText("#filterPanel .chip", "已攻克")()?.click(); await nap(300); });
      await step("模擬考列表", async () => { await back("viewSubjects"); await go("exams", "viewExams"); });
      await step("考 B 卷", async () => { await press(() => $("[data-start-exam]", $$("#examsGrid article").find((x) => /模擬卷 B/.test(x.textContent)))); await inView("viewExamPaper"); await noTour(); });
      await step("暫停", async () => { const slides = $$("#examDocStack .exam-q-slide"); $(".opt-btn", slides[0]).click(); await press(() => $("#examPauseBtn") || $("#examTimerPill") || byText("#viewExamPaper button", "暫停")(), "pause"); });
      await step("繼續、沒寫完就交卷", async () => { await press("#examResumeBtn"); await nap(400); await press("#examSubmitBtn"); await until(dialog, "question"); say("     問的話：" + dialog().innerText.replace(/\s+/g, " ")); });
      await step("成績頁", async () => { $("[data-ui-ok]").click(); await until(() => $("#examDocStack .opt-btn.correct, #examDocStack .opt-btn.missed-correct"), "marked", 30000); await nap(1500); });
      await step("題號圓點", async () => { const w = $("#examPageDots"), d = $(".ws-dot.active", w), r = d.getBoundingClientRect(), R = w.getBoundingClientRect(); ok("圓點外圈沒有被切掉", r.top - 4 >= R.top && r.bottom + 4 <= R.bottom, `${Math.round(r.top - R.top)} / ${Math.round(R.bottom - r.bottom)}，列高 ${Math.round(w.parentElement.getBoundingClientRect().height)}`); });
      await step("成績頁一題的詳解", async () => { const b = byText("#examDocStack button", "展開詳解")(); b.click(); b.scrollIntoView(); });
      await step("成績頁最下面", async () => { scrollTo(0, 1e7); });
      await step("成績頁到錯題本", async () => { scrollTo(0, 0); await press(byText("#viewExamPaper button", "前往錯題本")); await inView("viewFilter"); });
      await step("有紀錄的考卷列表", async () => { await back("viewSubjects").catch(() => {}); if (view() !== "viewSubjects") await go("subjects", "viewSubjects"); await go("exams", "viewExams"); $$("#examsGrid details").forEach((d) => { d.open = true; }); });
      await step("有紀錄的個人資料", async () => { await go("profile", "viewProfile"); });
      await step("個人資料下半", async () => { scrollTo(0, 1e7); });
      await step("有上次進度的首頁", async () => { scrollTo(0, 0); await go("subjects", "viewSubjects"); });
      await step("同步狀態", async () => { await press(() => $$(".sync-pill").find(vis)); });
      await step("斷網的首頁", async () => { document.body.click(); window.__DRY_OFFLINE__ = true; Object.defineProperty(navigator, "onLine", { value: false, configurable: true }); window.dispatchEvent(new Event("offline")); await nap(1500); });
      await step("斷網開單字", async () => { await go("vocab", "viewVocab"); await nap(1500); });
      await step("斷網寫題目", async () => { await go("subjects", "viewSubjects"); await chapter("選修化學", "氣體"); await press(() => $("button.enter-ch-btn", $$("#chapterGrid article").find((a) => /氣體/.test(a.textContent)))); await inView("viewWorkspace"); await until(() => cards().length, "cards"); await nap(900); const c = cards().filter((x) => $("[data-reveal-confirm]", x) && !$("[data-sol-panel]:not(.hidden)", x)).pop(); $(".opt-btn", c)?.click(); await nap(1200); });
      await step("恢復連線", async () => { window.__DRY_OFFLINE__ = false; Object.defineProperty(navigator, "onLine", { value: true, configurable: true }); window.dispatchEvent(new Event("online")); await nap(7000); });
      if (par.get("out") === "1") await step("登出", async () => { await back("viewSubjects"); await press(() => $$(".app-menu-btn").find(vis)); await nap(300); await press("#appDrawer .logout-btn"); await nap(1500); if (dialog()) { say("     問的話：" + dialog().innerText.replace(/\s+/g, " ")); $("[data-ui-ok]").click(); await nap(2500); } });
    },
    // The back gesture: history.back() is what a back swipe does. ?as=1&run=back
    async back() {
      await home();
      const pos = () => Number(history.state?.qbDepth) || 0, deep = () => window.BackGesture.depth();
      const touch = async () => { document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" })); await nap(150); };
      const settled = async (label, v, n) => { await nap(1500); ok(label, view() === v && pos() === n && deep() === n, `${view()} 紀錄 ${pos()} 層 ${deep()}`); await touch(); };
      const back = async (label, v, n) => { history.back(); await until(() => view() === v && deep() === n, label, 8000).catch(() => {}); await settled(label, v, n); };
      const skip = () => { const x = byText("button", "略過")(); if (x) x.click(); };
      const openPractice = async () => { const a = await chapter("選修化學", "氣體"); await settled("章節頁", "viewChapters", 1); await press(() => $("button.enter-ch-btn", a)); await inView("viewWorkspace"); await until(() => $$("#questionDocStack .q-doc-item .opt-btn").length, "cards"); await nap(1200); skip(); await settled("題目頁", "viewWorkspace", 2); };
      skip(); await settled("首頁：沒有東西可以退", "viewSubjects", 0);
      await press(() => $$(".app-menu-btn").find(vis)); await nap(300); ok("打開選單：多一層", pos() === 1, pos());
      await back("往回：選單收起來", "viewSubjects", 0);
      window.AppSettings.open(); await nap(300); ok("設定頁打開：一層", pos() === 1 && deep() === 1, `${pos()} ${deep()}`);
      await back("往回：關掉設定頁", "viewSubjects", 0);
      await openPractice();
      const card = $$("#questionDocStack .q-doc-item").find((c) => $(".opt-btn", c) && cat().byQuestionId.get(c.dataset.qid)?.answer_keys?.length), qid = card.dataset.qid;
      pick(card, ["A"]); await nap(300);
      const cv = $$("canvas", card).filter(vis).sort((x, y) => y.offsetHeight - x.offsetHeight)[0]; cv.scrollIntoView({ block: "center" }); await nap(300);
      const r = cv.getBoundingClientRect(), ev = (t, x, y, b) => cv.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "pen", isPrimary: true, clientX: r.left + x, clientY: r.top + y, pressure: b ? 0.5 : 0, buttons: b, button: t === "pointermove" ? -1 : 0 }));
      ev("pointerdown", 60, 40, 1); for (let i = 1; i < 12; i += 1) { ev("pointermove", 60 + i * 6, 40 + (i % 3) * 5, 1); await nap(10); } ev("pointerup", 130, 45, 0);
      history.back(); await nap(1600); ok("剛寫完字就碰到邊緣：留在題目上", view() === "viewWorkspace", `${view()} ${pos()}`); await touch(); ok("碰一下以後又可以往回", pos() === 2, pos());
      await press(() => $$("#viewWorkspace button").find((b) => vis(b) && (/目錄/.test(b.textContent) || b.matches(".ws-nav-toc")))); await nap(400); ok("打開目錄：三層", pos() === 3, pos());
      await back("往回：只收目錄", "viewWorkspace", 2);
      if (vis($("#dockCalc"))) { $("#dockCalc").click(); await nap(300); await back("往回：只收計算機", "viewWorkspace", 2); ok("計算機收了", !window.Calculator.isOpen()); }
      await back("往回：題目回到章節", "viewChapters", 1);
      await nap(2500);
      const row = JSON.stringify((await db("select * from question_attempts where question_id=$1", [qid]))[0] || null);
      ok("筆跡和選的答案都存了", /"A"/.test(row) && /points|pts|\[\[/.test(row), row.slice(0, 130));
      await back("往回：章節回到首頁", "viewSubjects", 0);
      history.forward(); await nap(1800); ok("往前滑：沒有事", view() === "viewSubjects" && pos() === 0, `${view()} ${pos()}`);
      await chapter("選修化學", "氣體"); await nap(300); await press("#backToSubjectsBtn"); await inView("viewSubjects"); await settled("按畫面上的返回，紀錄也跟著少", "viewSubjects", 0);
      await chapter("選修化學", "氣體"); await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams"); await settled("模擬考列表", "viewExams", 1);
      const ex = () => $$("#examsGrid article").find((x) => /模擬卷 A/.test(x.textContent));
      await press(() => $("[data-start-exam]", ex())); await inView("viewExamPaper"); await until(() => $$("#examDocStack .opt-btn").length, "paper"); await settled("考卷", "viewExamPaper", 2);
      $("#examDocStack .opt-btn:not([data-subq-id])").click(); await nap(300);
      history.back(); await until(dialog, "leave question", 5000); await nap(1500); ok("考到一半往回：先問", view() === "viewExamPaper" && /先離開/.test(dialog().textContent), dialog().innerText.replace(/\s+/g, " "));
      history.back(); await nap(1600); ok("再往回一次：等於繼續作答", view() === "viewExamPaper" && !dialog(), `${view()} ${pos()}`); await touch(); ok("還是兩層", pos() === 2, pos());
      await press("#examClockPill"); await nap(400); ok("暫停：三層", pos() === 3, pos()); await back("往回：繼續作答", "viewExamPaper", 2); ok("時間繼續走", !vis($("#examPauseOverlay")));
      history.back(); await until(dialog, "leave question", 5000); await nap(300); $("[data-ui-ok]").click(); await inView("viewExams"); await settled("存好並離開", "viewExams", 1);
      ok("考卷留著，可以繼續", /繼續上次測驗/.test(ex().textContent));
      const fromChapter = window.__MOCK_EXAM__.lobbyOriginView === "chapters";
      await back("往回：離開列表", fromChapter ? "viewChapters" : "viewSubjects", fromChapter ? 1 : 0);
      if (fromChapter) await back("往回：首頁", "viewSubjects", 0);
      await press(() => $$("#viewSubjects .avatar-menu-btn").find(vis)); await nap(200); await press("#avatarMenuProfileBtn"); await inView("viewProfile"); await settled("個人資料", "viewProfile", 1); await back("往回：首頁", "viewSubjects", 0);
      await chapter("選修化學", "氣體"); await nap(400); await touch(); const p0 = pos(); await window.BackGesture.leave(); ok("更新前：紀錄先收到最底", p0 === 1 && pos() === 0, `${p0} → ${pos()}`);
      await nap(5600); ok("新版沒開成：返回還能用", pos() === 1, pos()); await back("往回：首頁", "viewSubjects", 0);
    },
    // Teacher: menu, half-typed text. ?as=9&run=backt
    async backt() {
      await home();
      const pos = () => Number(history.state?.qbDepth) || 0, deep = () => window.BackGesture.depth();
      const touch = async () => { document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" })); await nap(150); };
      const sk = byText("button", "略過")(); if (sk) sk.click();
      await press(() => $$(".app-menu-btn").find(vis)); await nap(300); await press('[data-go="admin"]'); await inView("viewAdmin"); await nap(2500); await touch();
      ok("後台：一層", pos() === 1 && deep() === 1, `${pos()} ${deep()}`);
      await press("#mobileMenuBtn"); await nap(300); ok("後台選單：兩層", pos() === 2, pos()); history.back(); await nap(1500); ok("往回：只收選單", view() === "viewAdmin" && deep() === 1, deep()); await touch();
      await press("#mobileMenuBtn"); await press('[data-tab="questions"]'); await until(() => $("#qbSearchInput"), "question manager"); await nap(800);
      const edit = async () => { await press(() => $$("#adminContent button").find((b) => vis(b) && /編輯/.test(b.textContent)), "edit"); await until(() => $("#questionEditorModal").classList.contains("open"), "editor"); await nap(500); };
      const isEd = () => $("#questionEditorModal").classList.contains("open");
      await edit(); history.back(); await nap(1500); ok("沒改過：直接關掉編輯", !isEd() && !dialog()); await touch();
      await edit(); const t = $("#questionEditorModal textarea") || $("#questionEditorModal input[type=text]"); t.value += "x"; t.dispatchEvent(new Event("input", { bubbles: true })); await touch();
      history.back(); await until(dialog, "question", 5000); ok("改到一半：先問", isEd(), dialog().innerText.replace(/\s+/g, " ")); $("[data-ui-cancel]").click(); await touch(); await nap(1500); ok("繼續編輯：字還在", isEd() && t.value.endsWith("x"));
      history.back(); await until(dialog, "question", 5000); $("[data-ui-ok]").click(); await nap(1500); ok("關掉", !isEd()); await touch();
      const q = $("#qbSearchInput"); if (q) q.value = "氣體";
      history.back(); await nap(1800); ok("後台往回：練習首頁（搜尋框的字不算）", view() === "viewSubjects" && !dialog() && pos() === 0, `${view()} ${pos()}`);
    },
    // 題庫管理 > 匯入題庫 JSON, twice. ?as=9&reset=1&run=importer
    async importer() {
      await home();
      const toastText = () => $("#toastText")?.textContent || "";
      const one = cat().questions.find((q) => q.id === "ch2_gas_q01") || cat().questions.find((q) => q.answer_keys?.length);
      const file = (word) => {
        const mk = (n) => { const q = { ...one, id: "imp_q" + n, chapter_id: "imp_c", row_id: "imp_r", sort_order: n, stem_html: `${word} $x^2+${n}$`, review_status: "draft", is_exam_only: false }; ["updated_at", "created_at", "reviewed_at", "legacy_chapter_id", "legacy_question_no"].forEach((k) => delete q[k]); return q; };
        return { subjects: [{ id: "imp_s", title: "匯入科目", is_active: true, grant_new_students: false, sort_order: 50 }], chapters: [{ id: "imp_c", subject_id: "imp_s", code: "第 1 章", title: "匯入的章節", is_active: true, sort_order: 1 }],
          concept_rows: [{ id: "imp_r", chapter_id: "imp_c", title: "匯入的觀念", cat_id: 1, cat_short: "匯入", summary: "", is_active: true, sort_order: 1, subject_id: "imp_s" }], questions: [mk(1), mk(2), mk(3)] };
      };
      const choose = (b) => { const i = $("#seedImportFileInput"), dt = new DataTransfer(); dt.items.add(new File([JSON.stringify(b)], "x.json", { type: "application/json" })); i.files = dt.files; i.dispatchEvent(new Event("change")); };
      await press(() => $$(".app-menu-btn").find(vis)); await nap(300); await press('[data-go="admin"]'); await inView("viewAdmin"); await nap(1500);
      if (!vis($('[data-tab="questions"]'))) await press("#mobileMenuBtn"); await press('[data-tab="questions"]'); await until(() => $("#qbSearchInput"), "question manager"); await nap(500);
      const st = async () => (await db("select id, review_status, stem_html from questions where id like 'imp_%' order by id")).map((r) => r.id.slice(-1) + r.review_status[0] + r.stem_html.slice(0, 3)).join(" ");
      choose(file("第一版"));
      await until(() => /已匯入 3 題/.test(toastText()), "first import", 40000);
      ok("第一次匯入：不用多問，3 題試寫", (await st()) === "1d第一版 2d第一版 3d第一版", toastText());
      await window.__SYNC__.setQuestionReview(["imp_q1", "imp_q2"], "published");
      $("#toastText").textContent = "";
      choose(file("第二版")); await until(dialog, "question"); say("     問的話：" + dialog().innerText.replace(/\s+/g, " "));
      await stopAt("dialog");
      $("[data-ui-cancel]").click(); await nap(800);
      ok("按「先不要匯入」：什麼都沒變", (await st()) === "1p第一版 2p第一版 3d第一版", await st());
      choose(file("第二版")); await until(dialog, "question"); $("[data-ui-ok]").click();
      await until(() => /已匯入 3 題/.test(toastText()), "second import", 40000);
      ok("再匯入一次：內容換了，已發行的沒有變回試寫", (await st()) === "1p第二版 2p第二版 3d第二版", toastText());
    },
    // The student before anything is published: ?as=1&drafts=1&reset=1&run=closed
    async closed() {
      await home();
      await chapter("選修化學", "氣體");
      const all = $$("#chapterGrid article h3").map((h) => h.textContent.trim());
      ok("學生看不到還沒打開的章節和備用", !all.some((t) => /新的章節|暫時移出/.test(t)), all.join("、"));
      await press(byText("#viewChapters button", "本科模擬考卷")); await inView("viewExams"); await nap(500);
      const names = $$("#examsGrid article h3").map((h) => h.textContent.trim());
      ok("學生看不到還沒打開的考卷", !names.some((n) => /新章節|現成題目/.test(n)), names.join("、"));
      ok("題庫裡也沒有這些題目", !cat().questions.some((q) => /^dr_|spare/.test(q.id + q.chapter_id)), cat().questions.length);
    }
  };
  window.addEventListener("load", async () => {
    const t0 = Date.now();
    try { if (!RUNS[name]) throw new Error("no run called " + name); await RUNS[name](); } catch (e) { if (e?.stop) return; bad += 1; say("STOPPED " + (e?.stack || e)); }
    const log = (window.__DRY_LOG__ || []).filter((l) => !/^(req|busy)$/.test(l.kind) && !/ResizeObserver loop/.test(l.x)).slice(-12);
    say(`-- log`); log.forEach((l) => say(`${l.at} ${l.kind}: ${l.x.slice(0, 220)}`));
    say(`formulas on screen: ${$$(".katex").length}, broken ${$$(".katex-error, .formula-broken").length}`);
    const p = document.createElement("section"); p.id = "dryOut"; p.style.cssText = "position:fixed;left:0;right:0;bottom:0;max-height:100vh;z-index:2147483647;background:#fff;color:#111;font:12px/1.4 monospace;overflow:auto;white-space:pre-wrap;padding:8px;border-top:3px solid #111" + (lines.length > 50 ? ";font-size:9.5px;line-height:1.3;columns:2;word-break:break-all" : "");
    for (const l of [`RUN ${name}: ${bad ? bad + " BAD" : "all OK"}, ${Math.round((Date.now() - t0) / 1000)} s, ${innerWidth}x${innerHeight}`, ...lines, "RUN DONE"]) { const d = document.createElement("p"); d.style.margin = 0; d.textContent = l; p.appendChild(d); }
    // Only the result is read out by a test tool; the app stays on screen for a picture.
    [...document.body.children].forEach((e) => e.setAttribute("aria-hidden", "true"));
    document.body.appendChild(p);
  });
})();
