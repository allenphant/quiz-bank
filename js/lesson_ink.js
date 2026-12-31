/**
 * 教學區手寫：用題目頁同一套筆（js/canvas.js 的 QuestionInkController）寫在教學內容上。
 *
 * Each part of the lesson (data-ls-ink) is an ink area of its own. Opening an answer, turning to the next
 * picture or adding space moves the parts below it, never the ink on them. One pen stroke can run across
 * parts, like it runs from a question into its writing pad.
 *
 * Saved as { format: 1, width: 792, areas: { "<part id>": { strokes, pad_height? } } }; empty parts are left out.
 */
(function (root) {
  "use strict";

  function mount(el, opts) {
    const Ink = root.QuestionInkController;
    const saved = (opts.data && opts.data.areas) || {};
    const areas = new Map();
    const undo = [];
    const redo = [];
    let paper = true;
    let scale = 1;

    const collect = () => {
      // Parts that are no longer in the lesson keep their ink in the saved data.
      const out = {};
      for (const [id, a] of Object.entries(saved)) if (!areas.has(id)) out[id] = a;
      areas.forEach((c, id) => {
        const s = c.exportState();
        if (!s.strokes.length && !(c.padEl && s.pad_height > 0)) return;
        out[id] = c.padEl ? { strokes: s.strokes, pad_height: s.pad_height } : { strokes: s.strokes };
      });
      return { format: 1, width: root.LessonView.PAPER, areas: out };
    };

    el.querySelectorAll("[data-ls-ink]").forEach((stageEl) => {
      const id = stageEl.dataset.lsInk;
      const canvasEl = document.createElement("canvas");
      canvasEl.className = "ls-canvas";
      canvasEl.setAttribute("aria-hidden", "true");
      stageEl.appendChild(canvasEl);
      const c = new Ink({
        key: `${opts.key}::${id}`,
        stageEl,
        canvasEl,
        padEl: "lsBlank" in stageEl.dataset ? stageEl.querySelector(".ls-blank-space") : null,
        defaultPadHeight: 0,
        minPadHeight: 0,
        ignoreButtonsForPen: true,
        releaseOffscreen: true,
        getToolState: opts.getToolState,
        getScale: () => scale,
        isReadOnly: () => !paper || Boolean(opts.isReadOnly?.()),
        onActivate: (ctrl) => { api.active = ctrl; opts.onActivate?.(ctrl); },
        onChange: () => opts.onChange?.(collect()),
        onUndoPush: (ctrl) => {
          Ink.dropRedo(redo);
          undo.push(ctrl);
          if (undo.length > 300) undo.shift();
        },
        onClipboardChange: opts.onClipboardChange,
        getHandoffTargets: () => [...areas.values()]
      });
      areas.set(id, c);
      c.loadState(saved[id] || {}); // also puts a blank part back to its own height
    });

    const api = {
      active: null,
      areas,
      collect,
      /** paper = false: the page is reflowed for reading, so the ink is hidden and locked. */
      setLayout(next) {
        paper = next.paper;
        scale = next.scale;
        areas.forEach((c) => c.syncCanvasSize());
      },
      setFingerDraw(on) { areas.forEach((c) => c.setFingerDrawMode(on)); },
      undo: () => Boolean(Ink.undoFromHistory(undo, redo)),
      redo: () => Boolean(Ink.redoFromHistory(redo, undo)),
      addSpace(id) { return Boolean(areas.get(id)?.expandPad()); },
      /** One step of 復原, however many parts had ink. */
      clear() {
        const inked = [...areas.values()].filter((c) => c.strokes.length > 0);
        if (!inked.length) return false;
        Ink.clearTogether(inked);
        return true;
      },
      hasInk: () => [...areas.values()].some((c) => c.strokes.length > 0),
      destroy() {
        // Each area hands over what it still holds back (a 復原 a moment ago); collect() needs them all for that.
        areas.forEach((c) => c.destroy());
        areas.forEach((c) => c.canvas.remove());
        areas.clear();
      }
    };
    return api;
  }

  root.LessonInk = { mount };
})(window);
