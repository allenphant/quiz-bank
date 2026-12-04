/**
 * Main Application Controller — Multi-Chapter iPad Chemistry Tutor Workspace
 * Chapters loaded dynamically from window.CHEM_CHAPTERS (ch2_gas, ch3_solution, ...)
 */
(function () {
  const LETTERS = ["A", "B", "C", "D", "E"];
  const chapters = window.CHEM_CHAPTERS || [];
  const sync = new window.SyncManager();

  const state = {
    chapterIdx: 0,
    categoryIdx: 0,
    attempts: {}, // key: "chapterId::qNo" -> attempt object
    controllers: new Map(), // key -> QuestionInkController
    activeControllerKey: null,
    tool: {
      mode: "pen",      // "pen" | "highlighter" | "eraser"
      color: "#1e293b",
      width: 2.4,
      fingerDraw: false
    }
  };

  const els = {};

  function qs(id) { return document.getElementById(id); }

  function currentChapter() {
    return chapters[state.chapterIdx];
  }

  function currentCategory() {
    return currentChapter().categories[state.categoryIdx];
  }

  function attemptKey(chapterId, qNo) {
    return `${chapterId}::${qNo}`;
  }

  function getOrCreateAttempt(chapterId, qNo) {
    const key = attemptKey(chapterId, qNo);
    if (!state.attempts[key]) {
      state.attempts[key] = {
        chapter_id: chapterId,
        question_no: qNo,
        selected_options: [],
        self_checks: [false, false, false, false],
        is_revealed: false,
        is_correct: null,
        strokes: [],
        pad_height: 260,
        teacher_note: ""
      };
    }
    return state.attempts[key];
  }

  function evaluateCorrectness(q, selected) {
    if (!q.answerKeys || q.answerKeys.length === 0) return null;
    if (!selected || selected.length === 0) return null;
    const a = [...q.answerKeys].sort().join(",");
    const b = [...selected].sort().join(",");
    return a === b;
  }

  function setStatus(kind, text) {
    els.statusPill.className = `status-pill ${kind}`;
    els.statusText.textContent = text;
  }

  function updateAccountUI() {
    if (sync.user && sync.profile) {
      els.authBtnText.textContent = `${sync.profile.display_name || "帳號"}（登出）`;
      if (sync.isTeacher()) {
        els.teacherBar.classList.remove("hidden");
        renderStudentSelect();
      } else {
        els.teacherBar.classList.add("hidden");
      }
    } else {
      els.authBtnText.textContent = sync.configured ? "雲端登入" : "連線設定";
      els.teacherBar.classList.add("hidden");
    }
  }

  function renderStudentSelect() {
    const sel = els.studentSelect;
    const current = sync.viewingStudentId || sync.user.id;
    sel.innerHTML = "";
    for (const s of sync.students) {
      const opt = document.createElement("option");
      opt.value = s.id;
      const roleTag = s.role === "teacher" ? "（老師本人）" : "（學生）";
      opt.textContent = `${s.display_name || s.email} ${roleTag}`;
      if (s.id === current) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function renderChapterSwitcher() {
    els.chapterSwitcher.innerHTML = "";
    chapters.forEach((ch, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `chapter-btn${idx === state.chapterIdx ? " active" : ""}`;
      btn.textContent = `${ch.code} ${ch.title}`;
      btn.addEventListener("click", () => switchChapter(idx));
      els.chapterSwitcher.appendChild(btn);
    });
    const ch = currentChapter();
    els.brandSub.textContent = ch.subtitle;
  }

  function renderCategoryTabs() {
    const ch = currentChapter();
    els.catTabs.innerHTML = "";
    ch.categories.forEach((cat, idx) => {
      const doneCount = cat.questions.filter((q) => {
        const a = state.attempts[attemptKey(ch.id, q.no)];
        return a && (a.is_revealed || (a.selected_options && a.selected_options.length > 0) || (a.strokes && a.strokes.length > 0));
      }).length;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cat-tab${idx === state.categoryIdx ? " active" : ""}`;
      btn.innerHTML = `<span>題型 ${cat.id}・${cat.short}</span><span class="cat-badge">${doneCount}/${cat.questions.length}</span>`;
      btn.addEventListener("click", () => {
        state.categoryIdx = idx;
        renderCategoryTabs();
        renderQuestions();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      els.catTabs.appendChild(btn);
    });

    const cat = currentCategory();
    els.catSummary.innerHTML = `<strong>${cat.title}：</strong>${cat.summary}`;
  }

  function setActiveController(ctrl) {
    state.activeControllerKey = ctrl.key;
    document.querySelectorAll(".q-card").forEach((c) => c.classList.remove("active-canvas"));
    const card = ctrl.stageEl.closest(".q-card");
    if (card) card.classList.add("active-canvas");
    const qNo = ctrl.key.split("::")[1];
    els.dockTargetBadge.textContent = `目前畫布：第 ${qNo} 題`;
  }

  function getActiveController() {
    if (state.activeControllerKey && state.controllers.has(state.activeControllerKey)) {
      return state.controllers.get(state.activeControllerKey);
    }
    const first = state.controllers.values().next();
    return first.done ? null : first.value;
  }

  function persistAttempt(chId, qNo) {
    const key = attemptKey(chId, qNo);
    const attempt = getOrCreateAttempt(chId, qNo);
    const ctrl = state.controllers.get(key);
    if (ctrl) {
      const ink = ctrl.exportState();
      attempt.strokes = ink.strokes;
      attempt.pad_height = ink.pad_height;
    }
    sync.scheduleSave(chId, qNo, attempt);
    renderCategoryTabs();
  }

  function stripOptionPrefix(optText) {
    return optText.replace(/^\([A-E]\)\s*/, "");
  }

  function renderQuestions() {
    // Cleanup old ResizeObservers
    state.controllers.forEach((ctrl) => ctrl.destroy());
    state.controllers.clear();
    state.activeControllerKey = null;

    const ch = currentChapter();
    const cat = currentCategory();
    const readOnlyInk = sync.isViewingStudent();

    els.questionsList.innerHTML = "";

    cat.questions.forEach((q) => {
      const key = attemptKey(ch.id, q.no);
      const attempt = getOrCreateAttempt(ch.id, q.no);
      const isMulti = q.type === "多選題";
      const hasOpts = q.options && q.options.length > 0;
      const longOpt = hasOpts && q.options.some((o) => o.replace(/<[^>]+>/g, "").length > 22);

      const card = document.createElement("article");
      card.className = "q-card";
      card.dataset.key = key;

      // Result tag if revealed & MCQ
      let resultHtml = "";
      if (attempt.is_revealed && hasOpts) {
        const ok = evaluateCorrectness(q, attempt.selected_options);
        if (ok === true) resultHtml = `<span class="result-tag correct">作答正確</span>`;
        else if (ok === false) resultHtml = `<span class="result-tag review">建議對照詳解</span>`;
      }

      const optsHtml = hasOpts
        ? `<div class="options-grid${longOpt ? " single-col" : ""}">
            ${q.options.map((optText, i) => {
              const letter = LETTERS[i];
              const isSel = attempt.selected_options.includes(letter);
              let extraCls = isSel ? " selected" : "";
              if (attempt.is_revealed) {
                if (q.answerKeys.includes(letter)) extraCls += " is-correct";
                else if (isSel) extraCls += " is-wrong";
              }
              return `<button type="button" class="opt-btn${extraCls}" data-letter="${letter}">
                <span class="opt-key">${letter}</span>
                <span>${stripOptionPrefix(optText)}</span>
              </button>`;
            }).join("")}
          </div>`
        : "";

      const checksHtml = ch.checks.map((label, i) => {
        const checked = !!(attempt.self_checks && attempt.self_checks[i]);
        return `<button type="button" class="check-chip${checked ? " checked" : ""}" data-check="${i}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            ${checked ? '<polyline points="20 6 9 17 4 12"></polyline>' : '<rect x="3" y="3" width="18" height="18" rx="4"></rect>'}
          </svg>
          <span>${i + 1}. ${label}</span>
        </button>`;
      }).join("");

      const teacherNoteView = sync.isViewingStudent()
        ? `<div class="teacher-note-box visible">
            <div class="teacher-note-label">老師課後批註（自動同步給學生查看）</div>
            <textarea class="teacher-note-input" placeholder="寫下本題觀念提醒或解題建議...">${attempt.teacher_note || ""}</textarea>
          </div>`
        : (attempt.teacher_note
            ? `<div class="student-teacher-note"><strong>老師批註：</strong>${attempt.teacher_note}</div>`
            : "");

      card.innerHTML = `
        <div class="q-card-header">
          <div class="q-meta">
            <span class="q-num">第 ${q.no} 題</span>
            <span class="q-label">${q.label}</span>
            <span class="q-type">${q.type}</span>
          </div>
          <div class="q-header-right">
            ${resultHtml}
            <span>${readOnlyInk ? "唯讀檢視模式" : "Apple Pencil 全區可畫記"}</span>
          </div>
        </div>

        <div class="card-ink-stage">
          <canvas class="ink-overlay"></canvas>
          <div class="q-content-row">
            <div class="q-content-main">
              <div class="q-stem">${q.stem}</div>
              ${q.given ? `<div class="q-given">${q.given}</div>` : ""}
              ${optsHtml}
            </div>
            ${q.svg ? `<div class="q-figure">${q.svg}</div>` : ""}
          </div>
          <div class="pad-spacer" style="height:${attempt.pad_height || 260}px;">
            <span class="pad-watermark">手寫計算與畫記區（可於下方點「加大空白」）</span>
          </div>
        </div>

        <div class="q-card-footer">
          <div class="footer-row">
            <div class="checks-group">${checksHtml}</div>
            <button type="button" class="reveal-btn${attempt.is_revealed ? " revealed" : ""}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"></path>
                <circle cx="12" cy="12" r="3"></circle>
              </svg>
              <span>${attempt.is_revealed ? "隱藏詳解" : "核對本題詳解"}</span>
            </button>
          </div>
          <div class="solution-drawer${attempt.is_revealed ? " open" : ""}">
            <div class="sol-ans-bar">
              <span class="sol-ans-pill">參考答案：${q.ans}</span>
            </div>
            <div class="sol-note-box"><strong>解題關鍵提醒：</strong>${q.note}</div>
            <div class="sol-steps">${q.sol}</div>
          </div>
          ${teacherNoteView}
        </div>
      `;

      els.questionsList.appendChild(card);

      // Initialize vector ink controller
      const stageEl = card.querySelector(".card-ink-stage");
      const canvasEl = card.querySelector(".ink-overlay");
      const padEl = card.querySelector(".pad-spacer");

      const ctrl = new window.QuestionInkController({
        key,
        stageEl,
        canvasEl,
        padEl,
        getToolState: () => state.tool,
        isReadOnly: () => sync.isViewingStudent(),
        onActivate: (c) => setActiveController(c),
        onChange: () => persistAttempt(ch.id, q.no)
      });
      ctrl.setFingerDrawMode(state.tool.fingerDraw);
      ctrl.loadState(attempt);
      state.controllers.set(key, ctrl);

      if (!state.activeControllerKey) {
        setActiveController(ctrl);
      }

      // Clicking anywhere on card header/footer also focuses this card's canvas for dock buttons
      card.addEventListener("pointerdown", () => setActiveController(ctrl), { capture: true });

      // MCQ option selection (Finger or Mouse click; ignored when Apple Pencil draws)
      card.querySelectorAll(".opt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (readOnlyInk) return;
          if (ctrl.lastPointerType === "pen") return;
          const letter = btn.dataset.letter;
          if (isMulti) {
            const idx = attempt.selected_options.indexOf(letter);
            if (idx >= 0) attempt.selected_options.splice(idx, 1);
            else attempt.selected_options.push(letter);
          } else {
            attempt.selected_options = attempt.selected_options[0] === letter ? [] : [letter];
          }
          attempt.is_correct = evaluateCorrectness(q, attempt.selected_options);
          updateCardOptionClasses(card, q, attempt);
          persistAttempt(ch.id, q.no);
        });
      });

      // 4-step self-check chips
      card.querySelectorAll(".check-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          if (readOnlyInk) return;
          const i = Number(chip.dataset.check);
          attempt.self_checks[i] = !attempt.self_checks[i];
          chip.classList.toggle("checked", attempt.self_checks[i]);
          chip.querySelector("svg").innerHTML = attempt.self_checks[i]
            ? '<polyline points="20 6 9 17 4 12"></polyline>'
            : '<rect x="3" y="3" width="18" height="18" rx="4"></rect>';
          persistAttempt(ch.id, q.no);
        });
      });

      // Reveal / hide solution button
      const revealBtn = card.querySelector(".reveal-btn");
      const drawer = card.querySelector(".solution-drawer");
      revealBtn.addEventListener("click", () => {
        attempt.is_revealed = !attempt.is_revealed;
        attempt.is_correct = evaluateCorrectness(q, attempt.selected_options);
        revealBtn.classList.toggle("revealed", attempt.is_revealed);
        revealBtn.querySelector("span").textContent = attempt.is_revealed ? "隱藏詳解" : "核對本題詳解";
        drawer.classList.toggle("open", attempt.is_revealed);
        updateCardOptionClasses(card, q, attempt);
        if (!readOnlyInk) persistAttempt(ch.id, q.no);
      });

      // Teacher note input
      const noteInput = card.querySelector(".teacher-note-input");
      if (noteInput) {
        noteInput.addEventListener("input", () => {
          attempt.teacher_note = noteInput.value;
          persistAttempt(ch.id, q.no);
        });
      }
    });
  }

  function updateCardOptionClasses(card, q, attempt) {
    card.querySelectorAll(".opt-btn").forEach((btn) => {
      const letter = btn.dataset.letter;
      const isSel = attempt.selected_options.includes(letter);
      btn.classList.toggle("selected", isSel);
      btn.classList.toggle("is-correct", attempt.is_revealed && q.answerKeys.includes(letter));
      btn.classList.toggle("is-wrong", attempt.is_revealed && isSel && !q.answerKeys.includes(letter));
    });

    const rightBox = card.querySelector(".q-header-right");
    const oldTag = rightBox.querySelector(".result-tag");
    if (oldTag) oldTag.remove();
    if (attempt.is_revealed && q.options.length > 0) {
      const ok = evaluateCorrectness(q, attempt.selected_options);
      if (ok !== null) {
        const span = document.createElement("span");
        span.className = `result-tag ${ok ? "correct" : "review"}`;
        span.textContent = ok ? "作答正確" : "建議對照詳解";
        rightBox.prepend(span);
      }
    }
  }

  async function switchChapter(idx) {
    state.chapterIdx = idx;
    state.categoryIdx = 0;
    renderChapterSwitcher();
    const loaded = await sync.loadChapterAttempts(currentChapter().id);
    // Merge loaded attempts for this chapter
    for (const k of Object.keys(state.attempts)) {
      if (k.startsWith(`${currentChapter().id}::`)) delete state.attempts[k];
    }
    Object.assign(state.attempts, loaded);
    renderCategoryTabs();
    renderQuestions();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindDock() {
    document.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.mode = btn.dataset.tool;
        document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    document.querySelectorAll("[data-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.color = btn.dataset.color;
        if (state.tool.mode === "eraser") {
          state.tool.mode = "pen";
          document.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === "pen"));
        }
        document.querySelectorAll("[data-color]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    document.querySelectorAll("[data-width]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tool.width = Number(btn.dataset.width);
        document.querySelectorAll("[data-width]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    qs("dockUndo").addEventListener("click", () => {
      const ctrl = getActiveController();
      if (ctrl) ctrl.undo();
    });

    qs("dockExpand").addEventListener("click", () => {
      const ctrl = getActiveController();
      if (ctrl) ctrl.expandPad();
    });

    qs("dockClear").addEventListener("click", () => {
      const ctrl = getActiveController();
      if (ctrl) ctrl.clearInk();
    });

    const fingerBtn = qs("dockFinger");
    fingerBtn.addEventListener("click", () => {
      state.tool.fingerDraw = !state.tool.fingerDraw;
      fingerBtn.classList.toggle("finger-on", state.tool.fingerDraw);
      fingerBtn.querySelector(".dock-text").textContent = state.tool.fingerDraw ? "指繪：開" : "僅筆繪";
      state.controllers.forEach((ctrl) => ctrl.setFingerDrawMode(state.tool.fingerDraw));
    });
  }

  function bindAuthModal() {
    const openModal = () => {
      els.modalMsg.className = "form-msg";
      els.modalMsg.textContent = "";
      if (!sync.configured) {
        els.modalMsg.className = "form-msg info";
        els.modalMsg.textContent = "目前尚未在 js/config.js 填入 Supabase URL 與 Anon Key，網站正以「本機離線暫存模式」運作。填入並重新整理後即可登入雲端同步。";
      }
      els.loginModal.classList.add("open");
    };

    const closeModal = () => els.loginModal.classList.remove("open");

    els.authBtn.addEventListener("click", async () => {
      if (sync.user) {
        await sync.signOut();
        updateAccountUI();
        await switchChapter(state.chapterIdx);
      } else {
        openModal();
      }
    });

    qs("closeModalBtn").addEventListener("click", closeModal);
    els.loginModal.addEventListener("click", (e) => {
      if (e.target === els.loginModal) closeModal();
    });

    qs("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      let email = qs("loginEmail").value.trim().toLowerCase();
      const domain = (window.CHEM_CONFIG && window.CHEM_CONFIG.DEFAULT_EMAIL_DOMAIN) || "";
      if (email && !email.includes("@") && domain) {
        email = `${email}@${domain}`;
      }
      const password = qs("loginPassword").value;
      els.modalMsg.className = "form-msg info";
      els.modalMsg.textContent = "驗證中...";
      try {
        await sync.signIn(email, password);
        closeModal();
        updateAccountUI();
        await switchChapter(state.chapterIdx);
      } catch (err) {
        els.modalMsg.className = "form-msg error";
        els.modalMsg.textContent = err.message || "登入失敗，請確認帳密或 Supabase 設定";
      }
    });

    els.studentSelect.addEventListener("change", async () => {
      sync.viewingStudentId = els.studentSelect.value;
      await switchChapter(state.chapterIdx);
    });

    qs("refreshStudentBtn").addEventListener("click", async () => {
      await sync.fetchStudents();
      renderStudentSelect();
      await switchChapter(state.chapterIdx);
    });
  }

  async function boot() {
    els.chapterSwitcher = qs("chapterSwitcher");
    els.brandSub = qs("brandSub");
    els.statusPill = qs("statusPill");
    els.statusText = qs("statusText");
    els.authBtn = qs("authBtn");
    els.authBtnText = qs("authBtnText");
    els.teacherBar = qs("teacherBar");
    els.studentSelect = qs("studentSelect");
    els.catTabs = qs("catTabs");
    els.catSummary = qs("catSummary");
    els.questionsList = qs("questionsList");
    els.dockTargetBadge = qs("dockTargetBadge");
    els.loginModal = qs("loginModal");
    els.modalMsg = qs("modalMsg");

    sync.onStatusChange = setStatus;
    bindDock();
    bindAuthModal();

    await sync.init();
    updateAccountUI();
    await switchChapter(0);
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
