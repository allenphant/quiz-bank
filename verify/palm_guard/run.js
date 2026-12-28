// 防手掌、縮放、捲動的模擬：node verify/palm_guard/run.js [App 資料夾，預設是這個 repo]
// 用假的觸控跑 App 真正的 js/zoom_pan.js 和 js/canvas.js。每一行都要是 ok。
// 想看舊版：git worktree add /tmp/old <commit> && node verify/palm_guard/run.js /tmp/old
// 這是模擬，不是真的 iPad：觸控的大小、Safari 自己的捲動和滑行都是照常見行為假設的。
const path = require("path");
const { makeWorld } = require("./world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));

let failed = 0;
const ok = (name, v, got = "") => { if (!v) failed += 1; console.log(`${v ? "ok  " : "FAIL"} ${name}${got !== "" ? `  (${got})` : ""}`); };
const has = (w, kind) => w.log().some((x) => x.kind === kind);

// Two fingers from a to b in n steps (16 ms apart); returns the world after the move.
function pinch(w, a, b, n = 20, { ids = [1, 2], r = [12, 12], stagger = 0, release = true, during = null } = {}) {
  const t0 = w.T(ids[0], a[0][0], a[0][1], r[0]);
  w.start([t0], [t0]);
  if (stagger) w.tick(stagger);
  const t1 = w.T(ids[1], a[1][0], a[1][1], r[1]);
  w.start([t0, t1], [t1]);
  let last = [t0, t1];
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    last = [0, 1].map((j) => w.T(ids[j], a[j][0] + (b[j][0] - a[j][0]) * k, a[j][1] + (b[j][1] - a[j][1]) * k, r[j]));
    w.move(last);
    if (during && during.at === i) during.fn(last);
  }
  if (release) {
    w.end([last[1]], [last[0]]);
    w.end([], [last[1]]);
  }
  return last;
}
const midY = (pts) => (pts[0].clientY + pts[1].clientY) / 2;
// One finger swipe: steps = list of y positions (16 ms apart unless dt given)
function swipe(w, id, y0, ys, { r = 14, dt = 16, on, glide = true } = {}) {
  const t = w.T(id, 400, y0, r, "direct", on);
  const s = w.start([t], [t]);
  let last = t;
  let stoppedMove = false;
  for (const y of ys) { last = w.T(id, 400, y, r, "direct", on); const e = w.move([last], dt); if (e.defaultPrevented) stoppedMove = true; }
  w.end([], [last], { glide });
  return { startStopped: s.defaultPrevented, moveStopped: stoppedMove };
}
const line = (from, to, n) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 1)) / n);
const pen = (w, ms = 200) => { w.Q.notePenDown(); w.tick(ms); w.Q.notePenUp(); };

const cases = {
  // ---------- 縮放結束：手指下的字不動，不會被丟到頁首 ----------
  "Z1 捲到深處放大到兩倍，再縮回原大小：手指下的字不動，不會跳到頁首": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const zoomIn = w.zoom.getZoom();
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const before = w.contentAt(midY(pts));
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const after = w.contentAt(midY(pts));
    ok("放大有作用", zoomIn > 1.8, zoomIn.toFixed(2));
    ok("回到原大小", Math.abs(w.zoom.getZoom() - 1) < 0.01, w.zoom.getZoom().toFixed(2));
    ok("手指下的字位移 3 px 以內", Math.abs(after - before) <= 3, `${before.toFixed(0)} → ${after.toFixed(0)}`);
    ok("頁面沒有跳到頁首", w.W.scrollY > 1000, w.W.scrollY);
  },
  "Z2 縮過頭到比原大小還小、兩指一邊往上滑 250 px：放開後字還在手指下": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2500);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const pts = pinch(w, [[250, 640], [520, 420]], [[370, 310], [410, 290]], 24, { ids: [3, 4], release: false });
    const before = w.contentAt(midY(pts));
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    ok("手指下的字位移 3 px 以內", Math.abs(w.contentAt(midY(pts)) - before) <= 3, `${before.toFixed(0)} → ${w.contentAt(midY(pts)).toFixed(0)}`);
    ok("頁面沒有跳到頁首", w.W.scrollY > 1000, w.W.scrollY);
  },
  "Z3 縮回原大小時一指先放開、另一指再滑 200 px 才放開：頁面不亂跳": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const before = w.contentAt(midY(pts));
    w.end([pts[1]], [pts[0]]);
    let t = pts[1];
    for (let i = 1; i <= 10; i++) { t = w.T(4, 420, 520 - i * 20); w.move([t]); }
    w.end([], [t]); w.flush();
    ok("字的位置沒被丟遠（以兩指最後的中點算）", Math.abs(w.contentAt(midY(pts)) - before) <= 3, `${before.toFixed(0)} → ${w.contentAt(midY(pts)).toFixed(0)}`);
    ok("頁面沒有跳到頁首", w.W.scrollY > 1000, w.W.scrollY);
  },
  "Z4 縮放剛結束，頁面被 Safari 拉走（例如拉到頁首）：0.9 秒內拉回原處": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush();
    const target = w.W.scrollY;
    w.tick(200);
    w.browserScroll(0); // something outside the App's code moves the page
    w.flush();
    ok("拉回縮放結束的位置", Math.abs(w.W.scrollY - target) <= 2, `${target} / ${w.W.scrollY}`);
    ok("紀錄寫了「縮放結束後頁面被拉走」", has(w, "zoom-end"));
  },
  "Z5 縮放結束 2 秒後才被捲到頁首（像點了狀態列）：不拉回，只記下來": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(2000);
    w.browserScroll(0);
    w.flush();
    ok("不拉回", w.W.scrollY === 0, w.W.scrollY);
    ok("紀錄寫了「被捲到最上面」", has(w, "top"));
  },
  "Z6 放大後用一指移動很久，接觸點突然跳 260 px（手掌壓上來）：頁面停在原地，不被拉回起點": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 400);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const startY = w.W.scrollY;
    let t = w.T(7, 400, 900);
    w.start([t], [t]);
    for (let i = 1; i <= 40; i++) { t = w.T(7, 400, 900 - i * 20); w.move([t]); }
    const panned = w.W.scrollY;
    w.move([w.T(7, 400, 100 + 260)]); // the hand rolls onto the glass: the contact hops 260 px
    ok("移動有作用", panned - startY > 500, `${startY} → ${panned}`);
    ok("手掌碰到後頁面沒被拉回起點", Math.abs(w.W.scrollY - panned) <= 2, `${panned} → ${w.W.scrollY}`);
  },
  "Z7 放大後手掌一碰就拖（0.1 秒內）：那一下移動會被收回": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 400);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const startY = w.W.scrollY;
    let t = w.T(7, 400, 900);
    w.start([t], [t]);
    for (let i = 1; i <= 4; i++) { t = w.T(7, 400, 900 - i * 30); w.move([t]); }
    const p1 = w.T(8, 600, 900, 30), p2 = w.T(9, 640, 930, 30);
    w.start([t, p1], [p1]); w.start([t, p1, p2], [p2]);
    ok("收回到手掌碰到前", Math.abs(w.W.scrollY - startY) <= 2, `${startY} → ${w.W.scrollY}`);
  },

  "G1 縮回原大小後 0.3 秒內點「下一題」（App 自己捲到下一題）：不會被拉回": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(300);
    w.tapElsewhere();
    w.W.scrollTo({ top: 4800, behavior: "smooth" }); // scrollToQuestionIndex
    w.flush(); w.tick(500);
    ok("停在下一題", w.W.scrollY === 4800, w.W.scrollY);
    ok("沒有「被拉走」的紀錄", !has(w, "zoom-end"));
  },
  "G2 縮放剛結束，App 自己捲動（沒有點任何東西，例如換頁回到上次位置）：不會被拉回": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(100);
    w.W.scrollTo(0, 0); // showView → window.scrollTo(0, 0)
    w.flush(); w.tick(500);
    ok("停在 App 捲到的位置", w.W.scrollY === 0, w.W.scrollY);
  },
  "G3 甩動被限速的 2.5 秒內點「下一題」：App 的捲動不受限": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    swipe(w, 1, 1000, [990, 960, 900, 800, 660, 500, 330, 150]);
    w.glide(300);
    w.tapElsewhere();
    w.W.scrollTo({ top: 200 });
    w.glide(500);
    ok("停在 App 捲到的位置", w.W.scrollY === 200, w.W.scrollY);
  },
  "G4 縮放剛結束，打開詳解讓頁面變長（或變短讓 Safari 收回位置）：不會被拉回": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 5200);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(100);
    w.setContentHeight(4000); // the stack got shorter: Safari has to pull the page up
    w.browserScroll(w.W.scrollY); // re-clamp
    w.browserScroll(4000 + 500 - 1100);
    w.flush(); w.tick(500);
    ok("沒有被拉回原位", w.W.scrollY === 3400, w.W.scrollY);
    ok("沒有「被拉走」的紀錄", !has(w, "zoom-end"));
  },
  "G5 縮放剛結束 0.3 秒內用筆寫字、筆靠近邊緣自動捲：不會被拉回": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(300);
    w.penDownElsewhere();
    const y0 = w.W.scrollY;
    for (let i = 0; i < 20; i++) { w.W.scrollBy(0, 10); w.tick(16); } // the pen's auto-scroll
    ok("自動捲動保留", w.W.scrollY === y0 + 200, `${y0} → ${w.W.scrollY}`);
    ok("沒有「被拉走」的紀錄", !has(w, "zoom-end"));
  },
  "G6 縮放剛結束、筆剛落下但還沒自動捲時，Safari 才把頁面拉走：也不拉回（筆的動作優先）": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 3000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4] });
    w.flush(); w.tick(200);
    w.penDownElsewhere();
    w.browserScroll(2500);
    w.flush();
    ok("寫字時頁面不被 App 搬動", w.W.scrollY === 2500, w.W.scrollY);
  },

  // ---------- 上方的題目卡變高或變矮：正在讀的字要停在原處 ----------
  "H1 放大到兩倍讀到深處、縮回 100%，接著上方兩張卡載入完變高（各 48 px）：手指下的字不動": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const Y = midY(pts);
    const text = w.textAt(Y);
    const above = w.cardIndexAt(0) - 1;
    w.tick(180);
    w.growCard(above, 48); w.growCard(above - 1, 48); // they come within reach and finish loading
    w.flush();
    const moved = w.screenYOf(text) - Y;
    ok("字在螢幕上移動 1 px 以內", Math.abs(moved) <= 1, `${moved.toFixed(0)} px`);
  },
  "H2 100% 一般閱讀時，上方一張卡把筆記區拉長 300 px：正在讀的字不動": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    const text = w.textAt(500);
    w.growCard(w.cardIndexAt(0) - 2, 300);
    w.flush();
    ok("字在螢幕上移動 1 px 以內", Math.abs(w.screenYOf(text) - 500) <= 1, `${(w.screenYOf(text) - 500).toFixed(0)} px`);
  },
  "H3 放大兩倍時，上方一張卡的詳解打開又收起（400 px）：正在讀的字不動": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300); w.flush();
    const text = w.textAt(500);
    const i = w.cardIndexAt(0) - 1;
    w.growCard(i, 400); w.flush(); // it opens...
    const openMoved = w.screenYOf(text) - 500;
    const t2 = w.textAt(500);
    w.growCard(i, -400); w.flush(); // ...and closes again
    ok("打開時字不動", Math.abs(openMoved) <= 1, `${openMoved.toFixed(0)} px`);
    ok("收起時字不動", Math.abs(w.screenYOf(t2) - 500) <= 1, `${(w.screenYOf(t2) - 500).toFixed(0)} px`);
  },
  "H4 正在讀的這張卡、或下面的卡打開詳解：畫面不跟著動": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    const y0 = w.W.scrollY;
    const i = w.cardIndexAt(w.W.innerHeight * 0.3);
    w.growCard(i, 500); w.flush();
    w.growCard(i + 2, 500); w.flush();
    ok("頁面位置不變", w.W.scrollY === y0, `${y0} → ${w.W.scrollY}`);
  },
  "H5 App 剛捲到下一題（0.8 秒內）上方的卡變高：不去搶 App 的捲動": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    w.tapElsewhere();
    w.W.scrollTo({ top: 3600, behavior: "smooth" });
    w.flush(); w.tick(100);
    w.growCard(w.cardIndexAt(0) - 1, 120); w.flush();
    ok("停在 App 捲到的位置", w.W.scrollY === 3600, w.W.scrollY);
  },
  "H6 縮放剛結束、上方的卡變高（已補償）之後 Safari 才把頁面拉走：照樣拉回，而且是拉回補償後的位置": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const Y = midY(pts);
    const text = w.textAt(Y);
    w.tick(150);
    w.growCard(w.cardIndexAt(0) - 1, 60); w.flush();
    w.tick(100);
    w.browserScroll(0); w.flush();
    ok("字回到手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px`);
  },
  "H7 讀到最後幾題、從兩倍縮回 100%：字不動，除非頁面已經到底": () => {
    const w = makeWorld(root);
    w.browserScroll(99999); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.W.scrollTo(0, 99999); w.flush();
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const Y = midY(pts);
    const text = w.textAt(Y);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const moved = w.screenYOf(text) - Y;
    ok("字不動，或頁面停在頁尾（那一段移動是頁面不夠長）", Math.abs(moved) <= 1 || w.W.scrollY === w.maxScroll(), `移動 ${moved.toFixed(0)} px，頁面 ${w.W.scrollY} / ${w.maxScroll()}`);
  },

  // ---------- 縮放中途、捲動中途上方變高（12/28 第二輪） ----------
  "H8 從兩倍縮回 100% 的途中（手指還在），上方一張卡載入完變高 150 px：手指下的字一直在手指下": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300);
    let text = null, Y = 0, live = 0;
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false, during: { at: 10, fn: (p) => {
      Y = midY(p); text = w.textAt(Y);
      w.growCard(w.cardIndexAt(0) - 1, 150); w.flush();
      live = w.screenYOf(text) - Y;
    } } });
    ok("變高的那一刻字不動", Math.abs(live) <= 1, `${live.toFixed(0)} px`);
    const Y2 = midY(pts);
    ok("縮到最後字還在手指下", Math.abs(w.screenYOf(text) - Y2) <= 1, `${(w.screenYOf(text) - Y2).toFixed(0)} px`);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush(); w.tick(300);
    ok("放開後字還在手指下", Math.abs(w.screenYOf(text) - Y2) <= 1, `${(w.screenYOf(text) - Y2).toFixed(0)} px`);
  },
  "H9 放大的途中上方變高 150 px、停在放大的狀態：字一直在手指下": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    let text = null;
    const pts = pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20, { release: false, during: { at: 10, fn: (p) => {
      text = w.textAt(midY(p));
      w.growCard(w.cardIndexAt(0) - 1, 150); w.flush();
    } } });
    const Y = midY(pts);
    ok("縮放中字在手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px`);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush(); w.tick(300);
    ok("放開後還是放大的", w.zoom.getZoom() > 1.5, w.zoom.getZoom().toFixed(2));
    ok("放開後字在手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px`);
  },
  "H10 一指已放開、另一指還在時上方變高 150 px（縮回 100%，和停在放大兩種）：放開後字在手指下": () => {
    for (const back of [true, false]) {
      const w = makeWorld(root);
      w.browserScroll(3000); w.tick(1000);
      if (back) pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
      w.tick(300);
      const pts = back
        ? pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false })
        : pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20, { ids: [3, 4], release: false });
      const Y = midY(pts);
      const text = w.textAt(Y);
      w.end([pts[1]], [pts[0]]); w.tick(40);
      w.growCard(w.cardIndexAt(0) - 1, 150); w.flush();
      w.tick(40);
      w.end([], [pts[1]]); w.flush(); w.tick(300);
      ok(back ? "縮回 100%：字在手指下" : "停在放大：字在手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px，縮放 ${w.zoom.getZoom().toFixed(2)}`);
    }
  },
  "H11 上方的卡在放開手指前才變高、尺寸監看還沒跑：放開時一起算進去": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const Y = midY(pts);
    const text = w.textAt(Y);
    w.growCardQuiet(w.cardIndexAt(0) - 1, 150); // loaded, the size watcher not yet run
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]);
    w.resized(); w.flush(); w.tick(300);
    ok("字在手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px`);
  },
  "H12 100% 手指正在往下捲（Safari 自己捲），上方的卡變高 200 px：手指還在、滑行中都不硬拉畫面；捲走了之後也不補拉": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    const t0 = w.T(1, 400, 800);
    w.start([t0], [t0]);
    for (const y of line(800, 650, 6)) w.move([w.T(1, 400, y)]);
    const before = w.appScrolls;
    w.growCard(w.cardIndexAt(0) - 1, 200); w.flush();
    ok("手指還在：App 沒有捲頁面", w.appScrolls === before, `${w.appScrolls - before} 次`);
    let last = null;
    for (const y of line(650, 300, 8)) { last = w.T(1, 400, y); w.move([last]); }
    w.end([], [last]);
    w.glide(400);
    ok("滑行中：App 沒有捲頁面", w.appScrolls === before, `${w.appScrolls - before} 次`);
    w.glide(4000); w.tick(1000); w.flush();
    ok("停下後也沒有補拉（已經捲走了）", w.appScrolls === before, `${w.appScrolls - before} 次`);
    ok("紀錄寫了沒補拉", has(w, "anchor-skip"));
  },
  "H13 正在滑行時上方的卡變高 200 px：滑行不被打斷，停下後也不補拉": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    swipe(w, 1, 800, line(800, 400, 10));
    w.glide(300);
    const before = w.appScrolls;
    const y0 = w.W.scrollY;
    w.growCard(w.cardIndexAt(0) - 1, 200); w.flush();
    w.glide(300);
    ok("滑行還在繼續", w.W.scrollY > y0 + 50, w.W.scrollY - y0);
    w.glide(4000); w.tick(1000); w.flush();
    ok("App 沒有捲頁面", w.appScrolls === before, `${w.appScrolls - before} 次`);
  },
  "H14 拇指放著不動（沒在捲），上方的卡變高 200 px：手指在時不動，放開後字回到原處": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000); w.flush();
    const text = w.textAt(500);
    const t0 = w.T(1, 400, 800, 30);
    w.start([t0], [t0]);
    w.tick(300);
    const before = w.appScrolls;
    w.growCard(w.cardIndexAt(0) - 1, 200); w.flush();
    w.tick(300);
    ok("手指還在：App 沒有捲頁面", w.appScrolls === before, `${w.appScrolls - before} 次`);
    w.end([], [t0]); w.tick(300); w.flush();
    ok("放開後字回到原處", Math.abs(w.screenYOf(text) - 500) <= 1, `${(w.screenYOf(text) - 500).toFixed(0)} px`);
  },
  "H15 讀到快最後時縮回 100%，下面的卡還沒載入、頁面不夠長：載入後字回到手指下": () => {
    const w = makeWorld(root);
    for (let i = 25; i < 30; i++) w.growCard(i, -180); // the last five still loading: 20 px each
    w.browserScroll(4000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300);
    // Read on to near the bottom of card 24 (the last loaded one), held at 530 on the screen.
    w.W.scrollTo(0, Math.round(200 + (24 * 200 + 150) * w.zoom.scale - 530)); w.tick(1000); w.flush();
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const Y = midY(pts);
    const text = w.textAt(Y);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const atEnd = w.screenYOf(text) - Y;
    w.tick(200);
    for (let i = 25; i < 30; i++) w.growCard(i, 180); // they finish loading
    w.flush(); w.tick(300);
    const moved = w.screenYOf(text) - Y;
    ok("（設定）頁面不夠長，字先被往下推", atEnd > 1, `${atEnd.toFixed(0)} px，字在第 ${text.card} 張卡`);
    ok("載入後字回到手指下", Math.abs(moved) <= 1, `${moved.toFixed(0)} px`);
  },
  "H16 100% 閱讀時，正在讀的這張卡裡、閱讀位置上面那一段變高 250 px（例如卡片上方的面板打開）：字不動": () => {
    const w = makeWorld(root);
    w.browserScroll(2970); w.tick(1000); w.flush(); // a card's pad sits across the reading line
    const text = w.textAt(330);
    ok("（設定）閱讀位置在卡片的筆記區裡", text.part === 1, `part ${text.part}`);
    w.growPart(text.card, 0, 250); w.flush();
    ok("字不動", Math.abs(w.screenYOf(text) - 330) <= 1, `${(w.screenYOf(text) - 330).toFixed(0)} px`);
  },
  "H17 縮回 100% 後 0.18 秒重畫筆記區時，手指下那張卡上面那一段變高 80 px：字在手指下": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const Y = midY(pts);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush();
    const text = w.textAt(Y);
    w.zoom.onZoomSettled = () => {
      if (text.part === 1) w.growPart(text.card, 0, 80); else w.growCard(text.card - 1, 80);
    };
    w.tick(250); w.flush();
    ok("字在手指下", Math.abs(w.screenYOf(text) - Y) <= 1, `${(w.screenYOf(text) - Y).toFixed(0)} px（字在卡的第 ${text.part} 段）`);
  },
  "H18 放大時一指拖著移動，途中上方的卡變高 150 px：手指下的字還跟著手指": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300); w.flush();
    const t0 = w.T(7, 400, 700);
    w.start([t0], [t0]);
    for (const y of line(700, 600, 5)) w.move([w.T(7, 400, y)]);
    const text = w.textAt(600);
    const before = w.appScrolls;
    w.growCard(w.cardIndexAt(0) - 1, 150); w.flush();
    let last = null;
    for (const y of line(600, 500, 5)) { last = w.T(7, 400, y); w.move([last]); }
    w.end([], [last]); w.tick(300); w.flush();
    ok("字還在手指下", Math.abs(w.screenYOf(text) - 500) <= 1, `${(w.screenYOf(text) - 500).toFixed(0)} px`);
    ok("（App 自己在移動頁面，可以補）", w.appScrolls > before);
  },
  // ---------- 收合、隱藏、重畫（被藏起來的區塊量起來是 0，不能拿來當位置） ----------
  "H19 閱讀位置在筆記區裡，筆記區被收起來（沒有點擊）：上面的題目不被往上送": () => {
    const w = makeWorld(root);
    w.browserScroll(2970); w.tick(1000); w.flush();
    const stem = { card: 15, part: 0, within: 0 };
    const y0 = w.screenYOf(stem);
    w.setHidden(15, 1, true); w.flush(); w.tick(300); w.flush();
    ok("題目的位置不變", Math.abs(w.screenYOf(stem) - y0) <= 1, `${y0.toFixed(0)} → ${w.screenYOf(stem).toFixed(0)}`);
  },
  "H20 閱讀位置在詳解裡，按詳解上方的「收合詳解」：按鈕留在原處（有點擊、和沒點擊兩種）": () => {
    for (const tap of [true, false]) {
      const w = makeWorld(root);
      w.addPanel(15, [200, 200]);
      w.browserScroll(3220); w.tick(1000); w.flush();
      const btn = { card: 15, part: 2, within: 0 };
      const y0 = w.screenYOf(btn);
      ok("（設定）閱讀位置在詳解裡", w.textAt(330).part === 3, JSON.stringify(w.textAt(330)));
      if (tap) w.clickAt(y0 + 20);
      w.setHidden(15, 3, true); w.flush(); w.tick(300); w.flush();
      ok(tap ? "點擊收合：按鈕不動" : "沒點擊就收起：按鈕不動", Math.abs(w.screenYOf(btn) - y0) <= 1, `${y0.toFixed(0)} → ${w.screenYOf(btn).toFixed(0)}`);
    }
  },
  "H21 詳解裡的一小段被藏起來：藏的是正在讀的那段，詳解不動；藏的是上面那段，正在讀的字不動": () => {
    {
      const w = makeWorld(root);
      w.addPanel(15, [200, 200]);
      w.browserScroll(3220 + 200); w.tick(1000); w.flush();
      const t = w.textAt(330);
      ok("（設定）閱讀位置在詳解第二段", t.part === 3 && t.sub === 1, JSON.stringify(t));
      const top = { card: 15, part: 3, sub: 0, within: 0 };
      const y0 = w.screenYOf(top);
      w.setHidden(15, 3, true, 1); w.flush(); w.tick(300); w.flush();
      ok("藏起正在讀的那段：詳解開頭不動", Math.abs(w.screenYOf(top) - y0) <= 1, `${y0.toFixed(0)} → ${w.screenYOf(top).toFixed(0)}`);
    }
    {
      const w = makeWorld(root);
      w.addPanel(15, [200, 200]);
      w.browserScroll(3220 + 200); w.tick(1000); w.flush();
      const t = w.textAt(330);
      w.setHidden(15, 3, true, 0); w.flush(); w.tick(300); w.flush();
      ok("藏起上面那段：正在讀的字不動", Math.abs(w.screenYOf(t) - 330) <= 1, `${(w.screenYOf(t) - 330).toFixed(0)} px`);
    }
  },
  "H22 正在讀的那張卡被重畫（換成新的一張），同時上方一張卡變高 120 px：字不動": () => {
    const w = makeWorld(root);
    w.browserScroll(2970); w.tick(1000); w.flush();
    const t = w.textAt(330);
    w.replaceCard(t.card, { above: t.card - 2, da: 120 }); w.flush(); w.tick(300); w.flush();
    ok("字不動", Math.abs(w.screenYOf(t) - 330) <= 1, `${(w.screenYOf(t) - 330).toFixed(0)} px`);
  },
  "H23 縮回 100% 之後，手指下那一段被收起來：那張卡不被往上送": () => {
    const w = makeWorld(root);
    w.browserScroll(3000); w.tick(1000);
    pinch(w, [[350, 520], [430, 480]], [[250, 600], [530, 400]], 20);
    w.tick(300);
    const pts = pinch(w, [[250, 640], [520, 420]], [[360, 560], [420, 520]], 20, { ids: [3, 4], release: false });
    const Y = midY(pts);
    w.end([pts[1]], [pts[0]]); w.end([], [pts[1]]); w.flush(); w.tick(250); w.flush();
    const t = w.textAt(Y);
    const cardY0 = w.screenYOf({ card: t.card, part: 0, within: 0 });
    w.setHidden(t.card, t.part, true); w.flush(); w.tick(300); w.flush();
    const firstShown = t.part === 0 ? 1 : 0;
    const cardY1 = w.screenYOf({ card: t.card, part: firstShown, within: 0 });
    ok("那張卡的頂端不動", Math.abs(cardY1 - cardY0) <= 1, `${cardY0.toFixed(0)} → ${cardY1.toFixed(0)}`);
  },
  "H24 頁尾最後一題收合詳解：按鈕不動，除非頁面變短、已經到底": () => {
    const w = makeWorld(root);
    w.addPanel(29, [300, 300]);
    w.browserScroll(99999); w.tick(1000); w.flush();
    const btn = { card: 29, part: 2, within: 0 };
    const y0 = w.screenYOf(btn);
    w.clickAt(y0 + 20);
    w.setHidden(29, 3, true); w.flush(); w.tick(300); w.flush();
    const y1 = w.screenYOf(btn);
    ok("按鈕不動，或頁面停在頁尾", Math.abs(y1 - y0) <= 1 || w.W.scrollY === w.maxScroll(), `${y0.toFixed(0)} → ${y1.toFixed(0)}，頁面 ${w.W.scrollY} / ${w.maxScroll()}`);
    ok("按鈕還在畫面上", y1 > 0 && y1 < w.W.innerHeight, y1.toFixed(0));
  },
  "H25 按「展開詳解」（按鈕在閱讀位置上方）：按鈕留在原處，詳解在它下面展開": () => {
    const w = makeWorld(root);
    w.addPanel(15, [200, 200], { shown: false });
    w.browserScroll(3220); w.tick(1000); w.flush();
    const btn = { card: 15, part: 2, within: 0 };
    const y0 = w.screenYOf(btn);
    ok("（設定）閱讀位置在下一張卡", w.textAt(330).card === 16, JSON.stringify(w.textAt(330)));
    w.clickAt(y0 + 20);
    w.setHidden(15, 3, false); w.flush(); w.tick(300); w.flush();
    ok("按鈕不動", Math.abs(w.screenYOf(btn) - y0) <= 1, `${y0.toFixed(0)} → ${w.screenYOf(btn).toFixed(0)}`);
  },

  // ---------- 一指捲動：手掌的大力甩動限速，正常滑動不變 ----------
  "F1 正常拇指滑動（放開時每毫秒約 3 px）：照 Safari 原本的滑行，不限制": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    const r = swipe(w, 1, 800, line(800, 300, 10));
    const atLift = w.W.scrollY;
    w.glide();
    ok("沒有攔住手指", !r.startStopped && !r.moveStopped);
    ok("放開後照常滑行超過 1500 px", w.W.scrollY - atLift > 1500, w.W.scrollY - atLift);
    ok("沒有限速紀錄", !has(w, "fling") && !has(w, "speed"));
  },
  "F2 拇指平放（接觸半徑 80）上下滑：照常捲動": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    const r = swipe(w, 1, 800, line(800, 500, 12), { r: 80 });
    ok("沒有攔住", !r.startStopped && !r.moveStopped);
    ok("頁面有捲動", w.W.scrollY > 2200, w.W.scrollY);
  },
  "F3 極快的甩動（越來越快，放開時每毫秒約 10 px）：不攔手指，滑行最多 1500 px": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    swipe(w, 1, 1000, [990, 960, 900, 800, 660, 500, 330, 150]); // speeding up, like a real flick
    const atLift = w.W.scrollY;
    w.glide();
    ok("滑行停在 1500 px", Math.abs(w.W.scrollY - atLift - 1500) <= 2, w.W.scrollY - atLift);
    ok("紀錄寫了滑行被限制", has(w, "fling"));
  },
  "F4 手掌一落下接觸點就跳 120 px（Safari 還沒開始捲）：改由 App 限速捲，每下最多 40 px，不滑行": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    const r = swipe(w, 1, 800, [795, 675, 560, 440, 330]);
    const atLift = w.W.scrollY;
    w.glide();
    ok("改由 App 捲", r.moveStopped);
    ok("總共最多 4 下 × 40 px", w.W.scrollY - 2000 <= 160 + 1, w.W.scrollY - 2000);
    ok("放開後不滑行", w.W.scrollY === atLift);
    ok("紀錄寫了限速捲動", has(w, "speed"));
  },
  "F5 已經在捲時接觸點才跳（攔不住）：放開後滑行最多 400 px": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    swipe(w, 1, 800, [780, 760, 740, 720, 600, 480, 360]);
    const atLift = w.W.scrollY;
    w.glide();
    ok("滑行停在 400 px", Math.abs(w.W.scrollY - atLift - 400) <= 2, w.W.scrollY - atLift);
    ok("紀錄寫了滑行被限制", has(w, "fling"));
  },
  "F6 寫完字 0.1 秒內滑：照樣捲得動（App 捲，不滑行）；點按鈕照樣是按": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    pen(w); w.tick(100);
    swipe(w, 1, 800, line(800, 600, 8));
    ok("頁面有捲動", w.W.scrollY >= 2150, w.W.scrollY);
    pen(w); w.tick(100);
    const btn = w.mkEl({ closest: (sel) => (/button/.test(sel) ? btn : null) });
    const t = w.T(2, 400, 300, 12, "direct", btn);
    const s = w.start([t], [t]); w.end([], [t]);
    ok("按鈕的點擊沒被攔", !s.defaultPrevented);
  },
  "F7 拇指平放連續快速滑 5 次（間隔 0.12 秒）：每次都捲得動": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    let moved = 0;
    for (let i = 0; i < 5; i++) {
      const y0 = w.W.scrollY;
      swipe(w, 10 + i, 800, line(800, 650, 8), { r: 60, glide: false });
      if (w.W.scrollY > y0 + 100) moved++;
      w.tick(120);
    }
    ok("5 次都有捲", moved === 5, `${moved}/5`);
  },
  "F8 筆壓在螢幕上時手指滑：不捲（保留）": () => {
    const w = makeWorld(root);
    w.W.scrollTo(0, 2000);
    w.Q.notePenDown(); w.tick(50);
    swipe(w, 1, 800, line(800, 500, 10));
    w.Q.notePenUp();
    ok("頁面沒動", w.W.scrollY === 2000, w.W.scrollY);
  },

  // ---------- 雙指縮放（v.132 以後的判斷） ----------
  "P1 單手兩指幾乎貼著起手、拉開：放大": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pinch(w, [[400, 500], [425, 485]], [[360, 560], [520, 420]], 20);
    ok("放大到 1.5 倍以上", w.zoom.getZoom() > 1.5, w.zoom.getZoom().toFixed(2));
  },
  "P2 拇指平貼（半徑 46）、兩指先後 0.12 秒落下：放大": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pinch(w, [[400, 500], [425, 485]], [[360, 560], [520, 420]], 20, { r: [46, 14], stagger: 120 });
    ok("放大到 1.5 倍以上", w.zoom.getZoom() > 1.5, w.zoom.getZoom().toFixed(2));
  },
  "P3 寫完字 0.15 秒就縮放：放大": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pen(w); w.tick(150);
    pinch(w, [[400, 500], [425, 485]], [[360, 560], [520, 420]], 20, { stagger: 60 });
    ok("放大到 1.5 倍以上", w.zoom.getZoom() > 1.5, w.zoom.getZoom().toFixed(2));
  },
  "P4 兩塊手掌一起平移：不縮放": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pinch(w, [[300, 800], [330, 815]], [[300, 700], [330, 715]], 40, { r: [30, 30] });
    ok("沒有縮放", Math.abs(w.zoom.getZoom() - 1) < 0.01, w.zoom.getZoom().toFixed(2));
  },
  "P5 兩塊手掌不動 1 秒：不縮放": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pinch(w, [[300, 800], [330, 815]], [[301, 800], [331, 815]], 70, { r: [30, 30] });
    ok("沒有縮放", Math.abs(w.zoom.getZoom() - 1) < 0.01, w.zoom.getZoom().toFixed(2));
  },
  "P6 筆壓在螢幕上時兩指拉開：不縮放": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    w.Q.notePenDown();
    pinch(w, [[400, 500], [425, 485]], [[360, 560], [520, 420]], 20);
    w.Q.notePenUp();
    ok("沒有縮放", Math.abs(w.zoom.getZoom() - 1) < 0.01, w.zoom.getZoom().toFixed(2));
  },
  "P7 縮放的速度上限：每一下最多 1.18 倍": () => {
    const w = makeWorld(root); w.W.scrollTo(0, 1500);
    pinch(w, [[400, 500], [460, 500]], [[400, 500], [460, 500]], 1, { release: false });
    let prev = w.zoom.getZoom(), worst = 1;
    for (let i = 1; i <= 6; i++) {
      w.move([w.T(1, 400 - i * 60, 500), w.T(2, 460 + i * 60, 500)]);
      worst = Math.max(worst, w.zoom.getZoom() / prev); prev = w.zoom.getZoom();
    }
    ok("每一下不超過 1.18 倍", worst <= 1.181, worst.toFixed(3));
  },

  // ---------- 按鈕 ----------
  "B1 手靠著螢幕、剛寫完字，另一指點按鈕：按得到": () => {
    const w = makeWorld(root);
    pen(w); w.tick(100);
    const palm = w.T(9, 450, 380, 30);
    w.start([palm], [palm]);
    const btn = w.mkEl({ closest: (sel) => (/button/.test(sel) ? btn : null) });
    const t = w.T(2, 650, 200, 12, "direct", btn);
    const s = w.start([palm, t], [t]);
    ok("按鈕的點擊沒被攔", !s.defaultPrevented);
  },
  "B2 筆壓在螢幕上時手指點按鈕：不算（保留）": () => {
    const w = makeWorld(root);
    w.Q.notePenDown();
    const btn = w.mkEl({ closest: (sel) => (/button/.test(sel) ? btn : null) });
    const t = w.T(2, 650, 200, 12, "direct", btn);
    const s = w.start([t], [t]);
    w.Q.notePenUp();
    ok("被攔下", s.defaultPrevented);
  }
};

console.log(`App: ${root}`);
for (const [name, fn] of Object.entries(cases)) {
  console.log(`\n${name}`);
  try { fn(); } catch (err) { failed += 1; console.log(`FAIL 例外：${err && err.stack ? err.stack.split("\n").slice(0, 3).join(" | ") : err}`); }
}
console.log(failed ? `\n${failed} 項沒過` : "\n全部 ok");
process.exitCode = failed ? 1 : 0;
