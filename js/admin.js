/**
 * Admin Dashboard Controller (Style B: shadcn-admin Monochrome Zinc)
 * Tabs:
 *   1. overview  — 4 KPI cards, SVG Concept Mastery Chart, Recent Activity Feed, CSV Export
 *   2. students  — Searchable list (cards on iPad portrait/phone), inline rename on Enter/blur, subject access via a searchable dialog, staff listed apart
 *   3. review    — Multi-dimension Review Queue (timing, concept/hint telemetry, 1-click jump to student canvas)
 *   4. questions — Online Question & 7-Block Structured Solution Editor, Soft Archive, 1-Click JSON Import/Export
 *   5. tokens    — 代幣與成就: per-student balance, achievements, ledger, manual adjust
 *   6. checks    — 審題記錄: what each question passed or failed at the 7 checkpoints (read only)
 */
(function () {
  const QB_PAGE = 50; // rows of the question list drawn at a time
  // 學員的頭貼（設定頁上傳的 128px 小圖）；沒有頭貼就顯示名字第一個字。
  function compareVer(a, b) {
    const pa = String(a || "").split(".").map((x) => Number(x) || 0);
    const pb = String(b || "").split(".").map((x) => Number(x) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  // 2026.12.08.93 → v.93 (the number Allen uses); anything else is shown as is.
  function shortVer(v) {
    const m = String(v || "").match(/^\d{4}\.\d{2}\.\d{2}\.(\d+)$/);
    return m ? `v.${m[1]}` : (v ? `v${v}` : "—");
  }

  function agoText(iso) {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "時間不明";
    const min = Math.max(0, Math.round((Date.now() - t) / 60000));
    if (min < 2) return "剛剛";
    if (min < 60) return `${min} 分鐘前`;
    const hr = Math.round(min / 60);
    if (hr < 24) return `${hr} 小時前`;
    const d = new Date(t);
    const days = Math.round(hr / 24);
    return `${d.getMonth() + 1}/${d.getDate()}（${days} 天前）`;
  }

  function stuAvatarHtml(stu) {
    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const data = typeof stu?.avatar_data === "string" && /^data:image\/(jpeg|png);base64,/.test(stu.avatar_data) ? stu.avatar_data : null;
    if (data) return `<span class="settings-avatar stu-avatar"><img src="${esc(data)}" alt=""></span>`;
    const ch = String(stu?.nickname || stu?.display_name || stu?.email || "?").trim().charAt(0) || "?";
    return `<span class="settings-avatar stu-avatar is-initial">${esc(ch)}</span>`;
  }

  const F = window.ChemFormat;

  const TAB_TITLES = {
    overview: "總覽 Overview",
    students: "學員管理",
    review: "錯題與批註追蹤",
    questions: "題庫與詳解管理",
    tokens: "代幣與成就",
    checks: "審題記錄"
  };

  // The 7 checkpoints every question is reviewed against (Allen, Dec 28). `id` is
  // question_reviews.checkpoint in supabase/migrations/20261228_question_reviews.sql.
  const CHECKPOINTS = [
    { id: 1, name: "公式顯示", desc: "該排版的都有排，沒有紅字" },
    { id: 2, name: "答案", desc: "重算一次，再請另一個 AI 不看答案從頭解，兩邊一致" },
    { id: 3, name: "題目條件", desc: "數值、單位、應選幾項都有，假設也寫清楚" },
    { id: 4, name: "圖", desc: "圖和題目對得上，「如下圖」的位置正確" },
    { id: 5, name: "範圍和難度", desc: "在講義範圍內，學生的程度寫得出來，沒有重複題型" },
    { id: 6, name: "基礎觀念和解題思路", desc: "不打開詳解就看得到要用的公式" },
    { id: 7, name: "詳解", desc: "單獨看得懂，同一件事不重複寫" }
  ];
  // What one checkpoint of one question shows. A result of an older version of the
  // question counts as 改過 (to review again), whatever it was.
  const CHECK_STATES = {
    pass: { mark: "✓", word: "通過", cls: "ok" },
    na: { mark: "–", word: "不適用", cls: "ok" },
    issue: { mark: "!", word: "有問題", cls: "err" },
    changed: { mark: "↻", word: "改過，要重審", cls: "warn" },
    none: { mark: "○", word: "還沒審", cls: "none" }
  };

  class AdminDashboard {
    constructor({ sync, onJumpToStudentQuestion, onInspectExamSession, onSwitchToPractice, onOpenQuestion, showToast }) {
      this.sync = sync;
      this.onJumpToStudentQuestion = onJumpToStudentQuestion;
      this.onInspectExamSession = onInspectExamSession;
      this.onSwitchToPractice = onSwitchToPractice;
      this.onOpenQuestion = onOpenQuestion;
      this.showToast = showToast;

      this.activeTab = "overview";
      this.selectedSubjectId = "all";
      this.overviewData = { students: [], attempts: [], examSessions: [] };

      // Filter states per tab
      this.studentSearch = "";
      this.reviewFilter = { studentId: "all", chapterId: "all", status: "all", format: "all", assist: "all" };
      this.qFilter = { chapterId: "all", tier: "all", review: "all", search: "" };
      this.editingQuestion = null;
      this.tokenData = null;
      this.tokenOpenStudentId = null;
      this.checkData = null;
      this.ckFilter = { status: "published", chapterId: "all", checkpoint: 0, result: "all", search: "" };
      this.ckOpen = new Set();
      this.ckShown = 0;
      this.attentionSort = { key: "attention", dir: "desc" };
      this.showArchived = false;
      this.newStudentOpen = false;
      this.newStudentResult = null;
      this.newStudentSubjects = [];
      this.newStudentSubjectsPicked = false;
      this.overviewLoaded = false;
      this.subjectModalState = null;

      this.bindShellEvents();
    }

    bindShellEvents() {
      // Left menu opens and closes like the students' menu (Allen, Dec 12): hidden until the
      // ☰ button in the top bar, slides over the page with a dimmed backdrop, and closes with
      // ✕, a tap on the backdrop, Esc, or any button inside it.
      const sidebar = document.getElementById("adminSidebar");
      const backdrop = document.getElementById("adminSidebarBackdrop");
      const openMenu = () => {
        if (!sidebar) return;
        sidebar.classList.add("mobile-open");
        sidebar.setAttribute("aria-hidden", "false");
        if (backdrop) backdrop.hidden = false;
        document.body.classList.add("app-drawer-open");
      };
      const closeMenu = () => {
        if (!sidebar || !sidebar.classList.contains("mobile-open")) return;
        sidebar.classList.remove("mobile-open");
        sidebar.setAttribute("aria-hidden", "true");
        if (backdrop) backdrop.hidden = true;
        document.body.classList.remove("app-drawer-open");
      };
      this.closeMenu = closeMenu;
      sidebar?.setAttribute("aria-hidden", "true");
      document.getElementById("toggleSidebarBtn")?.addEventListener("click", closeMenu);
      document.getElementById("mobileMenuBtn")?.addEventListener("click", openMenu);
      backdrop?.addEventListener("click", closeMenu);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && sidebar?.classList.contains("mobile-open")) closeMenu();
      });

      // Any button in the menu (tabs, 個人資料, 切換身份, 設定, 登出) closes it.
      sidebar?.addEventListener("click", (e) => {
        if (e.target.closest("button")) closeMenu();
      });
      document.getElementById("adminNav")?.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-tab]");
        if (!btn) return;
        this.activeTab = btn.dataset.tab;
        closeMenu();
        this.updateNavState();
        this.renderActiveTab();
      });

      document.getElementById("adminNewStudentBtn")?.addEventListener("click", () => this.openNewStudent({ reload: false }));

      document.getElementById("adminSubjectSelect")?.addEventListener("change", (e) => {
        this.selectedSubjectId = e.target.value;
        this.renderKeepingNewStudent();
      });

      // 儀表板的「重新整理資料」在右上角狀態圓點點開的視窗裡（js/app.js）

      const toPracticeBtn = document.getElementById("adminToPracticeBtn");
      toPracticeBtn?.addEventListener("click", () => {
        window.withButtonLoading(toPracticeBtn, () => this.onSwitchToPractice());
      });

      // Editor modal close/save
      const closeEd = () => document.getElementById("questionEditorModal").classList.remove("open");
      document.getElementById("closeEditorBtn")?.addEventListener("click", closeEd);
      document.getElementById("cancelEditorBtn")?.addEventListener("click", closeEd);
      const saveEdBtn = document.getElementById("saveEditorBtn");
      saveEdBtn?.addEventListener("click", () => {
        if (!this.sync.requireOnline("儲存題目變更")) return;
        window.withButtonLoading(saveEdBtn, () => this.saveEditorModal());
      });

      // Seed JSON file import
      document.getElementById("seedImportFileInput")?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        if (!this.sync.requireOnline("匯入題庫 JSON")) return;
        try {
          const text = await file.text();
          const bundle = JSON.parse(text);
          const check = this.mathCheckLines(Array.isArray(bundle?.questions) ? bundle.questions : []);
          if (check.lines.length && !await UI.confirm({
            title: `${check.qCount} 題的公式顯示有問題`,
            message: `這份 JSON 有 ${check.lines.length} 個公式問題，匯入後學生會看到紅字或沒排版的原始寫法：\n\n`
              + check.lines.slice(0, 8).join("\n")
              + (check.lines.length > 8 ? `\n…還有 ${check.lines.length - 8} 個` : "")
              + "\n\n建議先修好再匯入。",
            okText: "仍要匯入",
            cancelText: "先不要匯入",
            copyText: check.lines.join("\n"),
            copyLabel: "複製清單"
          })) return;
          const overlap = this.sync.importOverlap(bundle).questions.size;
          if (overlap && !await UI.confirm({
            title: `${overlap} 題已經在題庫裡`,
            message: `這份 JSON 的 ${bundle.questions.length} 題裡，有 ${overlap} 題題庫裡已經有了。繼續的話，這幾題的題目和詳解會換成檔案裡的內容，你在網站上改過的字也會被蓋掉。\n\n發行狀態、章節和考卷有沒有打開，都不會變。`,
            okText: "更新內容",
            cancelText: "先不要匯入"
          })) return;
          const res = await this.sync.importSeedBundle(bundle);
          let removedMsg = "";
          const stale = res.staleQuestionIds || [];
          if (stale.length && await UI.confirm({
            title: `下架 ${stale.length} 題？`,
            message: `這份 JSON 有的章節裡，題庫現在多了 ${stale.length} 題上架中的題目，檔案裡沒有。\n\n`
              + "要把這些題目下架嗎？作答紀錄和筆跡都會保留，之後可以在題庫管理按「恢復」。\n\n"
              + "如果這份 JSON 本來就只有部分題目，請按「不要下架」。",
            okText: "下架",
            cancelText: "不要下架"
          })) {
            const n = await this.sync.deactivateQuestions(stale);
            removedMsg = `，並下架 ${n} 題`;
          }
          await this.refresh();
          const trialN = bundle.questions.filter((q) => this.sync.catalog.byQuestionId.get(String(q.id))?.review_status === "draft").length;
          const trialMsg = trialN ? `，其中 ${trialN} 題在試寫區，通過才會發行給學生` : "";
          const updatedMsg = res.updated ? `（${res.updated} 題本來就有，更新了內容，發行狀態沒變）` : "";
          this.showToast(`已匯入 ${res.questions} 題${updatedMsg}${removedMsg}${trialMsg}${res.migrated ? `（遷移舊作答 ${res.migrated} 筆）` : ""}`);
        } catch (err) {
          UI.toastError("匯入失敗", err);
        }
      });
    }

    async open(tab = null) {
      if (tab) this.activeTab = tab;
      document.getElementById("adminProfileName").textContent =
        this.sync.profile?.display_name || this.sync.profile?.email || "管理員";
      this.populateSubjectSelect();
      this.updateNavState();
      if (!this.sync.requireOnline("開啟管理儀表板")) {
        document.getElementById("adminMainBody").innerHTML =
          `<div class="empty-state">目前處於離線狀態，管理儀表板需要網路連線才能載入學員與雲端題庫資料。<br>您仍可點擊左側選單的「切換到答題畫面」進行離線練習。</div>`;
        return;
      }
      await this.refresh();
    }

    async refresh() {
      if (!this.sync.requireOnline("同步管理儀表板")) return;
      await this.sync.loadCatalog(true);
      this.populateSubjectSelect();
      this.overviewData = await this.sync.fetchAdminOverview();
      this.overviewLoaded = true;
      this.tokenData = null;
      this.checkData = null;
      this.renderKeepingNewStudent();
    }

    // 左側選單的「新增學員」：跳到學員管理，直接打開新增表單。
    // The form needs only the subject list, which the practice screen already has, so it shows at
    // once and the student list fills in under it. A form already being filled in stays as it is.
    async openNewStudent({ reload = true } = {}) {
      const filling = this.activeTab === "students" && document.getElementById("newStudentForm");
      this.activeTab = "students";
      this.updateNavState();
      if (!filling) {
        this.startNewStudent();
        this.renderActiveTab();
      }
      this.showNewStudentForm();
      if (!reload && this.overviewLoaded) return;
      try {
        await this.open("students");
      } catch (err) {
        UI.toastError("學員名單沒有載入", err); // the form still works
        const wrap = document.getElementById("studentListWrap");
        if (wrap && !this.overviewLoaded) wrap.innerHTML = `<div class="empty-state">學員名單沒有載入，請按右上角的狀態圓點，再按「重新整理資料」。</div>`;
      }
    }

    startNewStudent() {
      this.newStudentOpen = true;
      this.newStudentResult = null;
      this.newStudentSubjects = this.defaultNewStudentSubjects();
      this.newStudentSubjectsPicked = false;
    }

    defaultNewStudentSubjects() {
      return this.getAllSubjects().filter((s) => s.grant_new_students).map((s) => s.id);
    }

    showNewStudentForm() {
      const form = document.getElementById("newStudentForm");
      if (!form) return;
      form.scrollIntoView?.({ block: "start" });
      const empty = [...form.querySelectorAll("input[required]")].find((el) => !el.value);
      empty?.focus({ preventScroll: true });
    }

    // Draws the tab again, but leaves the 新增學員 form alone while it is open, so half-typed
    // text and the keyboard stay (重新整理, 篩選科目, 停用, 恢復).
    renderKeepingNewStudent() {
      if (this.activeTab !== "students" || !document.getElementById("newStudentForm")) {
        this.renderActiveTab();
        return;
      }
      if (!this.newStudentSubjectsPicked) this.newStudentSubjects = this.defaultNewStudentSubjects();
      const summary = document.getElementById("newStudentSubSummary");
      if (summary) summary.innerHTML = this.subjectSummaryHtml(this.newStudentSubjects);
      this.refreshStudentList();
    }

    populateSubjectSelect() {
      const sel = document.getElementById("adminSubjectSelect");
      if (!sel) return;
      const subjects = this.sync.catalog.subjects || [];
      sel.innerHTML = `<option value="all">全部科目 (${subjects.length})</option>` +
        subjects.map((s) => `<option value="${F.escapeHtml(s.id)}">${F.escapeHtml(s.title)}</option>`).join("");
      sel.value = this.selectedSubjectId;
    }

    updateNavState() {
      document.querySelectorAll("#adminNav [data-tab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.tab === this.activeTab);
      });
      document.getElementById("adminTabTitle").textContent = TAB_TITLES[this.activeTab] || "管理儀表板";
    }

    // Published, active questions of one chapter (for 整章改回試寫).
    chapterPublishedQuestions(chapterId) {
      return (this.sync.catalog.questions || []).filter((q) => q.chapter_id === chapterId
        && q.is_active !== false && this.sync.isQuestionPublished(q));
    }

    getScopedQuestions() {
      const all = this.sync.catalog.questions || [];
      if (this.selectedSubjectId === "all") return all;
      return all.filter((q) => q.subject_id === this.selectedSubjectId);
    }

    getScopedAttempts() {
      const all = this.overviewData.attempts || [];
      if (this.selectedSubjectId === "all") return all;
      return all.filter((a) => a.subject_id === this.selectedSubjectId);
    }

    // Disabled (archived) students are left out of the overview, the attention table and tokens.
    getStudentOnlyList() {
      return (this.overviewData.students || []).filter((s) => s.role === "student" && !s.is_archived);
    }

    static makePassword() {
      const chars = "abcdefghjkmnpqrstuvwxyz23456789";
      const buf = new Uint32Array(8);
      crypto.getRandomValues(buf);
      return [...buf].map((n) => chars[n % chars.length]).join("");
    }

    renderActiveTab() {
      const container = document.getElementById("adminContent");
      if (!container) return;

      // Empty catalog banner (guides admin on first-time v4 DB setup!)
      const activeCount = (this.sync.catalog.activeQuestions || []).length;
      const emptyBanner = activeCount === 0
        ? `<div class="panel-card" style="border-color:var(--warn-border); background:var(--warn-bg); margin-bottom:16px;">
             <div class="panel-head" style="margin-bottom:6px;">
               <div>
                 <h3>尚未匯入題庫資料</h3>
                 <p style="color:var(--fg);">資料庫表已就緒，請點擊右側按鈕匯入 <code>seed_v4_bundle.json</code>（或於 Supabase SQL Editor 執行 <code>seed_v4_all.sql</code>）。</p>
               </div>
               <button type="button" class="btn primary sm" id="quickImportSeedBtn">一鍵匯入題庫 JSON</button>
             </div>
           </div>`
        : "";

      if (this.activeTab === "overview") {
        container.innerHTML = emptyBanner + this.buildOverviewHtml();
        this.bindOverviewEvents();
      } else if (this.activeTab === "students") {
        container.innerHTML = emptyBanner + this.buildStudentsHtml();
        this.bindStudentsEvents();
      } else if (this.activeTab === "review") {
        container.innerHTML = emptyBanner + this.buildReviewHtml();
        this.bindReviewEvents();
      } else if (this.activeTab === "questions") {
        container.innerHTML = emptyBanner + this.buildQuestionsHtml();
        this.bindQuestionsEvents();
      } else if (this.activeTab === "tokens") {
        container.innerHTML = this.buildTokensHtml();
        this.bindTokensEvents();
        if (!this.tokenData) this.loadTokens();
      } else if (this.activeTab === "checks") {
        container.innerHTML = this.buildChecksHtml();
        this.bindChecksEvents();
        if (!this.checkData) this.loadChecks();
      }

      document.getElementById("quickImportSeedBtn")?.addEventListener("click", () => {
        document.getElementById("seedImportFileInput").click();
      });
    }

    // ------------------------------------------------------------------------
    // TAB 6: CHECKS（審題記錄）. Read only: the reviews are written with SQL, and the
    // table can be read by the teacher alone.
    // ------------------------------------------------------------------------
    async loadChecks() {
      try {
        const rows = await this.sync.loadQuestionReviews();
        const byQ = new Map();
        for (const r of rows) {
          if (!byQ.has(r.q)) byQ.set(r.q, {});
          byQ.get(r.q)[r.c] = r;
        }
        this.checkData = { byQ, total: rows.length };
      } catch (err) {
        this.checkData = { byQ: new Map(), total: 0, error: UI.errorText(err).text };
      }
      if (this.activeTab === "checks") this.renderActiveTab();
    }

    // "pass" | "na" | "issue" | "changed" | "none"
    checkState(q, checkpoint) {
      const r = this.checkData?.byQ.get(q.id)?.[checkpoint];
      if (!r) return "none";
      if (r.changed) return "changed";
      return CHECK_STATES[r.r] ? r.r : "none";
    }

    // One word for the whole question (or for the one checkpoint picked in the filter).
    // 有問題 wins over 還沒審完: a question can be both, and the problem is what to act on.
    checkVerdict(q, checkpoint = 0) {
      const states = (checkpoint ? [checkpoint] : CHECKPOINTS.map((c) => c.id)).map((c) => this.checkState(q, c));
      if (states.includes("issue")) return "issue";
      if (states.some((s) => s === "none" || s === "changed")) return "todo";
      return "ok";
    }

    // Questions in the chosen subject, release status and chapter (before the result filter).
    checkScope() {
      const f = this.ckFilter;
      return this.getScopedQuestions().filter((q) => q.is_active !== false
        && !this.sync.isSpareChapter(this.sync.catalog.byChapterId.get(q.chapter_id))
        && (f.status === "all" || (f.status === "published") === this.sync.isQuestionPublished(q))
        && (f.chapterId === "all" || q.chapter_id === f.chapterId));
    }

    buildChecksHtml() {
      if (!this.checkData) return `<div class="empty-state">載入審題記錄中…</div>`;
      if (this.checkData.error) {
        return `<div class="panel-card"><div class="empty-state">審題記錄載入失敗：${F.escapeHtml(this.checkData.error)}<br><button type="button" class="btn sm" id="ckReloadBtn" style="margin-top:10px;">再試一次</button></div></div>`;
      }
      const f = this.ckFilter;
      const esc = F.escapeHtml;
      const chapters = (this.sync.catalog.chapters || []).filter((c) => !this.sync.isSpareChapter(c)
        && (this.selectedSubjectId === "all" || c.subject_id === this.selectedSubjectId));
      if (f.chapterId !== "all" && !chapters.some((c) => c.id === f.chapterId)) f.chapterId = "all";
      const scope = this.checkScope();
      const count = { ok: 0, issue: 0, todo: 0 };
      scope.forEach((q) => { count[this.checkVerdict(q, f.checkpoint)] += 1; });
      const perCheck = CHECKPOINTS.map((c) => {
        const n = { ok: 0, issue: 0, todo: 0 };
        scope.forEach((q) => { n[this.checkVerdict(q, c.id)] += 1; });
        return { ...c, n };
      });
      const picked = CHECKPOINTS.find((c) => c.id === f.checkpoint);
      const tile = (key, cls, label, hint) => `
        <button type="button" class="ck-tile ${cls}" data-ck-result="${key}" aria-pressed="${f.result === key}">
          <span class="ck-tile-num">${count[key]}</span>
          <span class="ck-tile-label">${label}</span>
          <span class="ck-tile-hint">${hint}</span>
        </button>`;
      return `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h3>${picked ? `檢查點 ${picked.id}・${esc(picked.name)}` : "7 個檢查點"}（共 ${scope.length} 題）</h3>
              <p>${picked ? esc(picked.desc) : "題目改過之後，會自動變成「要重審」。這一頁只有管理員看得到。"}</p>
            </div>
          </div>
          <div class="ck-filters">
            <select id="ckStatusSel" class="select" aria-label="發行狀態">
              <option value="published" ${f.status === "published" ? "selected" : ""}>已發行</option>
              <option value="trial" ${f.status === "trial" ? "selected" : ""}>還沒發行</option>
              <option value="all" ${f.status === "all" ? "selected" : ""}>全部題目</option>
            </select>
            <select id="ckChapterSel" class="select" aria-label="章節">
              <option value="all">全部章節</option>
              ${(this.sync.catalog.subjects || []).map((s) => {
                const own = chapters.filter((c) => c.subject_id === s.id);
                return own.length ? `<optgroup label="${esc(s.title)}">${own.map((c) => `<option value="${esc(c.id)}" ${f.chapterId === c.id ? "selected" : ""}>${esc(c.code)} ${esc(c.title)}</option>`).join("")}</optgroup>` : "";
              }).join("")}
            </select>
            <input type="search" id="ckSearchInput" class="input" value="${esc(f.search)}" placeholder="搜尋題目…" aria-label="搜尋題目">
          </div>
          <div class="ck-tiles">
            ${tile("issue", "err", "有問題", "點開看原因")}
            ${tile("todo", "warn", "還沒審完", "沒審過或改過")}
            ${tile("ok", "ok", "通過", picked ? "這一點沒問題" : "7 點都沒問題")}
          </div>
          <div class="ck-points">
            ${perCheck.map((c) => `
              <button type="button" class="ck-point" data-ck-point="${c.id}" aria-pressed="${f.checkpoint === c.id}">
                <span class="ck-point-name"><b>${c.id}</b> ${esc(c.name)}</span>
                <span class="ck-point-nums">
                  <span class="${c.n.issue ? "ck-err" : "ck-zero"}">! ${c.n.issue}</span>
                  <span class="${c.n.todo ? "ck-warn" : "ck-zero"}">○ ${c.n.todo}</span>
                  <span class="${c.n.ok ? "ck-ok" : "ck-zero"}">✓ ${c.n.ok}</span>
                </span>
              </button>`).join("")}
          </div>
          <p class="ck-legend">✓ 通過　! 有問題　↻ 改過要重審　○ 還沒審　– 不適用（例如沒有圖）</p>
        </div>
        <div id="ckList">${this.buildCheckListHtml(scope)}</div>
      `;
    }

    buildCheckListHtml(scope = this.checkScope()) {
      const f = this.ckFilter;
      const esc = F.escapeHtml;
      const term = f.search.trim().toLowerCase();
      const list = scope.filter((q) => (f.result === "all" || this.checkVerdict(q, f.checkpoint) === f.result)
        && (!term || this.searchText(q).includes(term)));
      if (!list.length) return `<div class="empty-state">沒有符合的題目</div>`;
      const shown = Math.max(QB_PAGE, this.ckShown || 0);
      return `
        ${list.slice(0, shown).map((q) => this.buildCheckCardHtml(q)).join("")}
        <div class="ck-more">
          <span>符合 ${list.length} 題${list.length > shown ? `，顯示前 ${shown} 題` : ""}</span>
          ${list.length > shown ? `<button type="button" class="btn sm" id="ckMoreBtn">再顯示 ${Math.min(QB_PAGE, list.length - shown)} 題</button>` : ""}
        </div>`;
    }

    buildCheckCardHtml(q) {
      const esc = F.escapeHtml;
      const place = this.sync.questionPlace(q) || {};
      const open = this.ckOpen.has(q.id);
      return `
        <details class="ck-card" data-ck-qid="${esc(q.id)}" ${open ? "open" : ""}>
          <summary>
            <div class="ck-card-title">${esc(place.full || q.label || q.id)}${q.is_exam_only ? ` <span class="badge">模擬考</span>` : ""}</div>
            <div class="ck-card-stem">${F.stemPreviewHtml(q.stem_html)}</div>
            <div class="ck-chips">
              ${CHECKPOINTS.map((c) => {
                const st = CHECK_STATES[this.checkState(q, c.id)];
                return `<span class="ck-chip ${st.cls}" role="img" aria-label="${c.id} ${esc(c.name)}：${st.word}" title="${esc(c.name)}：${st.word}">${c.id}<i>${st.mark}</i></span>`;
              }).join("")}
            </div>
          </summary>
          <div class="ck-card-body">${open ? this.buildCheckDetailHtml(q) : ""}</div>
        </details>`;
    }

    // The 7 rows of one question; built when the card is opened.
    buildCheckDetailHtml(q) {
      const esc = F.escapeHtml;
      // A question named by its id in a note reads as its place (「2. 蒸氣壓曲線・第 3 題」).
      const text = (t) => F.formatRichText(String(t).replace(/\bch\d+_[a-z_]+_q\d+\b/g, (id) => {
        const other = this.sync.catalog.byQuestionId.get(id);
        return other ? `「${this.sync.questionPlace(other)?.full || other.label}」` : id;
      }));
      const rec = this.checkData.byQ.get(q.id) || {};
      return `
        <ul class="ck-rows">
          ${CHECKPOINTS.map((c) => {
            const r = rec[c.id];
            const key = this.checkState(q, c.id);
            const st = CHECK_STATES[key];
            const before = key === "changed" ? `上次是「${CHECK_STATES[r.r]?.word || r.r}」` : "";
            return `
              <li class="ck-row">
                <div class="ck-row-head">
                  <strong>${c.id}. ${esc(c.name)}</strong>
                  <span class="badge ${st.cls === "none" ? "" : st.cls}">${st.mark} ${st.word}</span>
                  ${r ? `<span class="ck-date">${before ? `${before}，` : ""}${esc(this.checkDateText(r.at))} 審</span>` : ""}
                </div>
                ${r?.n ? `<div class="ck-note">${text(r.n)}</div>` : ""}
                ${r?.s ? `<div class="ck-fix"><b>建議怎麼改</b>${text(r.s)}</div>` : ""}
              </li>`;
          }).join("")}
        </ul>
        <div class="ck-actions">
          ${q.is_exam_only ? "" : `<button type="button" class="btn sm" data-ck-view="${esc(q.id)}">看這題</button>`}
          <button type="button" class="btn sm" data-ck-edit="${esc(q.id)}">編輯題目</button>
          <span class="ck-qid">${esc(q.id)}</span>
        </div>`;
    }

    checkDateText(iso) {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return "日期不明";
      const y = d.getFullYear() === new Date().getFullYear() ? "" : `${d.getFullYear()}/`;
      return `${y}${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    bindChecksEvents() {
      const f = this.ckFilter;
      const redraw = () => { this.ckShown = 0; this.renderActiveTab(); };
      document.getElementById("ckReloadBtn")?.addEventListener("click", () => { this.checkData = null; this.renderActiveTab(); });
      document.getElementById("ckStatusSel")?.addEventListener("change", (e) => { f.status = e.target.value; redraw(); });
      document.getElementById("ckChapterSel")?.addEventListener("change", (e) => { f.chapterId = e.target.value; redraw(); });
      document.querySelectorAll("[data-ck-result]").forEach((btn) => {
        btn.addEventListener("click", () => { f.result = f.result === btn.dataset.ckResult ? "all" : btn.dataset.ckResult; redraw(); });
      });
      document.querySelectorAll("[data-ck-point]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = Number(btn.dataset.ckPoint);
          f.checkpoint = f.checkpoint === id ? 0 : id;
          redraw();
        });
      });
      // Only the list is redrawn while typing, so the box keeps its focus and Chinese input works.
      const list = document.getElementById("ckList");
      const redrawList = () => { if (list) list.innerHTML = this.buildCheckListHtml(); };
      const onSearch = (e) => {
        if (e.isComposing) return;
        f.search = e.target.value;
        this.ckShown = 0;
        redrawList();
      };
      const box = document.getElementById("ckSearchInput");
      box?.addEventListener("input", onSearch);
      box?.addEventListener("compositionend", (e) => { f.search = e.target.value; this.ckShown = 0; redrawList(); });
      // `toggle` does not bubble, so listen on the way down.
      list?.addEventListener("toggle", (e) => {
        const card = e.target.closest?.("[data-ck-qid]");
        if (!card) return;
        const id = card.dataset.ckQid;
        if (!card.open) { this.ckOpen.delete(id); return; }
        this.ckOpen.add(id);
        const body = card.querySelector(".ck-card-body");
        const q = this.sync.catalog.byQuestionId.get(id);
        if (body && q && !body.childElementCount) body.innerHTML = this.buildCheckDetailHtml(q);
      }, true);
      list?.addEventListener("click", (e) => {
        const view = e.target.closest("[data-ck-view]");
        const edit = e.target.closest("[data-ck-edit]");
        if (view) window.withButtonLoading(view, () => this.onOpenQuestion?.(view.dataset.ckView));
        else if (edit) this.openQuestionEditor(edit.dataset.ckEdit);
        else if (e.target.closest("#ckMoreBtn")) {
          this.ckShown = Math.max(QB_PAGE, this.ckShown || 0) + QB_PAGE;
          redrawList();
        }
      });
    }

    // ------------------------------------------------------------------------
    // TAB 5: TOKENS（代幣與成就）. The database awards tokens; this tab only reads
    // the ledger and lets the teacher add or take away tokens with a reason.
    // ------------------------------------------------------------------------
    async loadTokens() {
      try {
        this.tokenData = await this.sync.loadAllTokenData();
      } catch (err) {
        this.tokenData = { available: false, error: err?.message || String(err), rules: [], ledger: [] };
      }
      if (this.activeTab === "tokens") this.renderActiveTab();
    }

    tokenRuleAmountText(rule) {
      // 寫新題：答對與答錯給的不一樣
      const wrong = Number(rule?.params?.wrong_tokens);
      if (rule?.params?.wrong_tokens !== undefined && Number.isFinite(wrong)) {
        return `答對 +${Number(rule?.tokens) || 0}・答錯 +${wrong}`;
      }
      const tiers = Array.isArray(rule?.params?.tiers) ? rule.params.tiers : [];
      const amounts = tiers.map((t) => Number(t.tokens)).filter((n) => Number.isFinite(n) && n > 0);
      if (amounts.length > 1) return `+${Math.min(...amounts)}～${Math.max(...amounts)}`;
      if (amounts.length === 1) return `+${amounts[0]}`;
      return `+${Number(rule?.tokens) || 0}`;
    }

        tokenEntryText(row, rulesByCode) {
      const d = row.detail || {};
      if (!row.rule_code) return { title: "老師調整", sub: d.reason || "" };
      const title = rulesByCode.get(row.rule_code)?.title || row.rule_code;
      let sub = "";
      if (row.question_id) {
        const q = this.sync.catalog.byQuestionId.get(row.question_id);
        sub = q ? this.sync.questionPlace(q, { forStudent: true }).full : "";
      } else if (row.rule_code === "exam_score") {
        const ex = this.sync.catalog.byMockExamId?.get(d.exam_id);
        sub = `${ex?.title || "模考"} ${d.pct ?? "-"}%（達 ${d.tier_pct ?? "-"}% 級距）`;
      } else if (row.rule_code === "beat_self") {
        const ex = this.sync.catalog.byMockExamId?.get(d.exam_id);
        sub = `${ex?.title || "模考"} ${d.pct ?? "-"}%（上一份 ${d.prev_pct ?? "-"}%）`;
      } else if (row.rule_code === "steady_week") {
        sub = `${d.week || ""} 起那週練習 ${d.days ?? "-"} 天${d.grace ? "，用掉當月補簽" : ""}`;
      }
      if (row.rule_code === "answer_question" && typeof d.correct === "boolean") {
        const mark = d.correct ? "答對" : "答錯";
        sub = sub ? `${sub}・${mark}` : mark;
      }
      if (d.backfill) sub = sub ? `${sub}（依過去紀錄補發）` : "依過去紀錄補發";
      return { title, sub };
    }

    buildTokensHtml() {
      const data = this.tokenData;
      if (!data) {
        return `<div class="panel-card"><div class="empty-state">正在載入代幣紀錄…</div></div>`;
      }
      if (!data.available) {
        return `<div class="panel-card"><div class="empty-state">${data.error
          ? `載入代幣紀錄失敗：${F.escapeHtml(UI.errorText(data.error).text)}`
          : `資料庫還沒有代幣功能。請在 Supabase SQL Editor 執行 <code>supabase/migrations/20261211_tokens.sql</code> 後重新整理。`}</div></div>`;
      }
      const rules = data.rules || [];
      const rulesByCode = new Map(rules.map((r) => [r.code, r]));
      const students = this.getStudentOnlyList();
      const byUser = new Map();
      for (const row of data.ledger || []) {
        if (!byUser.has(row.user_id)) byUser.set(row.user_id, []);
        byUser.get(row.user_id).push(row);
      }
      const ruleCols = rules.filter((r) => r.is_active !== false);

      const rowsHtml = students.map((stu) => {
        const rows = byUser.get(stu.id) || [];
        const balance = rows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
        const counts = new Map();
        for (const r of rows) if (r.rule_code && Number(r.amount) > 0) counts.set(r.rule_code, (counts.get(r.rule_code) || 0) + 1);
        const last = rows.find((r) => Number(r.amount) > 0);
        const open = this.tokenOpenStudentId === stu.id;
        const detailHtml = open ? `
          <tr class="token-detail-row">
            <td colspan="${ruleCols.length + 4}">
              ${rows.length ? rows.slice(0, 60).map((r) => {
                const t = this.tokenEntryText(r, rulesByCode);
                const amt = Number(r.amount) || 0;
                return `<div class="token-row">
                    <span class="token-row-date">${F.escapeHtml(String(r.created_on || ""))}</span>
                    <span class="token-row-main"><strong>${F.escapeHtml(t.title)}</strong>${t.sub ? `<span>${F.escapeHtml(t.sub)}</span>` : ""}</span>
                    <span class="token-row-amt ${amt < 0 ? "neg" : ""}">${amt > 0 ? "+" : ""}${amt}</span>
                  </div>`;
              }).join("") : `<div class="token-empty">還沒有任何代幣紀錄。</div>`}
              ${rows.length > 60 ? `<div class="token-empty">只顯示最近 60 筆。</div>` : ""}
              <form class="token-adjust" data-stu="${F.escapeHtml(stu.id)}">
                <input type="number" class="input token-adjust-amount" step="1" placeholder="例如 20 或 -10" required>
                <input type="text" class="input token-adjust-reason" maxlength="200" placeholder="原因（學員看得到）" required>
                <button type="submit" class="btn sm">調整代幣</button>
              </form>
            </td>
          </tr>` : "";
        return `
          <tr>
            <td><strong>${F.escapeHtml(stu.display_name || "學員")}</strong><div style="font-size:12px; color:var(--fg-muted);">${F.escapeHtml(stu.email || "")}</div></td>
            <td class="num"><strong>${balance}</strong></td>
            ${ruleCols.map((r) => `<td class="num">${counts.get(r.code) || 0}</td>`).join("")}
            <td style="white-space:nowrap;">${last ? F.escapeHtml(String(last.created_on || "")) : "—"}</td>
            <td style="text-align:right;"><button type="button" class="btn sm token-toggle" data-stu="${F.escapeHtml(stu.id)}">${open ? "收合" : "紀錄與調整"}</button></td>
          </tr>${detailHtml}`;
      }).join("");

      return `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h3>代幣與成就</h3>
              <p>代幣由資料庫依下列規則自動發放，學員只能看不能改。目前只累積，還沒有兌換。停用的成就不會顯示，已發出的代幣仍算在合計裡。</p>
            </div>
            <button type="button" class="btn sm" id="tokenReloadBtn">重新載入</button>
          </div>
          <div class="token-rules" style="margin-bottom:16px;">
            ${ruleCols.map((r) => `
              <div class="token-rule">
                <div class="token-rule-top"><strong>${F.escapeHtml(r.title)}</strong><span class="badge ${r.is_active === false ? "" : "ok"}">${r.is_active === false ? "已停用" : this.tokenRuleAmountText(r)}</span></div>
                <div class="token-rule-desc">${F.escapeHtml(r.description || "")}</div>
              </div>`).join("")}
          </div>
          <div class="data-table-wrap">
            <table class="data-table token-admin-table">
              <thead>
                <tr>
                  <th>學員</th>
                  <th class="num">代幣</th>
                  ${ruleCols.map((r) => `<th class="num">${F.escapeHtml(r.title)}</th>`).join("")}
                  <th>最近獲得</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>${rowsHtml || `<tr><td colspan="${ruleCols.length + 4}"><div class="empty-state">目前沒有學員。</div></td></tr>`}</tbody>
            </table>
          </div>
        </div>`;
    }

    bindTokensEvents() {
      const root = document.getElementById("adminContent");
      if (!root) return;
      document.getElementById("tokenReloadBtn")?.addEventListener("click", () => {
        this.tokenData = null;
        this.renderActiveTab();
      });
      root.querySelectorAll(".token-toggle").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.stu;
          this.tokenOpenStudentId = this.tokenOpenStudentId === id ? null : id;
          this.renderActiveTab();
        });
      });
      root.querySelectorAll("form.token-adjust").forEach((form) => {
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const amount = Math.trunc(Number(form.querySelector(".token-adjust-amount")?.value));
          const reason = (form.querySelector(".token-adjust-reason")?.value || "").trim();
          if (!amount || !reason) {
            this.showToast?.("請填入不是 0 的整數，並寫下原因");
            return;
          }
          const btn = form.querySelector("button[type=submit]");
          if (btn) btn.disabled = true;
          try {
            await this.sync.adjustTokens(form.dataset.stu, amount, reason);
            this.showToast?.(`已${amount > 0 ? "加上" : "扣除"} ${Math.abs(amount)} 代幣`);
            await this.loadTokens();
          } catch (err) {
            UI.toastError("調整失敗", err);
            if (btn) btn.disabled = false;
          }
        });
      });
    }

    // ------------------------------------------------------------------------
    // TAB 1: OVERVIEW
    // ------------------------------------------------------------------------
    buildOverviewHtml() {
      const students = this.getStudentOnlyList();
      const studentIds = new Set(students.map((s) => s.id));
      const attempts = this.getScopedAttempts().filter((a) => studentIds.has(a.user_id));
      // 試寫和退回的題目學生看不到，不算進全班進度
      const activeQs = this.getScopedQuestions().filter((q) => q.is_active !== false && !q.is_exam_only && this.sync.isQuestionPublished(q));

      const totalAttempts = attempts.reduce((acc, a) => acc + (Number(a.attempt_count) || 1), 0);
      const totalSolveSec = attempts.reduce((acc, a) => acc + (Number(a.solve_seconds) || 0), 0);
      const totalReviewSec = attempts.reduce((acc, a) => acc + (Number(a.review_seconds) || 0), 0);
      const pendingReviewCount = attempts.filter((a) => a.review_status === "needs_review" || (a.bookmarked && a.review_status !== "mastered")).length;
      const masteredCount = attempts.filter((a) => a.review_status === "mastered").length;

      // Build concept category mastery stats
      const catStats = new Map();
      for (const q of activeQs) {
        const row = this.sync.catalog.byRowId.get(q.row_id);
        const ch = this.sync.catalog.byChapterId.get(q.chapter_id);
        const key = `${ch?.code || ""} ${row?.cat_short || "其他"}`.trim();
        if (!catStats.has(key)) catStats.set(key, { label: key, qCount: 0, done: 0, correct: 0, graded: 0 });
        catStats.get(key).qCount += 1;
      }
      for (const a of attempts) {
        const q = this.sync.catalog.byQuestionId.get(a.question_id);
        if (!q || q.is_exam_only) continue;
        const row = this.sync.catalog.byRowId.get(q.row_id);
        const ch = this.sync.catalog.byChapterId.get(q.chapter_id);
        const key = `${ch?.code || ""} ${row?.cat_short || "其他"}`.trim();
        const st = catStats.get(key);
        if (!st) continue;
        if (typeof a.is_correct === "boolean" || a.review_status === "mastered") st.done += 1;
        if (typeof a.is_correct === "boolean") {
          st.graded += 1;
          if (a.is_correct) st.correct += 1;
        }
      }

      const catArr = [...catStats.values()];
      const maxSlots = Math.max(1, students.length);
      const chartSvg = this.buildMasteryChartSvg(catArr, maxSlots);

      const studentMap = new Map(this.overviewData.students.map((s) => [s.id, s]));
      // Newest student activity first; the teacher's own marking doesn't count as activity.
      const recent = attempts
        .slice()
        .sort((a, b) => this.timeOf(b.student_updated_at || b.updated_at) - this.timeOf(a.student_updated_at || a.updated_at))
        .slice(0, 8);
      const examSessions = (this.overviewData.examSessions || []).filter((s) => {
        if (!studentIds.has(s.user_id)) return false;
        if (this.selectedSubjectId !== "all") {
          const ex = this.sync.catalog.byMockExamId.get(s.exam_id);
          if (ex && ex.subject_id !== this.selectedSubjectId) return false;
        }
        return true;
      });

      const examTableHtml = examSessions.length === 0
        ? `<div class="empty-state" style="padding:18px;">尚無學員模擬考成績紀錄</div>`
        : `<div class="table-wrap">
             <table class="data-table">
               <thead>
                 <tr>
                   <th>學員</th>
                   <th>模擬考卷</th>
                   <th>狀態</th>
                   <th>總分</th>
                   <th>選擇／非選</th>
                   <th>耗時</th>
                   <th>作答時間</th>
                   <th></th>
                 </tr>
               </thead>
               <tbody>
                 ${examSessions.slice(0, 12).map((s) => {
                   const stu = studentMap.get(s.user_id);
                   const ex = this.sync.catalog.byMockExamId.get(s.exam_id);
                   const statusTag = s.status === "submitted"
                     ? `<span class="badge ok">已交卷</span>`
                     : `<span class="badge warn">進行中</span>`;
                   return `
                     <tr>
                       <td style="white-space:nowrap;"><strong>${F.escapeHtml(stu?.display_name || "學員")}</strong></td>
                       <td>${F.escapeHtml(ex?.title || s.exam_id)}（第 ${s.attempt_no || 1} 次）</td>
                       <td style="white-space:nowrap;">${statusTag}</td>
                       <td style="white-space:nowrap;"><strong>${Number(s.total_score || 0).toFixed(1).replace(/\.0$/, "")} / ${Number(s.max_score || 100)}</strong></td>
                       <td style="font-size:12.5px; color:var(--fg-muted); white-space:nowrap;">選擇 ${Number(s.objective_score || 0).toFixed(1).replace(/\.0$/, "")}・非選 ${Number(s.subjective_score || 0).toFixed(1).replace(/\.0$/, "")}</td>
                       <td style="white-space:nowrap;">${F.formatSeconds(s.duration_seconds)}${s.overtime_seconds > 0 ? ` (+${F.formatSeconds(s.overtime_seconds)})` : ""}</td>
                       <td style="white-space:nowrap;">${F.formatShortDate(s.submitted_at || s.updated_at)}</td>
                       <td style="white-space:nowrap;"><button type="button" class="btn sm" data-inspect-exam-stu="${F.escapeHtml(s.user_id)}" data-inspect-exam-id="${F.escapeHtml(s.exam_id)}" data-inspect-exam-cid="${F.escapeHtml(s.client_session_id)}">檢視考卷筆跡</button></td>
                     </tr>`;
                 }).join("")}
               </tbody>
             </table>
           </div>`;

      return `
        ${this.buildAttentionHtml(students, attempts, examSessions)}

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-head"><span>學員人數</span></div>
            <div class="kpi-val">${students.length}</div>
            <div class="kpi-sub">題庫上架共 ${activeQs.length} 題</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-head"><span>累計練習題次</span></div>
            <div class="kpi-val">${totalAttempts}</div>
            <div class="kpi-sub">涵蓋 ${attempts.length} 筆不重複作答紀錄</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-head"><span>有效練習時長</span></div>
            <div class="kpi-val">${F.formatSeconds(totalSolveSec + totalReviewSec)}</div>
            <div class="kpi-sub">解題 ${F.formatSeconds(totalSolveSec)} ・ 訂正 ${F.formatSeconds(totalReviewSec)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-head"><span>待複習錯題</span></div>
            <div class="kpi-val">${pendingReviewCount}</div>
            <div class="kpi-sub">已攻克 ${masteredCount} 題</div>
          </div>
        </div>

        <div class="admin-grid-2">
          <div class="panel-card">
            <div class="panel-head">
              <div>
                <h3>各觀念主題完成度與正確率</h3>
                <p>深色為已練習比例，細條為選擇題正確率</p>
              </div>
              <button type="button" class="btn sm" id="exportCsvBtn">匯出 CSV 診斷報表</button>
            </div>
            ${chartSvg}
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div>
                <h3>最近作答動態</h3>
                <p>含靜默耗時與觀念／思路展開紀錄</p>
              </div>
            </div>
            ${recent.length === 0
              ? `<div class="empty-state">尚無學員作答紀錄</div>`
              : `<div class="feed-list">${recent.map((a) => {
                  const stu = studentMap.get(a.user_id);
                  const q = this.sync.catalog.byQuestionId.get(a.question_id);
                  const ch = q ? this.sync.catalog.byChapterId.get(q.chapter_id) : null;
                  const statusBadge = a.review_status === "mastered"
                    ? `<span class="badge ok">已攻克</span>`
                    : (a.review_status === "needs_review" || a.bookmarked)
                      ? `<span class="badge warn">錯題本</span>`
                      : a.is_correct === true
                        ? `<span class="badge ok">答對</span>`
                        : `<span class="badge">練習中</span>`;
                  return `
                    <div class="feed-item">
                      <div style="min-width:0;">
                        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                          <strong>${F.escapeHtml(stu?.display_name || "學員")}</strong>
                          <span style="color:var(--fg-muted);"${q?.label ? ` title="${F.escapeHtml(q.label)}"` : ""}>${F.escapeHtml(q ? this.sync.questionPlace(q, { forStudent: true }).full : a.question_id)}</span>
                          ${statusBadge}
                        </div>
                        <div style="font-size:12px; color:var(--fg-muted); margin-top:3px;">
                          解題 ${F.formatSeconds(a.solve_seconds)} ・ 訂正 ${F.formatSeconds(a.review_seconds)}
                          ${a.opened_concept ? " ・ 展開觀念" : ""}${a.opened_hint ? " ・ 展開思路" : ""}
                          ・ ${F.formatShortDate(a.student_updated_at || a.updated_at)}
                        </div>
                      </div>
                      <button type="button" class="btn sm" data-jump-stu="${F.escapeHtml(a.user_id)}" data-jump-q="${F.escapeHtml(a.question_id)}">檢視</button>
                    </div>`;
                }).join("")}</div>`}
          </div>
        </div>

        <div class="panel-card" style="margin-top:16px;">
          <div class="panel-head">
            <div>
              <h3>模擬考成績紀錄</h3>
              <p>顯示學員各次限時模擬考得分與耗時，點擊右側可檢視完整手寫考卷</p>
            </div>
            <span class="badge">共 ${examSessions.length} 筆</span>
          </div>
          ${examTableHtml}
        </div>
      `;
    }

    timeOf(iso) {
      const t = iso ? new Date(iso).getTime() : NaN;
      return Number.isNaN(t) ? 0 : t;
    }

    // ------------------------------------------------------------------------
    // 需要關注的學員: one row per student with last activity, recent accuracy,
    // wrong answers the teacher hasn't marked, latest mock exam and a 7-day flag.
    // ------------------------------------------------------------------------
    attentionRows(students, attempts, examSessions) {
      const DAY = 86400000;
      const now = Date.now();
      const recentSince = now - 14 * DAY;
      const feedbackKnown = this.sync.feedbackAvailable();
      const byUser = new Map(students.map((s) => [s.id, { atts: [], exams: [] }]));
      for (const a of attempts) byUser.get(a.user_id)?.atts.push(a);
      for (const e of examSessions) byUser.get(e.user_id)?.exams.push(e);

      return students.map((stu) => {
        const { atts, exams } = byUser.get(stu.id) || { atts: [], exams: [] };
        let last = 0;
        for (const a of atts) last = Math.max(last, this.timeOf(a.student_updated_at || a.updated_at));
        for (const e of exams) {
          last = Math.max(last, this.timeOf(e.started_at), this.timeOf(e.submitted_at));
          if (e.status !== "submitted") last = Math.max(last, this.timeOf(e.updated_at));
        }

        const recent = atts.filter((a) => a.is_revealed && typeof a.is_correct === "boolean"
          && this.timeOf(a.student_updated_at || a.updated_at) >= recentSince);
        const recentCorrect = recent.filter((a) => a.is_correct).length;
        const accuracy = recent.length ? Math.round((recentCorrect / recent.length) * 100) : null;

        const unmarked = atts.filter((a) => {
          const wrong = a.is_correct === false
            || (a.review_status === "needs_review" || (a.bookmarked && a.review_status !== "mastered"));
          if (!wrong || a.review_status === "mastered") return false;
          if ((a.teacher_note || "").trim()) return false;
          return feedbackKnown ? !a.teacher_feedback_at : true;
        });

        const submitted = exams
          .filter((e) => e.status === "submitted")
          .sort((a, b) => this.timeOf(b.submitted_at || b.updated_at) - this.timeOf(a.submitted_at || a.updated_at));
        const lastExam = submitted[0] || null;
        const examPct = lastExam && Number(lastExam.max_score) > 0
          ? Math.round((Number(lastExam.total_score) / Number(lastExam.max_score)) * 100)
          : null;

        const daysAway = last ? Math.floor((now - last) / DAY) : null;
        const away = daysAway === null || daysAway >= 7;
        // Higher = look first: away a week, then low accuracy, then unmarked wrong answers.
        const attention = (away ? 1000 : 0)
          + (accuracy !== null && accuracy < 60 ? 300 : 0)
          + (examPct !== null && examPct < 60 ? 200 : 0)
          + Math.min(unmarked.length, 99);
        return { stu, last, daysAway, away, accuracy, recentCount: recent.length, unmarked, lastExam, examPct, attention };
      });
    }

    buildAttentionHtml(students, attempts, examSessions) {
      if (!students.length) return "";
      const rows = this.attentionRows(students, attempts, examSessions);
      const { key, dir } = this.attentionSort;
      const val = (r) => {
        if (key === "name") return r.stu.display_name || r.stu.email || "";
        if (key === "last") return r.last;
        if (key === "accuracy") return r.accuracy === null ? -1 : r.accuracy;
        if (key === "unmarked") return r.unmarked.length;
        if (key === "exam") return r.examPct === null ? -1 : r.examPct;
        return r.attention;
      };
      rows.sort((a, b) => {
        const va = val(a), vb = val(b);
        const c = typeof va === "string" ? va.localeCompare(vb, "zh-Hant") : va - vb;
        return dir === "asc" ? c : -c;
      });
      const flagged = rows.filter((r) => r.away || (r.accuracy !== null && r.accuracy < 60) || r.unmarked.length > 0).length;
      const th = (k, label, cls = "") => {
        const active = key === k;
        const arrow = active ? (dir === "asc" ? " ▲" : " ▼") : "";
        return `<th class="${cls}"><button type="button" class="th-sort ${active ? "active" : ""}" data-attn-sort="${k}">${label}${arrow}</button></th>`;
      };
      const exams = this.sync.catalog.byMockExamId;
      return `
        <div class="panel-card attention-card" style="margin-bottom:16px;">
          <div class="panel-head">
            <div>
              <h3>需要關注的學員</h3>
              <p>正確率看最近 14 天核對過的題目；錯題未批改＝答錯、還沒有紅筆或批註。點欄位名稱可以排序。</p>
            </div>
            <span class="badge ${flagged ? "warn" : "ok"}">${flagged ? `${flagged} 位需要留意` : "大家都正常"}</span>
          </div>
          <div class="data-table-wrap">
            <table class="data-table attention-table">
              <thead>
                <tr>
                  ${th("name", "學員")}
                  ${th("last", "最後上線")}
                  ${th("accuracy", "近 14 天正確率", "num")}
                  ${th("unmarked", "錯題未批改", "num")}
                  ${th("exam", "最近模考", "num")}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r) => {
                  const lastText = r.last
                    ? `${F.escapeHtml(F.formatShortDate(new Date(r.last).toISOString()))}${r.daysAway >= 1 ? `<div class="attn-sub">${r.daysAway} 天前</div>` : `<div class="attn-sub">今天</div>`}`
                    : `<span class="attn-sub">還沒練習過</span>`;
                  const accText = r.accuracy === null
                    ? `<span class="attn-sub">—</span>`
                    : `<span class="${r.accuracy < 60 ? "attn-bad" : ""}">${r.accuracy}%</span><div class="attn-sub">${r.recentCount} 題</div>`;
                  const ex = r.lastExam ? exams?.get(r.lastExam.exam_id) : null;
                  const examText = r.examPct === null
                    ? `<span class="attn-sub">—</span>`
                    : `<span class="${r.examPct < 60 ? "attn-bad" : ""}">${r.examPct}%</span><div class="attn-sub">${F.escapeHtml(ex?.title || r.lastExam.exam_id)}</div>`;
                  return `
                    <tr class="${r.away ? "attn-away" : ""}">
                      <td><span class="stu-look">${stuAvatarHtml(r.stu)}<strong>${F.escapeHtml(r.stu.display_name || "學員")}</strong>${r.stu.nickname ? `<span class="attn-sub">（${F.escapeHtml(r.stu.nickname)}）</span>` : ""}</span>${r.away ? ` <span class="badge warn">7 天沒上線</span>` : ""}</td>
                      <td style="white-space:nowrap;">${lastText}</td>
                      <td class="num">${accText}</td>
                      <td class="num">${r.unmarked.length ? `<strong>${r.unmarked.length}</strong>` : `<span class="attn-sub">0</span>`}</td>
                      <td class="num">${examText}</td>
                      <td style="text-align:right; white-space:nowrap;">
                        ${r.unmarked.length ? `<button type="button" class="btn sm" data-attn-review="${F.escapeHtml(r.stu.id)}">批改錯題</button>` : ""}
                        <button type="button" class="btn primary sm" data-attn-inspect="${F.escapeHtml(r.stu.id)}">檢視作答</button>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    bindAttentionEvents() {
      document.querySelectorAll("[data-attn-sort]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const k = btn.dataset.attnSort;
          if (this.attentionSort.key === k) {
            this.attentionSort.dir = this.attentionSort.dir === "asc" ? "desc" : "asc";
          } else {
            this.attentionSort = { key: k, dir: k === "name" ? "asc" : "desc" };
          }
          this.renderActiveTab();
        });
      });
      document.querySelectorAll("[data-attn-inspect]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, () => this.onJumpToStudentQuestion(btn.dataset.attnInspect, null));
        });
      });
      document.querySelectorAll("[data-attn-review]").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.reviewFilter = { ...this.reviewFilter, studentId: btn.dataset.attnReview, status: "unmarked_wrong" };
          this.activeTab = "review";
          this.updateNavState();
          this.renderActiveTab();
        });
      });
    }

    buildMasteryChartSvg(catArr, studentCount) {
      if (!catArr.length) return `<div class="empty-state">尚無題型資料</div>`;
      const rowH = 34;
      const topPad = 12;
      const svgH = topPad + catArr.length * rowH + 10;
      const bars = catArr.map((c, idx) => {
        const y = topPad + idx * rowH;
        const denom = Math.max(1, c.qCount * studentCount);
        const compPct = Math.min(100, Math.round((c.done / denom) * 100));
        const accPct = c.graded > 0 ? Math.round((c.correct / c.graded) * 100) : null;
        const barW = Math.round((compPct / 100) * 260);
        const accW = accPct !== null ? Math.round((accPct / 100) * 260) : 0;
        return `
          <g transform="translate(0, ${y})">
            <text x="0" y="13" font-size="12" fill="currentColor">${F.escapeHtml(c.label.slice(0, 18))}</text>
            <rect x="178" y="2" width="260" height="10" rx="4" fill="var(--surface-muted)" stroke="var(--border)" stroke-width="0.8"/>
            <rect x="178" y="2" width="${barW}" height="10" rx="4" fill="var(--primary)"/>
            ${accPct !== null ? `<rect x="178" y="15" width="${accW}" height="4" rx="2" fill="#22c55e"/>` : ""}
            <text x="448" y="12" font-size="11.5" fill="var(--fg-muted)">${compPct}%${accPct !== null ? ` / 正確 ${accPct}%` : ""}</text>
          </g>`;
      }).join("");
      return `<div style="overflow-x:auto;"><svg viewBox="0 0 580 ${svgH}" width="100%" style="min-width:460px; max-height:420px;">${bars}</svg></div>`;
    }

    bindOverviewEvents() {
      this.bindAttentionEvents();
      document.getElementById("exportCsvBtn")?.addEventListener("click", () => this.exportCsvReport());
      document.querySelectorAll("[data-jump-q]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, () => this.onJumpToStudentQuestion(btn.dataset.jumpStu, btn.dataset.jumpQ));
        });
      });
      document.querySelectorAll("[data-inspect-exam-cid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, () => this.onInspectExamSession?.(
            btn.dataset.inspectExamStu,
            btn.dataset.inspectExamId,
            btn.dataset.inspectExamCid
          ));
        });
      });
    }

    exportCsvReport() {
      const studentMap = new Map(this.overviewData.students.map((s) => [s.id, s]));
      const headers = ["學員", "Email", "科目", "章節", "題目", "原題目名稱", "題型", "練習次數", "是否揭曉", "是否答對", "錯題狀態", "解題秒數", "訂正秒數", "展開觀念", "展開思路", "手寫筆數", "老師批註", "更新時間"];
      const rows = this.getScopedAttempts().map((a) => {
        const stu = studentMap.get(a.user_id);
        const q = this.sync.catalog.byQuestionId.get(a.question_id);
        const ch = q ? this.sync.catalog.byChapterId.get(q.chapter_id) : null;
        const sub = q ? this.sync.catalog.bySubjectId.get(q.subject_id) : null;
        return [
          stu?.display_name || "",
          stu?.email || "",
          sub?.title || a.subject_id,
          ch?.title || a.chapter_id,
          q ? this.sync.questionPlace(q, { forStudent: true }).text : a.question_id,
          q?.label || "",
          F.getTypeLabel(q?.question_type),
          a.attempt_count || 1,
          a.is_revealed ? "是" : "否",
          a.is_correct === true ? "答對" : a.is_correct === false ? "答錯" : "非選/未判",
          F.getReviewLabel(a.review_status),
          a.solve_seconds || 0,
          a.review_seconds || 0,
          a.opened_concept ? "是" : "否",
          a.opened_hint ? "是" : "否",
          a.stroke_count || 0,
          a.teacher_note || "",
          a.updated_at || ""
        ];
      });
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const csv = "\uFEFF" + [headers, ...rows].map((r) => r.map(esc).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `學習診斷報表_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      this.showToast("已匯出 CSV 診斷報表");
    }

    // ------------------------------------------------------------------------
    // TAB 2: STUDENTS & SUBJECT PERMISSIONS
    // ------------------------------------------------------------------------
    // 科目一多時每列只顯示摘要，按「編輯科目」開一個可搜尋的清單，按儲存才寫進資料庫。
    getAllSubjects() {
      return [...(this.sync.catalog.subjects || [])].sort((a, b) =>
        (a.sort_order ?? 0) - (b.sort_order ?? 0) || String(a.title || "").localeCompare(String(b.title || ""), "zh-Hant"));
    }

    subjectSummaryHtml(ids) {
      const subjects = this.getAllSubjects();
      if (!subjects.length) return `<span class="stu-sub-none">尚無科目</span>`;
      const set = new Set(ids || []);
      const names = subjects.filter((s) => set.has(s.id)).map((s) => s.title || s.id);
      if (!names.length) return `<span class="stu-sub-none">尚未開放任何科目</span>`;
      const shown = names.slice(0, 2).map((n) => `<span class="stu-sub-name">${F.escapeHtml(n)}</span>`).join("");
      const more = names.length > 2 ? `<span class="stu-sub-more">等 ${names.length} 科</span>` : "";
      return `<span class="stu-sub-count">${names.length} / ${subjects.length} 科</span>${shown}${more}`;
    }

    // 練習進度：只算這位學員有開放的科目裡的練習題（不含模考專用題），和科目大廳同一個算法。
    studentProgress(stu, practiceQs, attsByUser) {
      const allowed = new Set(stu.allowed_subjects || []);
      const qs = stu.role === "student" ? practiceQs.filter((q) => allowed.has(q.subject_id)) : practiceQs;
      const ids = new Set(qs.map((q) => q.id));
      const atts = attsByUser.get(stu.id) || [];
      const doneIds = new Set(atts
        .filter((a) => ids.has(a.question_id) && (typeof a.is_correct === "boolean" || a.review_status === "mastered"))
        .map((a) => a.question_id));
      const total = qs.length;
      return {
        total,
        done: doneIds.size,
        pct: total ? Math.round((doneIds.size / total) * 100) : 0,
        needRev: atts.filter((a) => a.review_status === "needs_review" || (a.bookmarked && a.review_status !== "mastered")).length,
        mastered: atts.filter((a) => a.review_status === "mastered").length,
        solveSec: atts.reduce((s, a) => s + (a.solve_seconds || 0), 0),
        revSec: atts.reduce((s, a) => s + (a.review_seconds || 0), 0)
      };
    }

    buildStudentsHtml() {
      return `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h3>學員名單與科目權限</h3>
              <p>名字改完按 Enter 或點別處就會存。科目權限按「編輯科目」修改，按儲存才會生效。</p>
            </div>
            <div class="account-toolbar">
              <input type="search" class="input" id="studentSearchInput" value="${F.escapeHtml(this.studentSearch)}" placeholder="搜尋姓名或帳號..." style="width:220px;">
              <button type="button" class="btn primary sm" id="newStudentToggleBtn">${this.newStudentOpen ? "收起" : "新增學員"}</button>
            </div>
          </div>
          <div id="newStudentWrap">${this.buildNewStudentHtml()}</div>
          <div id="studentArchivedWrap">${this.buildArchivedToggleHtml()}</div>
          <div id="studentListWrap">${this.buildStudentListHtml()}</div>
          <div class="stu-footnote">
            停用的學員不能登入，作答紀錄、筆跡和模考都會保留，隨時可以按「恢復」。老師與題庫帳號請到 Supabase 後台管理。
          </div>
        </div>
      `;
    }

    buildArchivedToggleHtml() {
      const n = (this.overviewData.students || []).filter((s) => s.role === "student" && s.is_archived).length;
      return n ? `
            <label class="account-archived-toggle">
              <input type="checkbox" id="showArchivedChk" ${this.showArchived ? "checked" : ""}>
              <span>顯示已停用的學員（${n}）</span>
            </label>` : "";
    }

    buildStudentListHtml() {
      if (!this.overviewLoaded) return `<div class="empty-state">正在載入學員名單…</div>`;
      const practiceQs = this.getScopedQuestions().filter((q) => q.is_active !== false && !q.is_exam_only && this.sync.isQuestionPublished(q));
      const scopeSub = this.selectedSubjectId;
      const term = this.studentSearch.trim().toLowerCase();
      const all = this.overviewData.students || [];
      const match = (s) => !term
        || (s.display_name || "").toLowerCase().includes(term)
        || (s.email || "").toLowerCase().includes(term)
        || (s.nickname || "").toLowerCase().includes(term);
      const students = all.filter((s) => s.role === "student" && (!s.is_archived || this.showArchived) && match(s));
      const staff = all.filter((s) => s.role !== "student" && !s.is_archived && match(s));

      const attsByUser = new Map();
      for (const a of this.getScopedAttempts()) {
        if (!attsByUser.has(a.user_id)) attsByUser.set(a.user_id, []);
        attsByUser.get(a.user_id).push(a);
      }
      const id = (stu) => F.escapeHtml(stu.id);
      const nameInput = (stu) => `
        <input type="text" class="input stu-name-input" data-stu="${id(stu)}" data-saved="${F.escapeHtml(stu.display_name || "")}"
          value="${F.escapeHtml(stu.display_name || "")}" maxlength="40" enterkeyhint="done" aria-label="顯示名稱">`;

      const latestVer = this.latestKnownVersion(all);
      const rows = students.map((stu) => {
        const p = this.studentProgress(stu, practiceQs, attsByUser);
        const notOpen = scopeSub !== "all" && !(stu.allowed_subjects || []).includes(scopeSub);
        return `
          <tr>
            <td class="stu-who-cell">
              <div class="stu-who">
                ${stuAvatarHtml(stu)}
                <div class="stu-who-text">
                  <div class="stu-name-row">${nameInput(stu)}${stu.is_archived ? `<span class="badge warn">已停用</span>` : ""}</div>
                  <div class="stu-email">${F.escapeHtml(stu.email)}${stu.nickname ? `・暱稱 ${F.escapeHtml(stu.nickname)}` : ""}</div>
                </div>
              </div>
            </td>
            <td data-label="進度與錯題" class="stu-progress-cell">
              ${notOpen || !p.total ? `<div class="stu-sub-none">${notOpen ? "沒有開放這個科目" : "還沒有可練習的題目"}</div>` : `
                <div class="stu-progress-num">${p.done} / ${p.total}（${p.pct}%）</div>
                <div class="progress-track"><div class="progress-fill" style="width:${p.pct}%"></div></div>`}
              <div class="stu-badges">
                <span class="badge warn">待複習 ${p.needRev}</span>
                <span class="badge ok">攻克 ${p.mastered}</span>
              </div>
            </td>
            <td data-label="有效時長" class="stu-time-cell">
              <div class="stu-time-total">${F.formatSeconds(p.solveSec + p.revSec)}</div>
              <div class="stu-time-sub">解 ${F.formatSeconds(p.solveSec)} / 訂 ${F.formatSeconds(p.revSec)}</div>
            </td>
            <td data-label="App 版本" class="stu-ver-cell">${this.deviceVersionsHtml(stu, latestVer)}</td>
            <td data-label="開放科目" class="stu-sub-cell">
              <div class="stu-sub-summary">${this.subjectSummaryHtml(stu.allowed_subjects)}</div>
              ${stu.is_archived ? "" : `<button type="button" class="btn sm stu-sub-edit" data-stu="${id(stu)}">編輯科目</button>`}
            </td>
            <td class="stu-actions-cell">
              <div class="stu-actions">
                <button type="button" class="btn primary sm stu-inspect-btn" data-stu="${id(stu)}">檢視作答</button>
                <div class="account-row-actions">
                  ${stu.is_archived
                    ? `<button type="button" class="btn sm stu-account-btn" data-act="enable" data-stu="${id(stu)}">恢復</button>`
                    : `<button type="button" class="btn sm stu-account-btn" data-act="reset_password" data-stu="${id(stu)}">重設密碼</button>
                       <button type="button" class="btn danger sm stu-account-btn" data-act="disable" data-stu="${id(stu)}">停用</button>`}
                </div>
              </div>
            </td>
          </tr>`;
      }).join("");

      const staffHtml = staff.length ? `
        <div class="stu-staff">
          <div class="stu-staff-title">老師與題庫帳號（看得到所有科目）</div>
          ${staff.map((stu) => `
            <div class="stu-staff-row">
              <div class="stu-who">
                ${stuAvatarHtml(stu)}
                <div class="stu-who-text">
                  <div class="stu-name-row">${nameInput(stu)}${stu.role === "teacher" ? `<span class="badge dark">管理員</span>` : `<span class="badge info">題庫專帳</span>`}</div>
                  <div class="stu-email">${F.escapeHtml(stu.email)}</div>
                </div>
              </div>
              ${stu.role === "teacher"
                ? `<button type="button" class="btn sm stu-inspect-btn" data-stu="${id(stu)}">檢視自己作答</button>`
                : `<span class="stu-sub-none">僅限題庫維護</span>`}
            </div>`).join("")}
        </div>` : "";

      return `
        <div class="data-table-wrap stu-table-wrap">
          <table class="data-table stu-table">
            <thead>
              <tr>
                <th>學員名稱 / 帳號</th>
                <th>練習進度與錯題</th>
                <th>有效時長</th>
                <th>App 版本</th>
                <th>開放科目</th>
                <th style="text-align:right;">操作</th>
              </tr>
            </thead>
            <tbody>
              ${rows || `<tr class="stu-empty-row"><td colspan="6">${term ? "找不到符合的學員" : "還沒有學員，按右上角「新增學員」建立帳號。"}</td></tr>`}
            </tbody>
          </table>
        </div>
        ${staffHtml}`;
    }

    // Newest version anyone runs (this page included); older ones are marked 舊版.
    latestKnownVersion(people) {
      let best = window.CHEM_CONFIG?.APP_VERSION || "";
      (people || []).forEach((s) => (s.devices || []).forEach((d) => {
        if (compareVer(d.app_version, best) > 0) best = d.app_version;
      }));
      return best;
    }

    // 學員管理: one line per device the student used, newest first (20261216_app_clients.sql).
    deviceVersionsHtml(stu, latestVer) {
      if (stu.devices === null || stu.devices === undefined) {
        return `<div class="stu-sub-none">資料庫還沒開版本紀錄</div>`;
      }
      if (!stu.devices.length) {
        return `<div class="stu-ver-unknown"><span class="badge warn">未知</span><div class="stu-ver-sub">還沒回報，可能還在用舊版，或更新後還沒打開過</div></div>`;
      }
      const list = stu.devices.slice()
        .sort((a, b) => this.timeOf(b.last_seen_at) - this.timeOf(a.last_seen_at))
        .slice(0, 3);
      return list.map((d) => {
        const old = latestVer && compareVer(d.app_version, latestVer) < 0;
        const ver = shortVer(d.app_version);
        return `
          <div class="stu-ver-row">
            <div class="stu-ver-main">
              <span class="stu-ver-num" title="${F.escapeHtml(d.app_version || "")}">${F.escapeHtml(ver)}</span>
              <span class="badge ${old ? "warn" : "ok"}">${old ? "舊版" : "最新"}</span>
            </div>
            <div class="stu-ver-sub">${F.escapeHtml(d.device_label || "裝置")}・${F.escapeHtml(agoText(d.last_seen_at))}</div>
          </div>`;
      }).join("") + (stu.devices.length > 3 ? `<div class="stu-ver-sub">另有 ${stu.devices.length - 3} 台較早的裝置</div>` : "");
    }

    buildNewStudentHtml() {
      const r = this.newStudentResult;
      const resultHtml = r ? `
        <div class="account-result">
          <strong>已建立帳號，請把下面的帳號和密碼交給學員：</strong>
          <div>名稱：${F.escapeHtml(r.display_name || "—")}</div>
          <div>帳號：<code>${F.escapeHtml(r.email)}</code></div>
          <div>密碼：<code>${F.escapeHtml(r.password)}</code></div>
          <div class="account-result-actions">
            <button type="button" class="btn sm" id="newStudentCopyBtn">複製帳號和密碼</button>
            <button type="button" class="btn sm" id="newStudentDoneBtn">關閉</button>
          </div>
          <div class="account-hint">關掉這個區塊後就看不到這組密碼了；忘記的話可以再按「重設密碼」。</div>
        </div>` : "";
      if (!this.newStudentOpen) return resultHtml;
      return `
        ${resultHtml}
        <form class="account-form" id="newStudentForm" autocomplete="off">
          <div class="account-form-grid">
            <label><span>顯示名稱</span><input type="text" class="input" name="display_name" maxlength="40" placeholder="例如 王小明" required></label>
            <label><span>登入帳號（email 格式）</span><input type="email" class="input" name="email" placeholder="例如 s01@example.com" autocapitalize="off" required></label>
            <label><span>密碼（至少 6 個字）</span>
              <span class="account-pw-row">
                <input type="text" class="input" name="password" minlength="6" value="${AdminDashboard.makePassword()}" autocapitalize="off" spellcheck="false" required>
                <button type="button" class="btn sm" id="newStudentPwBtn">換一組</button>
              </span>
            </label>
          </div>
          <div class="account-subjects">
            <span>開放科目</span>
            <span class="stu-sub-summary" id="newStudentSubSummary">${this.subjectSummaryHtml(this.newStudentSubjects)}</span>
            ${this.getAllSubjects().length ? `<button type="button" class="btn sm" id="newStudentSubBtn">選擇科目</button>` : ""}
          </div>
          <div class="account-form-actions">
            <button type="button" class="btn sm" id="newStudentCancelBtn">取消</button>
            <button type="submit" class="btn primary sm">建立帳號</button>
          </div>
        </form>`;
    }

    // ---- 編輯科目視窗：搜尋、全選目前看到的、按儲存才生效 ----
    ensureSubjectModal() {
      let modal = document.getElementById("stuSubjectModal");
      if (modal) return modal;
      modal = document.createElement("div");
      modal.className = "modal-backdrop";
      modal.id = "stuSubjectModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "stuSubjectTitle");
      modal.innerHTML = `
        <div class="modal-card stu-sub-modal">
          <div class="modal-header">
            <div>
              <h3 id="stuSubjectTitle">編輯開放科目</h3>
              <div class="stu-sub-modal-who" id="stuSubjectWho"></div>
            </div>
            <button type="button" class="btn ghost icon-only" data-sub-close aria-label="關閉">×</button>
          </div>
          <div class="stu-sub-modal-tools">
            <input type="search" class="input" id="stuSubjectSearch" placeholder="搜尋科目名稱、版本...">
            <div class="stu-sub-modal-bulk">
              <button type="button" class="btn sm" data-sub-bulk="on">全選</button>
              <button type="button" class="btn sm" data-sub-bulk="off">全不選</button>
              <span class="stu-sub-modal-count" id="stuSubjectCount"></span>
            </div>
          </div>
          <div class="modal-body stu-sub-modal-list" id="stuSubjectList"></div>
          <div class="modal-footer">
            <button type="button" class="btn" data-sub-close>取消</button>
            <button type="button" class="btn primary" id="stuSubjectSaveBtn">儲存</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("[data-sub-close]")) this.closeSubjectModal();
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && modal.classList.contains("open")) this.closeSubjectModal();
      });
      return modal;
    }

    closeSubjectModal() {
      document.getElementById("stuSubjectModal")?.classList.remove("open");
      this.subjectModalState = null;
    }

    // onSave(newIds) returns a promise; ids of subjects not in the catalog are kept as they were.
    openSubjectModal({ title, who, selected, onSave }) {
      const modal = this.ensureSubjectModal();
      const subjects = this.getAllSubjects();
      const known = new Set(subjects.map((s) => s.id));
      const keep = (selected || []).filter((sid) => !known.has(sid));
      this.subjectModalState = { picked: new Set((selected || []).filter((sid) => known.has(sid))), keep, onSave };
      modal.querySelector("#stuSubjectTitle").textContent = title || "編輯開放科目";
      modal.querySelector("#stuSubjectWho").textContent = who || "";
      const search = modal.querySelector("#stuSubjectSearch");
      search.value = "";
      const listEl = modal.querySelector("#stuSubjectList");
      const countEl = modal.querySelector("#stuSubjectCount");
      const st = this.subjectModalState;
      const visible = () => {
        const t = search.value.trim().toLowerCase();
        return subjects.filter((s) => !t || [s.title, s.subtitle, s.publisher, s.id].some((v) => String(v || "").toLowerCase().includes(t)));
      };
      const updateCount = () => { countEl.textContent = `已選 ${st.picked.size} / ${subjects.length} 科`; };
      const draw = () => {
        const vis = visible();
        listEl.innerHTML = vis.length ? vis.map((s) => `
          <label class="stu-sub-option">
            <input type="checkbox" value="${F.escapeHtml(s.id)}" ${st.picked.has(s.id) ? "checked" : ""}>
            <span class="stu-sub-option-text">
              <span class="stu-sub-option-title">${F.escapeHtml(s.title || s.id)}</span>
              ${s.subtitle || s.publisher ? `<span class="stu-sub-option-sub">${F.escapeHtml([s.subtitle, s.publisher].filter(Boolean).join("・"))}</span>` : ""}
            </span>
            ${s.is_active === false ? `<span class="badge">未上架</span>` : ""}
          </label>`).join("") : `<div class="stu-sub-none">找不到符合的科目</div>`;
        updateCount();
      };
      listEl.onchange = (e) => {
        const chk = e.target.closest('input[type="checkbox"]');
        if (!chk) return;
        if (chk.checked) st.picked.add(chk.value); else st.picked.delete(chk.value);
        updateCount();
      };
      search.oninput = draw;
      modal.querySelectorAll("[data-sub-bulk]").forEach((b) => {
        b.onclick = () => {
          const on = b.dataset.subBulk === "on";
          for (const s of visible()) { if (on) st.picked.add(s.id); else st.picked.delete(s.id); }
          draw();
        };
      });
      const saveBtn = modal.querySelector("#stuSubjectSaveBtn");
      saveBtn.onclick = () => {
        const ids = [...subjects.filter((s) => st.picked.has(s.id)).map((s) => s.id), ...st.keep];
        window.withButtonLoading(saveBtn, async () => {
          try {
            await st.onSave(ids);
            this.closeSubjectModal();
          } catch (err) {
            UI.toastError("儲存失敗", err);
          }
        });
      };
      draw();
      modal.classList.add("open");
      if (subjects.length > 8) search.focus();
    }

    refreshStudentList() {
      const wrap = document.getElementById("studentListWrap");
      if (!wrap) return;
      wrap.innerHTML = this.buildStudentListHtml();
      const archived = document.getElementById("studentArchivedWrap");
      if (archived) archived.innerHTML = this.buildArchivedToggleHtml();
      this.bindStudentRowEvents();
    }

    bindStudentsEvents() {
      document.getElementById("studentSearchInput")?.addEventListener("input", (e) => {
        this.studentSearch = e.target.value;
        this.refreshStudentList(); // 只重畫名單，新增學員表單裡填到一半的資料不會被清掉
      });
      document.getElementById("studentArchivedWrap")?.addEventListener("change", (e) => {
        if (e.target.id !== "showArchivedChk") return;
        this.showArchived = e.target.checked;
        this.refreshStudentList();
      });
      document.getElementById("newStudentToggleBtn")?.addEventListener("click", () => {
        if (this.newStudentOpen) {
          this.newStudentOpen = false;
          this.newStudentResult = null;
        } else {
          this.startNewStudent();
        }
        this.renderActiveTab();
      });
      this.bindNewStudentFormEvents();
      this.bindStudentRowEvents();
    }

    bindNewStudentFormEvents() {
      document.getElementById("newStudentCopyBtn")?.addEventListener("click", async () => {
        const r = this.newStudentResult;
        if (!r) return;
        const ok = await UI.copyText(`帳號：${r.email}\n密碼：${r.password}`);
        this.showToast(ok ? "已複製帳號和密碼" : "沒有複製成功，請長按上面的帳號和密碼自己複製");
      });
      document.getElementById("newStudentDoneBtn")?.addEventListener("click", () => {
        this.newStudentResult = null;
        this.renderActiveTab();
      });
      document.getElementById("newStudentCancelBtn")?.addEventListener("click", () => {
        this.newStudentOpen = false;
        this.renderActiveTab();
      });
      document.getElementById("newStudentPwBtn")?.addEventListener("click", () => {
        const inp = document.querySelector('#newStudentForm input[name="password"]');
        if (inp) inp.value = AdminDashboard.makePassword();
      });
      document.getElementById("newStudentSubBtn")?.addEventListener("click", () => {
        this.openSubjectModal({
          title: "新學員的開放科目",
          who: "建立帳號時才會存",
          selected: this.newStudentSubjects || [],
          onSave: async (ids) => {
            this.newStudentSubjects = ids;
            this.newStudentSubjectsPicked = true;
            const el = document.getElementById("newStudentSubSummary");
            if (el) el.innerHTML = this.subjectSummaryHtml(ids);
          }
        });
      });
      const form = document.getElementById("newStudentForm");
      form?.addEventListener("submit", (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const payload = {
          display_name: String(fd.get("display_name") || "").trim(),
          email: String(fd.get("email") || "").trim().toLowerCase(),
          password: String(fd.get("password") || ""),
          allowed_subjects: [...(this.newStudentSubjects || [])]
        };
        const btn = form.querySelector('button[type="submit"]');
        window.withButtonLoading(btn, async () => {
          try {
            await this.sync.manageAccount("create", payload);
          } catch (err) {
            UI.toastError("建立失敗", err);
            return;
          }
          // The account exists from here on: show its password first, so a failed reload of the
          // list can't hide it or read as 建立失敗.
          this.newStudentOpen = false;
          this.newStudentResult = { display_name: payload.display_name, email: payload.email, password: payload.password };
          this.renderActiveTab();
          document.querySelector("#newStudentWrap .account-result")?.scrollIntoView?.({ block: "start" });
          this.showToast("已建立學員帳號");
          try {
            await this.sync.fetchStudents();
            this.overviewData.students = this.sync.students;
            this.refreshStudentList();
          } catch (err) {
            UI.toastError("帳號已建立，但名單沒有更新", err);
          }
        });
      });
    }

    bindStudentRowEvents() {
      const wrap = document.getElementById("studentListWrap");
      if (!wrap) return;

      // 名字：按 Enter 或離開輸入框就存；清空的話換回原本的名字。
      wrap.querySelectorAll(".stu-name-input").forEach((inp) => {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { e.preventDefault(); inp.blur(); }
          if (e.key === "Escape") { inp.value = inp.dataset.saved || ""; inp.blur(); }
        });
        inp.addEventListener("change", async () => {
          const name = inp.value.trim();
          const before = inp.dataset.saved || "";
          if (!name) { inp.value = before; this.showToast("名字不能空白"); return; }
          if (name === before) return;
          inp.classList.add("is-saving");
          try {
            await this.sync.updateStudentProfile(inp.dataset.stu, { display_name: name });
            inp.dataset.saved = name;
            inp.value = name;
            this.showToast(`已把名字改成「${name}」`);
          } catch (err) {
            inp.value = before;
            UI.toastError("名字更新失敗", err);
          } finally {
            inp.classList.remove("is-saving");
          }
        });
      });

      wrap.querySelectorAll(".stu-sub-edit").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const stu = (this.overviewData.students || []).find((x) => x.id === btn.dataset.stu);
          if (!stu) return;
          const name = stu.display_name || stu.email;
          this.openSubjectModal({
            title: "編輯開放科目",
            who: `${name}・${stu.email}`,
            selected: stu.allowed_subjects || [],
            onSave: async (ids) => {
              const before = [...(stu.allowed_subjects || [])].sort().join("|");
              if (before === [...ids].sort().join("|")) return;
              await this.sync.updateStudentProfile(stu.id, { allowed_subjects: ids });
              stu.allowed_subjects = ids;
              this.refreshStudentList();
              this.showToast(`已更新「${name}」的開放科目`);
            }
          });
        });
      });

      wrap.querySelectorAll(".stu-account-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const stu = (this.overviewData.students || []).find((x) => x.id === btn.dataset.stu);
          if (!stu) return;
          const name = stu.display_name || stu.email;
          const act = btn.dataset.act;
          let payload = { user_id: stu.id };
          if (act === "reset_password") {
            const pw = await UI.prompt({
              title: `重設「${name}」的密碼`,
              message: "新密碼至少 6 個字。按「重設」後，舊密碼就不能用了。",
              defaultValue: AdminDashboard.makePassword(),
              okText: "重設",
              validate: (v) => (v.trim().length < 6 ? "密碼至少 6 個字" : "")
            });
            if (pw === null) return;
            payload.password = pw.trim();
          } else if (act === "disable") {
            if (!await UI.confirm({
              title: `停用「${name}」？`,
              message: "停用後這個帳號不能登入，名單上會藏起來。作答紀錄、筆跡和模考都會保留，之後可以按「恢復」。",
              okText: "停用",
              danger: true
            })) return;
          }
          window.withButtonLoading(btn, async () => {
            try {
              await this.sync.manageAccount(act, payload);
              if (act === "reset_password") {
                await UI.alert({
                  title: `已重設「${name}」的密碼`,
                  message: `帳號：${stu.email}\n\n請把新密碼交給學員。關掉這個視窗後就看不到了。`,
                  copyText: payload.password,
                  copyLabel: "複製密碼"
                });
              } else {
                await this.sync.fetchStudents();
                this.overviewData.students = this.sync.students;
                this.renderKeepingNewStudent();
                this.showToast(act === "disable" ? `已停用「${name}」` : `已恢復「${name}」`);
              }
            } catch (err) {
              UI.toastError("操作失敗", err);
            }
          });
        });
      });

      wrap.querySelectorAll(".stu-inspect-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, () => this.onJumpToStudentQuestion(btn.dataset.stu, null));
        });
      });
    }

    // ------------------------------------------------------------------------
    // TAB 3: REVIEW QUEUE (Multi-Tag + Timing + Concept/Hint Diagnostics)
    // ------------------------------------------------------------------------
    buildReviewHtml() {
      const students = (this.overviewData.students || []).filter((s) => s.role !== "editor");
      const studentMap = new Map(students.map((s) => [s.id, s]));
      const chapters = this.sync.catalog.chapters.filter((c) =>
        this.selectedSubjectId === "all" || c.subject_id === this.selectedSubjectId
      );

      const f = this.reviewFilter;
      const rows = this.getScopedAttempts().filter((a) => {
        if (!studentMap.has(a.user_id)) return false;
        if (f.studentId !== "all" && a.user_id !== f.studentId) return false;
        if (f.chapterId !== "all" && a.chapter_id !== f.chapterId) return false;
        if (f.status === "needs_review" && !(a.review_status === "needs_review" || (a.bookmarked && a.review_status !== "mastered"))) return false;
        if (f.status === "mastered" && a.review_status !== "mastered") return false;
        if (f.status === "with_note" && !(a.teacher_note || "").trim() && !a.teacher_feedback_at) return false;
        if (f.status === "feedback_unseen" && this.feedbackState(a) !== "unseen") return false;
        if (f.status === "unmarked_wrong") {
          const wrong = a.is_correct === false || a.review_status === "needs_review" || (a.bookmarked && a.review_status !== "mastered");
          if (!wrong || a.review_status === "mastered" || (a.teacher_note || "").trim() || a.teacher_feedback_at) return false;
        }
        if (f.status === "wrong" && a.is_correct !== false) return false;
        const q = this.sync.catalog.byQuestionId.get(a.question_id);
        if (f.format !== "all" && q?.question_type !== f.format) return false;
        if (f.assist === "concept" && !a.opened_concept) return false;
        if (f.assist === "hint" && !a.opened_hint) return false;
        return true;
      });

      return `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h3>作答紀錄、錯題與批註追蹤</h3>
              <p>點擊任一筆紀錄即可直接開啟該題手寫畫布、切換歷次重練筆跡並撰寫批註</p>
            </div>
            <span class="badge dark">符合 ${rows.length} 筆</span>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <select id="rvStudentSel" class="select" style="width:auto; min-width:130px; font-size:13px;">
              <option value="all">全部帳號</option>
              ${students.map((s) => {
                const lbl = (s.display_name || s.email) + (s.role === "teacher" ? "（管理員）" : "");
                return `<option value="${F.escapeHtml(s.id)}" ${f.studentId === s.id ? "selected" : ""}>${F.escapeHtml(lbl)}</option>`;
              }).join("")}
            </select>
            <select id="rvChapterSel" class="select" style="width:auto; min-width:140px; font-size:13px;">
              <option value="all">全部章節</option>
              ${chapters.map((c) => `<option value="${F.escapeHtml(c.id)}" ${f.chapterId === c.id ? "selected" : ""}>${F.escapeHtml(c.code)} ${F.escapeHtml(c.title)}</option>`).join("")}
            </select>
            <select id="rvStatusSel" class="select" style="width:auto; min-width:135px; font-size:13px;">
              <option value="all" ${f.status === "all" ? "selected" : ""}>全部作答紀錄</option>
              <option value="needs_review" ${f.status === "needs_review" ? "selected" : ""}>錯題本待複習</option>
              <option value="wrong" ${f.status === "wrong" ? "selected" : ""}>曾答錯</option>
              <option value="unmarked_wrong" ${f.status === "unmarked_wrong" ? "selected" : ""}>錯題還沒批改</option>
              <option value="mastered" ${f.status === "mastered" ? "selected" : ""}>已攻克</option>
              <option value="with_note" ${f.status === "with_note" ? "selected" : ""}>已有老師批改（紅筆或批註）</option>
              ${this.sync.feedbackAvailable() ? `<option value="feedback_unseen" ${f.status === "feedback_unseen" ? "selected" : ""}>學生還沒看的批改</option>` : ""}
            </select>
            <select id="rvFormatSel" class="select" style="width:auto; min-width:115px; font-size:13px;">
              <option value="all" ${f.format === "all" ? "selected" : ""}>全部題型</option>
              <option value="single_choice" ${f.format === "single_choice" ? "selected" : ""}>單選題</option>
              <option value="multi_choice" ${f.format === "multi_choice" ? "selected" : ""}>多選題</option>
              <option value="free_response" ${f.format === "free_response" ? "selected" : ""}>非選題</option>
            </select>
            <select id="rvAssistSel" class="select" style="width:auto; min-width:125px; font-size:13px;">
              <option value="all" ${f.assist === "all" ? "selected" : ""}>輔助展開（不限）</option>
              <option value="concept" ${f.assist === "concept" ? "selected" : ""}>曾展開基礎觀念</option>
              <option value="hint" ${f.assist === "hint" ? "selected" : ""}>曾展開解題思路</option>
            </select>
          </div>

          ${rows.length === 0
            ? `<div class="empty-state">目前條件下無符合的作答紀錄</div>`
            : `<div class="data-table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th>學員</th>
                      <th>章節與題目</th>
                      <th>狀態 / 練習次數</th>
                      <th>解題 / 訂正耗時</th>
                      <th>輔助診斷</th>
                      <th>批改</th>
                      <th style="text-align:right;">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rows.map((a) => {
                      const stu = studentMap.get(a.user_id);
                      const q = this.sync.catalog.byQuestionId.get(a.question_id);
                      const ch = q ? this.sync.catalog.byChapterId.get(q.chapter_id) : null;
                      return `
                        <tr>
                          <td><strong>${F.escapeHtml(stu?.display_name || "學員")}</strong></td>
                          <td>
                            <div style="font-weight:600;"${q?.label ? ` title="${F.escapeHtml(q.label)}"` : ""}>${F.escapeHtml(q ? this.sync.questionPlace(q, { forStudent: true }).full : a.question_id)}</div>
                            <div style="font-size:12px; color:var(--fg-muted);">${F.getTypeLabel(q?.question_type)} ${a.has_strokes ? `・手寫 ${a.stroke_count} 筆` : ""}</div>
                          </td>
                          <td>
                            <span class="badge ${a.review_status === "mastered" ? "ok" : a.review_status === "needs_review" ? "warn" : ""}">${F.getReviewLabel(a.review_status)}</span>
                            <span class="badge">第 ${a.attempt_count || 1} 次</span>
                          </td>
                          <td style="white-space:nowrap;">
                            <div>解題 ${F.formatSeconds(a.solve_seconds)}</div>
                            <div style="font-size:11.5px; color:var(--fg-muted);">訂正 ${F.formatSeconds(a.review_seconds)}</div>
                          </td>
                          <td>
                            ${a.opened_concept ? `<span class="badge info">觀念</span> ` : ""}
                            ${a.opened_hint ? `<span class="badge info">思路</span>` : ""}
                            ${(!a.opened_concept && !a.opened_hint) ? `<span style="font-size:12px; color:var(--fg-muted);">獨立作答</span>` : ""}
                          </td>
                          <td style="max-width:180px; font-size:12.5px; color:var(--fg-muted);">
                            ${this.feedbackBadgeHtml(a)}
                            ${(a.teacher_note || "").trim() ? `<div style="margin-top:3px;">${F.escapeHtml((a.teacher_note || "").slice(0, 36))}</div>` : ""}
                            ${(!a.teacher_feedback_at && !(a.teacher_note || "").trim()) ? "—" : ""}
                          </td>
                          <td style="text-align:right; white-space:nowrap;">
                            <button type="button" class="btn primary sm rv-open-btn" data-stu="${F.escapeHtml(a.user_id)}" data-q="${F.escapeHtml(a.question_id)}">檢視筆跡與批註</button>
                          </td>
                        </tr>`;
                    }).join("")}
                  </tbody>
                </table>
              </div>`}
        </div>
      `;
    }

    // "none" | "unseen" | "seen" — whether the student has opened the teacher's
    // latest marking (columns from 20261211_feedback_and_activity.sql).
    feedbackState(a) {
      if (!a?.teacher_feedback_at) return "none";
      if (!a.feedback_seen_at) return "unseen";
      return new Date(a.feedback_seen_at).getTime() < new Date(a.teacher_feedback_at).getTime() ? "unseen" : "seen";
    }

    feedbackBadgeHtml(a) {
      const st = this.feedbackState(a);
      if (st === "unseen") return `<span class="badge warn">學生還沒看</span>`;
      if (st === "seen") return `<span class="badge ok">學生已看 ${F.escapeHtml(F.formatShortDate(a.feedback_seen_at))}</span>`;
      return "";
    }

    bindReviewEvents() {
      const syncSel = (id, key) => {
        document.getElementById(id)?.addEventListener("change", (e) => {
          this.reviewFilter[key] = e.target.value;
          this.renderActiveTab();
        });
      };
      syncSel("rvStudentSel", "studentId");
      syncSel("rvChapterSel", "chapterId");
      syncSel("rvStatusSel", "status");
      syncSel("rvFormatSel", "format");
      syncSel("rvAssistSel", "assist");

      document.querySelectorAll(".rv-open-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          window.withButtonLoading(btn, () => this.onJumpToStudentQuestion(btn.dataset.stu, btn.dataset.q));
        });
      });
    }

    // ------------------------------------------------------------------------
    // TAB 4: QUESTION BANK & 7-BLOCK STRUCTURED SOLUTION EDITOR
    // ------------------------------------------------------------------------
    // What the search box looks through, worked out once per question.
    searchText(q) {
      if (!this._searchText) this._searchText = new WeakMap();
      let t = this._searchText.get(q);
      if (t === undefined) {
        t = `${q.id} ${q.label} ${this.sync.questionPlace(q)?.full || ""} ${F.stripHtml(q.stem_html)} ${(q.tags || []).join(" ")}`.toLowerCase();
        this._searchText.set(q, t);
      }
      return t;
    }

    buildQuestionsHtml() {
      const chapters = this.sync.catalog.chapters.filter((c) =>
        this.selectedSubjectId === "all" || c.subject_id === this.selectedSubjectId
      );
      const qf = this.qFilter;
      const term = qf.search.trim().toLowerCase();

      const list = this.getScopedQuestions().filter((q) => {
        if (qf.chapterId !== "all" && q.chapter_id !== qf.chapterId) return false;
        const tier = q.solution?.quality_tier || "standard";
        if (qf.tier !== "all" && tier !== qf.tier) return false;
        if (qf.review !== "all" && (q.review_status || "published") !== qf.review) return false;
        if (term) {
          if (!this.searchText(q).includes(term)) return false;
        }
        return true;
      });

      const shown = Math.max(QB_PAGE, this.qShown || 0);
      const v4FullCount = this.getScopedQuestions().filter((q) => q.solution?.quality_tier === "v4_full").length;
      const reviewOn = this.sync.reviewAvailable();
      const trialCount = this.getScopedQuestions().filter((q) => q.review_status === "draft").length;
      const returnedCount = this.getScopedQuestions().filter((q) => q.review_status === "returned").length;
      // Papers that still hold 試寫 questions, for 整份發行.
      const examTrialRows = !reviewOn ? [] : (this.sync.catalog.mockExams || [])
        .filter((ex) => (this.selectedSubjectId === "all" || ex.subject_id === this.selectedSubjectId))
        .map((ex) => ({ ex, sum: this.sync.examReviewSummary(ex) }))
        .filter(({ ex, sum }) => sum.draft.length || sum.returned.length || ex.is_active === false);
      const chapterTrial = (reviewOn && qf.chapterId !== "all" && !this.sync.isSpareChapter(this.sync.catalog.byChapterId.get(qf.chapterId)))
        ? this.sync.chapterTrialQuestions(qf.chapterId).length
        : 0;
      const chapterPublished = (reviewOn && qf.chapterId !== "all")
        ? this.chapterPublishedQuestions(qf.chapterId).length
        : 0;

      return `
        <div class="panel-card">
          <div class="panel-head">
            <div>
              <h3>題庫與結構化詳解管理（共 ${this.getScopedQuestions().length} 題，完整零基礎詳解 ${v4FullCount} 題）</h3>
              <p>所有題目與詳解皆儲存於 Supabase，線上修改立即生效；刪除採軟下架保留學員歷史筆跡</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn sm" id="importSeedBtn">匯入題庫 JSON</button>
              <button type="button" class="btn sm" id="exportSeedBtn">匯出備份 JSON</button>
              <button type="button" class="btn sm" id="qbMathCheckBtn">檢查公式顯示</button>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <select id="qbChapterSel" class="select" style="width:auto; min-width:150px; font-size:13px;">
              <option value="all">全部章節</option>
              ${this.sync.catalog.subjects.map((s) => {
                const own = (s.chapters || []).filter((c) => chapters.includes(c));
                if (!own.length) return "";
                return `<optgroup label="${F.escapeHtml(s.title)}">${own.map((c) => `<option value="${F.escapeHtml(c.id)}" ${qf.chapterId === c.id ? "selected" : ""}>${F.escapeHtml(c.code)} ${F.escapeHtml(c.title)}</option>`).join("")}</optgroup>`;
              }).join("")}
            </select>
            <select id="qbTierSel" class="select" style="width:auto; min-width:155px; font-size:13px;">
              <option value="all" ${qf.tier === "all" ? "selected" : ""}>全部詳解等級</option>
              <option value="v4_full" ${qf.tier === "v4_full" ? "selected" : ""}>完整零基礎詳解</option>
              <option value="standard" ${qf.tier === "standard" ? "selected" : ""}>待升級詳解</option>
            </select>
            ${reviewOn ? `
            <select id="qbReviewSel" class="select" style="width:auto; min-width:150px; font-size:13px;">
              <option value="all" ${qf.review === "all" ? "selected" : ""}>全部發行狀態</option>
              <option value="draft" ${qf.review === "draft" ? "selected" : ""}>試寫中（${trialCount}）</option>
              <option value="returned" ${qf.review === "returned" ? "selected" : ""}>已退回（${returnedCount}）</option>
              <option value="published" ${qf.review === "published" ? "selected" : ""}>已發行</option>
            </select>` : ""}
            ${chapterTrial ? `<button type="button" class="btn primary sm" id="qbPublishChapterBtn" data-ch="${F.escapeHtml(qf.chapterId)}">整章發行試寫題（${chapterTrial} 題）</button>` : ""}
            ${chapterPublished ? `<button type="button" class="btn sm" id="qbRevertChapterBtn" data-ch="${F.escapeHtml(qf.chapterId)}">整章改回試寫（${chapterPublished} 題）</button>` : ""}
            <input type="search" id="qbSearchInput" class="input" value="${F.escapeHtml(qf.search)}" placeholder="搜尋題號、題幹或標籤..." style="width:240px;">
          </div>
          ${examTrialRows.length ? `
          <div class="exam-review-list">
            ${examTrialRows.map(({ ex, sum }) => `
              <div class="exam-review-row">
                <div class="exam-review-text">
                  <span class="badge warn">試寫考卷</span>
                  <strong>${F.escapeHtml(ex.title)}</strong>
                  <span>${sum.draft.length ? `${sum.draft.length} 題試寫中` : ""}${sum.draft.length && sum.returned.length ? "、" : ""}${sum.returned.length ? `${sum.returned.length} 題已退回` : ""}${this.sync.isExamReleased(ex) ? "題目都發行了，考卷還沒打開" : ""}</span>
                </div>
                ${sum.draft.length ? `<button type="button" class="btn primary sm qb-publish-exam-btn" data-exam="${F.escapeHtml(ex.id)}">整份發行（${sum.draft.length} 題）</button>`
                  : this.sync.isExamReleased(ex) ? `<button type="button" class="btn primary sm qb-publish-exam-btn" data-exam="${F.escapeHtml(ex.id)}">打開這份考卷</button>` : ""}
              </div>`).join("")}
          </div>` : ""}

          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>題目編號 / 標籤</th>
                  <th>題幹摘要</th>
                  <th>題型</th>
                  <th>詳解規格</th>
                  <th>狀態</th>
                  <th style="text-align:right;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${list.slice(0, shown).map((q) => {
                  const ch = this.sync.catalog.byChapterId.get(q.chapter_id);
                  const isFull = q.solution?.quality_tier === "v4_full";
                  const isActive = q.is_active !== false;
                  const review = q.review_status || "published";
                  return `
                    <tr style="${isActive ? "" : "opacity:0.55;"}">
                      <td style="min-width:150px;">
                        <div style="font-weight:700;">${F.escapeHtml(ch?.code || "")}・${F.escapeHtml(q.label)}</div>
                        <div style="font-size:11.5px; color:var(--fg-muted); margin-bottom:4px;">${F.escapeHtml(q.id)}</div>
                        <div style="display:flex; gap:4px; flex-wrap:wrap;">
                          ${(q.tags || []).map((t) => `<span class="badge">${F.escapeHtml(t)}</span>`).join("")}
                        </div>
                      </td>
                      <td style="max-width:300px;"><div class="filter-item-stem" style="font-size:13px;">${F.stemPreviewHtml(q.stem_html)}</div></td>
                      <td style="white-space:nowrap;">
                        <span class="badge">${F.getTypeLabel(q.question_type)}</span>
                        ${q.has_visual ? `<span class="badge info">附圖表</span>` : ""}
                      </td>
                      <td style="white-space:nowrap;">
                        ${isFull ? `<span class="badge ok">零基礎完整</span>` : `<span class="badge warn">待升級</span>`}
                      </td>
                      <td style="white-space:nowrap;">
                        ${isActive ? `<span class="badge ok">上架中</span>` : `<span class="badge">已下架</span>`}
                        ${review === "draft" ? `<span class="badge warn" title="只有管理員看得到">試寫</span>` : ""}
                        ${review === "returned" ? `<span class="badge err" title="只有管理員看得到">已退回</span>` : ""}
                        ${review === "returned" && q.review_note ? `<div style="font-size:11.5px; color:var(--fg-muted); margin-top:4px; white-space:normal; max-width:180px;">${F.escapeHtml(q.review_note)}</div>` : ""}
                      </td>
                      <td style="text-align:right; white-space:nowrap;">
                        ${review !== "published" ? `<button type="button" class="btn sm qb-review-btn" data-qid="${F.escapeHtml(q.id)}" data-review="published">通過發行</button>` : ""}
                        ${review === "draft" ? `<button type="button" class="btn sm qb-review-btn" data-qid="${F.escapeHtml(q.id)}" data-review="returned">退回</button>` : ""}
                        ${reviewOn && review === "published" && isActive ? `<button type="button" class="btn sm qb-review-btn" data-qid="${F.escapeHtml(q.id)}" data-review="draft">改回試寫</button>` : ""}
                        <button type="button" class="btn primary sm qb-edit-btn" data-qid="${F.escapeHtml(q.id)}">編輯</button>
                        <button type="button" class="btn sm qb-toggle-btn" data-qid="${F.escapeHtml(q.id)}" data-active="${isActive ? "1" : "0"}">${isActive ? "下架" : "恢復"}</button>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
          <div style="display:flex; align-items:center; justify-content:center; gap:12px; margin-top:12px; font-size:13px; color:var(--fg-muted);">
            <span>${list.length ? `符合 ${list.length} 題，顯示前 ${Math.min(shown, list.length)} 題` : "沒有符合的題目"}</span>
            ${list.length > shown ? `<button type="button" class="btn sm" id="qbMoreBtn">再顯示 ${Math.min(QB_PAGE, list.length - shown)} 題</button>` : ""}
          </div>
        </div>
      `;
    }

    // Formulas KaTeX cannot typeset, in the given questions: one line each.
    mathCheckLines(questions) {
      const lines = [];
      let qCount = 0;
      for (const q of questions) {
        const errs = F.questionMathErrors(q);
        if (!errs.length) continue;
        qCount += 1;
        const place = this.sync.questionPlace?.(q)?.full || q.label || "";
        for (const e of errs) {
          lines.push(`${q.id}${place ? `（${place}）` : ""} ${e.field}：${e.message}｜${e.expr}`);
        }
      }
      return { lines, qCount };
    }

    // 檢查公式顯示: typesets every formula of the questions in scope (this subject or
    // all), drafts and archived ones included, and lists the ones that fail.
    async showMathCheck() {
      const qs = this.getScopedQuestions();
      // A part at a time, so the page keeps moving on a big bank.
      const btn = document.getElementById("qbMathCheckBtn");
      const lines = [];
      let qCount = 0;
      if (btn) btn.disabled = true;
      try {
        for (let i = 0; i < qs.length; i += 25) {
          if (btn?.isConnected) btn.textContent = `檢查中 ${i} / ${qs.length}`;
          await new Promise((r) => setTimeout(r, 0));
          const part = this.mathCheckLines(qs.slice(i, i + 25));
          lines.push(...part.lines);
          qCount += part.qCount;
        }
      } finally {
        if (btn?.isConnected) { btn.disabled = false; btn.textContent = "檢查公式顯示"; }
      }
      if (!lines.length) {
        await UI.alert({ title: "公式都能正常顯示", message: `檢查了 ${qs.length} 題，每個公式都排得出來，也沒有漏寫 $ 的公式。` });
        return;
      }
      const shown = lines.slice(0, 12).join("\n");
      const more = lines.length > 12 ? `\n…還有 ${lines.length - 12} 個，按「複製」可以拿到完整清單。` : "";
      await UI.alert({
        title: `${qCount} 題的公式顯示有問題`,
        message: `檢查了 ${qs.length} 題，${lines.length} 個公式問題（學生會看到紅字，或沒排版的 T_f、\\frac 這類原始寫法）：\n\n${shown}${more}`,
        copyText: lines.join("\n"),
        copyLabel: "複製"
      });
    }

    bindQuestionsEvents() {
      document.getElementById("importSeedBtn")?.addEventListener("click", () => {
        document.getElementById("seedImportFileInput").click();
      });
      document.getElementById("exportSeedBtn")?.addEventListener("click", () => {
        const data = this.sync.exportCatalogBundle();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `quiz_bank_backup_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.showToast("已匯出完整題庫備份 JSON");
      });

      document.getElementById("qbMathCheckBtn")?.addEventListener("click", () => this.showMathCheck());

      document.getElementById("qbChapterSel")?.addEventListener("change", (e) => {
        this.qFilter.chapterId = e.target.value;
        this.qShown = 0;
        this.renderActiveTab();
      });
      document.getElementById("qbTierSel")?.addEventListener("change", (e) => {
        this.qFilter.tier = e.target.value;
        this.qShown = 0;
        this.renderActiveTab();
      });
      document.getElementById("qbReviewSel")?.addEventListener("change", (e) => {
        this.qFilter.review = e.target.value;
        this.qShown = 0;
        this.renderActiveTab();
      });
      document.getElementById("qbPublishChapterBtn")?.addEventListener("click", async (e) => {
        const chId = e.currentTarget.dataset.ch;
        const ch = this.sync.catalog.byChapterId.get(chId);
        const qs = this.sync.chapterTrialQuestions(chId);
        if (!qs.length) return;
        if (!await UI.confirm({
          title: `發行 ${qs.length} 題給學生？`,
          message: `把「${ch?.code || ""} ${ch?.title || ""}」的 ${qs.length} 題試寫題發行給學生。${ch?.is_active === false ? "\n\n這一章現在學生還看不到，發行後會一起打開。" : ""}\n\n已退回的題目不會一起發行。`,
          okText: "發行"
        })) return;
        try {
          const n = await this.sync.setQuestionReview(qs.map((q) => q.id), "published", "", { openExams: true });
          this.renderActiveTab();
          this.showToast(`已發行 ${n} 題，學生重新整理後就看得到${this.sync.openedPlacesNote()}`, this.sync.publishUndoAction(qs.map((q) => q.id), () => this.renderActiveTab()));
        } catch (err) {
          UI.toastError("發行失敗", err);
        }
      });
      document.getElementById("qbRevertChapterBtn")?.addEventListener("click", async (e) => {
        const chId = e.currentTarget.dataset.ch;
        const ch = this.sync.catalog.byChapterId.get(chId);
        const qs = this.chapterPublishedQuestions(chId);
        if (!qs.length) return;
        if (!await UI.confirm({
          title: `把 ${qs.length} 題改回試寫？`,
          message: `「${ch?.code || ""} ${ch?.title || ""}」已發行的 ${qs.length} 題會回到試寫區，學生看不到。\n\n他們已經寫的作答、筆跡和拿到的代幣都會留著，之後再發行就會回來。`,
          okText: "改回試寫",
          danger: true
        })) return;
        try {
          const n = await this.sync.revertToTrial(qs.map((q) => q.id));
          this.renderActiveTab();
          this.showToast(`已把 ${n} 題改回試寫，學生看不到了`);
        } catch (err) {
          UI.toastError("改回試寫失敗", err);
        }
      });
      document.querySelectorAll(".qb-publish-exam-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const ex = this.sync.catalog.byMockExamId.get(btn.dataset.exam);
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
          try {
            const result = await this.sync.publishExam(ex.id);
            this.renderActiveTab();
            this.showToast(this.sync.examPublishToast(result), this.sync.publishUndoAction(draft.map((q) => q.id), () => this.renderActiveTab()));
          } catch (err) {
            UI.toastError("發行失敗", err);
          }
        });
      });
      document.querySelectorAll(".qb-review-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const qid = btn.dataset.qid;
          const status = btn.dataset.review;
          let note = "";
          if (status === "draft") {
            if (!await UI.confirm({
              title: "把這題改回試寫？",
              message: "學生會看不到這題。他們已經寫的作答、筆跡和拿到的代幣都會留著，之後再發行就會回來。",
              okText: "改回試寫"
            })) return;
          }
          if (status === "returned") {
            const answer = await UI.prompt({
              title: "退回這題",
              message: "哪裡有問題？可以留空。",
              placeholder: "例如：答案算錯、圖看不清楚",
              multiline: true,
              okText: "退回"
            });
            if (answer === null) return;
            note = answer;
          }
          try {
            await this.sync.setQuestionReview([qid], status, note);
            this.renderActiveTab();
            this.showToast(
              status === "published" ? `已發行，學生重新整理後就看得到${this.sync.openedPlacesNote()}`
                : status === "draft" ? "已改回試寫，學生看不到這題"
                : "已退回，學生看不到這題",
              status === "published" ? this.sync.publishUndoAction([qid], () => this.renderActiveTab()) : null
            );
          } catch (err) {
            UI.toastError("操作失敗", err);
          }
        });
      });
      document.getElementById("qbSearchInput")?.addEventListener("input", (e) => {
        this.qFilter.search = e.target.value;
        this.qShown = 0;
        if (e.isComposing) return; // half-typed 注音 or 拼音: wait for the word
        clearTimeout(this._searchTimer);
        this._searchTimer = setTimeout(() => {
          if (this.activeTab !== "questions") return;
          this.renderActiveTab();
          const inp = document.getElementById("qbSearchInput");
          if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        }, 250);
      });
      document.getElementById("qbSearchInput")?.addEventListener("compositionend", (e) => {
        e.target.dispatchEvent(new Event("input"));
      });
      document.getElementById("qbMoreBtn")?.addEventListener("click", () => {
        this.qShown = Math.max(QB_PAGE, this.qShown || 0) + QB_PAGE;
        this.renderActiveTab();
      });

      document.querySelectorAll(".qb-edit-btn").forEach((btn) => {
        btn.addEventListener("click", () => this.openQuestionEditor(btn.dataset.qid));
      });
      document.querySelectorAll(".qb-toggle-btn").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const next = btn.dataset.active !== "1";
          try {
            await this.sync.setQuestionActive(btn.dataset.qid, next);
            this.renderActiveTab();
            this.showToast(next ? "已恢復上架該題" : "已軟下架該題（歷史筆跡已保留）");
          } catch (err) {
            UI.toastError("操作失敗", err);
          }
        });
      });
    }

    openQuestionEditor(questionId) {
      const q = this.sync.catalog.byQuestionId.get(questionId);
      if (!q) return;
      this.editingQuestion = q;
      const sol = q.solution || {};

      const stepsText = (sol.steps || []).map((s) => `${s.title || ""} || ${s.body || ""}`).join("\n");
      const diagText = (sol.option_analysis || []).map((o) => `${o.label || ""} | ${o.verdict || ""} | ${o.detail || ""}`).join("\n");

      document.getElementById("editorModalTitle").textContent = `編輯題目：${q.label} (${q.id})`;
      document.getElementById("editorModalBody").innerHTML = `
        <div class="editor-grid">
          <div class="form-field">
            <label>顯示名稱（Label）</label>
            <input type="text" class="input" id="edLabel" value="${F.escapeHtml(q.label)}">
          </div>
          <div class="form-field">
            <label>題型格式</label>
            <select class="select" id="edType">
              <option value="single_choice" ${q.question_type === "single_choice" ? "selected" : ""}>單選題</option>
              <option value="multi_choice" ${q.question_type === "multi_choice" ? "selected" : ""}>多選題</option>
              <option value="free_response" ${q.question_type === "free_response" ? "selected" : ""}>非選題</option>
            </select>
          </div>
          <div class="form-field">
            <label>能力標籤（以逗號分隔）</label>
            <input type="text" class="input" id="edTags" value="${F.escapeHtml((q.tags || []).join(", "))}">
          </div>
          <div class="form-field">
            <label>詳解規格等級</label>
            <select class="select" id="edTier">
              <option value="v4_full" ${sol.quality_tier === "v4_full" ? "selected" : ""}>完整零基礎詳解 (v4_full)</option>
              <option value="standard" ${sol.quality_tier !== "v4_full" ? "selected" : ""}>標準詳解 (standard)</option>
            </select>
          </div>
        </div>

        <div class="form-field">
          <label>題幹內容（支援 **粗體** 與 [[分子/分母]] 分數語法）</label>
          <textarea class="textarea" id="edStem" rows="3">${F.escapeHtml(q.stem_html)}</textarea>
        </div>

        <div class="editor-grid">
          <div class="form-field">
            <label>參考數值 / 附註（given_text）</label>
            <input type="text" class="input" id="edGiven" value="${F.escapeHtml(q.given_text || "")}">
          </div>
          <div class="form-field">
            <label>標準答案文字（final_answer）</label>
            <input type="text" class="input" id="edAnswerText" value="${F.escapeHtml(sol.final_answer || q.answer_text || "")}">
          </div>
        </div>

        <div class="editor-grid">
          <div class="form-field">
            <label>選項列表（每行一個選項，非選題留空）</label>
            <textarea class="textarea" id="edOptions" rows="5">${F.escapeHtml((q.options || []).join("\n"))}</textarea>
          </div>
          <div class="form-field">
            <label>自動對答案鍵（逗號分隔，例如 A 或 A,E；非選題留空）</label>
            <input type="text" class="input" id="edAnswerKeys" value="${F.escapeHtml((q.answer_keys || []).join(", "))}">
            <label style="margin-top:10px;">SVG 圖表碼（選填）</label>
            <textarea class="textarea" id="edSvg" rows="2">${F.escapeHtml(q.svg_markup || "")}</textarea>
          </div>
        </div>

        <div class="editor-section-title">結構化詳解（支援 **粗體** 與 [[分子/分母]] 自動排版分數）</div>

        <div class="editor-grid">
          <div class="form-field">
            <label>基礎觀念（每行一點）</label>
            <textarea class="textarea" id="edConcepts" rows="5">${F.escapeHtml((sol.prerequisite_concepts || []).join("\n"))}</textarea>
          </div>
          <div class="form-field">
            <label>解題思路（每行一步）</label>
            <textarea class="textarea" id="edStrategy" rows="5">${F.escapeHtml((sol.thinking_strategy || []).join("\n"))}</textarea>
          </div>
        </div>

        <div class="form-field">
          <label>不跳步推導步驟（每行格式：步驟標題 || 詳細推導內容）</label>
          <textarea class="textarea" id="edSteps" rows="6">${F.escapeHtml(stepsText)}</textarea>
        </div>

        <div class="form-field">
          <label>逐選項／逐小題診斷（每行格式：(A) | 正確或錯誤 | 說明）</label>
          <textarea class="textarea" id="edDiag" rows="5">${F.escapeHtml(diagText)}</textarea>
        </div>

        <div class="editor-grid">
          <div class="form-field">
            <label>常見分岔點（每行一點）</label>
            <textarea class="textarea" id="edTraps" rows="3">${F.escapeHtml((sol.common_traps || []).join("\n"))}</textarea>
          </div>
          <div class="form-field">
            <label>帶走一句話（takeaway）</label>
            <textarea class="textarea" id="edTakeaway" rows="3">${F.escapeHtml(sol.takeaway || "")}</textarea>
          </div>
        </div>

        <div class="panel-card" style="margin-top:10px; margin-bottom:0; background:var(--surface-muted);">
          <div style="font-size:12px; font-weight:700; color:var(--fg-muted); margin-bottom:6px;">分數與粗體即時預覽（取自不跳步推導）</div>
          <div id="edLivePreview" style="font-size:13.5px; line-height:1.7;"></div>
        </div>
      `;

      const updatePreview = () => {
        const raw = document.getElementById("edSteps").value;
        document.getElementById("edLivePreview").innerHTML = F.formatRichText(raw.replace(/\|\|/g, "："));
      };
      document.getElementById("edSteps").addEventListener("input", updatePreview);
      updatePreview();

      document.getElementById("questionEditorModal").classList.add("open");
    }

    async saveEditorModal() {
      const q = this.editingQuestion;
      if (!q) return;

      const splitLines = (id) => document.getElementById(id).value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const tags = document.getElementById("edTags").value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
      const answerKeys = document.getElementById("edAnswerKeys").value.split(/[,，\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean);

      const steps = splitLines("edSteps").map((line, idx) => {
        const parts = line.split("||");
        if (parts.length >= 2) {
          return { title: parts[0].trim(), body: parts.slice(1).join("||").trim() };
        }
        return { title: `步驟 ${idx + 1}`, body: line };
      });

      const option_analysis = splitLines("edDiag").map((line) => {
        const parts = line.split("|").map((s) => s.trim());
        return {
          label: parts[0] || "",
          verdict: parts[1] || "核對",
          detail: parts.slice(2).join(" | ")
        };
      });

      const ansText = document.getElementById("edAnswerText").value.trim();
      const updated = {
        ...q,
        label: document.getElementById("edLabel").value.trim() || q.label,
        question_type: document.getElementById("edType").value,
        tags,
        stem_html: document.getElementById("edStem").value.trim(),
        given_text: document.getElementById("edGiven").value.trim(),
        svg_markup: document.getElementById("edSvg").value.trim(),
        options: splitLines("edOptions"),
        answer_text: ansText,
        answer_keys: answerKeys,
        solution: {
          ...(q.solution || {}),
          quality_tier: document.getElementById("edTier").value,
          prerequisite_concepts: splitLines("edConcepts"),
          thinking_strategy: splitLines("edStrategy"),
          final_answer: ansText,
          steps,
          option_analysis,
          common_traps: splitLines("edTraps"),
          takeaway: document.getElementById("edTakeaway").value.trim()
        }
      };

      try {
        await this.sync.saveQuestion(updated);
        document.getElementById("questionEditorModal").classList.remove("open");
        this.renderActiveTab();
        this.showToast("題目與結構化詳解已儲存至資料庫");
      } catch (err) {
        UI.toastError("儲存失敗", err);
      }
    }
  }

  window.AdminDashboard = AdminDashboard;
})();
