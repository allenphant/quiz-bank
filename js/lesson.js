/**
 * 教學區：把一個單元的教學內容（資料）畫成頁面。
 *
 * The content is data only (see lessons.content), so any subject and chapter can have one:
 *   { title, lead, sections: [{ id, title, tag?, blocks: [{ id, type, ... }] }], recap: [...] }
 * Blocks: text, figure, split (figure beside text), formula, example (steps folded until opened),
 *   ask (answer folded), note, frames (one picture at a time), practice (links to the unit's questions).
 * All text goes through ChemFormat.formatRichText and every drawing through sanitizeSvg, like the questions.
 *
 * Every part that can be written on carries data-ls-ink="<id>" (js/lesson_ink.js). The id comes from the
 * content's own section and block ids, so ink stays with its part when other parts are added or moved.
 */
(function (root) {
  "use strict";
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
  const PAPER = 792; // the same width as the question cards: ink is saved against this layout
  const READ_BELOW = 640; // narrower than this the page reflows for reading and the ink is put away

  function html(lesson, F, opts = {}) {
    const esc = F.escapeHtml;
    const rich = (s) => F.formatRichText(s);
    const paras = (body) => list(body).map((p) => `<div class="ls-p">${rich(p)}</div>`).join("");
    const stage = (id, cls, inner, attrs = "") => `<div class="ls-ink ${cls}" data-ls-ink="${esc(id)}"${attrs}>${inner}</div>`;
    // Not <details>: the pen has to write on what is inside, and the ink engine leaves <details> alone.
    // The button sits in the question's own ink area: the pen can write beside it, and a tap still presses it.
    const fold = (id, label, question, open, close, inner) => `${stage(id, "", `<div class="ls-label">${label}</div><div class="ls-q">${rich(question)}</div>
        <button type="button" class="ls-fold" data-ls-fold aria-expanded="false" data-open="${open}" data-close="${close}">${open}</button>`)}
        <div class="ls-folded" hidden>${stage(`${id}.a`, "", inner)}</div>`;
    const figure = (f) => {
      const svg = F.sanitizeSvg(f && f.svg);
      return svg ? `<figure class="ls-fig">${svg}${f.caption ? `<figcaption>${rich(f.caption)}</figcaption>` : ""}</figure>` : "";
    };
    const split = (b) => `${figure(b.figure)}<div class="ls-side">${list(b.blocks).map(inner).join("")}</div>`;
    const plain = {
      text: (b) => `<div class="ls-text">${paras(b.body)}</div>`,
      figure,
      split: (b) => `<div class="ls-split">${split(b)}</div>`,
      formula: (b) => `<div class="ls-formula">${rich(b.math)}<ul>${list(b.variables).map((v) => `<li>${rich(v)}</li>`).join("")}</ul></div>`,
      note: (b) => `<div class="ls-note"><strong>${rich(b.title)}</strong>${paras(b.body)}</div>`
    };
    function inner(b) { return b && plain[b.type] ? plain[b.type](b) : ""; }
    const special = {
      example: (b, id) => `<div class="ls-example">${fold(id, "例題", b.question, "打開算法", "收起算法", `<ol>${list(b.steps).map((s) => `<li><strong>${rich(s.title)}</strong><div>${rich(s.body)}</div></li>`).join("")}</ol>
        ${b.answer ? `<div class="ls-answer">答：${rich(b.answer)}</div>` : ""}`)}</div>`,
      ask: (b, id) => `<div class="ls-ask">${fold(id, "想一想", b.question, "看答案", "收起答案", `<div class="ls-p">${rich(b.answer)}</div>`)}</div>`,
      frames: (b, id) => {
        const fs = list(b.frames);
        return `<div class="ls-frames" data-ls-frames><div class="ls-frames-title">${rich(b.title)}</div>
          ${fs.map((f, i) => stage(`${id}.${i + 1}`, "ls-split", `${figure(f)}<div class="ls-side"><div class="ls-frame-no">第 ${i + 1} 步，共 ${fs.length} 步</div><div class="ls-frame-title">${rich(f.title)}</div>${paras(f.body)}</div>`, ` data-ls-frame${i ? " hidden" : ""}`)).join("")}
          <div class="ls-frame-nav"><button type="button" class="btn" data-ls-go="-1" disabled>上一步</button><button type="button" class="btn primary" data-ls-go="1">下一步</button></div></div>`;
      },
      practice: (b) => {
        const nos = list(b.question_ids).map((id) => ({ id, no: opts.questionNo ? opts.questionNo(id) : 0 })).filter((q) => q.no);
        return nos.length ? `<div class="ls-practice"><span>學完這段可以寫</span>${nos.map((q) => `<button type="button" class="btn sm" data-ls-question="${esc(q.id)}">第 ${q.no} 題</button>`).join("")}</div>` : "";
      }
    };
    const block = (b, id) => {
      if (!b) return "";
      if (special[b.type]) return special[b.type](b, id);
      const body = inner(b);
      return body ? stage(id, "", body) : "";
    };

    const secs = list(lesson.sections).map((s, i) => ({ ...s, id: s.id || `s${i + 1}` }));
    return `<div class="ls-fit"><div class="ls-page">
      <header class="ls-head">${stage("head", "", `<h1>${rich(lesson.title)}</h1><p>${rich(lesson.lead)}</p>`)}
        <nav class="ls-toc" aria-label="這一頁的段落">${secs.map((s, i) => `<button type="button" data-ls-jump="${i}"><b>${i + 1}</b><span>${rich(s.title)}</span></button>`).join("")}</nav></header>
      ${secs.map((s, i) => `<section class="ls-sec" data-ls-sec="${i}">${stage(`${s.id}.title`, "ls-title", `<h2><b>${i + 1}</b><span>${rich(s.title)}</span>${s.tag ? `<em>${rich(s.tag)}</em>` : ""}</h2>`)}
        ${list(s.blocks).map((b, k) => block(b, `${s.id}.${(b && b.id) || `b${k + 1}`}`)).join("")}
        <div class="ls-ink ls-blank-stage" data-ls-ink="${esc(s.id)}.blank" data-ls-blank><div class="ls-blank-space"></div></div>
        <button type="button" class="ls-blank-add" data-ls-more="${esc(s.id)}.blank">加一塊空白來寫</button></section>`).join("")}
      ${list(lesson.recap).length ? `<section class="ls-sec ls-recap">${stage("recap", "", `<h2><span>這個單元要帶走的</span></h2><ul>${lesson.recap.map((r) => `<li>${rich(r)}</li>`).join("")}</ul>`)}</section>` : ""}
    </div></div>`;
  }

  /**
   * Lay the page out for the room there is. Wide enough: the fixed 792px paper, shrunk to fit if it has to be.
   * On a phone: reflow for reading, unless opts.paper asks for the paper (to see or write ink).
   * opts.zoom: the paper is shrunk and zoomed by js/zoom_pan.js, like the question cards; its scale now.
   * Returns { paper, scale }.
   */
  function fit(el, opts = {}) {
    const box = el.querySelector(".ls-fit");
    const page = el.querySelector(".ls-page");
    if (!box || !page) return { paper: false, scale: 1 };
    const room = el.clientWidth;
    if (opts.zoom) {
      page.classList.remove("ls-read");
      fitMath(page, false);
      return { paper: true, scale: opts.zoom };
    }
    const paper = room >= READ_BELOW || Boolean(opts.paper);
    page.classList.toggle("ls-read", !paper);
    fitMath(page, !paper);
    const scale = paper ? Math.min(1, (room - (room < READ_BELOW ? 8 : room < PAPER + 28 ? 16 : 28)) / PAPER) : 1;
    page.style.transform = scale < 1 ? `scale(${scale.toFixed(4)})` : "";
    box.style.width = paper ? `${Math.floor(PAPER * scale)}px` : "";
    box.style.height = scale < 1 ? `${Math.ceil(page.offsetHeight * scale)}px` : "";
    return { paper, scale };
  }

  // Reading on a phone: a formula a little too wide is made smaller instead of cut at the edge.
  // Below 0.62 it would be hard to read, so then it slides sideways as before.
  function fitMath(page, narrow) {
    page.querySelectorAll(".math-block").forEach((m) => {
      m.style.fontSize = "";
      if (!narrow || !m.clientWidth || m.scrollWidth <= m.clientWidth) return;
      const s = getComputedStyle(m);
      const pad = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) || 0;
      const by = (m.clientWidth - pad - 2) / (m.scrollWidth - pad);
      m.style.fontSize = `${(parseFloat(s.fontSize) * Math.max(0.62, by)).toFixed(1)}px`;
    });
  }

  function bind(el, handlers = {}) {
    el.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn || !el.contains(btn)) return;
      if (btn.dataset.lsJump) {
        const smooth = !root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        el.querySelector(`[data-ls-sec="${btn.dataset.lsJump}"]`)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
      } else if (btn.dataset.lsQuestion) {
        handlers.onQuestion?.(btn.dataset.lsQuestion);
      } else if ("lsFold" in btn.dataset) {
        const open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(open));
        btn.textContent = open ? btn.dataset.close : btn.dataset.open;
        btn.closest(".ls-ink").nextElementSibling.hidden = !open;
        handlers.onResize?.();
      } else if (btn.dataset.lsMore) {
        handlers.onMoreSpace?.(btn.dataset.lsMore);
        handlers.onResize?.();
      } else if (btn.dataset.lsGo) {
        const box = btn.closest("[data-ls-frames]");
        const fs = [...box.querySelectorAll("[data-ls-frame]")];
        const now = fs.findIndex((f) => !f.hidden);
        const next = Math.max(0, Math.min(fs.length - 1, now + Number(btn.dataset.lsGo)));
        fs.forEach((f, i) => { f.hidden = i !== next; });
        const [prev, fwd] = box.querySelectorAll("[data-ls-go]");
        prev.disabled = next === 0;
        fwd.disabled = next === fs.length - 1;
        handlers.onResize?.();
      }
    });
  }

  root.LessonView = { html, bind, fit, PAPER };
})(typeof window !== "undefined" ? window : globalThis);
