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
  async function until(fn, what, ms = 20000) {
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
    const p = document.createElement("section"); p.id = "dryOut"; p.style.cssText = "position:fixed;left:0;right:0;bottom:0;max-height:100vh;z-index:2147483647;background:#fff;color:#111;font:12px/1.4 monospace;overflow:auto;white-space:pre-wrap;padding:8px;border-top:3px solid #111";
    for (const l of [`RUN ${name}: ${bad ? bad + " BAD" : "all OK"}, ${Math.round((Date.now() - t0) / 1000)} s, ${innerWidth}x${innerHeight}`, ...lines, "RUN DONE"]) { const d = document.createElement("p"); d.style.margin = 0; d.textContent = l; p.appendChild(d); }
    // Only the result is read out by a test tool; the app stays on screen for a picture.
    [...document.body.children].forEach((e) => e.setAttribute("aria-hidden", "true"));
    document.body.appendChild(p);
  });
})();
