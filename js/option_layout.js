/**
 * 計算題的選項排在作答區下面（v.136 起），舊筆跡怎麼對回原位。
 *
 * Saved ink always keeps the first layout's coordinates: stem, options, writing area, one
 * under the other on one 790px-wide stage. That holds in the cloud, offline, in revisions,
 * in exam papers and in live sync, so no saved data had to change and a device still on an
 * older version draws the same ink in the right place. Cards that show the options below the
 * writing area convert when ink is loaded and convert back when it is handed out
 * (QuestionInkController.loadState / exportState in js/canvas.js).
 *
 * A converted stroke carries three small fields, so it comes back exactly where it was:
 *   z   which part it belongs to: "s" stem, "p" writing area, "o" options
 *   dy  saved y minus on-screen y, for strokes written in the new layout
 *   lf  how far old writing was moved down so it starts inside the writing area
 * Old strokes have none of these; split() works their part out from where they lie.
 *
 * geo (all in stage pixels, see QuestionInkController.measureOptionGeo):
 *   optTop    top of the options in the first layout
 *   padTop    top of the writing area in the first layout
 *   padShift  how much higher the writing area sits now
 *   optShift  first-layout y minus y inside the options' own ink area
 *   boxes     option buttons in the first layout: [left, top, right, bottom]
 */
(function (root) {
  const STAGE_W = 790;

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function movePts(pts, dy) {
    return dy ? (pts || []).map((p) => ({ ...p, y: round1(p.y + dy) })) : (pts || []).map((p) => ({ ...p }));
  }

  function boxOf(s) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of s.pts || []) {
      const x = p.nx * STAGE_W;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (p.y < y0) y0 = p.y;
      if (p.y > y1) y1 = p.y;
    }
    return [x0, y0, x1, y1];
  }

  function near(a, b, gapX, gapY) {
    return a[0] - gapX <= b[2] && b[0] - gapX <= a[2] && a[1] - gapY <= b[3] && b[1] - gapY <= a[3];
  }

  // Which part each old stroke belongs to, and how far the writing has to move down.
  function classify(strokes, geo) {
    const stemEnd = geo.optTop - 7;
    const optEnd = geo.padTop - 13;
    const zones = [];
    const boxes = strokes.map(boxOf);
    const seeds = [];
    strokes.forEach((s, i) => {
      const n = { s: 0, o: 0, p: 0 };
      for (const p of s.pts || []) n[p.y < stemEnd ? "s" : p.y < optEnd ? "o" : "p"] += 1;
      zones[i] = n.p >= n.o && n.p >= n.s && n.p > 0 ? "p" : n.o >= n.s && n.o > 0 ? "o" : "s";
      if (zones[i] === "o" && n.p > 0) seeds.push(i); // runs on into the writing area
    });

    // Working that was written over the options and goes on in the writing area is one
    // piece of writing: it stays together, in the writing area. Marks on an option stay on it.
    const opt = zones.map((z, i) => (z === "o" ? i : -1)).filter((i) => i >= 0);
    const pad = zones.map((z, i) => (z === "p" ? i : -1)).filter((i) => i >= 0);
    for (const i of opt) {
      if (!seeds.includes(i) && pad.some((j) => near(boxes[i], boxes[j], 24, 26))) seeds.push(i);
    }
    const queue = seeds.slice();
    const moved = new Set(queue);
    while (queue.length) {
      const i = queue.pop();
      for (const j of opt) {
        if (!moved.has(j) && near(boxes[i], boxes[j], 130, 26)) {
          moved.add(j);
          queue.push(j);
        }
      }
    }
    for (const i of moved) zones[i] = "p";

    // Writing in the empty space beside the last row of options is working too.
    const onButton = (i) => {
      const pts = strokes[i].pts || [];
      const hit = pts.filter((p) => (geo.boxes || []).some((b) =>
        p.nx * STAGE_W >= b[0] && p.nx * STAGE_W <= b[2] && p.y >= b[1] - 3 && p.y <= b[3] + 3)).length;
      return hit >= pts.length * 0.2;
    };
    const left = opt.filter((i) => zones[i] === "o");
    const seen = new Set();
    for (const start of left) {
      if (seen.has(start)) continue;
      const group = [start];
      seen.add(start);
      for (let g = 0; g < group.length; g++) {
        for (const j of left) {
          if (!seen.has(j) && near(boxes[group[g]], boxes[j], 24, 12)) {
            seen.add(j);
            group.push(j);
          }
        }
      }
      if (!group.some(onButton)) for (const i of group) zones[i] = "p";
    }

    let top = Infinity;
    zones.forEach((z, i) => { if (z === "p" && boxes[i][1] < top) top = boxes[i][1]; });
    const lift = top < geo.padTop - 20 ? Math.ceil(geo.padTop + 8 - top) : 0;
    return { zones, lift };
  }

  // Saved strokes -> what the stem-and-writing stage and the options stage draw.
  function split(saved, geo) {
    const list = (saved || []).filter((s) => s && Array.isArray(s.pts));
    const old = list.filter((s) => !s.z);
    const known = list.find((s) => s.z === "p" && s.lf);
    const found = classify(old, geo);
    const lift = known ? known.lf : found.lift;
    const main = [];
    const opts = [];
    let k = 0;
    for (const s of list) {
      const out = { ...s };
      if (!s.z) {
        out.z = found.zones[k++];
        if (out.z === "p" && lift) out.lf = lift;
      }
      out.pts = movePts(s.pts, -shiftOf(out, geo));
      (out.z === "o" ? opts : main).push(out);
    }
    return { main, opts, lift };
  }

  // Saved y minus on-screen y for one stroke.
  function shiftOf(s, geo) {
    if (typeof s.dy === "number") return s.dy;
    if (s.z === "o") return geo.optShift;
    if (s.z === "p") return geo.padShift - (s.lf || 0);
    return 0;
  }

  // What the two stages hold -> saved strokes, in the first layout's coordinates.
  function join(main, opts, geo, lift) {
    const out = [];
    const padTopNow = geo.padTop - geo.padShift;
    for (const s of main || []) {
      if (!s) continue;
      const t = { ...s };
      if (t.z !== "s" && t.z !== "p") {
        const pts = t.pts || [];
        const below = pts.filter((p) => p.y >= padTopNow - 13).length;
        t.z = below * 2 >= pts.length ? "p" : "s";
        t.dy = t.z === "p" ? round1(geo.padShift - (lift || 0)) : 0;
        delete t.lf;
      }
      t.pts = movePts(t.pts, shiftOf(t, geo));
      out.push(t);
    }
    for (const s of opts || []) {
      if (!s) continue;
      const t = { ...s };
      if (t.z !== "o") {
        t.z = "o";
        t.dy = round1(geo.optShift);
        delete t.lf;
      }
      t.pts = movePts(t.pts, shiftOf(t, geo));
      out.push(t);
    }
    return out;
  }

  // A card in the first layout draws saved strokes as they are; the fields mean nothing there.
  function strip(strokes) {
    return (strokes || []).map((s) => {
      if (!s || !s.z) return s;
      const { z, dy, lf, ...rest } = s;
      return rest;
    });
  }

  root.OptionLayout = { split, join, strip, shiftOf, classify };
  if (typeof module !== "undefined" && module.exports) module.exports = root.OptionLayout;
})(typeof window !== "undefined" ? window : globalThis);
