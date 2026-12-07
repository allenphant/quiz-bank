/**
 * Supabase Auth & Sync Bridge (with seamless localStorage fallback when unconfigured)
 * - Public GitHub Pages safe: uses ONLY SUPABASE_URL + anon key with strict RLS
 * - Supports Student mode (auto-save attempts + vector strokes) & Teacher Review mode (inspect students + save teacher_note)
 */
(function () {
  const LOCAL_STORAGE_KEY = "chem_tutor_local_attempts_v1";

  class SyncManager {
    constructor() {
      const cfg = window.CHEM_CONFIG || {};
      this.configured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
      this.client = this.configured
        ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
        : null;
      this.user = null;
      this.profile = null; // { id, email, display_name, role }
      this.students = [];
      this.viewingStudentId = null; // null => own attempts
      this.saveTimers = new Map();
      this.onStatusChange = () => {};
    }

    isTeacher() {
      return this.profile && this.profile.role === "teacher";
    }

    isViewingStudent() {
      return this.isTeacher() && this.viewingStudentId && this.viewingStudentId !== this.user?.id;
    }

    async init() {
      if (!this.configured) {
        this.onStatusChange("local", "本機暫存模式（未連雲端）");
        return { mode: "local" };
      }

      const { data: { session } } = await this.client.auth.getSession();
      if (session && session.user) {
        await this.hydrateUser(session.user);
        return { mode: "cloud", user: this.user, profile: this.profile };
      }

      this.onStatusChange("guest", "未登入（本機暫存）");
      return { mode: "guest" };
    }

    async hydrateUser(user) {
      this.user = user;
      const { data: prof } = await this.client
        .from("profiles")
        .select("id, email, display_name, role")
        .eq("id", user.id)
        .maybeSingle();

      this.profile = prof || {
        id: user.id,
        email: user.email || "",
        display_name: (user.email || "").split("@")[0],
        role: "student"
      };

      if (this.profile.role === "teacher") {
        await this.fetchStudents();
      }
      this.onStatusChange("synced", `雲端同步中：${this.profile.display_name || this.profile.email}`);
    }

    async fetchStudents() {
      if (!this.client || !this.isTeacher()) return [];
      const { data, error } = await this.client
        .from("profiles")
        .select("id, email, display_name, role, created_at")
        .order("created_at", { ascending: true });
      if (!error && Array.isArray(data)) {
        this.students = data;
      }
      return this.students;
    }

    async fetchTeacherOverview() {
      if (!this.client || !this.isTeacher()) return { students: [], rows: [] };
      await this.fetchStudents();
      const { data, error } = await this.client
        .from("chem_attempts")
        .select("user_id, chapter_id, question_no, selected_options, is_revealed, is_correct, strokes, updated_at");
      if (error) throw error;
      return { students: this.students, rows: data || [] };
    }

    async updateStudentDisplayName(studentId, displayName) {
      if (!this.client || !this.isTeacher()) {
        throw new Error("僅管理員帳號可修改學員名稱");
      }
      const clean = displayName.trim();
      const { error } = await this.client
        .from("profiles")
        .update({ display_name: clean })
        .eq("id", studentId);
      if (error) throw error;
      const target = this.students.find((s) => s.id === studentId);
      if (target) target.display_name = clean;
      if (this.profile && this.profile.id === studentId) this.profile.display_name = clean;
      return true;
    }

    async signIn(email, password) {
      if (!this.client) {
        throw new Error("尚未在 js/config.js 填入 Supabase 連線資訊");
      }
      const { data, error } = await this.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await this.hydrateUser(data.user);
      return this.profile;
    }

    async signOut() {
      if (this.client) {
        await this.client.auth.signOut();
      }
      this.user = null;
      this.profile = null;
      this.students = [];
      this.viewingStudentId = null;
      this.onStatusChange("guest", "已登出（本機暫存）");
    }

    loadLocalMap() {
      try {
        return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "{}");
      } catch (_) {
        return {};
      }
    }

    saveLocalRecord(key, record) {
      const all = this.loadLocalMap();
      all[key] = record;
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(all));
      } catch (_) {}
    }

    async loadAllAttempts() {
      const targetUserId = this.viewingStudentId || this.user?.id;
      if (this.client && targetUserId) {
        const { data, error } = await this.client
          .from("chem_attempts")
          .select("*")
          .eq("user_id", targetUserId);
        if (error) {
          this.onStatusChange("error", "讀取失敗：" + error.message);
          return {};
        }
        const map = {};
        for (const row of data || []) {
          map[`${row.chapter_id}::${row.question_no}`] = row;
        }
        const who = this.isViewingStudent()
          ? (this.students.find((s) => s.id === targetUserId)?.display_name || "學生")
          : (this.profile?.display_name || "已登入");
        this.onStatusChange("synced", this.isViewingStudent() ? `老師檢視：${who}` : `雲端已同步：${who}`);
        return map;
      }
      return this.loadLocalMap();
    }

    async loadChapterAttempts(chapterId) {
      const targetUserId = this.viewingStudentId || this.user?.id;
      if (this.client && targetUserId) {
        this.onStatusChange("saving", "載入雲端紀錄中...");
        const { data, error } = await this.client
          .from("chem_attempts")
          .select("*")
          .eq("user_id", targetUserId)
          .eq("chapter_id", chapterId);

        if (error) {
          this.onStatusChange("error", "讀取失敗：" + error.message);
          return {};
        }

        const map = {};
        for (const row of data || []) {
          map[`${row.chapter_id}::${row.question_no}`] = row;
        }
        const who = this.isViewingStudent()
          ? (this.students.find((s) => s.id === targetUserId)?.display_name || "學生")
          : (this.profile?.display_name || "已登入");
        this.onStatusChange("synced", this.isViewingStudent() ? `老師檢視：${who}` : `雲端已同步：${who}`);
        return map;
      }

      // Offline / guest local fallback
      const localAll = this.loadLocalMap();
      const map = {};
      for (const [k, v] of Object.entries(localAll)) {
        if (k.startsWith(`${chapterId}::`)) map[k] = v;
      }
      return map;
    }

    scheduleSave(chapterId, questionNo, record) {
      const key = `${chapterId}::${questionNo}`;
      const payload = {
        chapter_id: chapterId,
        question_no: questionNo,
        selected_options: record.selected_options || [],
        self_checks: record.self_checks || [false, false, false, false],
        is_revealed: !!record.is_revealed,
        is_correct: record.is_correct ?? null,
        strokes: record.strokes || [],
        pad_height: record.pad_height || 260,
        teacher_note: record.teacher_note || ""
      };

      if (!this.isViewingStudent()) {
        this.saveLocalRecord(key, payload);
      }

      if (!this.client || !this.user) {
        this.onStatusChange(this.configured ? "guest" : "local", this.configured ? "已存於本機（登入可同步）" : "已存於本機瀏覽器");
        return;
      }

      this.onStatusChange("saving", "同步儲存中...");
      if (this.saveTimers.has(key)) clearTimeout(this.saveTimers.get(key));

      const timer = setTimeout(async () => {
        this.saveTimers.delete(key);
        try {
          if (this.isViewingStudent()) {
            // Teacher updating teacher_note on a student's attempt
            const { error } = await this.client
              .from("chem_attempts")
              .upsert(
                { ...payload, user_id: this.viewingStudentId },
                { onConflict: "user_id,chapter_id,question_no" }
              );
            if (error) throw error;
            const stu = this.students.find((s) => s.id === this.viewingStudentId);
            this.onStatusChange("synced", `已儲存老師批註（${stu?.display_name || "學生"}）`);
          } else {
            const { error } = await this.client
              .from("chem_attempts")
              .upsert(
                { ...payload, user_id: this.user.id },
                { onConflict: "user_id,chapter_id,question_no" }
              );
            if (error) throw error;
            this.onStatusChange("synced", `雲端已同步：${this.profile?.display_name || this.user.email}`);
          }
        } catch (err) {
          this.onStatusChange("error", "雲端同步失敗（本機已保留）");
          console.error("Supabase save error:", err);
        }
      }, 850);

      this.saveTimers.set(key, timer);
    }
  }

  window.SyncManager = SyncManager;
})();
