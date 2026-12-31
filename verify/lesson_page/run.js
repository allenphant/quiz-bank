/*
 * 教學區接進 App 的測試：node verify/lesson_page/run.js（要有 Chrome，不用裝套件，約 50 秒）
 * 真正的 App、真正的 Chrome，題目和教學內容是編的（made_up.js），雲端是假的（fake_supabase.js）。
 * 筆是 Chrome 模擬的，不是 iPad 上的 Apple Pencil。
 */
const { launch, sleep } = require("./browser.js");
const madeUp = require("./made_up.js");
let bad = 0;
const ok = (name, v, got = "") => { if (!v) bad += 1; console.log(`${v ? "ok  " : "FAIL"} ${name}${v ? "" : `  (${JSON.stringify(got)})`}`); };

(async () => {
  const p = await launch();
  const view = () => p.eval(() => document.querySelector(".view-screen.active")?.id);
  const cloud = () => p.eval(() => { const r = __FAKE__.tables.lesson_ink[0]; return r ? Object.fromEntries(Object.entries(r.ink.areas).map(([k, a]) => [k, a.strokes.length])) : null; });
  const inked = (id) => p.eval((i) => __SYNC__.lessons.docs.get("L1")?.ink.areas[i]?.strokes.length || 0, id);
  const drawn = (part) => p.eval((s) => { const c = document.querySelector(`[data-ls-ink="${s}"] canvas`); if (!c?.width) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n += 1; return n; }, part);
  const part = (id) => `#viewLesson [data-ls-ink="${id}"]`;
  const saved = () => p.until("存好", () => __SYNC__.lessons.dirty.size === 0);
  const toChapters = async () => { await p.click(".enter-sub-btn"); await p.until("章節頁", () => document.querySelector("#viewChapters.active")); };
  const lessonReady = () => p.until("教學區", () => document.querySelector("#viewLesson.active .ls-page") && document.querySelector("#viewLesson .ls-canvas"));
  const openL1 = async () => { await toChapters(); await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]'); await lessonReady(); };
  const depth = () => p.eval(() => [history.state?.qbDepth || 0, BackGesture.depth()]);
  try {
    await p.size(1180, 820);

    // ---- 學生
    p.world.role = "student"; p.world.tables = madeUp();
    await p.start(); await toChapters();
    await p.until("按鈕", () => !document.querySelector("[data-lesson-ch]").classList.contains("hidden"));
    ok("學生：章節卡有教學區按鈕，只算已發行的", (await p.text("[data-lesson-ch]")) === "教學區（1）", await p.text("[data-lesson-ch]"));
    await p.click("[data-lesson-ch]");
    ok("學生：單元清單只有已發行的單元", (await p.eval(() => [...document.querySelectorAll("#drawerBody [data-open-lesson]")].map((b) => b.dataset.openLesson).join())) === "r1");
    ok("目錄只抓四個欄位，內容打開才抓", await p.eval(() => { const l = __FAKE__.log.filter((x) => x.table === "lessons"); return l.length > 0 && l.every((x) => x.cols === "id, row_id, title, review_status"); }));
    // A draft that got onto the list anyway (an old copy on the device): still not shown.
    await p.eval(() => { const l = __SYNC__.lessons; l.setList([...l.lessons, { id: "L2", row_id: "r2", title: "草稿標題不能給學生看到", review_status: "draft" }]); document.getElementById("closeDrawerBtn").click(); });
    ok("學生：草稿就算在清單裡也沒有按鈕、沒有標題", (await p.text("[data-lesson-ch]")) === "教學區（1）" && !(await p.eval(() => { const d = document.documentElement.cloneNode(true); d.querySelectorAll("script").forEach((s) => s.remove()); return d.outerHTML.includes("草稿標題不能給學生看到"); })));
    await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]'); await lessonReady();
    ok("學生：題目按鈕不含草稿題", (await p.eval(() => [...document.querySelectorAll("[data-ls-question]")].map((b) => b.textContent).join())) === "第 2 題,第 3 題");
    ok("學生：沒有試寫標記", !(await p.visible("#lessonDraftBadge")));

    // ---- 老師：入口
    p.world.role = "teacher"; p.world.tables = madeUp();
    await p.start(); await toChapters();
    await p.until("按鈕", () => !document.querySelector("[data-lesson-ch]").classList.contains("hidden"));
    ok("老師：看得到草稿，標試寫", (await p.text("[data-lesson-ch]")) === "教學區（2） 試寫" || (await p.text("[data-lesson-ch]")) === "教學區（2）試寫", await p.text("[data-lesson-ch]"));
    await p.click(".enter-ch-btn"); await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    ok("做題頁：這個單元有教學區按鈕", await p.visible("#wsLessonBtn"));
    ok("工具列在題目頁", await p.eval(() => document.getElementById("pencilBarWrap").parentNode.id === "viewWorkspace"));
    const order = () => p.eval(() => [...document.getElementById("viewWorkspace").children].map((e) => e.id || e.className).join());
    const orderBefore = await order();
    await p.click("#openDrawerBtn");
    ok("目錄：有教學區的單元才有按鈕", (await p.eval(() => [...document.querySelectorAll("#drawerBody [data-open-lesson]")].map((b) => b.dataset.openLesson).join())) === "r1,r2");
    await p.click('[data-jump-row="2"]');
    await p.until("單元三", () => /單元三/.test(document.getElementById("wsSub").textContent));
    ok("沒有教學區的單元：沒有按鈕", !(await p.visible("#wsLessonBtn")));
    await p.click("#openDrawerBtn"); await p.click('#drawerBody [data-open-lesson="r2"]'); await lessonReady();
    ok("從目錄打開草稿：標題列標試寫", await p.visible("#lessonDraftBadge"));
    ok("從題目打開：返回寫「題目」", (await p.text("#lessonBackLabel")) === "題目");
    await p.back();
    ok("往回滑：回到原來那個單元的題目", (await view()) === "viewWorkspace" && /單元三/.test(await p.text("#wsSub")), await p.text("#wsSub"));
    await p.click("#wsBackBtn");
    ok("再返回：回章節", (await view()) === "viewChapters");

    // ---- 寫字、跳題、返回
    await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]'); await lessonReady();
    ok("工具列搬到教學區，計算機不出現", (await p.visible("#viewLesson #pencilDock")) && !(await p.visible("#dockCalc")));
    ok("還沒寫字：不會去存", (await cloud()) === null);
    await sleep(300);
    ok("返回層數：首頁、章節、教學區", String(await depth()) === "2,2", await depth());
    await p.pen(part("s1.b1"));
    ok("筆寫得上去", (await inked("s1.b1")) === 1 && (await drawn("s1.b1")) > 20, [await inked("s1.b1"), await drawn("s1.b1")]);
    const at = await p.eval(() => { const e = document.querySelector('#viewLesson [data-ls-ink="s1.b1"]'), s = e.getBoundingClientRect().width / e.offsetWidth, q = __SYNC__.lessons.docs.get("L1").ink.areas["s1.b1"].strokes[0].pts[0]; return [s, q.nx * e.offsetWidth * s, q.y * s]; });
    ok("頁面放大時，筆跡落在筆尖的位置", at[0] > 1.2 && Math.abs(at[1] - 40) < 2 && Math.abs(at[2] - 14) < 2, at);
    await p.click("#viewLesson [data-ls-fold]");
    await p.pen(part("s1.b2.a"));
    await saved();
    ok("自動存到雲端，每一塊分開", JSON.stringify(await cloud()) === '{"s1.b1":1,"s1.b2.a":1}', await cloud());
    await p.pen(part("s1.b1"), { type: "mouse", y: 30 }); await p.click("#dockUndo"); await sleep(700); // 復原 is handed over a moment later
    ok("復原", (await inked("s1.b1")) === 1, await inked("s1.b1"));
    await p.click("#dockRedo"); await sleep(300); ok("重做", (await inked("s1.b1")) === 2); await p.click("#dockUndo"); await sleep(700);
    await p.click('#pencilDock [data-tool="eraser"]'); await p.pen(part("s1.b2.a"));
    ok("橡皮擦", (await inked("s1.b2.a")) === 0, await inked("s1.b2.a"));
    await p.click('#pencilDock [data-tool="highlighter"]'); await p.pen(part("s1.b2.a"));
    ok("螢光筆", await p.eval(() => __SYNC__.lessons.docs.get("L1").ink.areas["s1.b2.a"].strokes[0].tool === "highlighter"));
    await p.click('#pencilDock [data-tool="pen"]');
    await p.click("#dockFinger");
    ok("手指書寫：每一塊都打開", await p.eval(() => [...document.querySelectorAll("#viewLesson .ls-ink")].every((e) => e.classList.contains("finger-draw-on"))));
    await p.click("#dockFinger");
    const tall = await p.eval(() => document.getElementById("lessonHost").offsetHeight);
    await p.click("#dockExpand"); await sleep(150);
    ok("加大空白：多一塊，頁面跟著長", (await p.eval(() => document.getElementById("lessonHost").offsetHeight)) > tall + 100);
    await p.click("#dockClear");
    ok("清除先問", /清除這個單元的筆跡/.test(await p.text(".ui-dialog-layer")), await p.text(".ui-dialog-layer"));
    await p.eval(() => [...document.querySelectorAll(".ui-dialog-layer button")].find((b) => b.textContent.trim() === "清除").click()); await sleep(200);
    ok("清除整個單元", (await inked("s1.b1")) + (await inked("s1.b2.a")) === 0);
    await p.click("#dockUndo"); await sleep(700);
    ok("一次復原全部回來", (await inked("s1.b1")) === 1 && (await inked("s1.b2.a")) === 1);

    await p.eval(() => document.querySelector("[data-ls-question]").scrollIntoView({ block: "center" })); await sleep(100);
    const y = await p.eval(() => scrollY);
    await p.click('[data-ls-question="q3"]'); await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    await sleep(500);
    ok("題目按鈕：跳到那一題", (await p.eval(() => document.querySelector("#wsPageDots .page-dot.active").dataset.pidx)) === "2");
    ok("題目頁的返回寫「教學區」，工具列跟著過來", (await p.text("#wsBackLabel")) === "教學區" && (await p.visible("#viewWorkspace #pencilDock")));
    ok("工具列回到題目頁原來的位置", (await order()) === orderBefore, [orderBefore, await order()]);
    ok("返回層數多一層", String(await depth()) === "3,3", await depth());
    await p.back(); await p.until("教學區", () => document.querySelector("#viewLesson.active"));
    ok("往回滑：回到教學區原來的位置，答案還開著", Math.abs((await p.eval(() => scrollY)) - y) < 6 && (await p.visible(part("s1.b2.a"))), [y, await p.eval(() => scrollY)]);
    await p.pen(part("s1.b1"), { y: 34 });
    ok("回來以後還能寫", (await inked("s1.b1")) === 2);
    await p.click('[data-ls-question="q2"]'); await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    await p.click("#wsLessonBtn"); await p.until("教學區", () => document.querySelector("#viewLesson.active"));
    await p.click("#lessonBackBtn");
    ok("題目和教學區來回按，返回還是出得去", (await view()) === "viewChapters", await view());
    await sleep(1500);
    ok("回到章節後層數正確", String(await depth()) === "1,1", await depth());
    await p.back(); ok("再往回：首頁", (await view()) === "viewSubjects");

    // ---- 兩指放大以後寫
    await p.click(".enter-sub-btn"); await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]'); await lessonReady();
    const touch = (type, pts) => p.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    await touch("touchStart", [[500, 400], [600, 400]]);
    for (let i = 1; i <= 8; i++) { await touch("touchMove", [[500 - i * 8, 400], [600 + i * 8, 400]]); await sleep(16); }
    await touch("touchEnd", []); await sleep(700);
    const n = await inked("s1.b1");
    const X = await p.eval(() => 300 - document.querySelector('#viewLesson [data-ls-ink="s1.b1"]').getBoundingClientRect().left); // a place on the screen
    await p.pen(part("s1.b1"), { x: X, y: 40 });
    const zoomed = await p.eval(() => { const e = document.querySelector('#viewLesson [data-ls-ink="s1.b1"]'), s = e.getBoundingClientRect().width / e.offsetWidth, k = __SYNC__.lessons.docs.get("L1").ink.areas["s1.b1"].strokes.at(-1).pts[0]; return [s, k.nx * e.offsetWidth * s, k.y * s]; });
    ok("兩指放大以後，筆跡還是落在筆尖", (await inked("s1.b1")) === n + 1 && zoomed[0] > 1.6 && Math.abs(zoomed[1] - X) < 3 && Math.abs(zoomed[2] - 40) < 3, zoomed);
    await p.click("#lessonZoomResetPill"); await sleep(500); await p.click("#dockUndo"); await sleep(400);
    await p.click("#lessonBackBtn");

    // ---- 重開
    await saved(); const before = JSON.stringify(await cloud());
    await p.start({ keep: true, wipe: true }); await openL1();
    ok("換一台（這台沒有存檔）重開：筆跡讀回來", (await inked("s1.b1")) === 2 && (await drawn("s1.b1")) > 20 && JSON.stringify(await cloud()) === before);

    await p.eval(() => sessionStorage.setItem("quiz_bank_reload_restore_v1", JSON.stringify({ view: "lesson", subjectId: "s1", lessonRow: "r1", at: Date.now() })));
    p.world.tables = await p.eval(() => __FAKE__.tables); await p.send("Page.reload"); await sleep(300); await lessonReady();
    ok("切換狀態列重新載入：回到教學區", (await view()) === "viewLesson" && (await inked("s1.b1")) === 2);
    await p.start({ keep: true, wipe: false }); await openL1();

    // ---- 離線、存檔失敗
    await p.eval(() => { __FAKE__.net.down = true; }); await p.pen(part("s2.b1.1")); await sleep(1200);
    ok("存檔失敗：筆跡留在畫面，算進待同步", (await inked("s2.b1.1")) === 1 && (await p.eval(() => __SYNC__.pendingCount)) === 1, await p.eval(() => __SYNC__.pendingCount));
    ok("存檔失敗：不能登出", (await p.eval(() => __SYNC__.signOut())) === false);
    await p.eval(() => { __FAKE__.net.down = false; }); // the network is back, but the device never says so
    await p.until("自己重試", () => __SYNC__.pendingCount === 0 && __FAKE__.tables.lesson_ink[0].ink.areas["s2.b1.1"]?.strokes.length === 1);
    await p.pen(part("s2.b1.1"), { y: 24 });
    await p.until("之後寫的", () => __FAKE__.tables.lesson_ink[0].ink.areas["s2.b1.1"].strokes.length === 2);
    ok("網路斷一下又好（沒有任何通知）：自己補傳，之後寫的也存得到", await p.eval(() => __SYNC__.lessons.dirty.size === 0 && __SYNC__.pendingCount === 0));
    await p.eval(() => { __FAKE__.net.down = true; }); await p.pen(part("s2.b1.1"), { y: 30 }); await sleep(900);
    await p.start({ keep: true, wipe: false }); // closed before it could upload
    await p.until("補傳", () => __FAKE__.tables.lesson_ink[0].ink.areas["s2.b1.1"]?.strokes.length === 3);
    ok("關掉 App 重開：自動補傳，沒有蓋掉其他筆跡", (await cloud())["s1.b1"] === 2, await cloud());
    await openL1();
    await p.eval(() => { __FAKE__.net.down = true; Object.defineProperty(navigator, "onLine", { get: () => window.__ONLINE__ !== false }); window.__ONLINE__ = false; dispatchEvent(new Event("offline")); });
    await p.click("#lessonBackBtn"); await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]'); await lessonReady();
    ok("離線：打開過的教學區還能看，筆跡也在", (await inked("s1.b1")) === 2 && (await drawn("s1.b1")) > 20);
    await p.pen(part("s1.b1"), { y: 6 });
    // meanwhile the other device writes on the same lesson
    await p.eval(() => { const r = __FAKE__.tables.lesson_ink[0]; r.ink = JSON.parse(JSON.stringify(r.ink)); r.ink.areas["s1.title"] = { strokes: [{ tool: "pen", color: "#2563eb", width: 2.4, pts: [{ nx: 0.4, y: 20 }, { nx: 0.5, y: 30 }] }] }; r.updated_at = __FAKE__.now(); });
    await p.eval(() => { __FAKE__.net.down = false; window.__ONLINE__ = true; dispatchEvent(new Event("online")); });
    await p.until("合併", () => __SYNC__.lessons.dirty.size === 0 && __FAKE__.tables.lesson_ink[0].ink.areas["s1.b1"].strokes.length === 3);
    ok("離線寫的和另一台寫的都在雲端", (await cloud())["s1.title"] === 1 && (await cloud())["s1.b1"] === 3, await cloud());
    await p.until("畫面換上", () => __SYNC__.lessons.docs.get("L1").ink.areas["s1.title"]?.strokes.length === 1);
    ok("另一台的筆跡也出現在畫面上", (await drawn("s1.title")) > 5 && (await inked("s1.b1")) === 3);
    ok("每一塊只有一張畫布", await p.eval(() => [...document.querySelectorAll("#viewLesson .ls-ink")].every((e) => e.querySelectorAll("canvas").length === 1)));

    // ---- 刪除未上傳暫存，教學區正開著
    await p.eval(() => { __FAKE__.net.fail = ["lesson_ink"]; }); await p.pen(part("s1.b1"), { y: 22 }); await sleep(1200);
    await p.eval(() => { __FAKE__.net.fail = []; document.getElementById("offlineClearBtn").click(); }); await sleep(200);
    await p.eval(() => [...document.querySelectorAll(".ui-dialog-layer button")].find((b) => b.textContent.trim() === "刪除").click()); await sleep(600);
    ok("刪除未上傳暫存：畫面換回雲端的筆跡", (await inked("s1.b1")) === 3 && (await drawn("s1.title")) > 5, await inked("s1.b1"));
    await p.pen(part("s2.b1.1"), { y: 20 }); await sleep(1200);
    ok("之後寫的照樣存得到", (await cloud())["s2.b1.1"] === 4, await cloud());

    // ---- 讀不到
    p.world.net = { fail: ["lesson_ink"] };
    await p.start({ keep: true, wipe: true }); await toChapters(); await p.click("[data-lesson-ch]"); await p.click('[data-open-lesson="r1"]');
    await p.until("重試", () => /筆跡載入失敗/.test(document.getElementById("lessonNote").textContent));
    await p.pen(part("s1.b1")); await sleep(900);
    ok("筆跡讀不到：看得到內容、寫不上去、雲端沒動", (await cloud())["s1.b1"] === 3 && !(await p.visible("#viewLesson .ls-canvas")));
    await p.eval(() => { __FAKE__.net.fail = []; }); await p.click("#lessonNote button"); await lessonReady();
    ok("按重試：筆跡回來", (await inked("s1.b1")) === 3 && !(await p.visible("#lessonNote")));
    p.world.net = { fail: ["lessons"] };
    await p.start({ keep: true, wipe: true }); await toChapters();
    await p.click(".enter-ch-btn"); await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    ok("教學區清單讀取失敗：題目照常，沒有按鈕，沒有錯誤", !(await p.visible("#wsLessonBtn")) && (await p.eval(() => __SYNC__.checkOnline() && !document.getElementById("appToast").classList.contains("error"))));
    p.world.net = { hold: { lessons: 2500 } };
    await p.start({ keep: true, wipe: true }); await toChapters();
    ok("教學區清單很慢：不擋住其他頁面", !(await p.visible("[data-lesson-ch]")) && (await view()) === "viewChapters");
    await p.until("按鈕", () => !document.querySelector("[data-lesson-ch]").classList.contains("hidden"));
    ok("清單到了按鈕自己出現", true);
    p.world.net = {};
    const saveTables = await p.eval(() => __FAKE__.tables);

    // ---- 還沒開放的章：章節和單元都沒開、題目和教學區都是草稿（新單元一開始的樣子）
    p.world.tables = madeUp();
    p.world.tables.chapters.forEach((c) => { c.is_active = false; }); p.world.tables.concept_rows.forEach((c) => { c.is_active = false; });
    p.world.tables.questions.forEach((q) => { q.review_status = "draft"; }); p.world.tables.lessons.forEach((l) => { l.review_status = "draft"; });
    await p.start(); await openL1(); await p.click('[data-ls-question="q2"]');
    await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    ok("老師：還沒開放的章，教學區和跳題都能用", (await p.text("#wsBackLabel")) === "教學區" && (await p.visible("#wsLessonBtn .badge")));
    p.world.role = "student"; await p.start({ keep: true, wipe: true }).catch(() => {});
    ok("學生：還沒開放的章，沒有教學區", await p.eval(() => __SYNC__.lessons.lessons.length === 0 && !document.querySelector("[data-lesson-ch]:not(.hidden)")));
    p.world.role = "teacher"; p.world.tables = saveTables;

    // ---- 看學員時、手機
    await p.start(); await p.until("清單", () => __SYNC__.lessons.lessons.length === 2);
    await p.eval(() => { __SYNC__.students = [{ id: "s9", display_name: "學員" }]; __SYNC__.viewingStudentId = "s9"; }); await toChapters();
    ok("批改學員時沒有教學區按鈕（筆跡是每個人自己的）", !(await p.visible("[data-lesson-ch]")));
    await p.size(390, 844);
    await p.start({ keep: true, wipe: true }); await openL1();
    ok("手機：閱讀版面，沒有工具列，不超出寬度", !(await p.visible("#pencilDock")) && (await p.eval(() => document.documentElement.scrollWidth <= 390 && document.querySelector(".ls-page").classList.contains("ls-read"))));
    await p.click("#lessonPaperBtn"); await sleep(200);
    ok("手機：按「手寫版面」出現筆跡和工具列", (await p.visible("#viewLesson #pencilDock")) && (await drawn("s1.b1")) > 5);
    await p.pen(part("s1.b1"), { dx: 30, dy: 3, y: 8 }); ok("手機：寫得上去", (await inked("s1.b1")) === 4, await inked("s1.b1"));
    await p.click("#lessonPaperBtn"); await p.click("#lessonBackBtn");
    await p.click(".enter-ch-btn"); await p.until("題目", () => document.querySelector("#viewWorkspace.active .q-card"));
    ok("手機：題目頁的教學區按鈕有字，頁面不超出寬度", /教學區/.test(await p.text("#wsLessonBtn")) && (await p.visible("#wsLessonBtn span")) && (await p.eval(() => document.documentElement.scrollWidth <= 390)));
    ok("沒有程式錯誤", (await p.eval(() => __ERR__.length)) === 0, await p.eval(() => __ERR__));
  } catch (err) {
    ok("測試跑完", false, err.message);
    console.log(await p.eval(() => [document.querySelector(".view-screen.active")?.id, window.__ERR__]).catch(() => ""));
  }
  await p.close();
  console.log(bad ? `${bad} 項不對` : "全部 ok");
  process.exit(bad ? 1 : 0);
})();
