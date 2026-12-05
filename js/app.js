/**
 * 3-Layer Multi-Chapter iPad Chemistry App Controller
 * Layer 1: Login Gate (auto-skipped if Supabase session active)
 * Layer 2: Chapter Hub (progress bars, overview modal, quick jump to any concept row)
 * Layer 3: 2D Matrix Workspace (each vertical row = 1 core concept; swipe left for horizontal variants)
 */
(function () {
  const LETTERS = ["A", "B", "C", "D", "E"];
  const chapters = window.CHEM_CHAPTERS || [];
  const sync = new window.SyncManager();

  const state = {
    view: "login", // "login" | "chapters" | "workspace"
    chapterIdx: 0,
    rowIdx: 0,
    variantIdx: 0,
    tipOpen: false,
    attempts: {},          // "chapterId::qNo" -> attempt record
    controllers: [],       // ordered array of QuestionInkController for current row's horizontal slides
    tool: {
      mode: "pen",
      color: "#1e293b",
      width: 2.4,
      fingerDraw: false
    }
  };

  const els = {};
  const qs = (id) => document.getElementById(id);

  function currentChapter() { return chapters[state.chapterIdx]; }
  function currentRow() { return currentChapter().rows[state.rowIdx]; }
  function attemptKey(chId, qNo) { return `${chId}::${qNo}`; }

  function isAttemptDone(a) {
    return !!(a && (a.is_revealed || (a.selected_options && a.selected_options.length > 0) || (a.strokes && a.strokes.length > 0)));
  }

  function getOrCreateAttempt(chId, qNo) {
    const key = attemptKey(chId, qNo);
    if (!state.attempts[key]) {
      state.attempts[key] = {
        chapter_id: chId,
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
    return [...q.answerKeys].sort().join(",") === [...selected].sort().join(",");
  }

  function stripOptionPrefix(optText) {
    return optText.replace(/^\([A-E]\)\s*/, "");
  }

  function setStatus(kind, text) {
    [els.hubStatusPill, els.wsStatusPill].forEach((p) => {
      if (p) p.className = `status-pill ${kind}`;
    });
    if (els.hubStatusText) els.hubStatusText.textContent = text;
    if (els.wsStatusText) els.wsStatusText.textContent = text;
  }

  function showView(viewName) {
    state.view = viewName;
    els.viewLogin.classList.toggle("active", viewName === "login");
    els.viewChapters.classList.toggle("active", viewName === "chapters");
    els.viewWorkspace.classList.toggle("active", viewName === "workspace");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function syncTeacherBars() {
    const isT = sync.isTeacher();
    els.hubTeacherBar.classList.toggle("hidden", !isT);
    els.wsTeacherBar.classList.toggle("hidden", !isT);
    if (!isT) return;

    const current = sync.viewingStudentId || sync.user.id;
    [els.hubStudentSelect, els.wsStudentSelect].forEach((sel) => {
      sel.innerHTML = "";
      for (const s of sync.students) {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = `${s.display_name || s.email}${s.role === "teacher" ? "（老師本人）" : "（學生）"}`;
        if (s.id === current) opt.selected = true;
        sel.appendChild(opt);
      }
    });
  }

  async function refreshAllAttemptsAndRender() {
    state.attempts = await sync.loadAllAttempts();
    syncTeacherBars();
    if (state.view === "chapters") {
      renderChapterHub();
    } else if (state.view === "workspace") {
      renderWorkspaceRow();
    }
  }

  /* ========================================================================
     LAYER 2: CHAPTER HUB
     ======================================================================== */
  function openOverviewModal(ch) {
    els.overviewTitle.textContent = `${ch.code}・${ch.title}｜開頭觀念與邊界速查`;
    els.overviewBody.innerHTML = (ch.overview || []).map((item) => `
      <div class="overview-item">
        <h4>${item.title}</h4>
        <p>${item.body}</p>
      </div>
    `).join("");
    els.overviewModal.classList.add("open");
  }

  function renderChapterHub() {
    if (sync.profile) {
      els.hubUserSub.textContent = `目前帳號：${sync.profile.display_name || sync.profile.email}`;
    } else {
      els.hubUserSub.textContent = "108 課綱｜本機離線試用模式";
    }

    els.chapterGrid.innerHTML = "";
    chapters.forEach((ch, chIdx) => {
      const allQs = ch.rows.flatMap((r) => r.questions);
      const doneCount = allQs.filter((q) => isAttemptDone(state.attempts[attemptKey(ch.id, q.no)])).length;
      const pct = allQs.length ? Math.round((doneCount / allQs.length) * 100) : 0;

      const card = document.createElement("article");
      card.className = "chapter-card";
      card.innerHTML = `
        <div class="chapter-card-top">
          <div>
            <span class="chapter-eyebrow">${ch.code}・${ch.subtitle}</span>
            <h3>${ch.title}</h3>
          </div>
          <span class="chapter-stats-badge">${ch.rows.length} 組觀念・${allQs.length} 題</span>
        </div>

        <p class="chapter-desc">${ch.description || ""}</p>

        <div class="progress-wrap">
          <div class="progress-meta">
            <span>學習進度</span>
            <span>已完成 ${doneCount} / ${allQs.length} 題（${pct}%）</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%;"></div>
          </div>
        </div>

        <div class="chapter-card-actions">
          <button type="button" class="btn primary enter-ch-btn" style="flex:1;">
            <span>進入本章練習</span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path>
            </svg>
          </button>
          <button type="button" class="btn overview-ch-btn">觀念速查</button>
          <button type="button" class="btn toggle-rows-btn">快速跳題</button>
        </div>

        <div class="chapter-row-list hidden">
          ${ch.rows.map((r, rIdx) => {
            const rDone = r.questions.filter((q) => isAttemptDone(state.attempts[attemptKey(ch.id, q.no)])).length;
            return `<button type="button" class="chapter-row-btn" data-row="${rIdx}">
              <span><strong>${rIdx + 1}.</strong> ${r.title}</span>
              <span class="row-count-tag">${rDone}/${r.questions.length} 題</span>
            </button>`;
          }).join("")}
        </div>
      `;

      card.querySelector(".enter-ch-btn").addEventListener("click", () => enterWorkspace(chIdx, 0, 0));
      card.querySelector(".overview-ch-btn").addEventListener("click", () => openOverviewModal(ch));

      const rowList = card.querySelector(".chapter-row-list");
      const toggleBtn = card.querySelector(".toggle-rows-btn");
      toggleBtn.addEventListener("click", () => {
        const isHidden = rowList.classList.toggle("hidden");
        toggleBtn.textContent = isHidden ? "快速跳題" : "收合清單";
      });

      card.querySelectorAll(".chapter-row-btn").forEach((btn) => {
        btn.addEventListener("click", () => enterWorkspace(chIdx, Number(btn.dataset.row), 0));
      });

      els.chapterGrid.appendChild(card);
    });
  }

  /* ========================================================================
     LAYER 3: 2D MATRIX WORKSPACE
     ======================================================================== */
  function enterWorkspace(chIdx, rowIdx = 0, variantIdx = 0) {
    state.chapterIdx = chIdx;
    state.rowIdx = Math.max(0, Math.min(rowIdx, chapters[chIdx].rows.length - 1));
    state.variantIdx = variantIdx;
    state.tipOpen = false;
    showView("workspace");
    renderWorkspaceRow();
  }

  function updateVariantHeaderUI() {
    const row = currentRow();
    const pills = els.variantPills.querySelectorAll(".variant-pill");
    pills.forEach((p, idx) => p.classList.toggle("active", idx === state.variantIdx));

    els.prevVariantBtn.disabled = state.variantIdx <= 0;
    els.nextVariantBtn.disabled = state.variantIdx >= row.questions.length - 1;

    const q = row.questions[state.variantIdx];
    els.dockTargetBadge.textContent = `${q.variantLabel}（第 ${q.no} 題）`;
    if (row.questions.length > 1) {
      els.swipeHintWrap.classList.remove("hidden");
      els.swipeHintText.textContent = state.variantIdx < row.questions.length - 1
        ? `左撥看類題（${state.variantIdx + 1}/${row.questions.length}）`
        : `已達本列最後一題（${state.variantIdx + 1}/${row.questions.length}）`;
    } else {
      els.swipeHintWrap.classList.add("hidden");
    }
  }

  function scrollToVariant(idx, smooth = true) {
    const row = currentRow();
    const clamped = Math.max(0, Math.min(idx, row.questions.length - 1));
    state.variantIdx = clamped;
    const slideW = els.variantCarousel.clientWidth;
    const gap = 16;
    els.variantCarousel.scrollTo({
      left: clamped * (slideW + gap),
      behavior: smooth ? "smooth" : "instant"
    });
    updateVariantHeaderUI();
  }

  function getActiveController() {
    return state.controllers[state.variantIdx] || state.controllers[0] || null;
  }

  function persistAttempt(chId, qNo, slideIdx) {
    const attempt = getOrCreateAttempt(chId, qNo);
    const ctrl = state.controllers[slideIdx];
    if (ctrl) {
      const ink = ctrl.exportState();
      attempt.strokes = ink.strokes;
      attempt.pad_height = ink.pad_height;
    }
    sync.scheduleSave(chId, qNo, attempt);
    renderVariantPills();
  }

  function renderVariantPills() {
    const ch = currentChapter();
    const row = currentRow();
    els.variantPills.innerHTML = "";
    row.questions.forEach((q, idx) => {
      const done = isAttemptDone(state.attempts[attemptKey(ch.id, q.no)]);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `variant-pill${idx === state.variantIdx ? " active" : ""}`;
      btn.innerHTML = `${done ? '<span class="variant-done-dot"></span>' : ""}<span>${q.variantLabel}</span>`;
      btn.addEventListener("click", () => scrollToVariant(idx, true));
      els.variantPills.appendChild(btn);
    });
    updateVariantHeaderUI();
  }

  function renderConceptDrawer() {
    const ch = currentChapter();
    els.drawerTitle.textContent = `${ch.code}・${ch.title}（${ch.rows.length} 組觀念）`;
    els.drawerBody.innerHTML = "";
    ch.rows.forEach((r, idx) => {
      const done = r.questions.filter((q) => isAttemptDone(state.attempts[attemptKey(ch.id, q.no)])).length;
      const item = document.createElement("button");
      item.type = "button";
      item.className = `drawer-row-item${idx === state.rowIdx ? " active" : ""}`;
      item.innerHTML = `
        <div class="drawer-row-top">
          <span>觀念 ${idx + 1}｜題型 ${r.catId}・${r.catShort}</span>
          <span>${done}/${r.questions.length} 題</span>
        </div>
        <div class="drawer-row-name">${r.title}</div>
      `;
      item.addEventListener("click", () => {
        els.conceptDrawer.classList.remove("open");
        state.rowIdx = idx;
        state.variantIdx = 0;
        state.tipOpen = false;
        renderWorkspaceRow();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      els.drawerBody.appendChild(item);
    });
  }

  function updateRowNavFooter() {
    const ch = currentChapter();
    const hasPrev = state.rowIdx > 0;
    const hasNext = state.rowIdx < ch.rows.length - 1;

    els.prevRowBtn.disabled = !hasPrev;
    els.nextRowBtn.disabled = !hasNext;
    els.prevRowLabel.textContent = hasPrev ? ch.rows[state.rowIdx - 1].title : "已是本章第一組觀念";
    els.nextRowLabel.textContent = hasNext ? ch.rows[state.rowIdx + 1].title : "已完成本章全部觀念";
  }

  function renderWorkspaceRow() {
    state.controllers.forEach((c) => c.destroy());
    state.controllers = [];

    const ch = currentChapter();
    const row = currentRow();
    const readOnlyInk = sync.isViewingStudent();

    els.wsChapterTitle.textContent = `${ch.code}・${ch.title}`;
    els.wsRowProgress.textContent = `核心觀念 ${state.rowIdx + 1} / ${ch.rows.length}（本列共 ${row.questions.length} 題）`;
    els.rowCatPill.textContent = `題型 ${row.catId}・${row.catShort}`;
    els.rowTitleText.textContent = row.title;
    els.rowTipBox.innerHTML = `<strong>本列解題脈絡：</strong>${row.summary}`;
    els.rowTipBox.classList.toggle("hidden", !state.tipOpen);
    els.toggleTipBtn.querySelector("span").textContent = state.tipOpen ? "隱藏脈絡" : "顯示本列脈絡";

    els.variantCarousel.innerHTML = "";

    row.questions.forEach((q, slideIdx) => {
      const key = attemptKey(ch.id, q.no);
      const attempt = getOrCreateAttempt(ch.id, q.no);
      const isMulti = q.type === "多選題";
      const hasOpts = q.options && q.options.length > 0;
      const longOpt = hasOpts && q.options.some((o) => o.replace(/<[^>]+>/g, "").length > 22);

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
        ? `<div class="teacher-note-box">
            <div class="teacher-note-label">老師課後批註（自動同步給學生查看）</div>
            <textarea class="teacher-note-input" placeholder="寫下本題觀念提醒或解題建議...">${attempt.teacher_note || ""}</textarea>
          </div>`
        : (attempt.teacher_note
            ? `<div class="student-teacher-note"><strong>老師批註：</strong>${attempt.teacher_note}</div>`
            : "");

      const slide = document.createElement("div");
      slide.className = "variant-slide";
      slide.innerHTML = `
        <article class="q-card" data-key="${key}">
          <div class="q-card-header">
            <div class="q-meta">
              <span class="q-num">${q.variantLabel}</span>
              <span class="q-label">第 ${q.no} 題・${q.label}</span>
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
              <span class="sol-ans-pill">參考答案：${q.ans}</span>
              <div class="sol-note-box"><strong>解題關鍵提醒：</strong>${q.note}</div>
              <div class="sol-steps">${q.sol}</div>
            </div>

            ${teacherNoteView}
          </div>
        </article>
      `;

      els.variantCarousel.appendChild(slide);

      const card = slide.querySelector(".q-card");
      const ctrl = new window.QuestionInkController({
        key,
        stageEl: card.querySelector(".card-ink-stage"),
        canvasEl: card.querySelector(".ink-overlay"),
        padEl: card.querySelector(".pad-spacer"),
        getToolState: () => state.tool,
        isReadOnly: () => sync.isViewingStudent(),
        onActivate: () => {
          state.variantIdx = slideIdx;
          updateVariantHeaderUI();
        },
        onChange: () => persistAttempt(ch.id, q.no, slideIdx)
      });
      ctrl.setFingerDrawMode(state.tool.fingerDraw);
      ctrl.loadState(attempt);
      state.controllers.push(ctrl);

      // MCQ click (Finger or Mouse; ignored when Apple Pencil draws)
      card.querySelectorAll(".opt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (readOnlyInk || ctrl.lastPointerType === "pen") return;
          const letter = btn.dataset.letter;
          if (isMulti) {
            const i = attempt.selected_options.indexOf(letter);
            if (i >= 0) attempt.selected_options.splice(i, 1);
            else attempt.selected_options.push(letter);
          } else {
            attempt.selected_options = attempt.selected_options[0] === letter ? [] : [letter];
          }
          attempt.is_correct = evaluateCorrectness(q, attempt.selected_options);
          updateCardOptionClasses(card, q, attempt);
          persistAttempt(ch.id, q.no, slideIdx);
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
          persistAttempt(ch.id, q.no, slideIdx);
        });
      });

      // Reveal solution
      const revealBtn = card.querySelector(".reveal-btn");
      const drawer = card.querySelector(".solution-drawer");
      revealBtn.addEventListener("click", () => {
        attempt.is_revealed = !attempt.is_revealed;
        attempt.is_correct = evaluateCorrectness(q, attempt.selected_options);
        revealBtn.classList.toggle("revealed", attempt.is_revealed);
        revealBtn.querySelector("span").textContent = attempt.is_revealed ? "隱藏詳解" : "核對本題詳解";
        drawer.classList.toggle("open", attempt.is_revealed);
        updateCardOptionClasses(card, q, attempt);
        if (!readOnlyInk) persistAttempt(ch.id, q.no, slideIdx);
      });

      // Teacher note
      const noteInput = card.querySelector(".teacher-note-input");
      if (noteInput) {
        noteInput.addEventListener("input", () => {
          attempt.teacher_note = noteInput.value;
          persistAttempt(ch.id, q.no, slideIdx);
        });
      }
    });

    renderVariantPills();
    updateRowNavFooter();
    requestAnimationFrame(() => scrollToVariant(state.variantIdx, false));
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

  /* ========================================================================
     EVENT BINDING
     ======================================================================== */
  function bindEvents() {
    // Layer 1: Login form
    qs("loginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      let email = qs("loginEmail").value.trim().toLowerCase();
      const domain = (window.CHEM_CONFIG && window.CHEM_CONFIG.DEFAULT_EMAIL_DOMAIN) || "";
      if (email && !email.includes("@") && domain) {
        email = `${email}@${domain}`;
      }
      const password = qs("loginPassword").value;
      els.loginMsg.className = "form-msg info";
      els.loginMsg.textContent = "驗證帳號與載入雲端紀錄中...";
      qs("loginSubmitBtn").disabled = true;

      try {
        await sync.signIn(email, password);
        els.loginMsg.className = "form-msg";
        state.attempts = await sync.loadAllAttempts();
        syncTeacherBars();
        renderChapterHub();
        showView("chapters");
      } catch (err) {
        els.loginMsg.className = "form-msg error";
        els.loginMsg.textContent = err.message || "登入失敗，請確認帳號代號與密碼";
      } finally {
        qs("loginSubmitBtn").disabled = false;
      }
    });

    qs("localBypassBtn").addEventListener("click", async () => {
      state.attempts = await sync.loadAllAttempts();
      renderChapterHub();
      showView("chapters");
    });

    // Layer 2: Hub actions
    qs("hubLogoutBtn").addEventListener("click", async () => {
      await sync.signOut();
      state.attempts = {};
      qs("loginPassword").value = "";
      showView("login");
    });

    const handleStudentSwitch = async (sel) => {
      sync.viewingStudentId = sel.value;
      await refreshAllAttemptsAndRender();
    };
    els.hubStudentSelect.addEventListener("change", () => handleStudentSwitch(els.hubStudentSelect));
    els.wsStudentSelect.addEventListener("change", () => handleStudentSwitch(els.wsStudentSelect));
    qs("hubRefreshStudentsBtn").addEventListener("click", async () => {
      await sync.fetchStudents();
      await refreshAllAttemptsAndRender();
    });

    // Layer 3: Topbar & Navigation
    qs("backToHubBtn").addEventListener("click", () => {
      renderChapterHub();
      showView("chapters");
    });

    qs("openOverviewBtn").addEventListener("click", () => openOverviewModal(currentChapter()));
    qs("closeOverviewBtn").addEventListener("click", () => els.overviewModal.classList.remove("open"));
    els.overviewModal.addEventListener("click", (e) => {
      if (e.target === els.overviewModal) els.overviewModal.classList.remove("open");
    });

    qs("openDrawerBtn").addEventListener("click", () => {
      renderConceptDrawer();
      els.conceptDrawer.classList.add("open");
    });
    qs("closeDrawerBtn").addEventListener("click", () => els.conceptDrawer.classList.remove("open"));
    els.conceptDrawer.addEventListener("click", (e) => {
      if (e.target === els.conceptDrawer) els.conceptDrawer.classList.remove("open");
    });

    els.toggleTipBtn.addEventListener("click", () => {
      state.tipOpen = !state.tipOpen;
      els.rowTipBox.classList.toggle("hidden", !state.tipOpen);
      els.toggleTipBtn.querySelector("span").textContent = state.tipOpen ? "隱藏脈絡" : "顯示本列脈絡";
    });

    // Horizontal swipe sync
    let scrollRaf = null;
    els.variantCarousel.addEventListener("scroll", () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = null;
        const slideW = els.variantCarousel.clientWidth || 1;
        const idx = Math.round(els.variantCarousel.scrollLeft / (slideW + 16));
        const row = currentRow();
        if (idx >= 0 && idx < row.questions.length && idx !== state.variantIdx) {
          state.variantIdx = idx;
          updateVariantHeaderUI();
        }
      });
    }, { passive: true });

    els.prevVariantBtn.addEventListener("click", () => scrollToVariant(state.variantIdx - 1, true));
    els.nextVariantBtn.addEventListener("click", () => scrollToVariant(state.variantIdx + 1, true));

    // Bottom vertical row navigation
    els.prevRowBtn.addEventListener("click", () => {
      if (state.rowIdx <= 0) return;
      state.rowIdx -= 1;
      state.variantIdx = 0;
      state.tipOpen = false;
      renderWorkspaceRow();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    els.nextRowBtn.addEventListener("click", () => {
      if (state.rowIdx >= currentChapter().rows.length - 1) return;
      state.rowIdx += 1;
      state.variantIdx = 0;
      state.tipOpen = false;
      renderWorkspaceRow();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    // Floating Apple Pencil Dock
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

  async function boot() {
    els.viewLogin = qs("viewLogin");
    els.viewChapters = qs("viewChapters");
    els.viewWorkspace = qs("viewWorkspace");
    els.loginMsg = qs("loginMsg");
    els.hubUserSub = qs("hubUserSub");
    els.hubStatusPill = qs("hubStatusPill");
    els.hubStatusText = qs("hubStatusText");
    els.hubTeacherBar = qs("hubTeacherBar");
    els.hubStudentSelect = qs("hubStudentSelect");
    els.chapterGrid = qs("chapterGrid");
    els.wsChapterTitle = qs("wsChapterTitle");
    els.wsRowProgress = qs("wsRowProgress");
    els.wsStatusPill = qs("wsStatusPill");
    els.wsStatusText = qs("wsStatusText");
    els.wsTeacherBar = qs("wsTeacherBar");
    els.wsStudentSelect = qs("wsStudentSelect");
    els.rowCatPill = qs("rowCatPill");
    els.rowTitleText = qs("rowTitleText");
    els.toggleTipBtn = qs("toggleTipBtn");
    els.rowTipBox = qs("rowTipBox");
    els.variantPills = qs("variantPills");
    els.swipeHintWrap = qs("swipeHintWrap");
    els.swipeHintText = qs("swipeHintText");
    els.prevVariantBtn = qs("prevVariantBtn");
    els.nextVariantBtn = qs("nextVariantBtn");
    els.variantCarousel = qs("variantCarousel");
    els.prevRowBtn = qs("prevRowBtn");
    els.nextRowBtn = qs("nextRowBtn");
    els.prevRowLabel = qs("prevRowLabel");
    els.nextRowLabel = qs("nextRowLabel");
    els.dockTargetBadge = qs("dockTargetBadge");
    els.conceptDrawer = qs("conceptDrawer");
    els.drawerTitle = qs("drawerTitle");
    els.drawerBody = qs("drawerBody");
    els.overviewModal = qs("overviewModal");
    els.overviewTitle = qs("overviewTitle");
    els.overviewBody = qs("overviewBody");

    sync.onStatusChange = setStatus;
    bindEvents();

    const initRes = await sync.init();
    if (!sync.configured) {
      qs("localBypassWrap").classList.remove("hidden");
    }

    if (initRes.mode === "cloud") {
      state.attempts = await sync.loadAllAttempts();
      syncTeacherBars();
      renderChapterHub();
      showView("chapters");
    } else {
      showView("login");
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
