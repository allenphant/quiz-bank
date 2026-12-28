/**
 * 教學區：把一個單元的教學內容（資料）畫成頁面。
 *
 * The content is data only (see lessons.content), so any subject and chapter can have one:
 *   { title, lead, sections: [{ title, tag?, blocks: [...] }], recap: [...] }
 * Blocks: text, figure, split (figure beside text), formula, example (steps folded until opened),
 *   ask (answer folded), note, frames (one picture at a time), practice (links to the unit's questions).
 * All text goes through ChemFormat.formatRichText and every drawing through sanitizeSvg, like the questions.
 */
(function (root) {
  "use strict";
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);

  function html(lesson, F, opts = {}) {
    const rich = (s) => F.formatRichText(s);
    const paras = (body) => list(body).map((p) => `<div class="ls-p">${rich(p)}</div>`).join("");
    const figure = (f) => {
      const svg = F.sanitizeSvg(f && f.svg);
      return svg ? `<figure class="ls-fig">${svg}${f.caption ? `<figcaption>${rich(f.caption)}</figcaption>` : ""}</figure>` : "";
    };
    const blocks = {
      text: (b) => `<div class="ls-text">${paras(b.body)}</div>`,
      figure,
      split: (b) => `<div class="ls-split">${figure(b.figure)}<div class="ls-side">${list(b.blocks).map(block).join("")}</div></div>`,
      formula: (b) => `<div class="ls-formula">${rich(b.math)}<ul>${list(b.variables).map((v) => `<li>${rich(v)}</li>`).join("")}</ul></div>`,
      example: (b) => `<div class="ls-example"><div class="ls-label">例題</div><div class="ls-q">${rich(b.question)}</div>
        <details><summary><span class="ls-when-closed">打開算法</span><span class="ls-when-open">收起算法</span></summary>
        <ol>${list(b.steps).map((s) => `<li><strong>${rich(s.title)}</strong><div>${rich(s.body)}</div></li>`).join("")}</ol>
        ${b.answer ? `<div class="ls-answer">答：${rich(b.answer)}</div>` : ""}</details></div>`,
      ask: (b) => `<div class="ls-ask"><div class="ls-label">想一想</div><div class="ls-q">${rich(b.question)}</div>
        <details><summary><span class="ls-when-closed">看答案</span><span class="ls-when-open">收起答案</span></summary><div class="ls-p">${rich(b.answer)}</div></details></div>`,
      note: (b) => `<div class="ls-note"><strong>${rich(b.title)}</strong>${paras(b.body)}</div>`,
      frames: (b) => {
        const fs = list(b.frames);
        return `<div class="ls-frames" data-ls-frames><div class="ls-frames-title">${rich(b.title)}</div>
          ${fs.map((f, i) => `<div class="ls-frame ls-split" data-ls-frame${i ? " hidden" : ""}>${figure(f)}<div class="ls-side"><div class="ls-frame-no">第 ${i + 1} 步，共 ${fs.length} 步</div><div class="ls-frame-title">${rich(f.title)}</div>${paras(f.body)}</div></div>`).join("")}
          <div class="ls-frame-nav"><button type="button" class="btn" data-ls-go="-1" disabled>上一步</button><button type="button" class="btn primary" data-ls-go="1">下一步</button></div></div>`;
      },
      practice: (b) => {
        const nos = list(b.question_ids).map((id) => ({ id, no: opts.questionNo ? opts.questionNo(id) : 0 })).filter((q) => q.no);
        return nos.length ? `<div class="ls-practice"><span>學完這段可以寫</span>${nos.map((q) => `<button type="button" class="btn sm" data-ls-question="${F.escapeHtml(q.id)}">第 ${q.no} 題</button>`).join("")}</div>` : "";
      }
    };
    function block(b) { return b && blocks[b.type] ? blocks[b.type](b) : ""; }

    const secs = list(lesson.sections);
    return `<div class="ls-page">
      <header class="ls-head"><h1>${rich(lesson.title)}</h1><p>${rich(lesson.lead)}</p>
        <nav class="ls-toc" aria-label="這一頁的段落">${secs.map((s, i) => `<button type="button" data-ls-jump="${i}"><b>${i + 1}</b><span>${rich(s.title)}</span></button>`).join("")}</nav></header>
      ${secs.map((s, i) => `<section class="ls-sec" data-ls-sec="${i}"><h2><b>${i + 1}</b><span>${rich(s.title)}</span>${s.tag ? `<em>${rich(s.tag)}</em>` : ""}</h2>${list(s.blocks).map(block).join("")}</section>`).join("")}
      ${list(lesson.recap).length ? `<section class="ls-sec ls-recap"><h2><span>這個單元要帶走的</span></h2><ul>${lesson.recap.map((r) => `<li>${rich(r)}</li>`).join("")}</ul></section>` : ""}
    </div>`;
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
      } else if (btn.dataset.lsGo) {
        const box = btn.closest("[data-ls-frames]");
        const fs = [...box.querySelectorAll("[data-ls-frame]")];
        const now = fs.findIndex((f) => !f.hidden);
        const next = Math.max(0, Math.min(fs.length - 1, now + Number(btn.dataset.lsGo)));
        fs.forEach((f, i) => { f.hidden = i !== next; });
        const [prev, fwd] = box.querySelectorAll("[data-ls-go]");
        prev.disabled = next === 0;
        fwd.disabled = next === fs.length - 1;
      }
    });
  }

  root.LessonView = { html, bind };
})(typeof window !== "undefined" ? window : globalThis);
