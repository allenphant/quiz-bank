// 「清除」先問一次的測試：在正式網站打開 verify/calculator/preview.html?check=clear（老師模式再加 &teacher=1）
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
    ok("says 復原 brings it back", body().includes("復原") && body().includes("詳解的不受影響"), body());
    if (teacher) ok("says the student's ink stays", body().includes("學員原本的筆跡也不受影響"), body());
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

    // 基礎觀念: only that panel is cleared
    $('[data-assist-toggle="concept"]', q1).click(); await sleep(500);
    await write('[data-assist-ink="concept"]', q1, 40);
    const cc = canvasOf('[data-assist-ink="concept"]', q1), m1 = inked(main), c1 = inked(cc);
    ok("the Pencil writes on 基礎觀念", c1 > 20, c1);
    await pressClear();
    ok("title says 基礎觀念", title() === `清除第 1 題「基礎觀念」的${word}？`, title());
    ok("says only this area", body().includes("只清這一區"), body());
    out.push(`     ${title()} ${body().trim()}`);
    await answer(true);
    ok("only 基礎觀念 is cleared", inked(cc) <= 2 && inked(main) === m1, `${inked(cc)} / ${m1} → ${inked(main)}`);
    await sleep(500); undo.click(); await sleep(250);
    ok("復原 brings 基礎觀念 back", Math.abs(inked(cc) - c1) <= 2, `${c1} → ${inked(cc)}`);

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

    // Exam toolbar untouched, and the page did not lose its toolbar
    ok("the toolbar is still one that works", !clearBtn.disabled && !document.body.classList.contains("ui-dialog-open"));
    scrollTo(0, 0); await sleep(400);
    await write(".q-stage", q1, 200, ".q-pad");
    await pressClear();
  } catch (e) { out.push("FAIL " + (e.stack || e)); }
  if (parent !== window) parent.postMessage({ calcCheck: out }, "*");
  const pre = document.createElement("pre");
  pre.id = "clearChecks";
  pre.style.cssText = "position:fixed;left:0;bottom:0;right:0;max-height:52vh;overflow:auto;margin:0;padding:10px;font:11px/1.45 monospace;white-space:pre-wrap;background:#fff;color:#111;z-index:2147483000;border-top:2px solid #111";
  pre.textContent = `${out.filter((l) => l.startsWith("ok")).length} ok, ${out.filter((l) => l.startsWith("FAIL")).length} FAIL\n` + out.join("\n");
  document.body.appendChild(pre);
})();
