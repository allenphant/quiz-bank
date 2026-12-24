// 選項排在作答區下面的筆跡換算測試：node verify/option_layout/test.js（每一行都要 ok）
// Checks js/option_layout.js: old ink lands on the thing it was written on, and what is
// saved again is the same ink in the first layout's coordinates.
const path = require("path");
const O = require(path.join(__dirname, "../../js/option_layout.js"));

// Five short options in two rows: stem to y=77, options 91..186, writing area from 212.
const row = (i) => [20 + (i % 4) * 189.5, 91 + Math.floor(i / 4) * 51.5, 202 + (i % 4) * 189.5, 135 + Math.floor(i / 4) * 51.5];
const geo = { optTop: 91, padTop: 212, padShift: 109, optShift: 75, boxes: [0, 1, 2, 3, 4].map(row) };
const st = (pts, extra) => ({ tool: "pen", color: "#000", width: 2, pts: pts.map(([x, y]) => ({ nx: x / 790, y })), ...extra });
const clone = (x) => JSON.parse(JSON.stringify(x));
let failed = 0;
const ok = (name, v) => { if (!v) failed += 1; console.log((v ? "ok   " : "FAIL ") + name); };
const same = (a, b) => a.length === b.length && a.every((s, i) => s.pts.length === b[i].pts.length
  && s.pts.every((p, k) => Math.abs(p.y - b[i].pts[k].y) < 0.11 && p.nx === b[i].pts[k].nx));

const underline = st([[30, 40], [300, 40]]);
const tick = st([[240, 100], [250, 120], [270, 95]]);
const work = st([[60, 240], [200, 260]]);
let r = O.split([underline, tick, work], geo);
ok("stem ink stays", r.main[0].pts[0].y === 40);
ok("mark on option B goes with it", r.opts.length === 1 && r.opts[0].pts[0].y === 100 - 75);
ok("writing moves up with the writing area", r.main[1].pts[0].y === 240 - 109 && r.lift === 0);
let saved = O.join(r.main, r.opts, geo, r.lift);
ok("saved again unchanged", same(saved.slice().sort((a, b) => a.pts[0].y - b.pts[0].y), [underline, tick, work]));

const over = st([[300, 150], [330, 165]]);
const cross = st([[300, 180], [310, 225]]);
r = O.split([over, cross, work], geo);
ok("working across options and writing area stays together", r.opts.length === 0 && r.main.length === 3);
ok("and starts inside the writing area", Math.min(...r.main.flatMap((s) => s.pts.map((p) => p.y))) >= geo.padTop - geo.padShift);
const again = O.split(clone(O.join(r.main, r.opts, geo, r.lift)), geo);
ok("same place after reopening", same(again.main, r.main) && again.lift === r.lift);

const beside = st([[500, 150], [540, 175]]);
r = O.split([beside], geo);
ok("working beside the last row goes to the writing area", r.opts.length === 0 && r.main[0].z === "p");

// New ink: exact even when the options wrap differently next time.
saved = O.join([st([[50, 150], [60, 160]])], [st([[30, 30], [40, 40]])], geo, 0);
ok("new ink is saved in the first layout's coordinates", saved[0].pts[0].y === 259 && saved[1].pts[0].y === 105);
const other = { ...geo, padShift: 132, optShift: 98, padTop: 235 };
r = O.split(clone(saved), other);
ok("new ink doesn't depend on how the text wraps", r.main[0].pts[0].y === 150 && r.opts[0].pts[0].y === 30);
ok("first layout ignores the extra fields", O.strip(saved).every((s) => !("z" in s) && !("dy" in s)) && same(O.strip(saved), saved));
ok("empty ink", O.split([], geo).main.length === 0 && O.split(null, geo).opts.length === 0);

// Saving compares strokes by content (js/attempt_merge.js): opening old ink in the new layout
// must not make it look like different ink, or two devices would keep it twice.
global.window = global;
require(path.join(__dirname, "../../js/attempt_merge.js"));
const M = global.AttemptMerge;
const old = [];
for (let i = 0; i < 400; i++) {
  const y = Math.round(Math.random() * 4200) / 10;
  old.push(st([[(i * 37) % 780, y], [(i * 37) % 780 + 9, Math.round((y + 7.3) * 10) / 10]]));
}
const reopened = (g, list) => { const x = O.split(clone(list), g); return clone(O.join(x.main, x.opts, g, x.lift)); };
const wide = { ...geo, padShift: 160, optShift: 75, padTop: 263 };
const ipad = reopened(geo, old), phone = reopened(wide, old);
const keys = (l) => M.strokeKeys(l).sort().join();
ok("old ink saved from the new layout is still the same ink", keys(ipad) === keys(old) && keys(phone) === keys(old));
const extra = st([[5, 300], [9, 301]]);
let both = M.mergeStrokes(ipad, [...phone, extra], M.strokeKeys(old), []);
ok("two devices, one of them adds a stroke: nothing twice, nothing lost", both.strokes.length === old.length + 1);
both = M.mergeStrokes(old, ipad.filter((_, i) => i !== 3), M.strokeKeys(old), []);
ok("a stroke erased in the new layout goes away in the cloud", both.strokes.length === old.length - 1);
both = M.mergeStrokes(ipad, old.slice(1), M.strokeKeys(old), []);
ok("erased on a device where the ink was never converted: also goes away", both.strokes.length === old.length - 1);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
