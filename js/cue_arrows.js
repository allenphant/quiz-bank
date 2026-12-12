/**
 * 條件 → 公式 arrows on a question card.
 *
 * A question can carry solution.cues = [{ stem_text, formula, note, strategy_index }]:
 * stem_text is a phrase copied exactly from the question (stem_html or given_text),
 * formula is LaTeX (without $), note a short why, strategy_index the 解題思路 line (from 0)
 * the cue belongs to. Questions without cues look exactly as before.
 *
 * While the 解題思路 panel is open, each phrase is highlighted in the question and an arrow
 * runs from it, through the card's left margin, to its numbered formula row at the bottom of
 * the panel. Closing the panel hides it all.
 *
 * The drawing is one SVG laid over the card in the card's own layout pixels, so it scales
 * with the card (zoom, rotation, phone) without being redrawn. It takes no pointer events,
 * so the pen writes straight through it, and it is never part of the saved ink. It also
 * changes no layout: the phrases are found with DOM Ranges, not wrapped in new elements.
 */
(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const COLORS = ["#e11d48", "#2563eb", "#d97706", "#059669", "#7c3aed", "#0891b2"];
  const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];
  // Left margin of the card that the arrows run down (the text starts about 20px in).
  const LANE_MIN_X = 4;
  const LANE_MAX_X = 15;

  function getCues(q) {
    const list = q?.solution?.cues;
    if (!Array.isArray(list)) return [];
    return list.filter((c) => c && typeof c.stem_text === "string" && c.stem_text.trim());
  }

  function esc(s) {
    const F = window.ChemFormat;
    if (F && typeof F.escapeHtml === "function") return F.escapeHtml(s);
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function rich(s, F) {
    return F && typeof F.formatRichText === "function" ? F.formatRichText(s) : esc(s);
  }

  // Text nodes of the stem in reading order, leaving out KaTeX's hidden MathML copy.
  function collectTextNodes(root) {
    const out = [];
    if (!root) return out;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        let el = node.parentElement;
        while (el && el !== root) {
          if (el.classList?.contains("katex-mathml") || el.tagName === "SCRIPT" || el.tagName === "STYLE") {
            return NodeFilter.FILTER_REJECT;
          }
          el = el.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = walker.nextNode())) out.push(n);
    return out;
  }

  const SPACE_RE = /[\s 　]/;

  // Find a phrase in the stem, ignoring spaces, and return a Range over it.
  function findPhraseRange(roots, phrase) {
    const needle = Array.from(phrase).filter((ch) => !SPACE_RE.test(ch)).join("");
    if (!needle) return null;
    for (const root of roots) {
      const nodes = collectTextNodes(root);
      const chars = []; // { node, offset }
      let hay = "";
      nodes.forEach((node) => {
        const text = node.nodeValue || "";
        for (let i = 0; i < text.length; i++) {
          if (SPACE_RE.test(text[i])) continue;
          hay += text[i];
          chars.push({ node, offset: i });
        }
      });
      const at = hay.indexOf(needle);
      if (at < 0) continue;
      const first = chars[at];
      const last = chars[at + needle.length - 1];
      const range = document.createRange();
      range.setStart(first.node, first.offset);
      range.setEnd(last.node, last.offset + 1);
      return range;
    }
    return null;
  }

  // The formula rows shown at the bottom of the 解題思路 panel.
  function listHtml(q, F = window.ChemFormat) {
    const cues = getCues(q);
    if (!cues.length) return "";
    return `<div class="cue-list" data-cue-list>
        <div class="cue-list-title">看到條件 → 想到公式</div>
        ${cues.map((c, i) => {
          const color = COLORS[i % COLORS.length];
          const step = Number.isInteger(c.strategy_index) ? `<span class="cue-step">思路第 ${c.strategy_index + 1} 步</span>` : "";
          return `<div class="cue-row" data-cue-row="${i}" style="--cue-color:${color};">
              <span class="cue-badge" data-cue-badge="${i}">${CIRCLED[i] || i + 1}</span>
              <span class="cue-body">
                <span class="cue-phrase">「${esc(c.stem_text)}」</span>
                <span class="cue-arrow-txt">→</span>
                <span class="cue-formula">${c.formula ? rich(`$${c.formula}$`, F) : ""}</span>
                ${c.note ? `<span class="cue-note">${rich(c.note, F)}</span>` : ""}
                ${step}
              </span>
            </div>`;
        }).join("")}
      </div>`;
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, String(v)));
    return el;
  }

  function attach(cardEl, q) {
    // Write the cues in the order their phrases come in the question: the arrows then never cross.
    const cues = getCues(q);
    if (!cardEl || !cues.length) return null;
    cardEl.classList.add("cue-host");
    cardEl.querySelectorAll(":scope > .cue-overlay").forEach((el) => el.remove());
    const svg = svgEl("svg", { class: "cue-overlay", "aria-hidden": "true" });
    cardEl.appendChild(svg);

    let visible = false;
    let raf = 0;
    let ro = null;

    const draw = () => {
      raf = 0;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (!visible) return;
      const panel = cardEl.querySelector('[data-assist-panel="hint"]');
      if (!panel || panel.classList.contains("hidden")) return;
      const w = cardEl.clientWidth;
      const h = cardEl.clientHeight;
      if (!w || !h) return;
      svg.setAttribute("width", w);
      svg.setAttribute("height", h);
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      const cardRect = cardEl.getBoundingClientRect();
      const scale = cardRect.width / (cardEl.offsetWidth || 1) || 1;
      const ox = cardRect.left + cardEl.clientLeft * scale;
      const oy = cardRect.top + cardEl.clientTop * scale;
      const toLocal = (r) => ({
        left: (r.left - ox) / scale,
        right: (r.right - ox) / scale,
        top: (r.top - oy) / scale,
        bottom: (r.bottom - oy) / scale
      });

      const roots = [cardEl.querySelector(".q-stem-text")].filter(Boolean);
      const defs = svgEl("defs");
      svg.appendChild(defs);

      // First find every phrase, so cues whose phrases share a line can be routed together.
      const found = cues.map((cue, i) => {
        const range = findPhraseRange(roots, cue.stem_text);
        const badge = panel.querySelector(`[data-cue-badge="${i}"]`);
        if (!range) console.warn("[cue-arrows] phrase not found:", q?.id, cue.stem_text);
        if (!range || !badge) return null;
        const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5).map(toLocal);
        return rects.length ? { rects, badge } : null;
      });
      // Group cues whose phrases start on the same line (cues are in stem order, so a line's
      // cues sit next to each other in the list).
      const lineOf = found.map(() => -1);
      const lineTops = [];
      found.forEach((f, i) => {
        if (!f) return;
        const top = f.rects[0].top;
        let li = lineTops.findIndex((t) => Math.abs(t - top) < 4);
        if (li < 0) { li = lineTops.length; lineTops.push(top); }
        lineOf[i] = li;
      });
      // Within a line, the later (further right) cue runs higher in the gap above the line and
      // takes a lane nearer the text. Its line then passes above the earlier cue's start instead
      // of through it, and stays inside the earlier cue's path up the margin, so the two never
      // cross. Between lines, earlier lines keep the lanes nearer the text, as before.
      const posInLine = found.map(() => 0);
      const countInLine = found.map(() => 1);
      found.forEach((f, i) => {
        if (!f) return;
        const same = found.map((g, j) => (g && lineOf[j] === lineOf[i] ? j : -1)).filter((j) => j >= 0);
        posInLine[i] = same.indexOf(i);
        countInLine[i] = same.length;
      });
      const laneOrder = found
        .map((f, i) => i)
        .filter((i) => found[i])
        .sort((a, b) => (lineOf[a] - lineOf[b]) || (b - a));
      const laneRank = found.map(() => 0);
      laneOrder.forEach((i, rank) => { laneRank[i] = rank; });
      const laneN = laneOrder.length;
      const laneGap = laneN > 1 ? Math.min(5, (LANE_MAX_X - LANE_MIN_X) / (laneN - 1)) : 0;

      cues.forEach((cue, i) => {
        const color = COLORS[i % COLORS.length];
        if (!found[i]) return;
        const { rects, badge } = found[i];

        const g = svgEl("g", { class: "cue-g" });
        rects.forEach((r) => {
          g.appendChild(svgEl("rect", {
            x: r.left - 1.5, y: r.top + 1, width: r.right - r.left + 3, height: r.bottom - r.top - 2,
            rx: 3, fill: color, "fill-opacity": 0.16
          }));
          g.appendChild(svgEl("line", {
            x1: r.left - 1, y1: r.bottom - 0.5, x2: r.right + 1, y2: r.bottom - 0.5,
            stroke: color, "stroke-width": 2, "stroke-linecap": "round", "stroke-opacity": 0.9
          }));
        });

        const markerId = `cue-head-${q.id}-${i}`.replace(/[^A-Za-z0-9_-]/g, "_");
        const marker = svgEl("marker", {
          id: markerId, viewBox: "0 0 10 10", refX: 8.5, refY: 5,
          markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse", markerUnits: "userSpaceOnUse"
        });
        marker.appendChild(svgEl("path", { d: "M0,0 L10,5 L0,10 z", fill: color }));
        defs.appendChild(marker);

        const first = rects[0];
        const b = toLocal(badge.getBoundingClientRect());
        const laneX = LANE_MAX_X - laneGap * laneRank[i];
        // Leave the phrase from its top edge, run left along the gap above the line, up the
        // margin, then right into the badge. The gap between two lines of the question is a few
        // pixels of line spacing plus the empty top of the characters: the runs stay in the
        // middle of it, clear of the line above (and its underlines) and of this line's text.
        const m = countInLine[i];
        const step = m > 1 ? Math.min(3.2, 5.5 / (m - 1)) : 0;
        const gapMid = first.top - 0.75;
        const gapY = gapMid + step * ((m - 1) / 2 - posInLine[i]);
        const sx = first.left + 5;
        const sy = Math.max(first.top + 2, gapY + 1);
        const rad = Math.max(0.5, Math.min(4, sy - gapY, (sx - laneX) / 2));
        const ty = (b.top + b.bottom) / 2;
        const tx = b.left - 1.5;
        const d = [
          `M ${sx} ${sy}`,
          `L ${sx} ${gapY + rad}`,
          `Q ${sx} ${gapY} ${sx - rad} ${gapY}`,
          `L ${laneX + 4} ${gapY}`,
          `Q ${laneX} ${gapY} ${laneX} ${gapY - 4}`,
          `L ${laneX} ${ty + 4}`,
          `Q ${laneX} ${ty} ${laneX + 4} ${ty}`,
          `L ${tx} ${ty}`
        ].join(" ");
        // An edge in the card's colour under the line keeps it readable where it passes over text.
        g.appendChild(svgEl("path", {
          d, class: "cue-halo", fill: "none", "stroke-width": 4, "stroke-opacity": 0.85,
          "stroke-linejoin": "round", "stroke-linecap": "round"
        }));
        g.appendChild(svgEl("path", {
          d, fill: "none", stroke: color, "stroke-width": 1.8,
          "stroke-linejoin": "round", "stroke-linecap": "round", "marker-end": `url(#${markerId})`
        }));
        g.appendChild(svgEl("circle", { cx: sx, cy: sy, r: 2.3, fill: color }));
        svg.appendChild(g);
      });
    };

    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(draw);
    };

    const setVisible = (on) => {
      visible = Boolean(on);
      svg.classList.toggle("on", visible);
      if (visible) {
        if (!ro && typeof ResizeObserver !== "undefined") {
          ro = new ResizeObserver(schedule);
          ro.observe(cardEl);
          const stem = cardEl.querySelector(".q-stem-text");
          if (stem) ro.observe(stem);
        }
        schedule();
        // Fonts and KaTeX can move the text a moment later.
        setTimeout(schedule, 120);
        setTimeout(schedule, 600);
        document.fonts?.ready?.then(schedule).catch(() => {});
      } else {
        if (ro) { ro.disconnect(); ro = null; }
        draw();
      }
    };

    return { setVisible, refresh: schedule };
  }

  window.CueArrows = { getCues, listHtml, attach, findPhraseRange };
})();
