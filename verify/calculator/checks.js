// Runs inside preview.html?check=1: uses the calculator in the real page with made-up finger,
// Pencil and mouse events, and checks that the card, the ink and the page stay as they were.
(async () => {
  const out = [];
  const ok = (name, v, got) => out.push(`${v ? "ok  " : "FAIL"} ${name}${v ? "" : ` (${got})`}`);
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  let id = 50;
  const fire = (el, type, x, y, kind, pid) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: pid, pointerType: kind, isPrimary: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, width: 10, height: 10, pressure: 0.5 }));
  const tap = (el, kind = "touch") => { const [x, y] = mid(el), pid = ++id; const c = fire(el, "pointerdown", x, y, kind, pid); fire(el, "pointerup", x, y, kind, pid); return c; };
  const key = (k) => $(`#calcWindow [data-k="${k}"]`);
  const type = (keys, kind) => keys.split(" ").forEach((k) => tap(key(k), kind));
  const result = () => $("#calcWindow .calc-result").textContent;
  const expr = () => $("#calcWindow .calc-expr").textContent.replace(/\s+/g, " ").trim();
  const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(","); };
  const ink = () => [...document.querySelectorAll("#questionDocStack canvas")].map((c) => (c.width && c.height ? c.toDataURL().length + ":" + c.toDataURL().slice(-60) : "0")).join("|");
  const inside = (r) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  try {
    const win = $("#calcWindow"), btn = $("#dockCalc"), card = $("#questionDocStack .q-card"), bar = $("#pencilBarWrap"), dock = $("#pencilDock");
    const mode = [document.documentElement.dataset.theme, document.body.className].join(" ");
    out.push(`${innerWidth}×${innerHeight} ${mode}`);
    const d = dock.getBoundingClientRect();
    out.push(`     工具列內容寬 ${dock.scrollWidth}、看得到 ${dock.clientWidth}、高 ${Math.round(bar.getBoundingClientRect().height)}`);
    ok("toolbar shows every button", dock.scrollWidth <= dock.clientWidth + 1, `${dock.scrollWidth} > ${dock.clientWidth}`);
    const b = btn.getBoundingClientRect();
    ok("calculator button is on the screen", inside(b) && b.left >= d.left - 1 && b.right <= d.right + 1, rect(btn));

    const card0 = rect(card), y0 = scrollY, h0 = document.documentElement.scrollHeight, w0 = document.documentElement.scrollWidth, ink0 = ink();
    tap(btn, "pen"); btn.click();                         // the Pencil's click right after must not close it again
    ok("Pencil opens it", !win.classList.contains("hidden"));
    ok("card did not move or change size", rect(card) === card0, `${card0} → ${rect(card)}`);
    ok("page did not grow or scroll", scrollY === y0 && document.documentElement.scrollHeight === h0 && document.documentElement.scrollWidth === w0);
    let r = win.getBoundingClientRect();
    ok("window fits on the screen", inside(r), rect(win));
    ok("window does not cover the toolbar", !hit(r, bar.getBoundingClientRect()) || r.height > innerHeight - bar.getBoundingClientRect().height - 40, rect(win) + " / " + rect(bar));
    const shield = document.querySelector(".pwa-status-shield")?.getBoundingClientRect();
    ok("window stays clear of the top 12px band", r.top >= 12 && (!shield || !hit(r, shield)), r.top);
    const small = [...win.querySelectorAll("button")].filter((k) => k.offsetWidth < 40 || k.offsetHeight < 30);
    ok("keys are big enough", !small.length, small.map((k) => `${k.textContent.trim()} ${k.offsetWidth}×${k.offsetHeight}`).join());
    out.push(`     視窗 ${Math.round(r.width)}×${Math.round(r.height)}、按鍵 ${key("5").offsetWidth}×${key("5").offsetHeight}`);
    const cut = [...win.querySelectorAll(".calc-key")].filter((k) => k.scrollWidth > k.clientWidth + 1);
    ok("no key label is cut off", !cut.length, cut.map((k) => k.textContent).join());

    const kr = rect(key("5"));
    type("0 . 3 0 7 / ( 5 . 1 2 * 0 . 1 =", "touch");
    ok("finger: 0.307 ÷ (5.12 × 0.1)", result() === "0.599609375" && expr() === "0.307 ÷ (5.12 × 0.1)", `${expr()} = ${result()}`);
    type("AC 1 . 8 EXP - 5 * 0 . 1 =", "pen");
    ok("Pencil: 1.8×10⁻⁵ × 0.1", result() === "1.8×10−6", result());
    type("AC sqrt( 9 ) + log( 1 0 0 =", "mouse");
    ok("mouse: √(9) + log(100)", result() === "5", result());
    await sleep(100); // a click right after a press belongs to that press
    key("AC").click(); key("7").click();
    ok("keyboard or VoiceOver click", expr() === "7", expr());
    // the running result, before "="
    const res = win.querySelector(".calc-result"), color = () => getComputedStyle(res).color;
    const size0 = [rect(win), rect(key("5"))].join(" / ");
    type("AC 5 + 3", "touch");
    const grey = color();
    ok("the result so far shows before =", result() === "8" && res.classList.contains("running"), result());
    type("*", "touch");
    ok("an unfinished end keeps the finished part, no error", result() === "8" && !res.classList.contains("error"), result());
    type("2 =", "touch");
    ok("= gives the answer in the full colour", result() === "11" && !res.classList.contains("running") && color() !== grey, `${result()} ${grey} ${color()}`);
    type("AC 1 / 0", "touch");
    ok("÷ 0 says nothing before =", result() === "", result());
    type("AC " + "1 2 3 . 4 5 * ".repeat(6).trim(), "touch");
    ok("a long running result is not cut off", result() !== "" && res.scrollWidth <= res.clientWidth + 1, `${result()} ${res.scrollWidth} > ${res.clientWidth}`);
    ok("the window and the keys keep their size and place", [rect(win), rect(key("5"))].join(" / ") === size0, `${size0} → ${[rect(win), rect(key("5"))].join(" / ")}`);
    type("AC 1 / 0 =", "touch");
    ok("1 ÷ 0 says why", result() === "不能除以 0", result());
    type("AC " + "1 2 3 4 5 + ".repeat(14).trim(), "touch");
    ok("a very long expression keeps the keys in place", rect(key("5")) === kr, `${kr} → ${rect(key("5"))}`);
    const e = win.querySelector(".calc-expr");
    ok("a very long expression shows its end", Math.abs(e.scrollTop + e.clientHeight - e.scrollHeight) <= 2, `${e.scrollTop} ${e.scrollHeight}`);
    type("AC", "touch");
    ok("no ink from the keys", ink() === ink0);

    if (window.Touch && window.TouchEvent) {
      const [x, y] = mid(key("5"));
      const t = new Touch({ identifier: 1, target: key("5"), clientX: x, clientY: y });
      const ev = new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] });
      key("5").dispatchEvent(ev);
      ok("a touch on it can't scroll or zoom the page", ev.defaultPrevented);
    }

    // drag by the top, then far off the screen
    const head = win.querySelector(".calc-head");
    const dragTo = (x, y, kind) => {
      const h = head.getBoundingClientRect(), sx = h.left + 60, sy = h.top + h.height / 2, pid = ++id;
      fire(head, "pointerdown", sx, sy, kind, pid);
      for (let i = 1; i <= 8; i += 1) fire(win, "pointermove", sx + (x - sx) * i / 8, sy + (y - sy) * i / 8, kind, pid);
      fire(win, "pointerup", x, y, kind, pid);
    };
    dragTo(-500, -500, "touch"); r = win.getBoundingClientRect();
    ok("dragged past the top left corner it stops at the edge", inside(r) && r.left <= 9 && r.top >= 12, rect(win));
    dragTo(5000, 5000, "pen"); const br = win.getBoundingClientRect();
    ok("dragged past the bottom right corner it stops at the edge", inside(br) && br.right >= innerWidth - 9, rect(win));
    dragTo(innerWidth / 2 - 60, innerHeight / 2, "pen"); r = win.getBoundingClientRect();
    ok("it follows the Pencil", inside(r) && (r.left !== br.left || r.top !== br.top || innerWidth - r.width < 60), rect(win)); // a 360px phone has almost no room to drag in
    ok("dragging moved nothing else", rect(card) === card0 && scrollY === y0 && ink() === ink0, rect(card));
    const kept = rect(win);
    await sleep(500); // past the time a click still counts as the Pencil's own
    btn.click(); ok("the button closes it", win.classList.contains("hidden"));
    await sleep(500);
    btn.click(); ok("it opens again where it was", rect(win) === kept, `${kept} → ${rect(win)}`);

    // real ink still works, and a hand resting on the keys while writing types nothing
    tap($("#calcWindow [data-calc-close]"), "touch");
    ok("× closes it", win.classList.contains("hidden"));
    const pad = card.querySelector(".q-pad");
    pad.scrollIntoView({ block: "center" }); await sleep(120);
    btn.click();
    const pr = pad.getBoundingClientRect(), px = pr.left + 12, py = Math.min(pr.top + pr.height / 2, innerHeight - 20);
    const target = document.elementFromPoint(px, py);
    const pid = ++id;
    type("AC", "pen");
    fire(target, "pointerdown", px, py, "pen", pid);
    for (let i = 1; i < 12; i += 1) fire(target, "pointermove", px + i * 6, py + (i % 3) * 4, "pen", pid);
    tap(key("8"), "touch");
    ok("a hand on the keys while the Pencil writes types nothing", expr() === "", expr());
    fire(target, "pointerup", px + 70, py, "pen", pid);
    tap(key("4"), "pen");
    ok("the Pencil types right after writing", expr() === "4", expr());
    await sleep(70);
    tap(key("2"), "touch");
    ok("a finger types 0.07 s after writing", expr() === "42", expr());
    await sleep(200);
    ok("the Pencil still writes on the card", ink() !== ink0);

    window.dispatchEvent(new Event("resize"));
    ok("still on the screen after a resize", inside(win.getBoundingClientRect()));
    scrollTo(0, 0);
    if (!/[?&]empty=1/.test(location.search)) type("AC 0 . 3 0 7 / ( 5 . 1 2 * 0 . 1 =", "touch");
  } catch (err) { out.push("FAIL " + (err.stack || err)); }
  if (parent !== window) parent.postMessage({ calcCheck: out }, "*");
  else {
    const pre = document.createElement("pre");
    pre.id = "calcChecks";
    pre.style.cssText = "position:relative;padding:16px;font:13px/1.5 monospace;white-space:pre-wrap";
    pre.textContent = out.join("\n");
    document.querySelector("#viewWorkspace main").appendChild(pre);
  }
})();
