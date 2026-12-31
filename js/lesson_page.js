/**
 * 教學區的頁面：打開一個單元的教學內容、用筆在上面寫、跳去題目再回來。
 *
 * The content is drawn by js/lesson.js, the writing is js/lesson_ink.js, reading and saving is
 * js/lesson_sync.js. The pen toolbar is the question page's own (js/app.js moves it here), and the paper is
 * zoomed by the same js/zoom_pan.js. On a phone the page is reflowed for reading (no ink) until 手寫版面 is pressed.
 */
(function () {
  "use strict";
  const READ_BELOW = 640; // the same limit as in js/lesson.js
  const $ = (id) => document.getElementById(id);

  class LessonPage {
    // d: { sync, tool, showView, showToast, onBack(origin), onQuestion(id), onActivate(ctrl) }
    constructor(d) {
      this.d = d;
      this.lesson = null;   // { id, row_id, title, review_status } of the open lesson
      this.origin = null;   // where 返回 goes: { view: "chapters" } or { view: "workspace", ... }
      this.ink = null;
      this.wantPaper = false;
      this.place = 0;
      this.turn = 0;        // goes up with every open and close, so a late answer is not drawn on another lesson
      this.lastInkAt = 0;
      this.view = $("viewLesson");
      this.stack = $("lessonStack");
      this.read = $("lessonRead");
      this.host = $("lessonHost");
      this.zoom = new window.CardZoomPanController({
        workspaceEl: this.view,
        hostEl: this.host,
        contentEl: this.stack,
        resetPillEl: $("lessonZoomResetPill"),
        resetTextEl: $("lessonZoomResetText"),
        isFingerDrawOn: () => d.tool.fingerDraw,
        isLassoDragging: () => this.areas().some((c) => c.isLassoInteractionActive()),
        onZoomSettled: () => this.layout()
      });
      const handlers = {
        onQuestion: (id) => { this.keepPlace(); d.onQuestion(id); },
        onMoreSpace: (id) => { if (this.ready()) this.ink.addSpace(id); },
        onResize: () => this.layout()
      };
      [this.stack, this.read].forEach((el) => {
        window.LessonView.bind(el, handlers);
        el.addEventListener("pointerdown", (e) => {
          if (e.pointerType !== "pen" && !(e.pointerType === "touch" && d.tool.fingerDraw)) return;
          if (this.isPaper() && !this.ink && e.target.closest(".ls-ink") && !e.target.closest("button")) this.ready();
        }, true);
      });
      $("lessonBackBtn").addEventListener("click", () => window.withButtonLoading($("lessonBackBtn"), () => d.onBack(this.origin)));
      $("lessonPaperBtn").addEventListener("click", () => {
        this.wantPaper = !this.wantPaper;
        this.layout();
        window.scrollTo(0, 0);
      });
      window.addEventListener("resize", () => this.layout());
      document.addEventListener("visibilitychange", () => { if (!document.hidden) this.check(); });
      d.sync.lessons.onInkReplaced = (id) => { if (id === this.lesson?.id) this.replaceInk(); };
    }

    isOpen() { return Boolean(this.lesson); }
    shown() { return this.view.classList.contains("active"); }
    isPaper() { return this.wantPaper || !this.view.clientWidth || this.view.clientWidth >= READ_BELOW; }
    areas() { return this.ink ? [...this.ink.areas.values()] : []; }

    // May it be written on now? Says why not.
    ready() {
      if (this.ink) return true;
      if (Date.now() - (this._told || 0) > 2500) {
        this._told = Date.now();
        this.d.showToast(this.inkFailed ? "這份教學區的筆跡還沒載入成功，請先按「重試」" : "筆跡載入中，請稍候再寫");
      }
      return false;
    }

    async open(lesson, origin) {
      this.close();
      const turn = this.turn;
      const { sync } = this.d;
      const row = sync.catalog.byRowId.get(lesson.row_id);
      const ch = sync.catalog.byChapterId.get(row?.chapter_id);
      this.lesson = lesson;
      this.origin = origin;
      this.wantPaper = false;
      this.place = 0;
      $("lessonChapter").textContent = ch?.code ? `${ch.code}・` : "";
      $("lessonSub").textContent = row?.title || lesson.title;
      $("lessonDraftBadge").classList.toggle("hidden", lesson.review_status === "published");
      $("lessonBackLabel").textContent = origin.view === "workspace" ? "題目" : "章節";
      this.note("教學內容載入中…");
      this.d.showView("lesson");
      const inkRead = sync.lessons.openInk(lesson.id).catch(() => ({ failed: true }));
      const got = await sync.lessons.loadBody(lesson.id).catch(() => ({ failed: true }));
      if (turn !== this.turn) return;
      if (!got.lesson) {
        if (got.gone) this.note("這份教學區目前沒有開放。");
        else this.note("教學內容沒有載入成功，請檢查網路。題目和其他功能不受影響。", () => this.open(lesson, origin));
        return;
      }
      if (got.old && sync.checkOnline()) this.d.showToast("網路不穩，先顯示這台裝置上次載入的教學內容");
      try {
        const F = window.ChemFormat;
        this.stack.innerHTML = window.LessonView.html(got.lesson, F, {
          // Counted in the list this person sees, so a student never gets a button to a draft question.
          questionNo: (id) => (row?.questions || []).findIndex((q) => q.id === id) + 1
        });
      } catch (err) {
        console.warn("[lesson] could not be drawn", err);
        this.stack.replaceChildren();
        this.note("這份教學區的內容有問題，暫時顯示不出來。");
        return;
      }
      this.note("");
      this.zoom.resetZoom({ silent: true, animate: false });
      this.layout();
      await this.mountInk(turn, await inkRead);
    }

    // Nothing can be written before the saved ink is here: it would be saved over ink nobody sees.
    async mountInk(turn, got) {
      if (turn !== this.turn) return;
      this.inkFailed = Boolean(got.failed);
      if (got.failed) {
        this.note("筆跡載入失敗，重試成功前無法書寫，以免蓋掉原本的筆跡。", async () => {
          this.note("");
          this.inkFailed = false;
          await this.mountInk(turn, await this.d.sync.lessons.openInk(this.lesson.id).catch(() => ({ failed: true })));
        });
        return;
      }
      this.drawInk(got.ink);
      this.check();
    }

    drawInk(data) {
      const id = this.lesson.id;
      this.ink = window.LessonInk.mount(this.stack.querySelector(".ls-fit") || this.read, {
        key: `lesson:${id}`,
        data,
        getToolState: () => this.d.tool,
        onActivate: this.d.onActivate,
        onClipboardChange: (has) => $("dockPaste")?.classList.toggle("hidden", !has),
        onChange: (ink) => { this.lastInkAt = Date.now(); this.d.sync.lessons.saveInk(id, ink); }
      });
      this.ink.setFingerDraw(this.d.tool.fingerDraw);
      this.layout();
    }

    // Another device wrote on this lesson: put its ink on the page once the pen has been still for a moment.
    replaceInk() {
      clearTimeout(this._replaceTimer);
      const turn = this.turn;
      this._replaceTimer = setTimeout(() => {
        if (turn !== this.turn || !this.ink) return;
        const { lessons } = this.d.sync;
        const writing = Date.now() - this.lastInkAt < 1500 || this.areas().some((c) => c.currentStroke || c.isLassoInteractionActive());
        if (writing || lessons.busy.has(this.lesson.id)) { this.replaceInk(); return; }
        const old = this.ink;
        this.ink = null;
        old.destroy(); // saves what it still holds first
        const ink = lessons.adopt(this.lesson.id);
        this.drawInk(ink || lessons.docs.get(this.lesson.id)?.ink || null);
        if (ink && this.shown()) this.d.showToast("已加上你在另一台裝置寫的筆跡");
      }, 300);
    }

    // 刪除未上傳暫存 took the ink of this lesson off the device: show the cloud's, or lock the page.
    async reloadInk() {
      if (!this.ink || this.d.sync.lessons.docs.has(this.lesson.id)) return;
      this.ink.destroy();
      this.ink = null;
      const turn = this.turn;
      await this.mountInk(turn, await this.d.sync.lessons.openInk(this.lesson.id).catch(() => ({ failed: true })));
    }

    check() { if (this.lesson && this.shown()) this.d.sync.lessons.check(this.lesson.id); }

    // Paper (question-card width, zoomed to the screen, ink on) or, on a phone, reading (reflowed, ink away).
    layout() {
      if (!this.lesson || !this.view.clientWidth) return;
      const paper = this.isPaper();
      const box = this.stack.querySelector(".ls-fit") || this.read.querySelector(".ls-fit");
      const home = paper ? this.stack : this.read;
      this.view.classList.toggle("lesson-reading", !paper);
      const btn = $("lessonPaperBtn");
      btn.classList.toggle("hidden", this.view.clientWidth >= READ_BELOW);
      btn.textContent = paper ? "閱讀版面" : "手寫版面";
      if (!box) return;
      if (box.parentNode !== home) {
        home.appendChild(box);
        if (paper) this.zoom.resetZoom({ silent: true, animate: false });
      }
      const next = window.LessonView.fit(home, paper ? { zoom: this.zoom.getScale() } : {});
      if (paper) this.zoom.syncHostHeight();
      this.ink?.setLayout(next);
    }

    note(text, retry = null) {
      const el = $("lessonNote");
      el.classList.toggle("hidden", !text);
      el.replaceChildren();
      if (!text) return;
      const p = document.createElement("span");
      p.textContent = text;
      el.append(p);
      if (!retry) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn sm";
      b.textContent = "重試";
      b.addEventListener("click", () => window.withButtonLoading(b, retry));
      el.append(b);
    }

    // Where the reader is, in the page's own px, to come back to after a question.
    topOf() { return (this.isPaper() ? this.host : this.read).getBoundingClientRect().top + window.scrollY; }
    keepPlace() { this.place = (window.scrollY - this.topOf()) / (this.isPaper() ? this.zoom.getScale() : 1); }

    // Back from a question: the page is still there, with its open answers and pictures.
    resume() {
      this.d.showView("lesson");
      this.zoom.resetZoom({ silent: true, animate: false });
      this.layout();
      window.scrollTo(0, Math.max(0, this.topOf() + this.place * (this.isPaper() ? this.zoom.getScale() : 1)));
      this.check();
    }

    // ---- pen toolbar -------------------------------------------------------
    undo() { this.ink?.undo(); this.layout(); }
    redo() { this.ink?.redo(); this.layout(); }
    expand() {
      if (!this.ready()) return;
      const secs = [...this.stack.querySelectorAll(".ls-sec")].filter((s) => s.querySelector("[data-ls-blank]"));
      const last = this.ink.active?.stageEl.closest(".ls-sec");
      // The part written on last, if it is still on the screen; otherwise the one in the middle of it.
      const at = (s) => s.getBoundingClientRect();
      const mid = window.innerHeight / 2;
      const seen = last && secs.includes(last) && at(last).bottom > 0 && at(last).top < window.innerHeight ? last : null;
      const sec = seen || secs.find((s) => at(s).bottom > mid) || secs[secs.length - 1];
      if (sec) this.ink.addSpace(sec.querySelector("[data-ls-blank]").dataset.lsInk);
      this.layout();
    }
    async askClear() {
      if (!this.ink?.hasInk()) return;
      const turn = this.turn;
      const yes = await window.UI.confirm({
        title: "清除這個單元的筆跡？",
        message: "你寫在這份教學區的筆跡會全部清掉，收起來的答案裡面也會。題目上的筆跡不受影響。清除後可以按「復原」拿回來。",
        okText: "清除",
        danger: true
      });
      if (!yes || turn !== this.turn || !this.ink) return;
      this.ink.clear();
    }

    close() {
      this.turn += 1;
      clearTimeout(this._replaceTimer);
      if (this.ink) { this.ink.destroy(); this.ink = null; }
      this.inkFailed = false;
      this.lesson = null;
      this.stack.replaceChildren();
      this.read.replaceChildren();
    }
  }

  window.LessonPage = LessonPage;
})();
