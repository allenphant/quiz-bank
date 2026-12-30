// 「清除」的測試：在正式網站打開 verify/calculator/preview.html?check=clear（老師模式再加 &teacher=1）
// Runs in the real page with made-up Pencil and finger presses. Ink is counted from the canvas pixels.
(async () => {
  const out = [];
  const ok = (name, v, got) => out.push(`${v ? "ok  " : "FAIL"} ${name}${v ? "" : ` (${got})`}`);
  const $ = (s, r = document) => r.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let id = 500;
  const fire = (el, type, x, y, kind, pid) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: pid, pointerType: kind, isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, width: 10, height: 10, pressure: 0.5 }));
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const penTap = (el) => { const [x, y] = mid(el), pid = ++id; fire(el, "pointerdown", x, y, "pen", pid); fire(el, "pointerup", x, y, "pen", pid); };
  const items = [...document.querySelectorAll("#questionDocStack .q-doc-item")];
  const canvasOf = (sel, item) => $(sel + " canvas", item);
  const inked = (c) => { if (!c || !c.width || !c.height) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n += 1; return n; };
  const write = async (stageSel, item, dx = 60, atSel = null) => {
    const stage = $(stageSel, item), spot = atSel ? $(atSel, item) : stage;
    spot.scrollIntoView({ block: "center" }); await sleep(250);
    const r = spot.getBoundingClientRect(), x = r.left + dx, y = r.top + Math.min(r.height / 2, 60), pid = ++id;
    const el = document.elementFromPoint(x, y);
    if (!stage.contains(el)) throw new Error(`${stageSel} is covered by ${el?.className}`);
    fire(el, "pointerdown", x, y, "pen", pid);
    for (let i = 1; i < 14; i += 1) fire(el, "pointermove", x + i * 5, y + (i % 3) * 4, "pen", pid);
    fire(el, "pointerup", x + 70, y, "pen", pid);
    await sleep(200);
  };
  const box = () => $(".ui-dialog-layer");
  const title = () => $(".ui-dialog-title")?.textContent || "";
  const body = () => $(".ui-dialog-body")?.textContent || "";
  const answer = async (yes) => { $(yes ? "[data-ui-ok]" : "[data-ui-cancel]", box()).click(); await sleep(150); };
  const clearBtn = $("#dockClear"), undo = $("#dockUndo");
  const pressClear = async (kind = "pen") => { await sleep(500); if (kind === "pen") penTap(clearBtn); else clearBtn.click(); await sleep(200); };
  const teacher = Boolean(window.__SYNC__?.isViewingStudent());
  const word = teacher ? "紅筆批改" : "筆跡";
  try {
    const [q1, q2] = items;
    const main = canvasOf(".q-stage", q1);
    out.push(`${innerWidth}×${innerHeight} ${teacher ? "老師看學員" : "學生"}`);
    const base = inked(main);
    if (teacher) ok("the student's own ink is there", base > 20, base);
    await pressClear();
    ok("nothing to clear: it does not ask", !box());

    await write(".q-stage", q1, 60, ".q-pad");
    const drawn = inked(main);
    ok("the Pencil writes on question 1", drawn > base + 20, `${base} → ${drawn}`);
    await pressClear();
    ok("Pencil on 清除: it asks", Boolean(box()));
    ok("title says which question", title() === `清除第 1 題的${word}？`, title());
    ok("says 復原 brings it back", body().includes("復原"), body());
    if (teacher) ok("says the student's ink stays", body().includes("學員原本的筆跡不受影響"), body());
    ok("nothing is cleared before the answer", inked(main) === drawn, inked(main));
    out.push(`     ${title()} ${body().trim()}`);
    await answer(false);
    ok("取消 keeps the ink", !box() && inked(main) === drawn, inked(main));
    await pressClear("click");
    ok("a finger press asks too", Boolean(box()));
    ok("only one question at a time", document.querySelectorAll(".ui-dialog-layer").length === 1);
    await answer(true);
    ok("清除 clears it" + (teacher ? ", the student's ink stays" : ""), Math.abs(inked(main) - base) <= 2, `${base} → ${inked(main)}`);
    await sleep(500); undo.click(); await sleep(250);
    ok("復原 brings it back", Math.abs(inked(main) - drawn) <= 2, `${drawn} → ${inked(main)}`);
    await sleep(500); clearBtn.click(); clearBtn.click(); await sleep(200);
    await answer(false); await sleep(200);
    ok("two quick presses ask once", !box());

    // The panels go with the question (Allen, Dec 29: 清除 left the 基礎觀念 notes behind)
    const Ink = window.QuestionInkController;
    const n = (suffix = "", pre = "p:t1") => Ink.stageRegistry.get(pre + suffix)?.strokes.length ?? -1;
    const counts = (pre) => ["", "::concept", "::hint", "::sol"].map((x) => n(x, pre)).join();
    const dot = (kind) => !$(`[data-assist-note-dot="${kind}"]`, q1).classList.contains("hidden");
    const undoOnce = async () => { await sleep(500); undo.click(); await sleep(300); };
    const cc = canvasOf('[data-assist-ink="concept"]', q1), hc = canvasOf('[data-assist-ink="hint"]', q1);
    $('[data-assist-toggle="concept"]', q1).click(); await sleep(500);
    await write('[data-assist-ink="concept"]', q1, 40);
    $('[data-assist-toggle="hint"]', q1).click(); await sleep(500);
    await write('[data-assist-ink="hint"]', q1, 40);
    const c1 = inked(cc), h1 = inked(hc);
    ok("the Pencil writes on 基礎觀念 and 解題思路", c1 > 20 && h1 > 20 && dot("concept") && dot("hint"), `${c1} ${h1}`);
    await write(".q-stage", q1, 60, ".q-pad");
    const m1 = inked(main), s1 = n();
    await pressClear();
    ok("written on the question last: title says the question", title() === `清除第 1 題的${word}？`, title());
    ok("says 基礎觀念, 解題思路 and 詳解 go too", body().includes("基礎觀念、解題思路和詳解上的會一起清掉"), body());
    await answer(true);
    ok("基礎觀念 and 解題思路 are cleared with it", inked(cc) <= 2 && inked(hc) <= 2 && Math.abs(inked(main) - base) <= 2, `${inked(cc)} ${inked(hc)} ${base} → ${inked(main)}`);
    ok("the dots on the two buttons go away", !dot("concept") && !dot("hint"));
    await undoOnce();
    ok("one 復原 brings all of it back", Math.abs(inked(cc) - c1) <= 2 && Math.abs(inked(hc) - h1) <= 2 && Math.abs(inked(main) - m1) <= 2, `${c1},${h1},${m1} → ${inked(cc)},${inked(hc)},${inked(main)}`);
    await write('[data-assist-ink="concept"]', q1, 160);
    await pressClear();
    ok("written on 基礎觀念 last: still the whole question", title() === `清除第 1 題的${word}？`, title());
    await answer(true);
    ok("cleared the same way", counts() === "0,0,0,0", counts());
    await undoOnce();
    ok("復原 brings it back", counts() === `${s1},2,1,0`, `${s1},2,1,0 → ${counts()}`);
    $("#dockRedo").click(); await sleep(300);
    ok("重做 clears all of it again", counts() === "0,0,0,0", counts());
    await undoOnce();

    // Panels closed: their notes still go, and 復原 puts them back where they were
    $('[data-assist-close="concept"]', q1).click(); $('[data-assist-close="hint"]', q1).click(); await sleep(600);
    const noted = n("::concept");
    await pressClear(); await answer(true);
    ok("cleared while the panels are closed", counts() === "0,0,0,0", counts());
    await sleep(2500);
    const uid = teacher ? "s9" : "u1";
    const saved = () => { const a = (window.__QUIZ_MOCK__.attempts || []).find((x) => x.user_id === uid && x.question_id === "t1"); return (teacher ? a?.teacher_strokes : a?.strokes)?.length ?? -1; };
    ok("the saved answer has none of it left", saved() === 0, saved());
    $('[data-assist-toggle="concept"]', q1).click(); await sleep(500);
    ok("opened again: 基礎觀念 is empty", inked(cc) <= 2, inked(cc));
    $('[data-assist-close="concept"]', q1).click(); await sleep(500);
    await undoOnce();
    $('[data-assist-toggle="concept"]', q1).click(); await sleep(600);
    ok("復原 while closed: the notes are there when it opens", n("::concept") === noted && inked(cc) > 20 && !q1.querySelector(".ink-broken, .ink-broken-retry"), `${n("::concept")} ${inked(cc)}`);
    await sleep(2500);
    ok("and they are saved again", saved() === s1 + 3, `${saved()} / ${s1 + 3}`);

    // Notes on 基礎觀念 only, the question in use: used to do nothing at all
    await pressClear(); await answer(true);
    await write('[data-assist-ink="concept"]', q1, 40);
    scrollTo(0, document.body.scrollHeight); await sleep(700); scrollTo(0, 0); await sleep(700);
    await pressClear();
    ok("notes on 基礎觀念 only: it asks", Boolean(box()) && title().includes("第 1 題"), title());
    await answer(true);
    ok("and they are cleared", n("::concept") === 0, n("::concept"));

    // The notes on 詳解 go with the question too, wherever the last stroke was
    const sc = canvasOf(".sol-ink-stage", q1);
    await write(".q-stage", q1, 60, ".q-pad");
    $('.q-footer [data-action="reveal"]', q1).click(); await sleep(900);
    if ($("[data-sol-panel]", q1).classList.contains("hidden")) { $('[data-action="reveal-confirm"]', q1)?.click(); await sleep(900); }
    await write(".sol-ink-stage", q1, 200);
    const d1 = inked(sc);
    ok("the Pencil writes on 詳解", d1 > 20 && counts() === "1,0,0,1", `${d1} ${counts()}`);
    await pressClear();
    ok("written on 詳解 last: title says the question", title() === `清除第 1 題的${word}？`, title());
    ok("says 詳解 goes too", body().includes("詳解上的會一起清掉"), body());
    await answer(true);
    ok("written on 詳解 last: all of it is cleared", counts() === "0,0,0,0" && inked(sc) <= 2, `${counts()} ${inked(sc)}`);
    await undoOnce();
    ok("one 復原 brings all of it back, 詳解 too", counts() === "1,0,0,1" && Math.abs(inked(sc) - d1) <= 2, `${counts()} ${d1} → ${inked(sc)}`);
    $("#dockRedo").click(); await sleep(300);
    ok("重做 clears 詳解 again too", counts() === "0,0,0,0", counts());
    await undoOnce();
    await write(".q-stage", q1, 160, ".q-pad");
    await pressClear(); await answer(true);
    ok("written on the question last: 詳解 is cleared with it", counts() === "0,0,0,0" && inked(sc) <= 2, `${counts()} ${inked(sc)}`);
    await undoOnce();
    ok("and one 復原 brings 詳解 back with it", counts() === "2,0,0,1" && Math.abs(inked(sc) - d1) <= 2, `${counts()} ${d1} → ${inked(sc)}`);

    // 詳解 closed: its notes still go, and 復原 puts them back where they were
    $('.q-footer [data-action="reveal"]', q1).click(); await sleep(900);
    ok("詳解 is closed", $("[data-sol-panel]", q1).classList.contains("hidden"));
    await pressClear(); await answer(true);
    ok("詳解 is cleared while closed", counts() === "0,0,0,0", counts());
    await sleep(2500);
    ok("the saved answer has no 詳解 notes left", saved() === 0, saved());
    await undoOnce();
    await sleep(2500);
    ok("復原: 詳解 is saved again", counts() === "2,0,0,1" && saved() === 3, `${counts()} ${saved()}`);
    $('.q-footer [data-action="reveal"]', q1).click(); await sleep(900);
    ok("opened again: the notes on 詳解 are there", Math.abs(inked(sc) - d1) <= 2 && !q1.querySelector(".ink-broken, .ink-broken-retry"), `${d1} → ${inked(sc)}`);

    // Question 2 has its options below the writing area: one question, two canvases
    const m2 = canvasOf(".q-stage", q2), o2 = canvasOf("[data-opt-ink]", q2);
    await write(".q-stage", q2, 60, ".q-pad");
    if (o2) await write("[data-opt-ink]", q2, 90);
    const a2 = inked(m2), b2 = inked(o2);
    ok("ink on the writing area and on the options", a2 > 20 && (!o2 || b2 > 20), `${a2} ${b2}`);
    await pressClear();
    ok("title says question 2", title() === `清除第 2 題的${word}？`, title());
    await answer(true);
    ok("both are cleared", inked(m2) <= 2 && inked(o2) <= 2, `${inked(m2)} ${inked(o2)}`);
    await sleep(500); undo.click(); await sleep(250);
    ok("one 復原 brings both back", Math.abs(inked(m2) - a2) <= 2 && Math.abs(inked(o2) - b2) <= 2, `${a2},${b2} → ${inked(m2)},${inked(o2)}`);

    // The page moves while it asks: still the question that was in use
    await write(".q-stage", q2, 200, ".q-pad");
    await pressClear();
    const asked = title();
    scrollTo(0, 0); await sleep(600);
    ok("asked about question 2 after scrolling away", asked.includes("第 2 題"), asked);
    const q1before = inked(main);
    await answer(true); await sleep(200);
    ok("question 1 keeps its ink", q1before > 20 && inked(main) === q1before, `${q1before} → ${inked(main)}`);
    q2.scrollIntoView({ block: "center" }); await sleep(500);
    ok("question 2 is the one cleared", inked(m2) <= 2 && inked(o2) <= 2, `${inked(m2)} ${inked(o2)}`);

    ok("the toolbar is still one that works", !clearBtn.disabled && !document.body.classList.contains("ui-dialog-open"));

    // A paper: while it is on there are no panels; handed in, the panels go with the question
    if (!teacher) {
      const sync = window.__SYNC__, exam = { id: "x1", subject_id: "s1", title: "測試卷", time_limit_minutes: 40, total_points: 100, sections: [{ title: "一", items: [{ question_id: "t1", points: 50 }, { question_id: "t2", points: 50 }] }] };
      sync.catalog.byMockExamId.set(exam.id, exam);
      const open = async (cid, status) => {
        window.__MOCK_EXAM__.openExamSession(exam.id, { id: 1, client_session_id: cid, user_id: "u1", exam_id: exam.id, attempt_no: 1, status, started_at: new Date().toISOString(), submitted_at: status === "submitted" ? new Date().toISOString() : null, duration_seconds: 0, overtime_seconds: 0, objective_score: 0, subjective_score: 0, total_score: 0, max_score: 100, item_results: {}, strokes_by_question: {} });
        await sleep(900);
        return [...document.querySelectorAll('#viewExamPaper .exam-q-slide')].find((el) => el.dataset.qid === "t1");
      };
      const examClear = $("#examDockClear"), examUndo = $("#examDockUndo");
      const press = async () => { await sleep(500); examClear.click(); await sleep(250); };
      let ex = await open("px", "in_progress");
      await press();
      ok("paper, nothing written: it does not ask", !box());
      await write(".q-stage", ex, 60, ".q-pad");
      await press();
      ok("paper still on: asks, and does not speak of panels", title() === "清除這題的筆跡？" && !body().includes("基礎觀念") && !body().includes("詳解"), `${title()} ${body()}`);
      await answer(true);
      ok("paper: cleared", n("", "e:px:t1") === 0, n("", "e:px:t1"));
      examUndo.click(); await sleep(300);
      ok("paper: 復原 brings it back", n("", "e:px:t1") === 1, n("", "e:px:t1"));
      ex = await open("py", "submitted");
      $('[data-assist-toggle="concept"]', ex).click(); await sleep(600);
      await write('[data-assist-ink="concept"]', ex, 40);
      await write(".q-stage", ex, 60, ".q-pad");
      if ($("[data-exam-sol-panel]", ex).classList.contains("hidden")) { $("[data-exam-toggle-sol]", ex).click(); await sleep(900); }
      await write(".sol-ink-stage", ex, 200);
      ok("handed-in paper: the Pencil writes on 詳解", counts("e:py:t1") === "1,1,0,1", counts("e:py:t1"));
      await press();
      ok("handed-in paper: says 基礎觀念 and 詳解 go too", title() === "清除這題的筆跡？" && body().includes("基礎觀念") && body().includes("詳解上的會一起清掉"), `${title()} ${body()}`);
      await answer(true);
      ok("handed-in paper: 基礎觀念 and 詳解 are cleared with the question", counts("e:py:t1") === "0,0,0,0", counts("e:py:t1"));
      examUndo.click(); await sleep(300);
      ok("handed-in paper: one 復原 brings all of it back", counts("e:py:t1") === "1,1,0,1", counts("e:py:t1"));
    }
  } catch (e) { out.push("FAIL " + (e.stack || e)); }
  if (parent !== window) parent.postMessage({ calcCheck: out }, "*");
  const pre = document.createElement("pre");
  pre.id = "clearChecks";
  pre.style.cssText = "position:fixed;left:0;bottom:0;right:0;max-height:52vh;overflow:auto;margin:0;padding:10px;font:11px/1.45 monospace;white-space:pre-wrap;background:#fff;color:#111;z-index:2147483000;border-top:2px solid #111";
  pre.textContent = `${out.filter((l) => l.startsWith("ok")).length} ok, ${out.filter((l) => l.startsWith("FAIL")).length} FAIL\n` + out.join("\n");
  document.body.appendChild(pre);
})();
