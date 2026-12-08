/**
 * Supabase v4 Sync Engine (7-Table Normalized Architecture + Strict RLS)
 * - Loads subjects, chapters, concept_rows, questions directly from Supabase behind RLS
 * - Bulk queries NEVER fetch strokes JSON (only lightweight metadata + has_strokes/stroke_count)
 * - Lazy-loads strokes & attempt_revisions on demand per question
 * - Safe single-column teacher_note RPC (zero overwrite race with live student strokes)
 * - Per-user localStorage cache + offline pending-sync queue + pagehide flush
 * - Teacher CRUD for student subject access, question/solution editing, and JSON bundle import/export
 */
(function () {
  const ATTEMPT_META_COLS = [
    "id",
    "user_id",
    "subject_id",
    "chapter_id",
    "question_id",
    "selected_options",
    "self_checks",
    "is_revealed",
    "is_correct",
    "bookmarked",
    "review_status",
    "attempt_count",
    "solve_seconds",
    "review_seconds",
    "opened_concept",
    "opened_hint",
    "has_strokes",
    "stroke_count",
    "pad_height",
    "teacher_note",
    "updated_at"
  ].join(", ");

  class SyncManager {
    constructor() {
      const cfg = window.CHEM_CONFIG || {};
      this.mockMode = Boolean(window.__QUIZ_MOCK__);
      this.configured = this.mockMode || Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
      this.client = (!this.mockMode && this.configured)
        ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
        : null;

      this.user = null;
      this.profile = null;
      this.students = [];
      this.viewingStudentId = null;

      // Normalized in-memory catalog (loaded from Supabase after sign-in)
      this.catalog = {
        loaded: false,
        subjects: [],
        chapters: [],
        conceptRows: [],
        questions: [],
        bySubjectId: new Map(),
        byChapterId: new Map(),
        byRowId: new Map(),
        byQuestionId: new Map()
      };

      // Cache of loaded single-question detail (strokes + revisions)
      this.detailCache = new Map();
      this.saveTimers = new Map();
      this.pendingPayloads = new Map();
      this.onStatusChange = () => {};

      this.bindLifecycleEvents();
    }

    bindLifecycleEvents() {
      window.addEventListener("pagehide", () => this.flushAllPending());
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) this.flushAllPending();
      });
      window.addEventListener("online", () => this.replayOfflineQueue());
    }

    isTeacher() {
      return this.profile && this.profile.role === "teacher";
    }

    isViewingStudent() {
      return this.isTeacher() && this.viewingStudentId && this.viewingStudentId !== this.user?.id;
    }

    getTargetUserId() {
      return this.viewingStudentId || this.user?.id || null;
    }

    cacheKey(suffix) {
      const uid = this.user?.id || "anon";
      return `quiz_bank_v4_${suffix}_${uid}`;
    }

    readLocalJson(suffix, fallback) {
      try {
        const raw = localStorage.getItem(this.cacheKey(suffix));
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    }

    writeLocalJson(suffix, val) {
      try {
        localStorage.setItem(this.cacheKey(suffix), JSON.stringify(val));
      } catch (_) {}
    }

    async init() {
      if (this.mockMode) {
        const mock = window.__QUIZ_MOCK__;
        this.user = mock.user;
        this.profile = mock.profile;
        this.students = mock.students || [];
        this.hydrateCatalog(mock.bundle);
        this.onStatusChange("synced", `已連線：${this.profile.display_name}`);
        return { mode: "cloud", user: this.user, profile: this.profile };
      }

      if (!this.configured) {
        this.onStatusChange("error", "尚未設定 Supabase 連線資訊");
        return { mode: "unconfigured" };
      }

      const { data: { session } } = await this.client.auth.getSession();
      if (session && session.user) {
        await this.hydrateUser(session.user);
        return { mode: "cloud", user: this.user, profile: this.profile };
      }

      this.onStatusChange("guest", "請登入帳號");
      return { mode: "guest" };
    }

    async hydrateUser(user) {
      this.user = user;
      const { data: prof } = await this.client
        .from("profiles")
        .select("id, email, display_name, role, allowed_subjects, created_at")
        .eq("id", user.id)
        .maybeSingle();

      this.profile = prof || {
        id: user.id,
        email: user.email || "",
        display_name: (user.email || "").split("@")[0],
        role: "student",
        allowed_subjects: ["elective_chem_1"]
      };
      if (!Array.isArray(this.profile.allowed_subjects)) {
        this.profile.allowed_subjects = ["elective_chem_1"];
      }

      if (this.profile.role === "teacher") {
        await this.fetchStudents();
      }
      await this.loadCatalog();
      this.replayOfflineQueue();
      this.onStatusChange("synced", `雲端同步中：${this.profile.display_name || this.profile.email}`);
    }

    async signIn(email, password) {
      if (this.mockMode) {
        await this.init();
        return this.profile;
      }
      if (!this.client) throw new Error("尚未設定 Supabase 連線資訊");
      const { data, error } = await this.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await this.hydrateUser(data.user);
      return this.profile;
    }

    async signOut() {
      await this.flushAllPending();
      if (this.client) {
        await this.client.auth.signOut();
      }
      this.user = null;
      this.profile = null;
      this.students = [];
      this.viewingStudentId = null;
      this.detailCache.clear();
      this.catalog.loaded = false;
      this.onStatusChange("guest", "已登出");
    }

    // ------------------------------------------------------------------------
    // Catalog (subjects -> chapters -> concept_rows -> questions) from Supabase
    // ------------------------------------------------------------------------
    async loadCatalog(force = false) {
      if (this.mockMode) {
        this.hydrateCatalog(window.__QUIZ_MOCK__.bundle);
        return this.catalog;
      }
      if (this.catalog.loaded && !force) return this.catalog;
      if (!this.client) return this.catalog;

      this.onStatusChange("saving", "載入題庫資料中...");
      const [subRes, chRes, rowRes, qRes] = await Promise.all([
        this.client.from("subjects").select("*").order("sort_order", { ascending: true }),
        this.client.from("chapters").select("*").order("sort_order", { ascending: true }),
        this.client.from("concept_rows").select("*").order("sort_order", { ascending: true }),
        this.client.from("questions").select("*").order("sort_order", { ascending: true })
      ]);

      const err = subRes.error || chRes.error || rowRes.error || qRes.error;
      if (err) {
        this.onStatusChange("error", "讀取題庫失敗：" + err.message);
        throw err;
      }

      this.hydrateCatalog({
        subjects: subRes.data || [],
        chapters: chRes.data || [],
        concept_rows: rowRes.data || [],
        questions: qRes.data || []
      });

      this.onStatusChange("synced", `雲端同步中：${this.profile?.display_name || ""}`);
      return this.catalog;
    }

    hydrateCatalog(raw) {
      const subjects = (raw.subjects || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const chapters = (raw.chapters || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const conceptRows = (raw.concept_rows || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const questions = (raw.questions || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

      const bySubjectId = new Map();
      const byChapterId = new Map();
      const byRowId = new Map();
      const byQuestionId = new Map();

      for (const s of subjects) {
        bySubjectId.set(s.id, { ...s, chapters: [] });
      }
      for (const c of chapters) {
        const chObj = { ...c, rows: [], questions: [] };
        byChapterId.set(c.id, chObj);
        const sub = bySubjectId.get(c.subject_id);
        if (sub) sub.chapters.push(chObj);
      }
      for (const r of conceptRows) {
        const rowObj = { ...r, questions: [] };
        byRowId.set(r.id, rowObj);
        const ch = byChapterId.get(r.chapter_id);
        if (ch) ch.rows.push(rowObj);
      }
      for (const q of questions) {
        const qObj = {
          ...q,
          tags: Array.isArray(q.tags) ? q.tags : [],
          options: Array.isArray(q.options) ? q.options : [],
          answer_keys: Array.isArray(q.answer_keys) ? q.answer_keys : [],
          solution: q.solution && typeof q.solution === "object" ? q.solution : {}
        };
        byQuestionId.set(q.id, qObj);
        if (qObj.is_active !== false) {
          const row = byRowId.get(q.row_id);
          if (row) row.questions.push(qObj);
          const ch = byChapterId.get(q.chapter_id);
          if (ch) ch.questions.push(qObj);
        }
      }

      this.catalog = {
        loaded: true,
        subjects: [...bySubjectId.values()],
        chapters: [...byChapterId.values()],
        conceptRows: [...byRowId.values()],
        questions: [...byQuestionId.values()],
        activeQuestions: [...byQuestionId.values()].filter((q) => q.is_active !== false),
        bySubjectId,
        byChapterId,
        byRowId,
        byQuestionId
      };
    }

    getVisibleSubjects() {
      const all = this.catalog.subjects.filter((s) => s.is_active !== false);
      if (this.isTeacher() && !this.isViewingStudent()) return all;
      const target = this.isViewingStudent()
        ? this.students.find((st) => st.id === this.viewingStudentId)
        : this.profile;
      const allowed = Array.isArray(target?.allowed_subjects) ? target.allowed_subjects : [];
      return all.filter((s) => allowed.includes(s.id));
    }

    // ------------------------------------------------------------------------
    // Attempts Metadata (Lightweight — ZERO strokes JSON in bulk queries!)
    // ------------------------------------------------------------------------
    async loadAttemptMetadata(targetUserIdOverride = null) {
      const targetUserId = targetUserIdOverride || this.getTargetUserId();
      if (!targetUserId) return {};

      if (this.mockMode) {
        const list = (window.__QUIZ_MOCK__.attempts || []).filter((a) => a.user_id === targetUserId);
        const map = {};
        for (const r of list) map[r.question_id] = { ...r };
        return map;
      }

      const { data, error } = await this.client
        .from("question_attempts")
        .select(ATTEMPT_META_COLS)
        .eq("user_id", targetUserId);

      if (error) {
        this.onStatusChange("error", "讀取進度失敗：" + error.message);
        return this.readLocalJson("meta", {});
      }

      const map = {};
      for (const row of data || []) {
        map[row.question_id] = row;
      }

      if (!this.isViewingStudent()) {
        this.writeLocalJson("meta", map);
      }
      return map;
    }

    // Lazy-load strokes + attempt_revisions ONLY when opening a specific question
    async loadQuestionDetail(questionId, force = false) {
      const targetUserId = this.getTargetUserId();
      if (!targetUserId || !questionId) {
        return { strokes: [], pad_height: 260, revisions: [] };
      }

      const cacheKey = `${targetUserId}::${questionId}`;
      if (!force && this.detailCache.has(cacheKey)) {
        return this.detailCache.get(cacheKey);
      }

      if (this.mockMode) {
        const att = (window.__QUIZ_MOCK__.attempts || []).find(
          (a) => a.user_id === targetUserId && a.question_id === questionId
        );
        const revs = (window.__QUIZ_MOCK__.revisions || []).filter(
          (r) => r.user_id === targetUserId && r.question_id === questionId
        );
        const detail = {
          strokes: att?.strokes || [],
          pad_height: att?.pad_height || 260,
          revisions: revs
        };
        this.detailCache.set(cacheKey, detail);
        return detail;
      }

      const [attRes, revRes] = await Promise.all([
        this.client
          .from("question_attempts")
          .select("id, strokes, pad_height, teacher_note")
          .eq("user_id", targetUserId)
          .eq("question_id", questionId)
          .maybeSingle(),
        this.client
          .from("attempt_revisions")
          .select("id, revision_no, mode, selected_options, is_correct, duration_seconds, opened_concept, opened_hint, strokes, pad_height, created_at")
          .eq("user_id", targetUserId)
          .eq("question_id", questionId)
          .order("revision_no", { ascending: true })
      ]);

      const detail = {
        attemptId: attRes.data?.id || null,
        strokes: Array.isArray(attRes.data?.strokes) ? attRes.data.strokes : [],
        pad_height: attRes.data?.pad_height || 260,
        revisions: Array.isArray(revRes.data) ? revRes.data : []
      };
      this.detailCache.set(cacheKey, detail);
      return detail;
    }

    // ------------------------------------------------------------------------
    // Student Attempt Saving (Debounced + Offline Queue + Pagehide Flush)
    // ------------------------------------------------------------------------
    scheduleSaveAttempt(question, record, { immediate = false } = {}) {
      if (!question || !this.user || this.isViewingStudent()) return;
      const qId = question.id;
      const strokes = Array.isArray(record.strokes) ? record.strokes : undefined;
      const payload = {
        user_id: this.user.id,
        subject_id: question.subject_id,
        chapter_id: question.chapter_id,
        question_id: qId,
        selected_options: record.selected_options || [],
        self_checks: record.self_checks || [false, false, false, false],
        is_revealed: !!record.is_revealed,
        is_correct: record.is_correct ?? null,
        bookmarked: !!record.bookmarked,
        review_status: record.review_status || "none",
        attempt_count: Math.max(1, Number(record.attempt_count) || 1),
        solve_seconds: Math.max(0, Math.round(Number(record.solve_seconds) || 0)),
        review_seconds: Math.max(0, Math.round(Number(record.review_seconds) || 0)),
        opened_concept: !!record.opened_concept,
        opened_hint: !!record.opened_hint,
        pad_height: record.pad_height || 260
      };

      if (strokes !== undefined) {
        payload.strokes = strokes;
        payload.has_strokes = strokes.length > 0;
        payload.stroke_count = strokes.length;
      } else {
        payload.has_strokes = !!record.has_strokes;
        payload.stroke_count = Number(record.stroke_count) || 0;
      }

      // Update detail cache immediately
      const cacheKey = `${this.user.id}::${qId}`;
      const prevDetail = this.detailCache.get(cacheKey);
      if (prevDetail && strokes !== undefined) {
        prevDetail.strokes = strokes;
        prevDetail.pad_height = payload.pad_height;
      }

      this.pendingPayloads.set(qId, payload);
      this.saveOfflineQueueEntry(qId, payload);

      if (this.mockMode) {
        const list = window.__QUIZ_MOCK__.attempts || [];
        const idx = list.findIndex((a) => a.user_id === payload.user_id && a.question_id === qId);
        if (idx >= 0) list[idx] = { ...list[idx], ...payload, updated_at: new Date().toISOString() };
        else list.push({ ...payload, updated_at: new Date().toISOString() });
        this.pendingPayloads.delete(qId);
        this.onStatusChange("synced", "已自動儲存");
        return;
      }

      this.onStatusChange("saving", "同步儲存中...");
      if (this.saveTimers.has(qId)) clearTimeout(this.saveTimers.get(qId));

      if (immediate) {
        this.commitAttemptPayload(qId);
      } else {
        const timer = setTimeout(() => {
          this.saveTimers.delete(qId);
          this.commitAttemptPayload(qId);
        }, 750);
        this.saveTimers.set(qId, timer);
      }
    }

    async commitAttemptPayload(qId) {
      const payload = this.pendingPayloads.get(qId);
      if (!payload || !this.client || this.mockMode) return;
      this.pendingPayloads.delete(qId);

      try {
        const { error } = await this.client
          .from("question_attempts")
          .upsert(payload, { onConflict: "user_id,question_id" });
        if (error) throw error;
        this.removeOfflineQueueEntry(qId);
        this.onStatusChange("synced", `雲端已同步：${this.profile?.display_name || ""}`);
      } catch (err) {
        // Keep in offline queue for automatic retry on reconnect
        this.saveOfflineQueueEntry(qId, payload);
        this.onStatusChange("error", "離線暫存中，恢復連線將自動同步");
      }
    }

    async flushAllPending() {
      for (const [qId, timer] of this.saveTimers.entries()) {
        clearTimeout(timer);
        this.saveTimers.delete(qId);
      }
      const keys = [...this.pendingPayloads.keys()];
      for (const qId of keys) {
        await this.commitAttemptPayload(qId);
      }
    }

    saveOfflineQueueEntry(qId, payload) {
      const q = this.readLocalJson("queue", {});
      q[qId] = payload;
      this.writeLocalJson("queue", q);
    }

    removeOfflineQueueEntry(qId) {
      const q = this.readLocalJson("queue", {});
      if (q[qId]) {
        delete q[qId];
        this.writeLocalJson("queue", q);
      }
    }

    async replayOfflineQueue() {
      if (!this.client || !this.user || this.mockMode) return;
      const q = this.readLocalJson("queue", {});
      const entries = Object.entries(q);
      if (entries.length === 0) return;

      for (const [qId, payload] of entries) {
        if (payload.user_id !== this.user.id) continue;
        try {
          const { error } = await this.client
            .from("question_attempts")
            .upsert(payload, { onConflict: "user_id,question_id" });
          if (!error) this.removeOfflineQueueEntry(qId);
        } catch (_) {}
      }
    }

    // ------------------------------------------------------------------------
    // Archive Previous Attempt to attempt_revisions & Start Clean-Canvas Retry
    // ------------------------------------------------------------------------
    async archiveAndStartRetry(question, currentRecord, { mode = "review", durationSeconds = 0 } = {}) {
      if (!question || !this.user || this.isViewingStudent()) return null;
      await this.flushAllPending();

      const qId = question.id;
      const detail = await this.loadQuestionDetail(qId);
      const nextRevNo = (detail.revisions?.length || 0) + 1;
      const revisionRow = {
        user_id: this.user.id,
        question_id: qId,
        revision_no: nextRevNo,
        mode,
        selected_options: currentRecord.selected_options || [],
        is_correct: currentRecord.is_correct ?? null,
        duration_seconds: Math.max(0, Math.round(durationSeconds || currentRecord.solve_seconds || 0)),
        opened_concept: !!currentRecord.opened_concept,
        opened_hint: !!currentRecord.opened_hint,
        strokes: Array.isArray(currentRecord.strokes) ? currentRecord.strokes : (detail.strokes || []),
        pad_height: currentRecord.pad_height || detail.pad_height || 260,
        created_at: new Date().toISOString()
      };

      if (this.mockMode) {
        window.__QUIZ_MOCK__.revisions = window.__QUIZ_MOCK__.revisions || [];
        window.__QUIZ_MOCK__.revisions.push({ id: Date.now(), ...revisionRow });
        detail.revisions.push({ id: Date.now(), ...revisionRow });
      } else {
        // Ensure parent attempt row exists so attempt_id FK can link cleanly
        const { data: attRow } = await this.client
          .from("question_attempts")
          .select("id")
          .eq("user_id", this.user.id)
          .eq("question_id", qId)
          .maybeSingle();

        const { data: inserted, error } = await this.client
          .from("attempt_revisions")
          .upsert(
            { ...revisionRow, attempt_id: attRow?.id || null },
            { onConflict: "user_id,question_id,revision_no" }
          )
          .select()
          .single();
        if (error) throw error;
        detail.revisions = [...(detail.revisions || []), inserted];
      }

      // Reset current attempt canvas while preserving bookmark/review/teacher_note/cumulative timing
      const nextAttempt = {
        ...currentRecord,
        selected_options: [],
        self_checks: [false, false, false, false],
        is_revealed: false,
        is_correct: null,
        attempt_count: nextRevNo + 1,
        opened_concept: false,
        opened_hint: false,
        strokes: [],
        has_strokes: false,
        stroke_count: 0,
        pad_height: 260
      };

      detail.strokes = [];
      detail.pad_height = 260;
      this.scheduleSaveAttempt(question, nextAttempt, { immediate: true });
      return { attempt: nextAttempt, revisions: detail.revisions };
    }

    // ------------------------------------------------------------------------
    // Teacher Single-Column Note Save (Zero Overwrite Race!)
    // ------------------------------------------------------------------------
    async saveTeacherNote(studentId, questionId, note) {
      if (!this.isTeacher()) throw new Error("僅管理員可撰寫批註");
      const clean = String(note || "");
      if (this.mockMode) {
        const list = window.__QUIZ_MOCK__.attempts || [];
        const existing = list.find((a) => a.user_id === studentId && a.question_id === questionId);
        if (existing) existing.teacher_note = clean;
        this.onStatusChange("synced", "已儲存批註");
        return true;
      }

      this.onStatusChange("saving", "儲存批註中...");
      const { error } = await this.client.rpc("save_teacher_note", {
        p_user_id: studentId,
        p_question_id: questionId,
        p_note: clean
      });
      if (error) {
        this.onStatusChange("error", "批註儲存失敗：" + error.message);
        throw error;
      }
      this.onStatusChange("synced", "已儲存批註");
      return true;
    }

    // ------------------------------------------------------------------------
    // Teacher Admin Queries & CRUD
    // ------------------------------------------------------------------------
    async fetchStudents() {
      if (this.mockMode) {
        this.students = window.__QUIZ_MOCK__.students || [];
        return this.students;
      }
      if (!this.client || !this.isTeacher()) return [];
      const { data, error } = await this.client
        .from("profiles")
        .select("id, email, display_name, role, allowed_subjects, created_at")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        this.students = data.map((s) => ({
          ...s,
          allowed_subjects: Array.isArray(s.allowed_subjects) ? s.allowed_subjects : ["elective_chem_1"]
        }));
      }
      return this.students;
    }

    async fetchAdminOverview() {
      if (!this.isTeacher()) return { students: [], attempts: [] };
      await this.fetchStudents();
      if (this.mockMode) {
        return {
          students: this.students,
          attempts: (window.__QUIZ_MOCK__.attempts || []).map(({ strokes, ...meta }) => meta)
        };
      }
      const { data, error } = await this.client
        .from("question_attempts")
        .select(ATTEMPT_META_COLS)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return { students: this.students, attempts: data || [] };
    }

    async updateStudentProfile(studentId, patch) {
      if (!this.isTeacher()) throw new Error("僅管理員可修改學員設定");
      const cleanPatch = {};
      if (typeof patch.display_name === "string") cleanPatch.display_name = patch.display_name.trim();
      if (Array.isArray(patch.allowed_subjects)) cleanPatch.allowed_subjects = patch.allowed_subjects;

      if (!this.mockMode) {
        const { error } = await this.client
          .from("profiles")
          .update(cleanPatch)
          .eq("id", studentId);
        if (error) throw error;
      }
      const target = this.students.find((s) => s.id === studentId);
      if (target) Object.assign(target, cleanPatch);
      if (this.profile && this.profile.id === studentId) Object.assign(this.profile, cleanPatch);
      return true;
    }

    async saveQuestion(qPayload) {
      if (!this.isTeacher()) throw new Error("僅管理員可編輯題目");
      const record = {
        id: qPayload.id,
        subject_id: qPayload.subject_id,
        chapter_id: qPayload.chapter_id,
        row_id: qPayload.row_id,
        legacy_chapter_id: qPayload.legacy_chapter_id || qPayload.chapter_id,
        legacy_question_no: qPayload.legacy_question_no ?? null,
        variant_label: qPayload.variant_label || "經典母題",
        label: qPayload.label || "",
        sort_order: Number(qPayload.sort_order) || 1,
        question_type: qPayload.question_type || "single_choice",
        has_visual: Boolean((qPayload.svg_markup && qPayload.svg_markup.trim()) || (qPayload.stem_html && qPayload.stem_html.includes("<table"))),
        tags: Array.isArray(qPayload.tags) ? qPayload.tags : [],
        stem_html: qPayload.stem_html || "",
        given_text: qPayload.given_text || "",
        svg_markup: qPayload.svg_markup || "",
        options: Array.isArray(qPayload.options) ? qPayload.options : [],
        answer_text: qPayload.answer_text || "",
        answer_keys: Array.isArray(qPayload.answer_keys) ? qPayload.answer_keys : [],
        solution: qPayload.solution || {},
        is_active: qPayload.is_active !== false,
        version: (Number(qPayload.version) || 1) + 1
      };

      if (this.mockMode) {
        const qs = window.__QUIZ_MOCK__.bundle.questions;
        const idx = qs.findIndex((x) => x.id === record.id);
        if (idx >= 0) qs[idx] = { ...qs[idx], ...record };
        else qs.push(record);
        this.hydrateCatalog(window.__QUIZ_MOCK__.bundle);
        return record;
      }

      const { data, error } = await this.client
        .from("questions")
        .upsert(record, { onConflict: "id" })
        .select()
        .single();
      if (error) throw error;
      await this.loadCatalog(true);
      return data;
    }

    async setQuestionActive(questionId, isActive) {
      if (!this.isTeacher()) throw new Error("僅管理員可調整題目狀態");
      if (this.mockMode) {
        const q = window.__QUIZ_MOCK__.bundle.questions.find((x) => x.id === questionId);
        if (q) q.is_active = !!isActive;
        this.hydrateCatalog(window.__QUIZ_MOCK__.bundle);
        return true;
      }
      const { error } = await this.client
        .from("questions")
        .update({ is_active: !!isActive })
        .eq("id", questionId);
      if (error) throw error;
      await this.loadCatalog(true);
      return true;
    }

    async importSeedBundle(bundle) {
      if (!this.isTeacher()) throw new Error("僅管理員可匯入題庫");
      if (!bundle || !Array.isArray(bundle.subjects) || !Array.isArray(bundle.questions)) {
        throw new Error("JSON 格式不正確，須包含 subjects / chapters / concept_rows / questions");
      }

      if (this.mockMode) {
        window.__QUIZ_MOCK__.bundle = bundle;
        this.hydrateCatalog(bundle);
        return { questions: bundle.questions.length, migrated: 0 };
      }

      const steps = [
        { table: "subjects", rows: bundle.subjects },
        { table: "chapters", rows: bundle.chapters || [] },
        { table: "concept_rows", rows: bundle.concept_rows || [] },
        { table: "questions", rows: bundle.questions }
      ];

      for (const st of steps) {
        if (!st.rows.length) continue;
        // Chunk questions in batches of 25 to avoid request size limits
        const chunkSize = 25;
        for (let i = 0; i < st.rows.length; i += chunkSize) {
          const chunk = st.rows.slice(i, i + chunkSize);
          const { error } = await this.client
            .from(st.table)
            .upsert(chunk, { onConflict: "id" });
          if (error) throw new Error(`匯入 ${st.table} 失敗：${error.message}`);
        }
      }

      // Safely migrate any legacy chem_attempts rows
      let migrated = 0;
      try {
        const { data } = await this.client.rpc("migrate_legacy_attempts");
        migrated = Number(data) || 0;
      } catch (_) {}

      await this.loadCatalog(true);
      return { questions: bundle.questions.length, migrated };
    }

    exportCatalogBundle() {
      return {
        schema_version: 4,
        exported_at: new Date().toISOString(),
        subjects: this.catalog.subjects.map(({ chapters, ...s }) => s),
        chapters: this.catalog.chapters.map(({ rows, questions, ...c }) => c),
        concept_rows: this.catalog.conceptRows.map(({ questions, ...r }) => r),
        questions: this.catalog.questions
      };
    }
  }

  window.SyncManager = SyncManager;
})();
