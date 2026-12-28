/**
 * Built-In Full Mock Exam Controller (v5)
 * - Lobby (#viewExams): Lists subject mock exams, best scores, resume in-progress, and past review papers
 * - Authentic Exam Room (#viewExamPaper):
 *   - Live countdown timer (with gentle overtime notice at 00:00, no forced lockout)
 *   - Strictly hides 基礎觀念, 解題思路, 核對詳解, and strategy hints (提示：) while in_progress
 *   - Full Apple Pencil canvas + Lasso + Dual Eraser + Full-Bleed CardZoomPanController
 *   - Instant post-submit auto-grading: Single-choice + 分科測驗-style multi-choice partial credit (any option count)
 *   - Free-response self-scoring rubric controls (live total score recalculation)
 *   - Automatic Mistake Book collection for wrong/partial items (works 100% offline with reconnect auto-sync)
 */
(function () {
  const F = window.ChemFormat;
  const STAR_OUTLINE = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
  const STAR_FILLED = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;

  function roundScore(v) {
    return Math.round((Number(v) || 0) * 100) / 100;
  }

  function formatScoreNum(v) {
    const n = roundScore(v);
    return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
  }

  // Single-choice: all or nothing. Multi-choice: 分科測驗-style partial credit,
  // (n - 2k) / n of the points for k wrong choices, n = number of options (5 if unknown).
  function multiChoiceOptionCount(q) {
    const n = Array.isArray(q?.options) ? q.options.length : 0;
    return n >= 2 ? n : 5;
  }

  function scoreObjectiveQuestion(q, pickedArr, maxPoints) {
    const picked = [...new Set((pickedArr || []).map((x) => String(x).toUpperCase()))].sort();
    const keys = [...new Set((q.answer_keys || []).map((x) => String(x).toUpperCase()))].sort();
    const maxPts = Number(maxPoints) || 0;

    if (q.question_type === "single_choice") {
      const ok = picked.length === 1 && keys.length === 1 && picked[0] === keys[0];
      return {
        selected: picked,
        score: ok ? maxPts : 0,
        max_points: maxPts,
        is_correct: ok,
        diff_count: ok ? 0 : 1
      };
    }

    if (q.question_type === "multi_choice") {
      const optCount = multiChoiceOptionCount(q);
      if (picked.length === 0) {
        return {
          selected: [],
          score: 0,
          max_points: maxPts,
          is_correct: false,
          diff_count: optCount
        };
      }
      const pSet = new Set(picked);
      const kSet = new Set(keys);
      let diff = 0;
      for (const x of pSet) if (!kSet.has(x)) diff += 1;
      for (const x of kSet) if (!pSet.has(x)) diff += 1;
      const earned = Math.max(0, roundScore((maxPts * (optCount - 2 * diff)) / optCount));
      return {
        selected: picked,
        score: earned,
        max_points: maxPts,
        is_correct: diff === 0,
        diff_count: diff
      };
    }

    return {
      selected: picked,
      score: 0,
      max_points: maxPts,
      is_correct: null,
      diff_count: null
    };
  }

  function scoreFreeSubQuestions(subQuestions, subSelectedMap, maxPoints) {
    const pickedMap = { ...(subSelectedMap || {}) };
    const subScores = {};
    let earned = 0;
    for (const sq of subQuestions || []) {
      const id = String(sq.id);
      const picked = String(pickedMap[id] || "").toUpperCase();
      const key = String(sq.answer_key || "").toUpperCase();
      const pts = Number(sq.points) || 0;
      const got = picked && key && picked === key ? pts : 0;
      subScores[id] = got;
      earned += got;
    }
    const maxPts = Number(maxPoints) || 0;
    const clamped = Math.min(maxPts, roundScore(earned));
    return {
      sub_selected: pickedMap,
      sub_scores: subScores,
      score: clamped,
      max_points: maxPts,
      auto_graded: true,
      self_graded: true,
      is_correct: clamped >= maxPts
    };
  }

  // How many questions of a paper have an answer picked (手寫 questions with parts: any part).
  function answeredCount(session) {
    return Object.values(session?.item_results || {}).filter((r) =>
      (Array.isArray(r?.selected) && r.selected.length > 0)
      || Object.values(r?.sub_selected || {}).some(Boolean)).length;
  }

  function paperHasWork(session) {
    return answeredCount(session) > 0
      || Object.values(session?.strokes_by_question || {}).some((x) => (x?.strokes || []).length > 0);
  }

  function flattenExamItems(exam, byQuestionId) {
    const list = [];
    let num = 0;
    for (let sIdx = 0; sIdx < (exam.sections || []).length; sIdx++) {
      const sec = exam.sections[sIdx];
      for (const it of sec.items || []) {
        const q = byQuestionId.get(it.question_id);
        if (!q) continue;
        num += 1;
        list.push({
          number: num,
          sectionIndex: sIdx,
          sectionTitle: sec.title || "",
          sectionSubtitle: sec.subtitle || "",
          points: Number(it.points) || 0,
          subQuestions: Array.isArray(it.sub_questions) ? it.sub_questions : [],
          question: q
        });
      }
    }
    return list;
  }

  // Marks a paper from its answers, the way 交卷 does. js/supabase_sync.js calls it too, when the
  // paper being handed in also holds answers that another device had saved.
  function gradeItems(flatItems, itemResults) {
    const items = { ...(itemResults || {}) };
    let objective = 0;
    let subjective = 0;
    for (const entry of flatItems) {
      const q = entry.question;
      const prev = items[q.id] || {};
      if (q.question_type !== "free_response") {
        items[q.id] = scoreObjectiveQuestion(q, prev.selected || [], entry.points);
        objective += Number(items[q.id].score) || 0;
        continue;
      }
      if (entry.subQuestions && entry.subQuestions.length > 0) {
        items[q.id] = { ...prev, ...scoreFreeSubQuestions(entry.subQuestions, prev.sub_selected || {}, entry.points) };
      } else {
        items[q.id] = {
          ...prev,
          score: prev.self_graded ? (Number(prev.score) || 0) : 0,
          max_points: entry.points,
          self_graded: Boolean(prev.self_graded),
          is_correct: prev.self_graded ? (Number(prev.score) >= entry.points) : null
        };
      }
      if (items[q.id].self_graded || items[q.id].auto_graded) subjective += Number(items[q.id].score) || 0;
    }
    return {
      item_results: items,
      objective_score: roundScore(objective),
      subjective_score: roundScore(subjective),
      total_score: roundScore(objective + subjective)
    };
  }

  // --------------------------------------------------------------------------
  // Exam card facts (模擬考卷列表 and 歷屆試題 cards): what a student wants before pressing
  // start — how hard, which units, which question types, and how they did before.
  // --------------------------------------------------------------------------
  const EXAM_TYPE_LABELS = [
    ["single_choice", "單選"],
    ["multi_choice", "多選"],
    ["free_response", "手寫"]
  ];

  // 難度 1–5 set by the teacher in mock_exams.difficulty
  // (supabase/migrations/20261212_exam_card_meta.sql). Later this can prefer a value
  // calibrated from real score rates (e.g. ex.difficulty_calibrated) without touching
  // the card: only this function decides which number is shown.
  function examDifficulty(ex) {
    const n = Math.round(Number(ex?.difficulty_calibrated ?? ex?.difficulty));
    return n >= 1 && n <= 5 ? n : null;
  }

  // Reference constants (原子量, R …) shown on the paper once the exam starts.
  // mock_exams.constants first; before that column exists, the 參考… part of the old
  // description.
  function examConstants(ex) {
    const own = String(ex?.constants || "").trim();
    if (own) return own;
    const m = String(ex?.description || "").match(/參考(?:原子量|數據|常數)[\s\S]*$/);
    return m ? m[0].trim() : "";
  }

  function examTypeLine(items) {
    const counts = new Map();
    for (const it of items) {
      const t = it.question?.question_type || "";
      counts.set(t, (counts.get(t) || 0) + 1);
    }
    const parts = EXAM_TYPE_LABELS
      .filter(([t]) => counts.get(t))
      .map(([t, label]) => `${counts.get(t)} ${label}`);
    const known = new Set(EXAM_TYPE_LABELS.map(([t]) => t));
    const other = [...counts.entries()].filter(([t]) => !known.has(t)).reduce((n, [, c]) => n + c, 0);
    if (other) parts.push(`${other} 其他`);
    return parts.join("・");
  }

  // Unit tags: the concept rows (單元) the exam's questions belong to, in syllabus order.
  function examScopeTags(items, byRowId) {
    const seen = new Map();
    for (const it of items) {
      const row = byRowId?.get(it.question?.row_id);
      if (!row) continue;
      const label = String(row.cat_short || row.title || "").trim();
      if (!label || seen.has(label)) continue;
      seen.set(label, Number(row.sort_order) || 0);
    }
    return [...seen.entries()].sort((a, b) => a[1] - b[1]).map(([label]) => label);
  }

  function isStrategyHintGiven(text) {
    return /^提示[：:]/.test(String(text || "").trim());
  }

  class MockExamController {
    constructor(opts) {
      this.sync = opts.sync;
      this.getAttempts = opts.getAttempts;
      this.getAttempt = opts.getAttempt;
      this.isInMistakeBook = opts.isInMistakeBook;
      this.toggleQuestionBookmark = opts.toggleQuestionBookmark;
      this.markQuestionMastered = opts.markQuestionMastered;
      this.onExamProgress = opts.onExamProgress;
      this.onScoreSaved = opts.onScoreSaved;
      this.showView = opts.showView;
      this.showToast = opts.showToast;
      this.updateTeacherBanners = opts.updateTeacherBanners;
      this.buildSolutionPanelHtml = opts.buildSolutionPanelHtml;
      this.openMistakeBook = opts.openMistakeBook;
      this.onReturnHome = opts.onReturnHome;

      this.lobbyOriginView = "chapters";
      this.lobbySubjectId = null;
      this.sessions = [];

      this.currentExam = null;
      this.currentSession = null;
      this.flatItems = [];
      this.readOnlyMode = false;
      this.teacherAnnotateMode = false;
      this.returnToAdminOnExit = false;

      this.timerHandle = null;
      this.isPaused = false;
      this.overtimeNotified = false;
      this.tool = {
        mode: "pen",
        eraserMode: "stroke",
        laserMode: "trail",
        color: window.AppSettings?.get("penColor") || "#18181b",
        width: window.AppSettings?.get("penWidth") || 2.4,
        fingerDraw: false
      };
      this.inkControllers = new Map();
      // qId -> resend this device's current ink to the live-classroom peer (see app.js)
      this.realtimeResenders = new Map();
      this.solInkControllers = new Map();
      this.assistInkControllers = new Map();
      this.undoHistory = [];
      this.redoHistory = [];
      this.activeInk = null;
      this.zoomPan = null;
      this.scrollSpyRaf = 0;
      this.activeDotIndex = 0;
      this.allSolutionsExpanded = false;

      this.sync.gradeExamPaper = (examId, items) => {
        const exam = this.sync.catalog.byMockExamId.get(examId);
        const flat = exam ? flattenExamItems(exam, this.sync.catalog.byQuestionId) : [];
        // Every question must be here, or the score would come out too low.
        const total = (exam?.sections || []).reduce((n, sec) => n + (sec.items || []).length, 0);
        return flat.length && flat.length === total ? gradeItems(flat, items) : null;
      };

      this.bindStaticEvents();
    }

    forEachInkController(fn) {
      this.inkControllers.forEach((ctrl) => {
        if (!ctrl) return;
        fn(ctrl);
        if (ctrl.optPeer) fn(ctrl.optPeer);
      });
      this.solInkControllers.forEach((ctrl) => ctrl && fn(ctrl));
      this.assistInkControllers.forEach((group) => {
        if (!group) return;
        if (group.bar) fn(group.bar);
        if (group.concept) fn(group.concept);
        if (group.hint) fn(group.hint);
      });
    }

    bindStaticEvents() {
      const examsBackBtn = document.getElementById("examsBackBtn");
      examsBackBtn?.addEventListener("click", () => {
        window.withButtonLoading(examsBackBtn, () => this.onReturnHome(this.lobbyOriginView, this.lobbySubjectId));
      });

      const examPaperBackBtn = document.getElementById("examPaperBackBtn");
      examPaperBackBtn?.addEventListener("click", () => {
        window.withButtonLoading(examPaperBackBtn, () => this.exitExamPaper());
      });

      document.getElementById("examClockPill")?.addEventListener("click", () => {
        if (this.currentSession?.status === "in_progress" && !this.readOnlyMode) {
          this.pauseExam();
        }
      });

      document.getElementById("examResumeBtn")?.addEventListener("click", () => {
        this.resumeExam();
      });

      const examPauseExitBtn = document.getElementById("examPauseExitBtn");
      examPauseExitBtn?.addEventListener("click", () => {
        window.withButtonLoading(examPauseExitBtn, async () => {
          this.resumeExam({ silent: true });
          await this.exitExamPaper({ skipConfirm: true });
        });
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && this.isPaused) {
          this.resumeExam();
        }
      });

      const examSubmitBtn = document.getElementById("examSubmitBtn");
      examSubmitBtn?.addEventListener("click", () => {
        window.withButtonLoading(examSubmitBtn, () => this.confirmAndSubmit());
      });

      const examReturnAdminBtn = document.getElementById("examReturnAdminBtn");
      examReturnAdminBtn?.addEventListener("click", () => {
        window.withButtonLoading(examReturnAdminBtn, async () => {
          this.cleanupPaper();
          await this.onReturnHome("admin", null);
        });
      });

      const examsReturnAdminBtn = document.getElementById("examsReturnAdminBtn");
      examsReturnAdminBtn?.addEventListener("click", () => {
        window.withButtonLoading(examsReturnAdminBtn, () => this.onReturnHome("admin", null));
      });

      // Sticky Pencil Toolbar bindings for Exam Paper
      const dock = document.getElementById("examPencilDock");
      const examEraserPop = document.getElementById("examEraserModePopover");
      const examLaserPop = document.getElementById("examLaserModePopover");
      const closeExamEraserPop = () => {
        examEraserPop?.classList.add("hidden");
      };
      const closeExamLaserPop = () => {
        examLaserPop?.classList.add("hidden");
      };
      const positionExamPopover = (pop, anchorBtn) => {
        if (!pop || !anchorBtn) return;
        pop.classList.remove("hidden");
        const rect = anchorBtn.getBoundingClientRect();
        const popW = pop.offsetWidth || 210;
        const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.left + rect.width / 2 - popW / 2));
        const popH = pop.offsetHeight || 120;
        const top = rect.bottom + 8 + popH > window.innerHeight - 10
          ? Math.max(10, rect.top - popH - 8)
          : rect.bottom + 8;
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
      };
      const openExamEraserPop = (anchorBtn) => {
        closeExamLaserPop();
        positionExamPopover(examEraserPop, anchorBtn);
      };
      const openExamLaserPop = (anchorBtn) => {
        closeExamEraserPop();
        positionExamPopover(examLaserPop, anchorBtn);
      };

      if (dock) {
        const suppressStylusGesturesOnDock = (el) => {
          if (!el) return;
          el.addEventListener("touchstart", (e) => {
            const t = e.touches && e.touches[0];
            if (t && t.touchType === "stylus") {
              e.preventDefault();
            }
          }, { passive: false });
        };
        const bindInstantDockAction = (el, handler) => {
          if (!el) return;
          let lastPenAt = 0;
          let pressTimer = null;
          const clearPressed = () => {
            if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
            el.classList.remove("is-pressed");
          };
          el.addEventListener("pointerdown", (e) => {
            if (e.pointerType !== "pen") return;
            if (typeof e.button === "number" && e.button !== 0) return;
            e.preventDefault();
            lastPenAt = performance.now();
            el.classList.add("is-pressed");
            if (pressTimer) clearTimeout(pressTimer);
            pressTimer = setTimeout(clearPressed, 110);
            handler(e);
          });
          el.addEventListener("pointerup", clearPressed);
          el.addEventListener("pointercancel", clearPressed);
          el.addEventListener("click", (e) => {
            if (lastPenAt && performance.now() - lastPenAt < 450) {
              e.preventDefault();
              return;
            }
            handler(e);
          });
        };

        suppressStylusGesturesOnDock(dock);
        suppressStylusGesturesOnDock(examEraserPop);
        suppressStylusGesturesOnDock(examLaserPop);

        dock.querySelectorAll("[data-tool]").forEach((btn) => {
          bindInstantDockAction(btn, (e) => {
            const nextMode = btn.dataset.tool;
            if (nextMode === "eraser" && this.tool.mode === "eraser") {
              e.stopPropagation();
              if (examEraserPop && !examEraserPop.classList.contains("hidden")) {
                closeExamEraserPop();
              } else {
                openExamEraserPop(btn);
              }
              return;
            }
            if (nextMode === "laser" && this.tool.mode === "laser") {
              e.stopPropagation();
              if (examLaserPop && !examLaserPop.classList.contains("hidden")) {
                closeExamLaserPop();
              } else {
                openExamLaserPop(btn);
              }
              return;
            }
            this.tool.mode = nextMode;
            closeExamEraserPop();
            closeExamLaserPop();
            if (nextMode !== "laser") {
              this.forEachInkController((c) => c.clearLaser?.());
            }
            this.syncToolbarUI();
          });
        });
        examEraserPop?.querySelectorAll("[data-eraser-mode]").forEach((btn) => {
          bindInstantDockAction(btn, () => {
            this.tool.eraserMode = btn.dataset.eraserMode;
            this.syncToolbarUI();
            closeExamEraserPop();
          });
        });
        examLaserPop?.querySelectorAll("[data-laser-mode]").forEach((btn) => {
          bindInstantDockAction(btn, () => {
            this.tool.laserMode = btn.dataset.laserMode;
            this.syncToolbarUI();
            closeExamLaserPop();
          });
        });
        document.addEventListener("pointerdown", (e) => {
          if (examEraserPop && !examEraserPop.classList.contains("hidden")) {
            if (!e.target.closest("#examEraserModePopover") && !e.target.closest('#examPencilDock [data-tool="eraser"]')) {
              closeExamEraserPop();
            }
          }
          if (examLaserPop && !examLaserPop.classList.contains("hidden")) {
            if (!e.target.closest("#examLaserModePopover") && !e.target.closest('#examPencilDock [data-tool="laser"]')) {
              closeExamLaserPop();
            }
          }
        });
        document.addEventListener("keydown", (e) => {
          if (e.key === "Escape") {
            closeExamEraserPop();
            closeExamLaserPop();
          }
        });
        window.addEventListener("resize", () => {
          closeExamEraserPop();
          closeExamLaserPop();
        });
        // Quick colours come from the settings page (js/settings.js) and are redrawn
        // when they change: bind each dot once, and again after every redraw.
        const selectExamColor = (color) => {
          this.tool.color = color;
          if (this.tool.mode === "eraser") this.tool.mode = "pen";
          closeExamEraserPop();
          closeExamLaserPop();
          this.syncToolbarUI();
        };
        const bindExamColorDots = () => {
          dock.querySelectorAll("[data-color]").forEach((btn) => {
            if (btn.dataset.bound) return;
            btn.dataset.bound = "1";
            bindInstantDockAction(btn, () => selectExamColor(btn.dataset.color));
          });
          this.syncToolbarUI();
        };
        bindExamColorDots();
        window.addEventListener("qb-quick-colors-rendered", bindExamColorDots);
        window.addEventListener("qb-pick-color", (e) => {
          const { color, dockId } = e.detail || {};
          if (!color || (dockId && dockId !== "examPencilDock")) return;
          if (!dockId && this.teacherAnnotateMode) return;
          selectExamColor(color);
        });
        window.addEventListener("qb-pick-width", (e) => {
          if (!e.detail?.width) return;
          this.tool.width = Number(e.detail.width);
          this.syncToolbarUI();
        });
        dock.querySelectorAll("[data-width]").forEach((btn) => {
          bindInstantDockAction(btn, () => {
            this.tool.width = Number(btn.dataset.width) || 2.4;
            this.syncToolbarUI();
          });
        });
        bindInstantDockAction(document.getElementById("examDockFinger"), () => {
          this.tool.fingerDraw = !this.tool.fingerDraw;
          this.forEachInkController((ctrl) => ctrl.setFingerDrawMode?.(this.tool.fingerDraw));
          this.syncToolbarUI();
        });
        bindInstantDockAction(document.getElementById("examDockPaste"), () => {
          this.activeInk?.pasteFromClipboard?.();
        });
        bindInstantDockAction(document.getElementById("examDockUndo"), () => {
          const undone = window.QuestionInkController.undoFromHistory(this.undoHistory, this.redoHistory);
          if (undone) {
            this.activeInk = undone;
            return;
          }
          if (this.activeInk?.undo?.()) {
            this.redoHistory.push([this.activeInk]);
            return;
          }
          const entry = this.flatItems[this.activeDotIndex];
          if (!entry) return;
          const qid = entry.question.id;
          const ag = this.assistInkControllers.get(qid) || {};
          const fallbacks = [this.inkControllers.get(qid), this.inkControllers.get(qid)?.optPeer, ag.bar, ag.concept, ag.hint, this.solInkControllers.get(qid)];
          for (const c of fallbacks) {
            if (c && c !== this.activeInk && c.undo()) {
              this.redoHistory.push([c]);
              this.activeInk = c;
              return;
            }
          }
        });
        bindInstantDockAction(document.getElementById("examDockRedo"), () => {
          const redone = window.QuestionInkController.redoFromHistory(this.redoHistory, this.undoHistory);
          if (redone) this.activeInk = redone;
        });
        bindInstantDockAction(document.getElementById("examDockExpand"), () => {
          if (this.activeInk?.expandPad?.()) return;
          const entry = this.flatItems[this.activeDotIndex];
          if (entry) this.inkControllers.get(entry.question.id)?.expandPad?.();
        });
        bindInstantDockAction(document.getElementById("examDockClear"), (e) => {
          const Ink = window.QuestionInkController;
          const active = this.activeInk;
          const areasOf = (qid) => ({ ink: this.inkControllers.get(qid), sol: this.solInkControllers.get(qid), ...this.assistInkControllers.get(qid) });
          const qid = [...this.inkControllers.keys()].find((id) => {
            const a = areasOf(id);
            return active && (Object.values(a).includes(active) || a.ink.optPeer === active);
          });
          if (!qid) return;
          const areas = areasOf(qid);
          const scope = Ink.clearScope(areas, active);
          if (!scope) return;
          const runClear = () => {
            UI.confirm({
              ...Ink.clearText({ name: "這題", sol: scope.sol, marking: this.teacherAnnotateMode, panels: Boolean(areas.concept) }),
              okText: "清除",
              danger: true
            }).then((yes) => { if (yes && areas.ink.stageEl.isConnected) Ink.clearTogether(scope.parts); });
          };
          if (e && e.pointerType === "pen") {
            requestAnimationFrame(runClear);
          } else {
            runClear();
          }
        });
      }

      window.addEventListener("scroll", () => this.scheduleScrollSpy(), { passive: true });
      // Coming back to an open paper (tablet woke up, tab re-shown): if it was handed in
      // somewhere else meanwhile, switch to the handed-in version before saving anything.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") this.pullNewerPaper();
      });
    }

    syncToolbarUI() {
      const dock = document.getElementById("examPencilDock");
      if (!dock) return;
      dock.querySelectorAll("[data-tool]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tool === this.tool.mode);
      });
      const pop = document.getElementById("examEraserModePopover");
      if (pop) {
        if (this.tool.mode !== "eraser") pop.classList.add("hidden");
        pop.querySelectorAll("[data-eraser-mode]").forEach((b) => {
          const isAct = b.dataset.eraserMode === this.tool.eraserMode;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-checked", String(isAct));
        });
      }
      const lPop = document.getElementById("examLaserModePopover");
      if (lPop) {
        if (this.tool.mode !== "laser") lPop.classList.add("hidden");
        lPop.querySelectorAll("[data-laser-mode]").forEach((b) => {
          const isAct = b.dataset.laserMode === this.tool.laserMode;
          b.classList.toggle("active", isAct);
          b.setAttribute("aria-checked", String(isAct));
        });
      }
      dock.querySelectorAll("[data-color]").forEach((b) => {
        b.classList.toggle("active", b.dataset.color === this.tool.color);
      });
      dock.querySelectorAll("[data-width]").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.width) === this.tool.width);
      });
      const fingerBtn = document.getElementById("examDockFinger");
      const fingerText = document.getElementById("examDockFingerText");
      if (fingerBtn && fingerText) {
        fingerBtn.classList.toggle("active", this.tool.fingerDraw);
        fingerText.textContent = this.tool.fingerDraw ? "手指可畫" : "僅筆繪";
      }
      const pasteBtn = document.getElementById("examDockPaste");
      if (pasteBtn && window.QuestionInkController) {
        pasteBtn.classList.toggle("hidden", !window.QuestionInkController.hasClipboard?.());
      }
    }

    // ------------------------------------------------------------------------
    // View: Mock Exam Lobby (#viewExams)
    // ------------------------------------------------------------------------
    async openLobby({ originView = "chapters", subjectId = null } = {}) {
      this.lobbyOriginView = originView;
      this.lobbySubjectId = subjectId;
      this.returnToAdminOnExit = false;
      this.updateTeacherBanners();
      await this.sync.loadCatalog();
      this.sessions = await this.sync.loadMockExamSessions();
      this.renderLobby();
      this.showView("exams");
    }

    renderLobby() {
      // The all-subjects list leaves out 歷屆試題 full papers; they have their own page.
      const exams = this.sync.getVisibleMockExams(this.lobbySubjectId, { includePast: Boolean(this.lobbySubjectId) });
      const sub = this.lobbySubjectId ? this.sync.catalog.bySubjectId.get(this.lobbySubjectId) : null;
      const past = sub && this.sync.isPastPaperSubject(sub);
      document.getElementById("examsTitle").textContent = sub ? `${sub.title}・${past ? "整卷計時" : "模擬考卷"}` : "全部模擬考";
      document.getElementById("examsSub").textContent = sub
        ? "只看這一科・限時作答，交卷自動計分，錯題收進錯題本"
        : "所有科目・限時作答，交卷自動計分，錯題收進錯題本";

      const grid = document.getElementById("examsGrid");
      if (!grid) return;

      if (exams.length === 0) {
        grid.innerHTML = `<div class="empty-state">老師還沒有發布模擬考卷，發布後會顯示在這裡。</div>`;
        return;
      }

      const inspecting = this.sync.isViewingStudent();
      grid.innerHTML = exams.map((ex) => {
        const items = flattenExamItems(ex, this.sync.catalog.byQuestionId);
        const mySessions = this.sessions.filter((s) => s.exam_id === ex.id);
        const inProgress = mySessions.find((s) => s.status === "in_progress");
        // Other half-done papers (開始全新測驗 was pressed while one was open) stay on the card.
        // Blank ones are left out: there is nothing in them to go back to.
        const alsoOpen = mySessions.filter((s) => s.status === "in_progress" && s !== inProgress && paperHasWork(s));
        const submitted = mySessions.filter((s) => s.status === "submitted");
        // Past attempts stay reachable, folded away so the card shows the summary first.
        const historyHtml = submitted.length > 0
          ? `<details class="exam-history-list">
               <summary class="exam-history-head">歷次紀錄（${submitted.length} 次）</summary>
               ${submitted.map((s) => `
                 <div class="exam-history-row">
                   <div>
                     <strong>第 ${s.attempt_no || 1} 次・${formatScoreNum(s.total_score)} / ${formatScoreNum(s.max_score || ex.total_points)} 分</strong>
                     <div class="exam-history-meta">${F.formatShortDate(s.submitted_at || s.updated_at)}・耗時 ${F.formatSeconds(s.duration_seconds)}${s.overtime_seconds > 0 ? `（超時 ${F.formatSeconds(s.overtime_seconds)}）` : ""}</div>
                   </div>
                   <button type="button" class="btn sm" data-review-session="${F.escapeHtml(s.client_session_id)}" data-exam-id="${F.escapeHtml(ex.id)}">檢視考卷</button>
                 </div>
               `).join("")}
             </details>`
          : "";

        const remainOf = (s) => Math.max(0, ex.time_limit_minutes * 60 - (Number(s?.duration_seconds) || 0));
        const remainSec = inProgress ? remainOf(inProgress) : 0;
        const alsoOpenHtml = !inspecting && alsoOpen.length
          ? `<div class="exam-also-open">
               ${alsoOpen.map((s) => `
                 <div class="exam-history-row">
                   <div>
                     <strong>另一份寫到一半的考卷</strong>
                     <div class="exam-history-meta">第 ${s.attempt_no || 1} 次・${F.formatShortDate(s.started_at || s.updated_at)} 開始・剩餘 ${F.formatClock(remainOf(s))}</div>
                   </div>
                   <button type="button" class="btn sm" data-resume-session="${F.escapeHtml(s.client_session_id)}" data-exam-id="${F.escapeHtml(ex.id)}">繼續這份</button>
                 </div>`).join("")}
             </div>`
          : "";

        // 整份發行 (staff only): the paper reaches students once every question is released.
        const review = this.sync.canSeeTrialQuestions() ? this.sync.examReviewSummary(ex) : null;
        const openOnly = Boolean(review) && ex.is_active === false && this.sync.isExamReleased(ex);
        const reviewHtml = review && (review.draft.length || review.returned.length || openOnly)
          ? `<div class="exam-review-row">
               <div class="exam-review-text">
                 <span class="badge warn">試寫</span>
                 ${openOnly ? "題目都發行了，考卷還沒打開" : ""}${review.draft.length ? `${review.draft.length} 題還在試寫` : ""}${review.draft.length && review.returned.length ? "、" : ""}${review.returned.length ? `${review.returned.length} 題已退回` : ""}，學生還看不到這份考卷
               </div>
               ${review.draft.length ? `<button type="button" class="btn primary sm" data-publish-exam="${F.escapeHtml(ex.id)}">整份發行（${review.draft.length} 題）</button>`
                 : openOnly ? `<button type="button" class="btn primary sm" data-publish-exam="${F.escapeHtml(ex.id)}">打開這份考卷</button>` : ""}
             </div>`
          : "";

        return `
          <article class="hub-card exam-lobby-card">
            <div class="hub-card-top">
              <span class="badge dark">${ex.time_limit_minutes} 分鐘・滿分 ${ex.total_points} 分</span>
              <span class="badge">${items.length} 題</span>
            </div>
            <h3>${F.escapeHtml(ex.title)}</h3>
            ${this.examFactsHtml(ex, { items, sessions: mySessions })}
            ${reviewHtml}
            ${historyHtml}
            ${!inspecting ? `
              <div class="hub-card-actions" style="flex-wrap:wrap;">
                ${inProgress
                  ? `<button type="button" class="btn primary" data-resume-session="${F.escapeHtml(inProgress.client_session_id)}" data-exam-id="${F.escapeHtml(ex.id)}">繼續上次測驗（剩餘 ${F.formatClock(remainSec)}）</button>
                     <button type="button" class="btn" data-start-exam="${F.escapeHtml(ex.id)}">開始全新測驗</button>`
                  : `<button type="button" class="btn primary" data-start-exam="${F.escapeHtml(ex.id)}">開始模擬考（計時 ${ex.time_limit_minutes} 分鐘）</button>`}
              </div>` : ""}
            ${alsoOpenHtml}
          </article>`;
      }).join("");

      grid.querySelectorAll("[data-publish-exam]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const ex = this.sync.catalog.byMockExamId.get(btn.dataset.publishExam);
          if (!ex) return;
          const { draft, returned } = this.sync.examReviewSummary(ex);
          const openOnly = !draft.length && ex.is_active === false && this.sync.isExamReleased(ex);
          if (!draft.length && !openOnly) return;
          const skipNote = returned.length ? `\n\n有 ${returned.length} 題已退回，不會一起發行；它們發行前學生還是看不到這份考卷。` : "";
          if (!await UI.confirm({
            title: openOnly ? "把這份考卷打開給學生？" : "整份發行給學生？",
            message: openOnly
              ? `「${ex.title}」的題目都已經發行了，打開後學生就能考這份。`
              : `把「${ex.title}」的 ${draft.length} 題試寫題整份發行給學生。${skipNote}`,
            okText: openOnly ? "打開" : "發行"
          })) return;
          await window.withButtonLoading(btn, async () => {
            try {
              const result = await this.sync.publishExam(ex.id);
              this.renderLobby();
              this.showToast(this.sync.examPublishToast(result), this.sync.publishUndoAction(draft.map((q) => q.id), () => this.renderLobby()));
            } catch (err) {
              UI.toastError("發行失敗", err);
            }
          });
        });
      });
      grid.querySelectorAll("[data-start-exam]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!await this.confirmStartOver(btn.dataset.startExam)) return;
          await window.withButtonLoading(btn, () => this.startNewExam(btn.dataset.startExam));
        });
      });
      grid.querySelectorAll("[data-resume-session]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const s = this.sessions.find((x) => x.client_session_id === btn.dataset.resumeSession);
          if (s) window.withButtonLoading(btn, () => this.openExamSession(btn.dataset.examId, s, { readOnly: false }));
        });
      });
      grid.querySelectorAll("[data-review-session]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const s = this.sessions.find((x) => x.client_session_id === btn.dataset.reviewSession);
          if (s) window.withButtonLoading(btn, () => this.openExamSession(btn.dataset.examId, s, { readOnly: this.sync.isViewingStudent() }));
        });
      });
    }

    // The four lines on an exam card: 難度, 範圍, 題型, 我的紀錄. Shared with the
    // 歷屆試題 page (app.js), which calls loadSessions() first.
    examFactsHtml(ex, { items = null, sessions = null } = {}) {
      const list = items || flattenExamItems(ex, this.sync.catalog.byQuestionId);
      const mine = (sessions || this.sessions || []).filter((s) => s.exam_id === ex.id);
      const submitted = mine.filter((s) => s.status === "submitted");

      const level = examDifficulty(ex);
      const staff = this.sync.canSeeTrialQuestions();
      const starsHtml = level
        ? `<span class="exam-stars" role="img" aria-label="難度 ${level} / 5">${"★".repeat(level)}<span class="exam-stars-off">${"★".repeat(5 - level)}</span></span>`
        : "";

      const tags = examScopeTags(list, this.sync.catalog.byRowId);
      // Plain text, e.g. 「蒸氣壓・依數性質・溶解度」; past three it ends with 等 N 個單元.
      const shownTags = tags.slice(0, 3);
      const scopeHtml = shownTags.length
        ? `${F.escapeHtml(shownTags.join("・"))}${tags.length > shownTags.length ? `<span class="exam-fact-muted">　等 ${tags.length} 個單元</span>` : ""}`
        : "";

      let recordHtml = `<span class="exam-fact-muted">還沒寫過</span>`;
      if (submitted.length) {
        const best = submitted.reduce((b, s) => ((Number(s.total_score) || 0) > (Number(b.total_score) || 0) ? s : b), submitted[0]);
        const attempts = this.getAttempts?.() || {};
        const open = list.filter((it) => this.isInMistakeBook(attempts[it.question.id])).length;
        recordHtml = [
          `最高 <strong>${formatScoreNum(best.total_score)}</strong> / ${formatScoreNum(best.max_score || ex.total_points)} 分`,
          `寫過 ${submitted.length} 次`,
          open ? `<span class="exam-fact-warn">${open} 題錯題還沒訂正</span>` : "錯題都訂正完了"
        ].join("・");
      } else if (mine.some((s) => s.status === "in_progress")) {
        recordHtml = `<span class="exam-fact-muted">寫到一半，還沒交卷</span>`;
      }

      const rows = [
        starsHtml ? ["難度", starsHtml] : (staff ? ["難度", `<span class="exam-fact-muted">還沒標（只有老師看得到這行）</span>`] : null),
        scopeHtml ? ["範圍", scopeHtml] : null,
        ["題型", F.escapeHtml(examTypeLine(list))],
        ["我的紀錄", recordHtml]
      ].filter(Boolean);
      return `<dl class="exam-facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
    }

    // 考卷上的訂正：交卷後在錯題上寫好訂正，按「訂正好了」就算訂正完成（離開錯題本）。
    // 沒有重新核對答案，所以不給代幣。
    examFixSlotHtml(att, justFixed = false) {
      if (this.isInMistakeBook(att)) {
        return `<button type="button" class="btn ok sm" data-exam-fixed>訂正好了</button>`;
      }
      if (att?.review_status === "mastered") {
        return `<span class="badge ok">${window.UI?.checkMarkHtml ? window.UI.checkMarkHtml(justFixed) : ""}已訂正</span>`;
      }
      return "";
    }

    // 首頁「上次進度」記下這份考卷（只記學生自己寫的，不記老師看學生）。
    noteProgress() {
      if (this.readOnlyMode || this.sync.isViewingStudent()) return;
      if (!this.currentExam || !this.currentSession) return;
      this.onExamProgress?.(this.currentExam, this.currentSession);
    }

    // 首頁捷徑：直接打開上次那份考卷（交過的看成績和訂正，寫到一半的繼續寫）。
    async openFromShortcut(examId, clientSessionId = null) {
      const exam = this.sync.catalog.byMockExamId.get(examId);
      if (!exam) {
        this.showToast("找不到此模擬考卷資料");
        return;
      }
      const isPast = this.sync.isPastPaperSubject(exam.subject_id);
      this.lobbyOriginView = isPast ? "past" : "subjects";
      this.lobbySubjectId = isPast ? exam.subject_id : null;
      this.returnToAdminOnExit = false;
      this.sessions = await this.sync.loadMockExamSessions();
      const timeOf = (x) => new Date(x?.updated_at || x?.submitted_at || x?.started_at || 0).getTime() || 0;
      const mine = this.sessions.filter((x) => x.exam_id === examId).sort((a, b) => timeOf(b) - timeOf(a));
      const session = (clientSessionId && mine.find((x) => x.client_session_id === clientSessionId)) || mine[0];
      if (!session) {
        await this.openLobby({ originView: this.lobbyOriginView, subjectId: this.lobbySubjectId });
        return;
      }
      this.openExamSession(examId, session, { readOnly: this.sync.isViewingStudent() });
    }

    async loadSessions() {
      this.sessions = await this.sync.loadMockExamSessions();
      return this.sessions;
    }

    // Admin entry: inspect a specific student's submitted mock exam paper with strokes!
    async openAdminInspectSession(studentId, examId, clientSessionId) {
      this.sync.viewingStudentId = studentId;
      this.sync.connectClassroomRealtime(studentId);
      this.returnToAdminOnExit = true;
      await this.sync.loadCatalog();
      const fullSession = await this.sync.loadMockExamSessionDetail(clientSessionId, studentId);
      if (!fullSession) {
        this.showToast("無法載入這筆模擬考作答紀錄，請確認網路後再試一次", null, { error: true });
        return;
      }
      this.openExamSession(examId, fullSession, { readOnly: true });
    }

    // A half-done paper is waiting: ask before a blank one opens in its place.
    async confirmStartOver(examId) {
      const open = this.sessions.find((s) => s.exam_id === examId && s.status === "in_progress");
      if (!open) return true;
      const exam = this.sync.catalog.byMockExamId.get(examId);
      const left = Math.max(0, (Number(exam?.time_limit_minutes) || 0) * 60 - (Number(open.duration_seconds) || 0));
      const n = answeredCount(open);
      return UI.confirm({
        title: "開一份全新的考卷？",
        message: `你有一份寫到一半的考卷${n ? `，已經選了 ${n} 題的答案` : ""}，還剩 ${F.formatClock(left)}。\n\n開始全新測驗會打開一份空白的考卷，重新計時。${paperHasWork(open) ? "寫到一半的那份會留在這一頁，之後還可以繼續寫。" : ""}`,
        okText: "開始全新測驗",
        cancelText: "先不要"
      });
    }

    startNewExam(examId) {
      const exam = this.sync.catalog.byMockExamId.get(examId);
      if (!exam || !this.sync.user) return;
      const prevCount = this.sessions.filter((s) => s.exam_id === examId).length;
      const cid = `exam_${examId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const session = {
        client_session_id: cid,
        user_id: this.sync.user.id,
        exam_id: examId,
        attempt_no: prevCount + 1,
        status: "in_progress",
        started_at: new Date().toISOString(),
        submitted_at: null,
        duration_seconds: 0,
        overtime_seconds: 0,
        objective_score: 0,
        subjective_score: 0,
        total_score: 0,
        max_score: exam.total_points || 100,
        item_results: {},
        strokes_by_question: {}
      };
      this.sessions.unshift(session);
      this.sync.saveMockExamSession(session, { immediate: true });
      this.openExamSession(examId, session, { readOnly: false });
    }

    // ------------------------------------------------------------------------
    // View: Exam Paper & Review Room (#viewExamPaper)
    // ------------------------------------------------------------------------
    openExamSession(examId, session, { readOnly = false } = {}) {
      const exam = this.sync.catalog.byMockExamId.get(examId);
      if (!exam) {
        this.showToast("找不到此模擬考卷資料");
        return;
      }

      this.cleanupPaper();
      this.currentExam = exam;
      this.currentSession = {
        ...session,
        item_results: { ...(session.item_results || {}) },
        strokes_by_question: { ...(session.strokes_by_question || {}) },
        teacher_strokes_by_question: { ...(session.teacher_strokes_by_question || {}) }
      };
      this.sync.rememberExam?.(this.currentSession);
      this.readOnlyMode = Boolean(readOnly || this.sync.isViewingStudent());
      this.teacherAnnotateMode = Boolean(this.sync.isTeacher() && this.sync.isViewingStudent());
      this.tool.color = this.teacherAnnotateMode ? "#dc2626" : (window.AppSettings?.get("penColor") || "#18181b");
      this.flatItems = flattenExamItems(exam, this.sync.catalog.byQuestionId);
      this.overtimeNotified = false;
      this.allSolutionsExpanded = false;

      this.updateTeacherBanners();
      this.renderExamPaper();
      this.showView("examPaper");
      this.noteProgress();

      if (this.currentSession.status === "in_progress" && !this.readOnlyMode) {
        this.startCountdownTimer();
      } else {
        this.updateTimerDisplay();
      }
    }

    // Asks the cloud whether another device went on with the open paper: its answers and ink come
    // in, or, if it was handed in there, the handed-in paper opens. Returns true in that last case.
    async pullNewerPaper({ limitMs = 0, drawNow = false } = {}) {
      const cur = this.currentSession;
      if (!cur || this.readOnlyMode || this.sync.mockMode || !this.sync.refreshExam) return false;
      try {
        const asked = this.sync.refreshExam(cur);
        const res = limitMs
          ? await Promise.race([asked, new Promise((r) => setTimeout(() => r(null), limitMs))])
          : await asked;
        // Slow network: the answer still counts when it comes, just not for this wait.
        if (!res && limitMs) asked.then((late) => {
          if (this.currentSession !== cur || cur.status !== "in_progress") return;
          if (late.handedIn) this.handleSubmittedElsewhere(cur.client_session_id);
          else if (late.changed) this.showNewerPaper(cur.client_session_id);
        }).catch(() => {});
        if (!res || this.currentSession !== cur) return false;
        if (res.handedIn) {
          this.sync.examsSubmittedElsewhere.add(cur.client_session_id);
          await this.handleSubmittedElsewhere(cur.client_session_id);
          return true;
        }
        if (res.changed && drawNow) this.redrawPaper();
        else if (res.changed) this.showNewerPaper(cur.client_session_id);
      } catch (_) {}
      return false;
    }

    // Another device's answers or ink are now in this.currentSession: draw the paper again, once
    // the pen has been still for a moment.
    showNewerPaper(clientSessionId) {
      if (this.currentSession?.client_session_id !== clientSessionId || this.readOnlyMode) return;
      clearTimeout(this.newerPaperTimer);
      this.newerPaperTimer = setTimeout(() => {
        if (this.currentSession?.client_session_id !== clientSessionId || this.readOnlyMode) return;
        let writing = Date.now() - (this.lastInkChangeAt || 0) < 1500;
        this.forEachInkController((c) => { if (c.currentStroke || c.isLassoInteractionActive?.()) writing = true; });
        if (writing || document.querySelector(".ui-dialog-layer")) return this.showNewerPaper(clientSessionId);
        this.redrawPaper();
        this.showToast("這份考卷在另一台裝置有較新的作答，已換成最新的");
      }, 400);
    }

    redrawPaper() {
      clearTimeout(this.newerPaperTimer);
      const y = window.scrollY;
      this.sync.adoptCloudExam?.(this.currentSession, undefined, { ink: true });
      const idx = this.sessions.findIndex((x) => x.client_session_id === this.currentSession.client_session_id);
      if (idx >= 0) this.sessions[idx] = { ...this.currentSession };
      this.disposeInk();
      this.renderExamPaper();
      this.updateTimerDisplay();
      requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" }));
    }

    // The cloud already has this paper as handed in (another tablet, or an old tab
    // that was left open). Stop the clock and reopen the handed-in version.
    async handleSubmittedElsewhere(clientSessionId) {
      const cur = this.currentSession;
      if (!cur || cur.client_session_id !== clientSessionId) return;
      if (this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }
      const examId = cur.exam_id;
      let fresh = null;
      try {
        fresh = await this.sync.loadMockExamSessionDetail(clientSessionId);
      } catch (_) {}
      if (!fresh || fresh.status !== "submitted") return;
      // Handed in here too: only if the cloud kept the other device's paper.
      if (cur.status === "submitted" && Date.parse(fresh.submitted_at) === Date.parse(cur.submitted_at)) return;
      const idx = this.sessions.findIndex((s) => s.client_session_id === clientSessionId);
      if (idx >= 0) this.sessions[idx] = { ...fresh };
      if (this.sync.user) this.sync.store?.putExamSession(this.sync.user.id, clientSessionId, fresh);
      if (this.currentSession?.client_session_id !== clientSessionId) return;
      this.showToast("這份模考已在另一台裝置交卷，已改為顯示交卷後的成績與筆跡");
      this.openExamSession(examId, fresh);
    }

    cleanupPaper() {
      clearTimeout(this.newerPaperTimer);
      this.resumeExam({ silent: true });
      if (this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }
      this.disposeInk();
      this.zoomPan?.resetZoom({ silent: true, animate: false });
    }

    // Tear down every canvas controller on the paper and forget its undo history.
    // Needed before any re-render: an old controller left behind keeps its strokes
    // and undo stack, so 復原/清除 would silently edit the saved paper.
    disposeInk() {
      this.forEachInkController((ctrl) => ctrl.destroy?.());
      this.inkControllers.clear();
      this.realtimeResenders.clear();
      this.solInkControllers.clear();
      this.assistInkControllers.clear();
      this.undoHistory = [];
      this.redoHistory = [];
      this.activeInk = null;
    }

    redrawAllInk() {
      this.forEachInkController((ctrl) => ctrl.redrawAll?.());
    }

    countAnsweredQuestions() {
      if (!this.currentSession) return 0;
      let count = 0;
      for (const entry of this.flatItems) {
        const q = entry.question;
        const r = this.currentSession.item_results[q.id];
        if (q.question_type === "free_response" && entry.subQuestions.length > 0) {
          const pickedCount = entry.subQuestions.filter((sq) => Boolean(r?.sub_selected?.[sq.id])).length;
          if (pickedCount === entry.subQuestions.length) count += 1;
        } else if ((r?.selected?.length || 0) > 0) {
          count += 1;
        } else if (q.question_type === "free_response" && (this.currentSession.strokes_by_question[q.id]?.strokes?.length || 0) > 0) {
          count += 1;
        }
      }
      return count;
    }

    pauseExam() {
      if (!this.currentSession || this.currentSession.status !== "in_progress" || this.readOnlyMode || this.isPaused) return;
      this.isPaused = true;
      this.sync.saveMockExamSession(this.currentSession, { immediate: true });

      const limitSec = (this.currentExam?.time_limit_minutes || 40) * 60;
      const elapsed = Number(this.currentSession.duration_seconds) || 0;
      const clockBadge = document.getElementById("examPauseClockBadge");
      if (clockBadge) {
        if (elapsed <= limitSec) {
          clockBadge.textContent = `剩餘時間 ${F.formatClock(limitSec - elapsed)}`;
          clockBadge.className = limitSec - elapsed <= 300 ? "badge warn" : "badge";
        } else {
          clockBadge.textContent = `已超時 +${F.formatClock(elapsed - limitSec)}`;
          clockBadge.className = "badge err";
        }
      }
      const progBadge = document.getElementById("examPauseProgressBadge");
      if (progBadge) {
        progBadge.textContent = `已作答 ${this.countAnsweredQuestions()} / ${this.flatItems.length} 題`;
      }

      document.getElementById("examPauseOverlay")?.classList.remove("hidden");
      document.body.style.overflow = "hidden";
      this.updateTimerDisplay();
    }

    resumeExam({ silent = false } = {}) {
      const wasPaused = this.isPaused;
      this.isPaused = false;
      document.getElementById("examPauseOverlay")?.classList.add("hidden");
      document.body.style.overflow = "";
      if (wasPaused && !silent) {
        this.updateTimerDisplay();
      }
    }

    async exitExamPaper({ skipConfirm = false } = {}) {
      if (this.currentSession?.status === "in_progress" && !this.readOnlyMode) {
        if (!skipConfirm && !await UI.confirm({
          title: "先離開這份模考？",
          message: "測驗還在進行中。目前的作答會存好，下次從模擬考列表可以接著寫。",
          okText: "存好並離開",
          cancelText: "繼續作答"
        })) {
          return;
        }
        this.sync.saveMockExamSession(this.currentSession, { immediate: true });
      }
      this.cleanupPaper();
      if (this.returnToAdminOnExit) {
        this.returnToAdminOnExit = false;
        this.onReturnHome("admin", null);
        return;
      }
      this.openLobby({ originView: this.lobbyOriginView, subjectId: this.lobbySubjectId });
    }

    startCountdownTimer() {
      if (this.timerHandle) clearInterval(this.timerHandle);
      this.updateTimerDisplay();
      this.timerHandle = setInterval(() => {
        if (!this.currentSession || this.currentSession.status !== "in_progress") {
          clearInterval(this.timerHandle);
          this.timerHandle = null;
          return;
        }
        if (this.isPaused || document.visibilityState === "hidden") return;
        this.currentSession.duration_seconds = (Number(this.currentSession.duration_seconds) || 0) + 1;
        const limitSec = (this.currentExam?.time_limit_minutes || 40) * 60;
        if (this.currentSession.duration_seconds > limitSec) {
          this.currentSession.overtime_seconds = this.currentSession.duration_seconds - limitSec;
          if (!this.overtimeNotified) {
            this.overtimeNotified = true;
            this.showOvertimeBanner(true);
            this.showToast("測驗時間已到！可立即點擊頂列的「交卷核對」，或繼續完成並記錄超時時間");
          }
        }
        this.updateTimerDisplay();
        if (this.currentSession.duration_seconds % 15 === 0) {
          this.sync.saveMockExamSession(this.currentSession, { immediate: false });
        }
      }, 1000);
    }

    showOvertimeBanner(visible) {
      const el = document.getElementById("examOvertimeBanner");
      if (el) el.classList.toggle("hidden", !visible);
    }

    updateTimerDisplay() {
      const pill = document.getElementById("examClockPill");
      const txt = document.getElementById("examClockText");
      const chip = document.getElementById("examPauseChip");
      if (!pill || !txt || !this.currentExam || !this.currentSession) return;
      const limitSec = (this.currentExam.time_limit_minutes || 40) * 60;
      const elapsed = Number(this.currentSession.duration_seconds) || 0;
      const canPause = this.currentSession.status === "in_progress" && !this.readOnlyMode;

      pill.disabled = !canPause;
      if (chip) {
        chip.classList.toggle("hidden", !canPause);
        chip.textContent = this.isPaused ? "已暫停" : "暫停";
      }

      if (this.currentSession.status === "submitted") {
        pill.classList.remove("warn", "overtime");
        txt.textContent = `耗時 ${F.formatClock(elapsed)}`;
        this.showOvertimeBanner(false);
        return;
      }

      if (elapsed <= limitSec) {
        const rem = limitSec - elapsed;
        txt.textContent = F.formatClock(rem);
        pill.classList.toggle("warn", rem <= 300);
        pill.classList.remove("overtime");
        this.showOvertimeBanner(false);
      } else {
        const over = elapsed - limitSec;
        txt.textContent = `超時 +${F.formatClock(over)}`;
        pill.classList.remove("warn");
        pill.classList.add("overtime");
        this.showOvertimeBanner(true);
      }
    }

    renderExamPaper() {
      const exam = this.currentExam;
      const sess = this.currentSession;
      const isSubmitted = sess.status === "submitted";

      document.getElementById("examPaperTitle").textContent = exam.title;
      document.getElementById("examPaperSub").textContent = isSubmitted
        ? `第 ${sess.attempt_no || 1} 次作答・已完成檢討`
        : `第 ${sess.attempt_no || 1} 次作答・測驗進行中（交卷後解鎖詳解）`;

      const submitBtn = document.getElementById("examSubmitBtn");
      if (submitBtn) {
        submitBtn.classList.toggle("hidden", isSubmitted || this.readOnlyMode);
      }

      const pencilBar = document.getElementById("examPencilBarWrap");
      if (pencilBar) {
        pencilBar.classList.toggle("hidden", this.readOnlyMode && !this.teacherAnnotateMode);
      }

      this.syncToolbarUI();
      this.renderExamDots();

      const host = document.getElementById("examDocHost");
      const stack = document.getElementById("examDocStack");
      if (!host || !stack) return;

      // Constants (原子量, R …) sit on the paper, not on the lobby card.
      const constants = examConstants(exam);
      const constantsHtml = constants
        ? `<div class="exam-constants-strip"><strong>可能用到的數據</strong><span>${F.escapeHtml(constants)}</span></div>`
        : "";

      let html = "";
      if (isSubmitted) {
        html += `<div id="examScoreSummaryMount">${this.buildScoreSummaryHtml()}</div>`;
        html += constantsHtml;
      } else {
        html += `
          <div class="exam-intro-strip">
            <div><strong>測驗規則：</strong>本卷共 ${this.flatItems.length} 題，限時 ${exam.time_limit_minutes} 分鐘，滿分 ${exam.total_points} 分。</div>
            <div style="font-size:12.5px; color:var(--fg-muted); margin-top:3px;">作答期間已鎖定「基礎觀念」「解題思路」與「詳解」；手寫演算與選項皆自動暫存（離線亦可正常作答與交卷）。</div>
          </div>${constantsHtml}`;
      }

      let lastSecIdx = -1;
      for (const entry of this.flatItems) {
        if (entry.sectionIndex !== lastSecIdx) {
          lastSecIdx = entry.sectionIndex;
          html += `
            <div class="exam-section-banner">
              <div class="exam-section-title">${F.escapeHtml(entry.sectionTitle)}</div>
              ${entry.sectionSubtitle ? `<div class="exam-section-sub">${F.escapeHtml(entry.sectionSubtitle)}</div>` : ""}
            </div>`;
        }
        html += this.buildExamCardHtml(entry, isSubmitted);
      }

      if (!isSubmitted && !this.readOnlyMode) {
        html += `
          <div class="exam-bottom-submit">
            <button type="button" class="btn primary" id="examBottomSubmitBtn">確認完成並交卷核對</button>
          </div>`;
      }

      stack.innerHTML = html;

      // Bind summary actions
      this.bindScoreSummaryEvents();
      const bottomSubmitBtn = document.getElementById("examBottomSubmitBtn");
      bottomSubmitBtn?.addEventListener("click", () => window.withButtonLoading(bottomSubmitBtn, () => this.confirmAndSubmit()));

      // Mount InkControllers & card interaction handlers
      const cardEls = [...stack.querySelectorAll(".exam-q-slide")];
      cardEls.forEach((slideEl, idx) => {
        const entry = this.flatItems[idx];
        if (entry) this.bindExamCard(slideEl, entry, isSubmitted);
      });

      // Initialize full-bleed zero-jitter CardZoomPanController on Exam Doc Host
      if (!this.zoomPan && window.CardZoomPanController) {
        this.zoomPan = new window.CardZoomPanController({
          workspaceEl: document.getElementById("viewExamPaper"),
          hostEl: host,
          contentEl: stack,
          resetPillEl: document.getElementById("examZoomResetPill"),
          resetTextEl: document.getElementById("examZoomResetText"),
          isFingerDrawOn: () => this.tool.fingerDraw,
          isLassoDragging: () => {
            let active = false;
            this.forEachInkController((ctrl) => {
              if (ctrl.isLassoInteractionActive?.()) active = true;
            });
            return active;
          },
          onZoomSettled: () => {
            this.forEachInkController((ctrl) => ctrl.syncCanvasSize?.());
          }
        });
      }
      this.zoomPan?.resetZoom({ silent: true, animate: false });
    }

    buildScoreSummaryHtml() {
      const sess = this.currentSession;
      const exam = this.currentExam;
      let objMax = 0;
      let subjMax = 0;
      let freeTotal = 0;
      let freeGraded = 0;
      let allFreeAuto = true;
      let mistakeCount = 0;

      for (const entry of this.flatItems) {
        const q = entry.question;
        const r = sess.item_results[q.id] || {};
        if (q.question_type === "free_response") {
          subjMax += entry.points;
          freeTotal += 1;
          if (!entry.subQuestions || entry.subQuestions.length === 0) allFreeAuto = false;
          if (r.self_graded || r.auto_graded) freeGraded += 1;
          if ((r.self_graded || r.auto_graded) && (Number(r.score) || 0) < entry.points && !this.isTrialReviewQ(q)) mistakeCount += 1;
        } else {
          objMax += entry.points;
          if ((Number(r.score) || 0) < entry.points && !this.isTrialReviewQ(q)) mistakeCount += 1;
        }
      }

      const pendingFreeNotice = freeGraded < freeTotal
        ? `<span class="badge warn">尚有 ${freeTotal - freeGraded} 題非選待對照詳解自填得分</span>`
        : `<span class="badge ok">${allFreeAuto ? `全卷 ${this.flatItems.length} 題已完成自動計分` : "全部非選題已完成評分"}</span>`;

      return `
        <section class="exam-score-card" id="examScoreCard">
          <div class="exam-score-top">
            <div>
              <div class="exam-score-label">模擬考總得分</div>
              <div class="exam-score-big">
                <span id="examTotalScoreVal">${formatScoreNum(sess.total_score)}</span>
                <span class="exam-score-max">/ ${formatScoreNum(sess.max_score || exam.total_points)}</span>
              </div>
            </div>
            <div class="exam-score-breakdown">
              <div class="exam-bd-item">
                <span>選擇題自動計分</span>
                <strong>${formatScoreNum(sess.objective_score)} / ${formatScoreNum(objMax)}</strong>
              </div>
              <div class="exam-bd-item">
                <span>${allFreeAuto ? "非選題自動計分" : "非選題得分"}</span>
                <strong>${formatScoreNum(sess.subjective_score)} / ${formatScoreNum(subjMax)}</strong>
              </div>
              <div class="exam-bd-item">
                <span>作答耗時</span>
                <strong>${F.formatSeconds(sess.duration_seconds)}${sess.overtime_seconds > 0 ? `（超時 +${F.formatSeconds(sess.overtime_seconds)}）` : ""}</strong>
              </div>
            </div>
          </div>
          <div class="exam-score-meta">
            ${pendingFreeNotice}
            <span class="badge info">已收進錯題本：${mistakeCount} 題</span>
          </div>
          <div class="exam-score-actions">
            <button type="button" class="btn sm" id="examToggleAllSolBtn">${this.allSolutionsExpanded ? "全部收合詳解" : "全部展開詳解"}</button>
            ${!this.readOnlyMode ? `<button type="button" class="btn sm primary" id="examGoMistakeBtn">前往錯題本複習</button>` : ""}
            <button type="button" class="btn sm" id="examBackLobbyBtn">返回模擬考列表</button>
          </div>
        </section>`;
    }

    bindScoreSummaryEvents() {
      document.getElementById("examToggleAllSolBtn")?.addEventListener("click", () => {
        this.allSolutionsExpanded = !this.allSolutionsExpanded;
        document.querySelectorAll("#examDocStack [data-exam-sol-panel]").forEach((p) => {
          p.classList.toggle("hidden", !this.allSolutionsExpanded);
        });
        document.querySelectorAll("#examDocStack [data-exam-toggle-sol]").forEach((b) => {
          b.textContent = this.allSolutionsExpanded ? "收合詳解" : "展開詳解";
        });
        const btn = document.getElementById("examToggleAllSolBtn");
        if (btn) btn.textContent = this.allSolutionsExpanded ? "全部收合詳解" : "全部展開詳解";
        if (this.allSolutionsExpanded) {
          requestAnimationFrame(() => {
            this.solInkControllers.forEach((ctrl) => ctrl.syncCanvasSize?.());
          });
        }
      });

      const goMistakeBtn = document.getElementById("examGoMistakeBtn");
      goMistakeBtn?.addEventListener("click", () => {
        window.withButtonLoading(goMistakeBtn, async () => {
          this.cleanupPaper();
          await this.openMistakeBook(this.currentExam?.subject_id || null);
        });
      });

      const backLobbyBtn = document.getElementById("examBackLobbyBtn");
      backLobbyBtn?.addEventListener("click", () => {
        window.withButtonLoading(backLobbyBtn, () => this.exitExamPaper());
      });
    }

    refreshScoreSummaryOnly() {
      const mount = document.getElementById("examScoreSummaryMount");
      if (!mount) return;
      mount.innerHTML = this.buildScoreSummaryHtml();
      this.bindScoreSummaryEvents();
      this.renderExamDots();
    }

    buildExamCardHtml(entry, isSubmitted) {
      const { number, points, question: q } = entry;
      const subQuestions = Array.isArray(entry.subQuestions) ? entry.subQuestions : [];
      const res = this.currentSession.item_results[q.id] || {};
      const selected = Array.isArray(res.selected) ? res.selected : [];
      const subSelected = res.sub_selected || {};
      const keys = Array.isArray(q.answer_keys) ? q.answer_keys : [];
      const isFree = q.question_type === "free_response";
      const hasSubChoice = isFree && subQuestions.length > 0;
      const att = this.getAttempt(q);
      const starred = this.isInMistakeBook(att);

      // Score pill after submit
      let scorePillHtml = `<span class="badge">${points} 分</span>`;
      if (isSubmitted) {
        if (isFree && !hasSubChoice && !res.self_graded) {
          scorePillHtml = `<span class="badge warn" data-exam-score-pill>待自評 / ${points} 分</span>`;
        } else {
          const earned = Number(res.score) || 0;
          const cls = earned >= points ? "ok" : earned > 0 ? "warn" : "err";
          scorePillHtml = `<span class="badge ${cls}" data-exam-score-pill>得分 ${formatScoreNum(earned)} / ${points}</span>`;
        }
      }

      // Options (standard single/multi-choice)
      const optsList = q.options || [];
      const maxOptLen = optsList.reduce((m, o) => Math.max(m, F.visibleTextLength(o)), 0);
      const optLayoutCls = maxOptLen <= 16 ? "q-options compact" : "q-options stacked";
      const optionsHtml = optsList.length > 0
        ? `<div class="${optLayoutCls}">${optsList.map((opt, i) => {
            const letter = (opt.match(/^\s*(?:<[^>]+>\s*)*\(([A-E])\)/) || [])[1] || String.fromCharCode(65 + i);
            const isSel = selected.includes(letter);
            const isKey = keys.includes(letter);
            let cls = "opt-btn";
            if (!isSubmitted) {
              if (isSel) cls += " selected";
            } else {
              if (isSel && isKey) cls += " selected correct";
              else if (isSel && !isKey) cls += " selected wrong";
              else if (!isSel && isKey) cls += " missed-correct";
            }
            return `<button type="button" class="${cls}" data-letter="${letter}" ${isSubmitted || this.readOnlyMode ? "disabled" : ""}>${F.formatRichText(opt)}</button>`;
          }).join("")}</div>`
        : "";

      const optsBelow = F.optionsBelowPad(q);

      // Sub-question answer options for free-response questions (placed right below handwriting pad)
      const subQuestionsHtml = hasSubChoice
        ? `<div class="exam-subq-box" data-exam-subq-box>
             <div class="exam-subq-box-head">
               <span>各小題最終作答選擇（交卷自動計分）</span>
               <span class="exam-subq-box-sub">${isSubmitted ? "已自動批改各小題得分" : "請先於上方手寫區作答，再點選各小題答案"}</span>
             </div>
             <div class="exam-subq-list">
               ${subQuestions.map((sq) => {
                 const sqId = String(sq.id);
                 const sqOpts = sq.options || [];
                 const sqMaxLen = sqOpts.reduce((m, o) => Math.max(m, F.visibleTextLength(o)), 0);
                 const sqLayout = sqMaxLen <= 16 ? "q-options compact" : "q-options stacked";
                 const picked = String(subSelected[sqId] || "").toUpperCase();
                 const key = String(sq.answer_key || "").toUpperCase();
                 let sqPtsBadge = `<span class="badge exam-subq-pts">${sq.points} 分</span>`;
                 if (isSubmitted) {
                   const got = picked && picked === key ? sq.points : 0;
                   sqPtsBadge = `<span class="badge exam-subq-pts ${got > 0 ? "ok" : "err"}">${got > 0 ? `+${got}` : "0"} / ${sq.points} 分</span>`;
                 }
                 const btnsHtml = sqOpts.map((opt, i) => {
                   const letter = (opt.match(/^\s*(?:<[^>]+>\s*)*\(([A-E])\)/) || [])[1] || String.fromCharCode(65 + i);
                   const isSel = picked === letter;
                   const isKey = key === letter;
                   let cls = "opt-btn";
                   if (!isSubmitted) {
                     if (isSel) cls += " selected";
                   } else {
                     if (isSel && isKey) cls += " selected correct";
                     else if (isSel && !isKey) cls += " selected wrong";
                     else if (!isSel && isKey) cls += " missed-correct";
                   }
                   return `<button type="button" class="${cls}" data-subq-id="${F.escapeHtml(sqId)}" data-letter="${letter}" ${isSubmitted || this.readOnlyMode ? "disabled" : ""}>${F.formatRichText(opt)}</button>`;
                 }).join("");
                 return `
                   <div class="exam-subq-item" data-subq-item="${F.escapeHtml(sqId)}">
                     <div class="exam-subq-head">
                       <div class="exam-subq-prompt">${F.formatRichText(sq.prompt)}</div>
                       ${sqPtsBadge}
                     </div>
                     <div class="${sqLayout}">${btnsHtml}</div>
                   </div>`;
               }).join("")}
             </div>
           </div>`
        : "";

      // Hide strategy hints (提示：...) during exam; keep constants (已知：/參考數值：)
      const showGiven = Boolean(q.given_text) && (isSubmitted || !isStrategyHintGiven(q.given_text));
      const svgClean = F.sanitizeSvg(q.svg_markup);
      const savedPadHeight = (this.currentSession.strokes_by_question[q.id]?.pad_height) || (isFree ? 320 : 220);

      // Post-submit assists (strictly hidden during exam!)
      const sol = q.solution || {};
      const conceptsHtml = (sol.prerequisite_concepts || []).length > 0
        ? `<ul>${sol.prerequisite_concepts.map((c) => `<li>${F.formatRichText(c)}</li>`).join("")}</ul>`
        : `<div style="color:var(--fg-muted);">本題無額外前置觀念補充。</div>`;
      const strategyHtml = (sol.thinking_strategy || []).length > 0
        ? `<ol>${sol.thinking_strategy.map((s) => `<li>${F.formatRichText(s)}</li>`).join("")}</ol>${window.CueArrows ? window.CueArrows.listHtml(q, F) : ""}`
        : `<div style="color:var(--fg-muted);">先整理題幹已知條件與所求目標再列式。</div>`;

      const assistHtml = isSubmitted
        ? `<div class="assist-section">
             <div class="assist-bar-ink-stage" data-assist-bar-ink>
               <canvas class="q-canvas assist-canvas"></canvas>
               <div class="assist-pill-bar">
                 <button type="button" class="assist-pill-btn" data-assist-toggle="concept" aria-expanded="false">
                   <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
                   <span>基礎觀念</span>
                   <span class="assist-note-dot hidden" data-assist-note-dot="concept" title="此區已有筆跡"></span>
                   <span class="assist-pill-state">點擊展開</span>
                 </button>
                 <button type="button" class="assist-pill-btn" data-assist-toggle="hint" aria-expanded="false">
                   <svg class="assist-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 18 6-6-6-6"></path></svg>
                   <span>解題思路</span>
                   <span class="assist-note-dot hidden" data-assist-note-dot="hint" title="此區已有筆跡"></span>
                   <span class="assist-pill-state">點擊展開</span>
                 </button>
               </div>
             </div>
             <div class="assist-panels">
               <div class="assist-card hidden" data-assist-panel="concept">
                 <div class="assist-ink-stage" data-assist-ink="concept">
                   <canvas class="q-canvas assist-canvas"></canvas>
                   <div class="assist-card-head"><span>基礎觀念</span><button type="button" class="assist-card-close" data-assist-close="concept">收合</button></div>
                   <div class="assist-body">${conceptsHtml}</div>
                 </div>
               </div>
               <div class="assist-card hidden" data-assist-panel="hint">
                 <div class="assist-ink-stage" data-assist-ink="hint">
                   <canvas class="q-canvas assist-canvas"></canvas>
                   <div class="assist-card-head"><span>解題思路</span><button type="button" class="assist-card-close" data-assist-close="hint">收合</button></div>
                   <div class="assist-body">${strategyHtml}</div>
                 </div>
               </div>
             </div>
           </div>`
        : "";

      // Post-submit Free-Response Rubric Self-Scoring Bar (legacy fallback only when no sub_questions)
      const halfPts = roundScore(points / 2);
      const freeScoreBarHtml = (isSubmitted && isFree && !hasSubChoice && !this.readOnlyMode)
        ? `<div class="exam-rubric-bar" data-rubric-bar>
             <div class="exam-rubric-label">對照下方詳解自填非選得分（滿分 ${points} 分）：</div>
             <div class="exam-rubric-controls">
               <button type="button" class="btn sm ${res.self_graded && Number(res.score) === points ? "ok" : ""}" data-set-score="${points}">滿分 ${points} 分</button>
               <button type="button" class="btn sm ${res.self_graded && Number(res.score) === halfPts ? "primary" : ""}" data-set-score="${halfPts}">部分 ${formatScoreNum(halfPts)} 分</button>
               <button type="button" class="btn sm ${res.self_graded && Number(res.score) === 0 ? "danger" : ""}" data-set-score="0">${this.isTrialReviewQ(q) ? "0 分" : "0 分（收進錯題本）"}</button>
               <label class="exam-rubric-input-wrap">
                 <span>自訂：</span>
                 <input type="number" class="input exam-rubric-input" data-custom-score min="0" max="${points}" step="0.5" value="${res.self_graded ? formatScoreNum(res.score) : ""}" placeholder="0~${points}">
                 <span>分</span>
               </label>
             </div>
           </div>`
        : "";

      const footerSummaryHtml = !isFree
        ? `你的作答：<strong>${selected.length ? selected.map((x) => `(${x})`).join("") : "未作答"}</strong>・正確答案：<strong>${keys.map((x) => `(${x})`).join("")}</strong>`
        : hasSubChoice
          ? `小題核對：${subQuestions.map((sq) => {
              const p = String(subSelected[String(sq.id)] || "").toUpperCase();
              const k = String(sq.answer_key || "").toUpperCase();
              return `(${sq.id}) <strong>${p ? `(${p})` : "未選"}</strong>／正解 <strong>(${k})</strong>`;
            }).join("・")}`
          : `請展開詳解並依各小題配分自填得分`;

      const solPanelHtml = isSubmitted
        ? `<div class="q-footer" style="justify-content:space-between;">
             <div style="font-size:12.5px; color:var(--fg-muted);">${footerSummaryHtml}</div>
             <button type="button" class="btn primary sm" data-exam-toggle-sol>${this.allSolutionsExpanded ? "收合詳解" : "展開詳解"}</button>
           </div>
           ${freeScoreBarHtml}
           <div class="sol-panel ${this.allSolutionsExpanded ? "" : "hidden"}" data-exam-sol-panel>
             ${this.buildExamSolutionHtml(q)}
           </div>`
        : "";

      return `
        <div class="exam-q-slide" data-qid="${F.escapeHtml(q.id)}" data-qnum="${number}">
          <article class="q-card">
            <div class="q-card-header">
              <div class="q-meta-left">
                <span class="badge dark">第 ${number} 題</span>
                <span class="badge">${F.getTypeLabel(q.question_type)}</span>
                ${scorePillHtml}
              </div>
              <div class="q-meta-right">
                ${this.teacherAnnotateMode
                  ? `<span class="badge err" style="font-size:11.5px;">紅筆批改圖層啟用中</span>`
                  : `<button type="button" class="teacher-ink-toggle-btn ${(this.currentSession.teacher_strokes_by_question?.[q.id]?.length || 0) > 0 ? "" : "hidden"}" data-exam-toggle-teacher-ink aria-pressed="true" title="顯示或隱藏老師的紅筆手寫批改">
                       <span class="teacher-ink-dot"></span>
                       <span data-teacher-ink-label>老師批改：顯示</span>
                     </button>`}
                ${isSubmitted && !this.readOnlyMode ? `
                  <span data-exam-fix-slot>${this.examFixSlotHtml(att)}</span>
                  <button type="button" class="star-btn ${starred ? "active" : ""}" data-exam-star>
                    ${starred ? STAR_FILLED : STAR_OUTLINE}
                    <span>${starred ? "已在錯題本" : "加入錯題本"}</span>
                  </button>` : ""}
              </div>
            </div>

            ${assistHtml}

            <div class="q-stage-viewport">
              <div class="q-stage-sizer">
                <div class="q-stage">
                  <canvas class="q-canvas"></canvas>
                  <div class="q-body">
                    <div class="q-stem-grid">
                      <div class="q-stem-text">
                        <div>${F.formatRichText(q.stem_html)}</div>
                        ${showGiven ? `<div class="q-given">${F.formatRichText(q.given_text)}</div>` : ""}
                      </div>
                      ${svgClean ? `<div class="q-svg-box">${svgClean}</div>` : ""}
                    </div>
                    ${optsBelow ? "" : optionsHtml}
                  </div>
                  <div class="q-pad" style="height:${savedPadHeight}px;">
                    <span class="q-pad-label">${isFree ? "非選作答區（支援 Apple Pencil 書寫）" : "手寫草稿區（支援 Apple Pencil 書寫）"}</span>
                  </div>
                </div>
                ${optsBelow ? `
                <div class="opt-ink-stage" data-opt-ink>
                  <canvas class="q-canvas"></canvas>
                  ${optionsHtml}
                </div>` : ""}
              </div>
            </div>

            ${subQuestionsHtml}

            ${solPanelHtml}
          </article>
        </div>`;
    }

    buildExamSolutionHtml(q) {
      const sol = q.solution || {};
      const finalAns = sol.final_answer || q.answer_text || "";
      const storyHtml = sol.phenomenon_story
        ? `<div class="sol-block sol-story-block">
             <div class="sol-block-title">① 題目情境在說什麼？</div>
             <div class="sol-story-body">${F.formatRichText(sol.phenomenon_story)}</div>
             ${F.solutionFiguresHtml(sol, "story")}
           </div>`
        : "";
      const formulasHtml = (sol.core_formulas || []).length > 0
        ? `<div class="sol-block sol-formulas-block">
             <div class="sol-block-title">② 需要用到的核心公式與定義</div>
             <div class="sol-formula-list">
               ${sol.core_formulas.map((f) => `
                 <div class="sol-formula-card">
                   ${f.title ? `<div class="sol-formula-name">${F.formatRichText(f.title)}</div>` : ""}
                   ${f.latex ? F.renderKatex(f.latex, true) : ""}
                   ${(f.variables || []).length > 0
                     ? `<ul class="sol-var-list">${f.variables.map((v) => `<li>${F.formatRichText(v)}</li>`).join("")}</ul>`
                     : ""}
                 </div>`).join("")}
             </div>
           </div>`
        : "";
      const stepsHtml = (sol.steps || []).length > 0
        ? `<div class="sol-block">
             <div class="sol-block-title">③ 逐步解題過程</div>
             ${sol.steps.map((st, idx) => `
               <div class="sol-step">
                 <div class="sol-step-head">${F.formatRichText(st.title || `步驟 ${idx + 1}`)}</div>
                 <div class="sol-step-body">${F.formatRichText(st.body)}</div>
               ${F.solutionFiguresHtml(sol, `step${idx + 1}`)}
               </div>`).join("")}
           </div>`
        : "";
      const trapsHtml = (sol.common_traps || []).length > 0
        ? `<div class="sol-block">
             <div class="sol-block-title">常見分岔點檢查</div>
             <ul class="sol-list">${sol.common_traps.map((t) => `<li>${F.formatRichText(t)}</li>`).join("")}</ul>
           </div>`
        : "";
      const takeawayHtml = sol.takeaway
        ? `<div class="sol-block" style="border-left:3px solid var(--primary);">
             <div class="sol-block-title">帶走一句話</div>
             <div class="sol-takeaway">${F.formatRichText(sol.takeaway)}</div>
           </div>`
        : "";

      return `
        <div class="sol-ink-stage">
          <canvas class="q-canvas sol-canvas"></canvas>
          <div class="sol-ink-content">
            <div class="sol-answer-banner">
              <div style="min-width:0; flex:1;">
                <div class="sol-answer-label">參考答案</div>
                <div class="sol-answer-val">${F.formatRichText(finalAns)}</div>
              </div>
            </div>
            ${storyHtml}
            ${formulasHtml}
            ${stepsHtml}
            ${trapsHtml}
            ${takeawayHtml}
          </div>
          <div class="sol-pad" style="height:88px;">
            <span class="q-pad-label">詳解筆記區（支援 Apple Pencil 直接於詳解上畫重點與補充筆記）</span>
          </div>
        </div>`;
    }

    bindExamCard(slideEl, entry, isSubmitted) {
      const { question: q, points } = entry;
      const stageEl = slideEl.querySelector(".q-stage");
      const sizerEl = slideEl.querySelector(".q-stage-sizer");
      const canvasEl = stageEl?.querySelector(".q-canvas");
      const padEl = stageEl?.querySelector(".q-pad");
      const optStageEl = slideEl.querySelector("[data-opt-ink]");

      let solInk = null;
      let assistBarInk = null;
      let conceptInk = null;
      let hintInk = null;

      const updateExamAssistDots = (cCount, hCount) => {
        const cDot = slideEl.querySelector('[data-assist-note-dot="concept"]');
        const hDot = slideEl.querySelector('[data-assist-note-dot="hint"]');
        if (cDot) cDot.classList.toggle("hidden", !(cCount > 0));
        if (hDot) hDot.classList.toggle("hidden", !(hCount > 0));
      };

      const exportMergedExamInk = () => {
        const qExp = ink.exportState();
        const sExp = solInk ? solInk.exportState() : { strokes: [] };
        const barExp = assistBarInk ? assistBarInk.exportState() : { strokes: [] };
        const cExp = conceptInk ? conceptInk.exportState() : { strokes: [] };
        const hExp = hintInk ? hintInk.exportState() : { strokes: [] };
        const merged = window.QuestionInkController.mergeLayers(qExp.strokes, sExp.strokes, {
          assist_bar: barExp.strokes,
          concept: cExp.strokes,
          hint: hExp.strokes
        });
        return { merged, qExp, cExp, hExp };
      };

      const emitExamInk = (merged, padHeight) => {
        if (!this.currentSession) return;
        if (this.teacherAnnotateMode) {
          this.sync.emitRealtimeInkSync("teacher_ink_sync", {
            kind: "exam",
            examId: this.currentExam?.id,
            sessionId: this.currentSession.client_session_id,
            qId: q.id,
            strokes: merged
          });
        } else {
          this.sync.emitRealtimeInkSync("student_ink_sync", {
            kind: "exam",
            examId: this.currentExam?.id,
            sessionId: this.currentSession.client_session_id,
            qId: q.id,
            strokes: merged,
            pad_height: padHeight
          });
        }
      };

      const resendExamInk = () => {
        if (this.inkControllers.get(q.id) !== ink) return;
        const { merged, qExp } = exportMergedExamInk();
        emitExamInk(merged, qExp.pad_height);
      };

      const commitExamStrokes = () => {
        const { merged, qExp, cExp, hExp } = exportMergedExamInk();
        this.realtimeResenders.set(q.id, resendExamInk);

        if (this.teacherAnnotateMode) {
          if (!this.currentSession.teacher_strokes_by_question) {
            this.currentSession.teacher_strokes_by_question = {};
          }
          this.currentSession.teacher_strokes_by_question[q.id] = merged;
          updateExamAssistDots(
            (conceptInk?.bgStrokes?.length || 0) + cExp.strokes.length,
            (hintInk?.bgStrokes?.length || 0) + hExp.strokes.length
          );
          if (this.currentSession.id) {
            this.sync.scheduleSaveExamTeacherStrokes(this.currentSession.id, this.currentSession.teacher_strokes_by_question);
          }
          emitExamInk(merged);
          return;
        }

        this.lastInkChangeAt = Date.now();
        this.currentSession.strokes_by_question[q.id] = {
          strokes: merged,
          pad_height: qExp.pad_height
        };
        updateExamAssistDots(
          cExp.strokes.length + (conceptInk?.overlayStrokes?.length || 0),
          hExp.strokes.length + (hintInk?.overlayStrokes?.length || 0)
        );
        this.sync.saveMockExamSession(this.currentSession, { immediate: false });
        this.noteProgress();
        emitExamInk(merged, qExp.pad_height);
        this.renderExamDots();
      };

      // Keyed by the exam attempt (client_session_id), not just the exam, so a retake
      // never shows live strokes or laser on an older paper of the same exam.
      const examStagePrefix = `e:${this.currentSession.client_session_id || this.currentExam?.id || "exam"}:${q.id}`;
      const sharedExamInkHooks = {
        // A long paper keeps only the canvases near the screen in memory.
        releaseOffscreen: true,
        getToolState: () => this.tool,
        getScale: () => (this.zoomPan ? this.zoomPan.getScale() : 1),
        isReadOnly: () => this.readOnlyMode && !this.teacherAnnotateMode,
        onActivate: (ctrl) => {
          this.activeInk = ctrl;
          this.syncToolbarUI();
        },
        onUndoPush: (ctrl) => {
          window.QuestionInkController.dropRedo(this.redoHistory);
          this.undoHistory.push(ctrl);
          if (this.undoHistory.length > 300) this.undoHistory.shift();
        },
        onLaserEmit: (ev) => this.sync.emitRealtimeLaser(ev),
        onLiveStroke: (stageKey, stroke) => {
          this.sync.emitRealtimeLiveStroke(stageKey, stroke, this.teacherAnnotateMode ? "overlay" : "bg");
        },
        onChange: () => commitExamStrokes(),
        // Let one pen stroke run across the question, the guide bar/panels and the solution notes.
        getHandoffTargets: () => [ink, ink.optPeer, assistBarInk, conceptInk, hintInk, solInk].filter(Boolean)
      };

      const ink = new window.QuestionInkController({
        key: `exam::${this.currentSession.client_session_id}::${q.id}`,
        stageKey: examStagePrefix,
        stageEl,
        sizerEl,
        canvasEl,
        padEl,
        optionStageEl: optStageEl,
        optionCanvasEl: optStageEl?.querySelector(".q-canvas"),
        penTapsOptions: () => !isSubmitted && !this.readOnlyMode,
        ...sharedExamInkHooks
      });
      this.inkControllers.set(q.id, ink);
      if (!this.activeInk) this.activeInk = ink;

      // Hydrate saved student + teacher exam strokes into independent layers
      const savedInk = this.currentSession.strokes_by_question[q.id];
      const savedTeacherRaw = this.currentSession.teacher_strokes_by_question?.[q.id] || [];
      const defaultPadH = q.question_type === "free_response" ? 320 : 220;
      const stuLayers = window.QuestionInkController.splitLayers(savedInk?.strokes || []);
      const teaLayers = window.QuestionInkController.splitLayers(savedTeacherRaw);

      if (this.teacherAnnotateMode) {
        ink.loadState({ strokes: teaLayers.qStrokes, pad_height: savedInk?.pad_height || defaultPadH });
        ink.setBackgroundStrokes(stuLayers.qStrokes);
      } else {
        ink.loadState({ strokes: stuLayers.qStrokes, pad_height: savedInk?.pad_height || defaultPadH });
        ink.setOverlayStrokes(teaLayers.qStrokes);
      }
      ink.setFingerDrawMode(this.tool.fingerDraw);
      ink.optPeer?.setFingerDrawMode(this.tool.fingerDraw);

      // Option buttons (interactive during in_progress)
      if (!isSubmitted && !this.readOnlyMode) {
        // Picks on a quick tap's lift (see QBQuickTap in js/zoom_pan.js), not the delayed click.
        const onOptionTap = window.QBQuickTap || ((el, fn) => el.addEventListener("click", fn));
        slideEl.querySelectorAll(".opt-btn:not([data-subq-id])").forEach((btn) => {
          onOptionTap(btn, () => {
            const letter = btn.dataset.letter;
            const prev = this.currentSession.item_results[q.id] || { selected: [] };
            let nextSel = Array.isArray(prev.selected) ? [...prev.selected] : [];
            if (q.question_type === "single_choice") {
              nextSel = nextSel[0] === letter ? [] : [letter];
            } else {
              if (nextSel.includes(letter)) nextSel = nextSel.filter((x) => x !== letter);
              else nextSel.push(letter);
              nextSel.sort();
            }
            this.currentSession.item_results[q.id] = { ...prev, selected: nextSel };
            slideEl.querySelectorAll(".opt-btn:not([data-subq-id])").forEach((b) => {
              b.classList.toggle("selected", nextSel.includes(b.dataset.letter));
            });
            this.sync.saveMockExamSession(this.currentSession, { immediate: false });
            this.renderExamDots();
          });
        });

        slideEl.querySelectorAll(".opt-btn[data-subq-id]").forEach((btn) => {
          onOptionTap(btn, () => {
            const sqId = String(btn.dataset.subqId);
            const letter = btn.dataset.letter;
            const prev = this.currentSession.item_results[q.id] || {};
            const nextSub = { ...(prev.sub_selected || {}) };
            if (nextSub[sqId] === letter) delete nextSub[sqId];
            else nextSub[sqId] = letter;
            this.currentSession.item_results[q.id] = { ...prev, sub_selected: nextSub };
            const itemBox = btn.closest("[data-subq-item]");
            itemBox?.querySelectorAll(".opt-btn[data-subq-id]").forEach((b) => {
              b.classList.toggle("selected", nextSub[sqId] === b.dataset.letter);
            });
            this.sync.saveMockExamSession(this.currentSession, { immediate: false });
            this.renderExamDots();
          });
        });
      }

      // Student toggle for showing/hiding Teacher Red-Pen Ink overlay on exam question
      const examTeacherToggle = slideEl.querySelector("[data-exam-toggle-teacher-ink]");
      if (examTeacherToggle) {
        examTeacherToggle.addEventListener("click", () => {
          const nextVis = examTeacherToggle.getAttribute("aria-pressed") !== "true";
          examTeacherToggle.setAttribute("aria-pressed", String(nextVis));
          examTeacherToggle.classList.toggle("off", !nextVis);
          const lbl = examTeacherToggle.querySelector("[data-teacher-ink-label]");
          if (lbl) lbl.textContent = nextVis ? "老師批改：顯示" : "老師批改：已隱藏";
          [ink, solInk, assistBarInk, conceptInk, hintInk].forEach((c) => c?.setOverlayVisible?.(nextVis));
        });
      }

      // Post-submit interactions (including solution + assist ink annotations!)
      if (isSubmitted) {
        const mountExamAssistInk = (selector, suffix, stuInit, teaInit) => {
          const el = slideEl.querySelector(selector);
          const cvs = el?.querySelector(".assist-canvas");
          if (!el || !cvs) return null;
          const ctrl = new window.QuestionInkController({
            key: `exam::${this.currentSession.client_session_id}::${q.id}::${suffix}`,
            stageKey: `${examStagePrefix}::${suffix}`,
            stageEl: el,
            canvasEl: cvs,
            padEl: null,
            ignoreButtonsForPen: true,
            ...sharedExamInkHooks
          });
          if (this.teacherAnnotateMode) {
            ctrl.loadState({ strokes: teaInit });
            ctrl.setBackgroundStrokes(stuInit);
          } else {
            ctrl.loadState({ strokes: stuInit });
            ctrl.setOverlayStrokes(teaInit);
          }
          ctrl.setFingerDrawMode(this.tool.fingerDraw);
          return ctrl;
        };
        assistBarInk = mountExamAssistInk("[data-assist-bar-ink]", "assist_bar", stuLayers.assistBarStrokes, teaLayers.assistBarStrokes);
        conceptInk = mountExamAssistInk('[data-assist-ink="concept"]', "concept", stuLayers.conceptStrokes, teaLayers.conceptStrokes);
        hintInk = mountExamAssistInk('[data-assist-ink="hint"]', "hint", stuLayers.hintStrokes, teaLayers.hintStrokes);
        this.assistInkControllers.set(q.id, { bar: assistBarInk, concept: conceptInk, hint: hintInk });
        updateExamAssistDots(
          stuLayers.conceptStrokes.length + teaLayers.conceptStrokes.length,
          stuLayers.hintStrokes.length + teaLayers.hintStrokes.length
        );

        const solStageEl = slideEl.querySelector(".sol-ink-stage");
        const solCanvasEl = solStageEl?.querySelector(".sol-canvas");
        const solPadEl = solStageEl?.querySelector(".sol-pad");
        if (solStageEl && solCanvasEl) {
          solInk = new window.QuestionInkController({
            key: `exam::${this.currentSession.client_session_id}::${q.id}::sol`,
            stageKey: `${examStagePrefix}::sol`,
            stageEl: solStageEl,
            canvasEl: solCanvasEl,
            padEl: solPadEl,
            defaultPadHeight: 88,
            minPadHeight: 64,
            ignoreButtonsForPen: true,
            ...sharedExamInkHooks
          });
          if (this.teacherAnnotateMode) {
            solInk.loadState({ strokes: teaLayers.solStrokes, pad_height: 88 });
            solInk.setBackgroundStrokes(stuLayers.solStrokes);
          } else {
            solInk.loadState({ strokes: stuLayers.solStrokes, pad_height: 88 });
            solInk.setOverlayStrokes(teaLayers.solStrokes);
          }
          solInk.setFingerDrawMode(this.tool.fingerDraw);
          this.solInkControllers.set(q.id, solInk);
        }

        // Assist accordions (sync canvas immediately on open!)
        // 條件 → 公式 arrows (solution.cues): the assists exist only after the exam is
        // handed in, so they show only then, and only while 解題思路 is open.
        const cueArrows = window.CueArrows?.attach(slideEl.querySelector(".q-card"), q);
        const setAssist = (kind, open) => {
          const tBtn = slideEl.querySelector(`[data-assist-toggle="${kind}"]`);
          const panel = slideEl.querySelector(`[data-assist-panel="${kind}"]`);
          if (!tBtn || !panel) return;
          tBtn.setAttribute("aria-expanded", open ? "true" : "false");
          tBtn.classList.toggle("open", open);
          const lbl = tBtn.querySelector(".assist-pill-state");
          if (lbl) lbl.textContent = open ? "收合" : "點擊展開";
          panel.classList.toggle("hidden", !open);
          if (kind === "hint") cueArrows?.setVisible(open);
          if (open) {
            const targetCtrl = kind === "concept" ? conceptInk : hintInk;
            requestAnimationFrame(() => {
              targetCtrl?.syncCanvasSize();
              this.zoomPan?.syncHostHeight?.();
            });
          } else {
            requestAnimationFrame(() => this.zoomPan?.syncHostHeight?.());
          }
        };
        slideEl.querySelectorAll("[data-assist-toggle]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const kind = btn.dataset.assistToggle;
            const isOpen = btn.getAttribute("aria-expanded") === "true";
            setAssist(kind, !isOpen);
          });
        });
        slideEl.querySelectorAll("[data-assist-close]").forEach((btn) => {
          btn.addEventListener("click", () => setAssist(btn.dataset.assistClose, false));
        });

        // Solution toggle
        const solBtn = slideEl.querySelector("[data-exam-toggle-sol]");
        const solPanel = slideEl.querySelector("[data-exam-sol-panel]");
        if (solBtn && solPanel) {
          solBtn.addEventListener("click", () => {
            const opening = solPanel.classList.contains("hidden");
            solPanel.classList.toggle("hidden", !opening);
            solBtn.textContent = opening ? "收合詳解" : "展開詳解";
            if (opening) {
              requestAnimationFrame(() => solInk?.syncCanvasSize());
            }
          });
        }

        // Mistake book star toggle + 訂正好了
        const starBtn = slideEl.querySelector("[data-exam-star]");
        const fixSlot = slideEl.querySelector("[data-exam-fix-slot]");
        const paintMistakeControls = (justFixed = false) => {
          const att = this.getAttempt(q);
          const nowStarred = this.isInMistakeBook(att);
          if (starBtn) {
            starBtn.classList.toggle("active", nowStarred);
            starBtn.innerHTML = `${nowStarred ? STAR_FILLED : STAR_OUTLINE}<span>${nowStarred ? "已在錯題本" : "加入錯題本"}</span>`;
          }
          if (fixSlot) fixSlot.innerHTML = this.examFixSlotHtml(att, justFixed);
        };
        if (starBtn) {
          starBtn.addEventListener("click", () => {
            this.toggleQuestionBookmark(q, () => {
              this.noteProgress();
              paintMistakeControls();
            });
          });
        }
        if (fixSlot) {
          fixSlot.addEventListener("click", (e) => {
            if (!e.target.closest("[data-exam-fixed]") || !this.markQuestionMastered) return;
            this.markQuestionMastered(q, () => {
              this.noteProgress();
              paintMistakeControls(true);
            }, { toastText: "已訂正，這題移出錯題本" });
          });
        }

        // Free-response rubric self-scoring buttons + custom input
        const applyFreeScore = (rawVal) => {
          const clamped = Math.max(0, Math.min(points, roundScore(rawVal)));
          const prev = this.currentSession.item_results[q.id] || {};
          this.currentSession.item_results[q.id] = {
            ...prev,
            score: clamped,
            max_points: points,
            self_graded: true,
            is_correct: clamped >= points
          };
          this.recalculateTotals();
          this.sync.saveMockExamSession(this.currentSession, { immediate: true });
          this.onScoreSaved?.(this.currentSession.client_session_id);

          // Auto-add to Mistake Book if not full credit
          if (clamped < points) {
            this.autoCollectMistake(q);
            paintMistakeControls();
          }

          // Update card badge & buttons immediately
          const pill = slideEl.querySelector("[data-exam-score-pill]");
          if (pill) {
            const cls = clamped >= points ? "ok" : clamped > 0 ? "warn" : "err";
            pill.className = `badge ${cls}`;
            pill.textContent = `得分 ${formatScoreNum(clamped)} / ${points}`;
          }
          slideEl.querySelectorAll("[data-set-score]").forEach((b) => {
            const target = Number(b.dataset.setScore);
            b.classList.remove("ok", "primary", "danger");
            if (clamped === target) {
              b.classList.add(target === points ? "ok" : target === 0 ? "danger" : "primary");
            }
          });
          const inp = slideEl.querySelector("[data-custom-score]");
          if (inp && Number(inp.value) !== clamped) inp.value = formatScoreNum(clamped);

          this.refreshScoreSummaryOnly();
        };

        slideEl.querySelectorAll("[data-set-score]").forEach((btn) => {
          btn.addEventListener("click", () => applyFreeScore(Number(btn.dataset.setScore)));
        });
        const customInput = slideEl.querySelector("[data-custom-score]");
        if (customInput) {
          customInput.addEventListener("change", () => {
            if (customInput.value === "") return;
            applyFreeScore(Number(customInput.value));
          });
        }
      }
    }

    recalculateTotals() {
      let obj = 0;
      let subj = 0;
      for (const entry of this.flatItems) {
        const q = entry.question;
        const r = this.currentSession.item_results[q.id];
        if (!r) continue;
        if (q.question_type === "free_response") {
          if (r.self_graded || r.auto_graded) subj += Number(r.score) || 0;
        } else {
          obj += Number(r.score) || 0;
        }
      }
      this.currentSession.objective_score = roundScore(obj);
      this.currentSession.subjective_score = roundScore(subj);
      this.currentSession.total_score = roundScore(obj + subj);
    }

    // 試寫區：老師交還沒發行的試寫考卷時，答錯的題目不收進錯題本（Allen 12/20）。
    isTrialReviewQ(q) {
      return !!q && this.sync.canSeeTrialQuestions() && !this.sync.isQuestionPublished(q);
    }

    // 回傳這題有沒有真的收進錯題本。
    autoCollectMistake(q) {
      if (this.readOnlyMode || this.sync.isViewingStudent()) return false;
      const att = this.getAttempt(q);
      const collect = !this.isTrialReviewQ(q);
      if (collect) {
        att.bookmarked = true;
        att.review_status = "needs_review";
      }
      att.is_revealed = true;
      if (att.is_correct !== false) att.is_correct = false;
      this.sync.scheduleSaveAttempt(q, att, { immediate: true });
      this.noteProgress();
      return collect;
    }

    async confirmAndSubmit() {
      if (!this.currentSession || this.currentSession.status === "submitted" || this.readOnlyMode) return;
      // Hand in the whole paper: first bring in what another device answered (3 s at most).
      if (this.askingToHandIn) return;
      this.askingToHandIn = true;
      const already = await this.pullNewerPaper({ limitMs: 3000, drawNow: true });
      this.askingToHandIn = false;
      if (already) return;
      if (!this.currentSession || this.currentSession.status === "submitted") return;
      const unansweredNums = [];
      for (const e of this.flatItems) {
        const r = this.currentSession.item_results[e.question.id];
        if (e.question.question_type === "free_response") {
          if (e.subQuestions && e.subQuestions.length > 0) {
            const done = e.subQuestions.every((sq) => Boolean(r?.sub_selected?.[String(sq.id)]));
            if (!done) unansweredNums.push(e.number);
          }
        } else {
          if (!r || !Array.isArray(r.selected) || r.selected.length === 0) {
            unansweredNums.push(e.number);
          }
        }
      }
      const msg = unansweredNums.length > 0
        ? `還有 ${unansweredNums.length} 題沒選答案（第 ${unansweredNums.join("、")} 題）。\n\n交卷後會立刻計分並打開詳解，就不能再改答案了。`
        : "交卷後會立刻計算全卷成績並打開詳解，就不能再改答案了。";
      if (!await UI.confirm({
        title: unansweredNums.length > 0 ? "還有題目沒寫，確定交卷？" : "確定交卷？",
        message: msg,
        okText: "交卷",
        cancelText: unansweredNums.length > 0 ? "回去寫" : "再檢查一下"
      })) return;
      this.submitCurrentExam();
    }

    submitCurrentExam() {
      if (!this.currentSession || this.currentSession.status === "submitted") return;
      this.resumeExam({ silent: true });
      if (this.timerHandle) {
        clearInterval(this.timerHandle);
        this.timerHandle = null;
      }

      // Sync latest strokes from all active ink controllers
      for (const [qid, ctrl] of this.inkControllers.entries()) {
        if (ctrl && typeof ctrl.exportState === "function") {
          const exp = ctrl.exportState();
          if (exp.strokes.length > 0 || this.currentSession.strokes_by_question[qid]) {
            this.currentSession.strokes_by_question[qid] = {
              strokes: exp.strokes,
              pad_height: exp.pad_height
            };
          }
        }
      }

      // Auto-grade all objective questions AND free-response questions with sub_questions
      let wrongCollected = 0;
      let wrongCount = 0;
      let hasManualFree = false;
      const graded = gradeItems(this.flatItems, this.currentSession.item_results);
      this.currentSession.item_results = graded.item_results;
      this.currentSession.objective_score = graded.objective_score;
      this.currentSession.subjective_score = graded.subjective_score;
      this.currentSession.total_score = graded.total_score;
      for (const entry of this.flatItems) {
        const q = entry.question;
        if (q.question_type === "free_response" && !(entry.subQuestions && entry.subQuestions.length > 0)) {
          hasManualFree = true;
          continue;
        }
        if (graded.item_results[q.id].score < entry.points) {
          wrongCount += 1;
          if (this.autoCollectMistake(q)) wrongCollected += 1;
        }
      }

      this.currentSession.status = "submitted";
      this.currentSession.submitted_at = new Date().toISOString();
      this.sync.saveMockExamSession(this.currentSession, { immediate: true });
      this.onScoreSaved?.(this.currentSession.client_session_id);
      this.noteProgress();

      // Update local sessions list
      const idx = this.sessions.findIndex((s) => s.client_session_id === this.currentSession.client_session_id);
      if (idx >= 0) this.sessions[idx] = { ...this.currentSession };
      else this.sessions.unshift({ ...this.currentSession });

      this.updateTimerDisplay();
      this.disposeInk();
      this.renderExamPaper();
      window.scrollTo({ top: 0, behavior: "smooth" });
      const totalStr = `${formatScoreNum(this.currentSession.total_score)} / ${formatScoreNum(this.currentSession.max_score || this.currentExam?.total_points || 100)}`;
      if (!hasManualFree) {
        this.showToast(
          wrongCollected > 0
            ? `交卷完成！本次總分 ${totalStr} 分，${wrongCollected} 題錯題已收進錯題本`
            : wrongCount > 0
            ? `交卷完成！本次總分 ${totalStr} 分，試寫題答錯不收進錯題本`
            : `交卷完成！恭喜拿下滿分 ${totalStr} 分！`
        );
      } else {
        this.showToast(
          wrongCollected > 0
            ? `交卷完成！選擇題得 ${formatScoreNum(this.currentSession.objective_score)} 分，${wrongCollected} 題錯題已收進錯題本`
            : wrongCount > 0
            ? `交卷完成！選擇題得 ${formatScoreNum(this.currentSession.objective_score)} 分，試寫題答錯不收進錯題本`
            : `交卷完成！選擇題滿分 ${formatScoreNum(this.currentSession.objective_score)} 分，請繼續對照非選題詳解自評`
        );
      }
    }

    // ------------------------------------------------------------------------
    // Progress Dots & Scroll-Spy
    // ------------------------------------------------------------------------
    renderExamDots() {
      const wrap = document.getElementById("examPageDots");
      if (!wrap || !this.currentSession) return;
      const isSubmitted = this.currentSession.status === "submitted";
      wrap.innerHTML = this.flatItems.map((entry, idx) => {
        const q = entry.question;
        const r = this.currentSession.item_results[q.id];
        const hasInk = (this.currentSession.strokes_by_question[q.id]?.strokes?.length || 0) > 0;
        const hasSubChoice = q.question_type === "free_response" && entry.subQuestions && entry.subQuestions.length > 0;
        const subAllPicked = hasSubChoice && entry.subQuestions.every((sq) => Boolean(r?.sub_selected?.[String(sq.id)]));
        const subAnyPicked = hasSubChoice && entry.subQuestions.some((sq) => Boolean(r?.sub_selected?.[String(sq.id)]));
        let stateCls = "";
        if (isSubmitted && r) {
          if (q.question_type === "free_response" && !hasSubChoice) {
            stateCls = !r.self_graded ? "dot-warn" : (r.score >= entry.points ? "dot-ok" : "dot-err");
          } else {
            stateCls = r.score >= entry.points ? "dot-ok" : (r.score > 0 ? "dot-warn" : "dot-err");
          }
        } else if (hasSubChoice ? (subAllPicked || (subAnyPicked && hasInk)) : ((r?.selected?.length || 0) > 0 || hasInk)) {
          stateCls = "dot-answered";
        }
        return `<button type="button" class="ws-dot ${stateCls} ${idx === this.activeDotIndex ? "active" : ""}" data-exam-dot="${idx}" title="第 ${entry.number} 題" aria-label="第 ${entry.number} 題"></button>`;
      }).join("");
      this.keepActiveDotInView();

      wrap.querySelectorAll("[data-exam-dot]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.examDot);
          const target = document.querySelectorAll("#examDocStack .exam-q-slide")[idx];
          if (target) {
            this.activeDotIndex = idx;
            target.scrollIntoView({ behavior: "smooth", block: "start" });
            this.renderExamDots();
          }
        });
      });
    }

    scheduleScrollSpy() {
      if (!document.getElementById("viewExamPaper")?.classList.contains("active")) return;
      if (this.scrollSpyRaf) return;
      this.scrollSpyRaf = requestAnimationFrame(() => {
        this.scrollSpyRaf = 0;
        const slides = [...document.querySelectorAll("#examDocStack .exam-q-slide")];
        if (!slides.length) return;
        const anchorY = 140;
        let bestIdx = 0;
        let bestDist = Infinity;
        slides.forEach((el, i) => {
          const d = Math.abs(el.getBoundingClientRect().top - anchorY);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        });
        if (bestIdx !== this.activeDotIndex) {
          this.activeDotIndex = bestIdx;
          document.querySelectorAll("#examPageDots .ws-dot").forEach((dot, i) => {
            dot.classList.toggle("active", i === bestIdx);
          });
          this.keepActiveDotInView();
        }
      });
    }

    // 題數多的考卷，頂列的圓點列可以左右滑；目前這題的圓點保持在看得到的地方
    keepActiveDotInView() {
      const wrap = document.getElementById("examPageDots");
      const dot = wrap?.querySelector(".ws-dot.active");
      if (!wrap || !dot || wrap.scrollWidth <= wrap.clientWidth) return;
      const left = dot.offsetLeft; // #examPageDots is position:relative, so this is the spot inside the row
      const pad = 24;
      if (left < wrap.scrollLeft + pad) wrap.scrollLeft = Math.max(0, left - pad);
      else if (left + dot.offsetWidth > wrap.scrollLeft + wrap.clientWidth - pad) {
        wrap.scrollLeft = left + dot.offsetWidth - wrap.clientWidth + pad;
      }
    }

    // Live Classroom Realtime: a peer (re)joined, resend the ink drawn on this paper.
    resendRealtimeInk() {
      this.realtimeResenders.forEach((resend) => resend());
    }

    // Live Classroom Realtime: apply incoming teacher red-pen ink on student's exam paper!
    applyRemoteTeacherInk(payload) {
      if (!payload || !payload.qId || !this.currentSession || !this.currentExam) return;
      if (payload.examId && payload.examId !== this.currentExam.id) return;
      // Only the same attempt: a retake of this exam is a different paper.
      if (!payload.sessionId || payload.sessionId !== this.currentSession.client_session_id) return;
      if (this.teacherAnnotateMode) return;
      const qId = payload.qId;
      const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
      if (!this.currentSession.teacher_strokes_by_question) {
        this.currentSession.teacher_strokes_by_question = {};
      }
      this.currentSession.teacher_strokes_by_question[qId] = strokes;

      const tea = window.QuestionInkController.splitLayers(strokes);
      const ink = this.inkControllers.get(qId);
      const solInk = this.solInkControllers.get(qId);
      const ag = this.assistInkControllers.get(qId) || {};
      ink?.setOverlayStrokes(tea.qStrokes);
      solInk?.setOverlayStrokes(tea.solStrokes);
      ag.bar?.setOverlayStrokes(tea.assistBarStrokes);
      ag.concept?.setOverlayStrokes(tea.conceptStrokes);
      ag.hint?.setOverlayStrokes(tea.hintStrokes);

      // Unhide student's "老師批改：顯示" toggle pill automatically!
      const slideEl = document.querySelector(`#examDocStack .exam-q-slide[data-qid="${CSS.escape(qId)}"]`);
      const toggleBtn = slideEl?.querySelector("[data-exam-toggle-teacher-ink]");
      if (toggleBtn) {
        toggleBtn.classList.toggle("hidden", strokes.length === 0);
      }
    }

    // Live Classroom Realtime: apply incoming student ink on teacher's inspection view!
    applyRemoteStudentInk(payload) {
      if (!payload || !payload.qId || !this.currentSession || !this.currentExam) return;
      if (payload.examId && payload.examId !== this.currentExam.id) return;
      // Only the same attempt: a retake of this exam is a different paper.
      if (!payload.sessionId || payload.sessionId !== this.currentSession.client_session_id) return;
      if (!this.teacherAnnotateMode) return;
      const qId = payload.qId;
      const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
      if (!this.currentSession.strokes_by_question) {
        this.currentSession.strokes_by_question = {};
      }
      this.currentSession.strokes_by_question[qId] = {
        strokes,
        pad_height: payload.pad_height || this.currentSession.strokes_by_question?.[qId]?.pad_height || 260
      };
      const stu = window.QuestionInkController.splitLayers(strokes);
      const ink = this.inkControllers.get(qId);
      const solInk = this.solInkControllers.get(qId);
      const ag = this.assistInkControllers.get(qId) || {};
      ink?.setBackgroundStrokes(stu.qStrokes);
      solInk?.setBackgroundStrokes(stu.solStrokes);
      ag.bar?.setBackgroundStrokes(stu.assistBarStrokes);
      ag.concept?.setBackgroundStrokes(stu.conceptStrokes);
      ag.hint?.setBackgroundStrokes(stu.hintStrokes);
    }
  }

  window.MockExamController = MockExamController;
  window.MockExamScorer = { scoreObjectiveQuestion, gradeItems, roundScore, formatScoreNum };
})();
