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
function pinch(w, a, b, n = 20, { ids = [1, 2], r = [12, 12], stagger = 0, release = true } = {}) {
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
