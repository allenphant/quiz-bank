/**
 * Offline-First Supabase Auth, Catalog, Attempt Metadata, Lazy Detail & Revision Sync Manager
 * - Uses high-capacity IndexedDB (window.OfflineStore) for session, catalog, strokes, revisions & queues
 * - Real-time online/offline detection with automatic queue replay on reconnect
 * - Guards all online-only operations (login, logout, refresh, teacher notes, admin CRUD)
 * - Background 2-query warmOfflineCache() downloads all student strokes & revisions for full Airplane Mode study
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

  // Added by supabase/migrations/20261211_feedback_and_activity.sql. Asked for only
  // while the database has them: before that SQL runs, lists load without them.
  const FEEDBACK_META_COLS = "teacher_feedback_at, feedback_seen_at, student_updated_at";

  function isMissingFeedbackColsError(err) {
    if (!err) return false;
    const text = `${err.code || ""} ${err.message || ""} ${err.details || ""}`;
    return /42703|PGRST204/.test(text) && /teacher_feedback_at|feedback_seen_at|student_updated_at/.test(text);
  }

  // Supabase Realtime drops a broadcast bigger than the plan's message limit
  // (256 KB on the free plan) with no error, so ink above this is sent in parts.
  const REALTIME_MAX_PAYLOAD_CHARS = 200000;

  // Supabase's REST API (PostgREST) returns at most `max_rows` rows per request
  // (1000 by default) and silently drops the rest. Every list query that can
  // grow past that goes through fetchAllPages(), which walks .range() pages until
  // a short page comes back. PAGE_SIZE must not exceed the project's API
  // "Max rows" setting, or paging stops after the first page.
  const PAGE_SIZE = 1000;
  // Whole questions are 6 to 8 KB each (stem, figures, 詳解), so they come 100 at a time.
  const QUESTION_BATCH = 100;

  // buildQuery must return a fresh, fully ordered query builder on every call
  // (builders are single-use), ending with a unique tie-breaker such as id so
  // rows can't shift between pages.
  async function fetchAllPages(buildQuery, { pageSize = PAGE_SIZE, maxPages = 500 } = {}) {
    const rows = [];
    for (let page = 0; page < maxPages; page++) {
      const from = page * pageSize;
      const { data, error } = await buildQuery().range(from, from + pageSize - 1);
      if (error) return { data: null, error };
      const batch = Array.isArray(data) ? data : [];
      for (const row of batch) rows.push(row);
      if (batch.length < pageSize) break;
    }
    return { data: rows, error: null };
  }

  // Newest-first by updated_at, for lists that were paged by id. Paging directly by
  // updated_at would skip rows that get updated while the pages are being read.
  function toEpochMs(ts) {
    // Postgres sends microseconds (".123456"); older Safari only parses up to 3 digits.
    const t = String(ts || "").replace(/(\.\d{3})\d+/, "$1");
    return Date.parse(t) || 0;
  }

  function sortByUpdatedDesc(rows) {
    return (rows || []).sort((a, b) => {
      const ta = toEpochMs(a?.updated_at);
      const tb = toEpochMs(b?.updated_at);
      if (tb !== ta) return tb - ta;
      return (Number(b?.id) || 0) - (Number(a?.id) || 0);
    });
  }

  // "2026.12.08.94" vs "2026.12.08.101": compare part by part as numbers.
  function compareAppVersions(a, b) {
    const pa = String(a || "").split(".").map((x) => Number(x) || 0);
    const pb = String(b || "").split(".").map((x) => Number(x) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  function isLikelyNetworkError(err) {
    if (!err) return false;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    const msg = String(err.message || err || "").toLowerCase();
    return (
      msg.includes("failed to fetch")
      || msg.includes("networkerror")
      || msg.includes("load failed")
      || msg.includes("network request failed")
      || msg.includes("offline")
      || msg.includes("err_internet_disconnected")
      || msg.includes("abort")
    );
  }

  // Newest first by the day it was earned (back-filled tokens carry their original day), then by id.
  function sortTokenLedger(rows) {
    return (rows || []).slice().sort((a, b) => {
      const da = String(a.created_on || ""), db = String(b.created_on || "");
      if (da !== db) return da < db ? 1 : -1;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }

  function isMissingTableError(err) {
    if (!err) return false;
    const code = String(err.code || "");
    const msg = String(err.message || err.details || err || "").toLowerCase();
    return (
      code === "42P01"
      || code === "PGRST205"
      || err.status === 404
      || msg.includes("does not exist")
      || msg.includes("could not find the table")
      || msg.includes("schema cache")
    );
  }

  // fetch for the Supabase client with a time limit. On classroom Wi-Fi that is
  // connected but passes nothing, a request could hang for minutes: the app stayed on
  // its loading screen or login spinner, and the uploads of that question queued up
  // behind it. The limit covers waiting for the server's answer to start, plus time to
  // send the body (about 50 KB/s), so large ink uploads on slow Wi-Fi still get through.
  // An aborted request counts as a network error, so the save is kept and retried.
  const FETCH_WAIT_MS = 20000;
  function timedFetch(input, init = {}) {
    const ctrl = new AbortController();
    const outer = init && init.signal;
    if (outer) {
      if (outer.aborted) ctrl.abort();
      else outer.addEventListener("abort", () => ctrl.abort(), { once: true });
    }
    const body = init && init.body;
    const bodyLen = typeof body === "string" ? body.length : (body && body.size) || 0;
    const timer = setTimeout(() => ctrl.abort(), FETCH_WAIT_MS + Math.round(bodyLen / 50));
    return fetch(input, { ...init, signal: ctrl.signal }).finally(() => clearTimeout(timer));
  }

  class SyncManager {
    constructor() {
      const cfg = window.CHEM_CONFIG || {};
      this.mockMode = Boolean(window.__QUIZ_MOCK__);
      this.configured = this.mockMode || Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
      this.client = (!this.mockMode && this.configured)
        ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { global: { fetch: timedFetch } })
        : null;
      this.store = window.OfflineStore || null;

      this.user = null;
      this.profile = null;
      this.students = [];
      this.viewingStudentId = null;

      this.catalog = {
        loaded: false,
        subjects: [],
        chapters: [],
        conceptRows: [],
        questions: [],
        activeQuestions: [],
        allActiveQuestions: [],
        mockExams: [],
        bySubjectId: new Map(),
        byChapterId: new Map(),
        byRowId: new Map(),
        byQuestionId: new Map(),
        byMockExamId: new Map()
      };

      this.detailCache = new Map();
      this.saveTimers = new Map();
      // Answers changed on this device and not yet confirmed by the cloud, per question. Only the
      // change itself is kept and sent (js/attempt_merge.js), never this device's whole copy, so a
      // device that was left open for hours can't put its old answer over a newer one.
      this.pendingPayloads = new Map();
      this.sendingAttempts = new Map();
      // Each record the app holds -> its content when it was last loaded or saved here.
      this._recordSeen = new WeakMap();
      // qId -> the record the app is editing, and the cloud's row as last read or written.
      this._recordOf = new Map();
      this._shownAttempts = new Map(); // qId -> what this device shows for it (no ink), for the saved list
      this._cloudRows = new Map();
      this._cloudListRead = false;
      // qId -> { at, keys }: the strokes this device started from. at = the cloud row's
      // updated_at they were read at, null when the cloud's ink has moved on since.
      this._inkSeen = new Map();
      this._queueWrites = new Map();
      this._adoptedQueue = new Set();
      // (qId, { answer, ink }) => void: another device's newer answer replaced this one's.
      this.onAttemptReplaced = () => {};
      this.attemptSeq = new Map();
      this.examSaveTimers = new Map();
      // 模擬考卷: the same rule as for answers (js/exam_merge.js). Per client_session_id: the change
      // not sent yet, the one on its way, the paper object the app is editing, and the cloud's
      // paper as last read or written.
      this.pendingExamPayloads = new Map();
      this.sendingExams = new Map();
      this._examRecordOf = new Map();
      this._cloudExams = new Map();
      this._examSeen = new WeakMap();   // paper object -> ExamMerge.remember() when loaded or saved
      this._examInkKeys = new WeakMap(); // saved ink entry -> its stroke keys
      // Marks a paper from its answers: (examId, itemResults) => { item_results, ..._score }. Set by js/mock_exam.js.
      this.gradeExamPaper = null;
      // (cid) => void: another device's answers or ink came into the open paper.
      this.onExamReplaced = () => {};
      // Write-ahead: every save is put in the IndexedDB pending queue BEFORE it is
      // uploaded, and leaves the queue only after the upload succeeds. If the app is
      // closed mid-upload, the next start re-sends it instead of loading an older
      // cloud copy. Keys of uploads still in flight in this session ("a::qid",
      // "e::cid") are left out of the pending count so the banner doesn't flash.
      this.writeAheadKeys = new Set();
      this._walWrites = new Map();
      // One upload at a time per question / exam paper ("a::qid", "e::cid"), in the order
      // they were started. Without this, on slow Wi-Fi an older save (or the offline
      // queue being replayed) could reach the server after a newer one and replace it.
      this._uploadChains = new Map();
      this.pendingCount = 0;
      this.replaying = false;
      this.lastSyncError = null;
      this.retryTimer = null;
      this.retryCount = 0;
      this.onlineSettleTimer = null;
      this.offlineReady = false;
      this.isOnline = typeof navigator !== "undefined" ? navigator.onLine !== false : true;

      // 教學區: its list, contents and ink (js/lesson_sync.js).
      this.lessons = window.LessonSync ? new window.LessonSync(this) : null;

      this.onStatusChange = () => {};
      this.onBeforeCatalogSwap = null;
      // Fast start: page drawn from this device's copy until the background refresh ends.
      this.fastBoot = false;
      this.revalidatePromise = null;
      this.onConnectivityChange = () => {};
      this.onGuardBlocked = () => {};
      // (clientSessionId) => void: the cloud says this exam was already handed in
      // (on another tablet or an old tab) while this device still has it in progress.
      this.onExamSubmittedElsewhere = () => {};
      this.examsSubmittedElsewhere = new Set();
      this.onRealtimeEvent = () => {};
      this.onRealtimeStateChange = () => {};
      // Called when another device appears in the room (or we rejoin), so the app can
      // resend its current ink: anything drawn while the peer was away is not lost.
      this.onRealtimePeerJoined = () => {};
      this._realtimePeerKeys = new Set();
      this._peerJoinTimer = 0;
      this._inkChunkBuffers = new Map();

      this.realtimeClientId = "cli_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
      this.realtimeChannel = null;
      this.realtimeRoomStudentId = null;
      this.realtimeDesiredStudentId = null;
      this.realtimeStatus = "disconnected";
      this.realtimePeerOnline = false;
      this.realtimePeerNames = [];
      this._laserBuffer = null;
      this._laserFlushTimer = 0;

      window.addEventListener("online", () => this.handleOnlineEvent());
      window.addEventListener("offline", () => this.handleOfflineEvent());
      window.addEventListener("pagehide", () => this.flushAllPending());
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
          this.flushAllPending();
        } else if (typeof navigator === "undefined" || navigator.onLine !== false) {
          this.isOnline = true;
          if (this.pendingCount > 0 && !this.replaying) {
            this.replayOfflineQueue({ manual: false });
          }
          if (this.realtimeDesiredStudentId && this.realtimeStatus === "disconnected") {
            this.connectClassroomRealtime(this.realtimeDesiredStudentId);
          }
        }
      });
    }

    // ------------------------------------------------------------------------
    // Connectivity Detection & Online-Only Action Guard
    // ------------------------------------------------------------------------
    checkOnline() {
      // A required update is under way (js/app.js): this old copy keeps every save on the device.
      if (this.uploadsHeld) return false;
      if (this.mockMode && window.__QUIZ_MOCK__?.forceOffline) {
        return false;
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return false;
      }
      return this.isOnline;
    }

    requireOnline(actionLabel = "此操作") {
      if (typeof navigator !== "undefined" && navigator.onLine !== false && !(this.mockMode && window.__QUIZ_MOCK__?.forceOffline)) {
        this.isOnline = true;
      }
      if (this.checkOnline()) return true;
      const msg = `目前處於離線狀態，「${actionLabel}」需要網路連線才能執行`;
      this.onGuardBlocked(msg);
      return false;
    }

    formatSyncError(err) {
      if (!err) return "未知錯誤";
      const code = String(err.code || "");
      const status = Number(err.status || 0);
      const msg = String(err.message || err || "");
      if (isLikelyNetworkError(err)) return "網路尚未穩定，稍後將重試";
      // Only real sign-in problems count as an expired login. A message that merely
      // names the mock_exam_sessions table is not one.
      if (status === 401 || /jwt|auth session|refresh token|session (?:expired|not found|missing)/i.test(msg)) {
        this.authExpired = true;
        return "登入已過期，請重新輸入密碼後同步";
      }
      if (code === "42501") return "沒有權限存這筆資料，請告訴老師 (42501)";
      if (code === "42P01" || code === "PGRST205") return `雲端資料表尚未建立，請告訴老師 (${code})`;
      // Students see this line; keep the code for the teacher, not the English text.
      try { console.warn("[sync] save refused", code || status, msg); } catch (_) {}
      return `雲端沒有收下，請告訴老師${code ? ` (${code})` : status ? ` (${status})` : ""}`;
    }

    emitConnectivity(extra = {}) {
      const online = this.checkOnline();
      this.onConnectivityChange({
        online,
        pendingCount: this.pendingCount,
        replaying: this.replaying,
        lastSyncError: this.lastSyncError,
        authExpired: Boolean(this.authExpired && this.pendingCount > 0),
        offlineReady: this.offlineReady,
        ...extra
      });
      if (!online) {
        const suffix = this.pendingCount > 0 ? `・待同步 ${this.pendingCount} 筆` : "（可正常離線作答）";
        this.onStatusChange("offline", `離線模式${suffix}`);
      } else if (this.replaying) {
        this.onStatusChange("saving", `同步中 (${this.pendingCount})...`);
      } else if (this.pendingCount > 0 && this.lastSyncError) {
        this.onStatusChange("error", `同步受阻 (${this.pendingCount})`);
      } else if (this.pendingCount > 0) {
        this.onStatusChange("saving", `待同步 ${this.pendingCount} 筆`);
      } else if (this.user) {
        this.onStatusChange("synced", `雲端已同步：${this.profile?.display_name || this.profile?.email || ""}`);
      }
    }

    async refreshPendingCount() {
      if (!this.store || !this.user) {
        this.pendingCount = 0;
        this.lastSyncError = null;
        this.emitConnectivity();
        return 0;
      }
      await this.lessons?.ready();
      if (!this.user) return 0;
      const stored = await this.store.countPending(this.user.id);
      this.pendingCount = Math.max(0, stored - this.writeAheadKeys.size) + this.teacherInkPendingCount() + (this.lessons?.pendingCount() || 0);
      if (this.pendingCount === 0) {
        this.lastSyncError = null;
        this.retryCount = 0;
      }
      this.emitConnectivity();
      return this.pendingCount;
    }

    cancelRetryTimers() {
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      if (this.onlineSettleTimer) {
        clearTimeout(this.onlineSettleTimer);
        this.onlineSettleTimer = null;
      }
    }

    handleOfflineEvent() {
      this.cancelRetryTimers();
      this.isOnline = false;
      this.lastSyncError = null;
      this.retryCount = 0;
      this.disconnectClassroomRealtime({ keepDesired: true });
      this.emitConnectivity();
    }

    handleOnlineEvent() {
      this.cancelRetryTimers();
      this.isOnline = true;
      this.lastSyncError = null;
      this.retryCount = 0;
      this.emitConnectivity();
      if (!this.user) return;
      // Wait briefly on iPadOS / mobile browsers so Wi-Fi DNS & TLS stabilize before replaying
      const delayMs = this.mockMode ? 30 : 800;
      this.onlineSettleTimer = setTimeout(() => {
        this.onlineSettleTimer = null;
        if (this.checkOnline() && this.user) {
          this.replayOfflineQueue({ manual: false });
          this.reportAppClient();
          if (this.realtimeDesiredStudentId) {
            this.connectClassroomRealtime(this.realtimeDesiredStudentId);
          }
        }
      }, delayMs);
    }

    // Keeps trying while the device says it has a network (Wi-Fi that drops in and out
    // never fires an "offline" event). It used to stop after 3 tries (~17 s), after which
    // the app stayed in offline mode and nothing uploaded until the student switched apps.
    scheduleReplayRetry() {
      if (this.retryTimer) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const delays = [2000, 5000, 10000, 20000, 30000];
      const wait = delays[Math.min(this.retryCount, delays.length - 1)];
      this.retryCount += 1;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        if (typeof navigator !== "undefined" && navigator.onLine === false) return;
        if (!this.user) return;
        if (this.replaying) {
          this.scheduleReplayRetry();
          return;
        }
        this.isOnline = true;
        this.replayOfflineQueue({ manual: false });
      }, wait);
    }

    async ensureFreshSession() {
      if (this.mockMode || !this.client) return true;
      try {
        const { data, error } = await this.client.auth.getSession();
        if (error) throw error;
        const sess = data?.session;
        if (!sess) {
          const { data: refData, error: refErr } = await this.client.auth.refreshSession();
          if (refErr || !refData?.session) return false;
          return true;
        }
        const expMs = (sess.expires_at || 0) * 1000;
        if (expMs > 0 && expMs - Date.now() < 60000) {
          await this.client.auth.refreshSession();
        }
        return true;
      } catch (err) {
        if (isLikelyNetworkError(err)) throw err;
        return false;
      }
    }

    async clearAllPendingQueue() {
      if (!this.store || !this.user) return;
      this.cancelRetryTimers();
      this.writeAheadKeys.clear();
      this.pendingPayloads.clear();
      this.pendingExamPayloads.clear();
      const uid = this.user.id;
      const [atts, revs, exams] = await Promise.all([
        this.store.getPendingAttempts(uid),
        this.store.getPendingRevisions(uid),
        this.store.getPendingExamSessions(uid)
      ]);
      for (const e of atts) await this.store.delPendingAttempt(uid, e.value?.question_id || e.key.split("::")[1]);
      for (const e of revs) await this.store.delPendingRevision(e.key);
      for (const e of exams) await this.store.delPendingExamSession(uid, e.value?.client_session_id || e.key.split("::")[1]);
      if (this.isTeacher()) {
        this._teacherInkQueue = {};
        this.writeTeacherInkQueue();
      }
      await this.lessons?.dropPending();
      this.lastSyncError = null;
      this.retryCount = 0;
      await this.refreshPendingCount();
    }

    isTeacher() {
      return this.profile && this.profile.role === "teacher";
    }

    isViewingStudent() {
      return this.isTeacher() && Boolean(this.viewingStudentId);
    }

    getTargetUserId() {
      if (this.isViewingStudent()) return this.viewingStudentId;
      return this.user ? this.user.id : null;
    }

    cacheKey(suffix) {
      const uid = this.user ? this.user.id : "anon";
      return `chem_quiz_v4::${uid}::${suffix}`;
    }

    readLocalJson(suffix, fallback = null) {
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

    // ------------------------------------------------------------------------
    // Boot & Auth (Supports Offline Auto-Resume from Cached Session)
    // ------------------------------------------------------------------------
    async init() {
      this.isOnline = typeof navigator !== "undefined" ? navigator.onLine !== false : true;

      if (this.mockMode) {
        const mock = window.__QUIZ_MOCK__;
        this.user = mock.user;
        this.profile = mock.profile;
        this.students = mock.students || [];
        await this.store?.setKV("last_auth_session", { user: this.user, profile: this.profile, savedAt: Date.now() });
        this.hydrateCatalog(mock.bundle);
        await this.saveCatalogCopy(mock.bundle);
        this.offlineReady = true;
        await this.refreshPendingCount();
        return { mode: "cloud", user: this.user, profile: this.profile };
      }

      if (!this.configured) {
        this.onStatusChange("error", "尚未設定 Supabase 連線資訊");
        return { mode: "unconfigured" };
      }

      // If starting completely offline, immediately resume from cached session + IndexedDB catalog!
      if (!this.checkOnline()) {
        const restored = await this.tryOfflineBoot();
        if (restored) return restored;
        this.emitConnectivity();
        return { mode: "guest" };
      }

      try {
        const sessionRes = await Promise.race([
          this.client.auth.getSession(),
          new Promise((_, reject) => setTimeout(() => reject(new Error("offline timeout")), 6000))
        ]);
        if (sessionRes?.error && isLikelyNetworkError(sessionRes.error)) {
          throw sessionRes.error;
        }
        const session = sessionRes?.data?.session;
        if (session && session.user) {
          const fast = await this.tryFastBoot(session.user);
          if (fast) return fast;
          await this.hydrateUser(session.user);
          return { mode: "cloud", user: this.user, profile: this.profile };
        }
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          const restored = await this.tryOfflineBoot();
          if (restored) return restored;
        }
      }

      this.onStatusChange("guest", "請登入帳號");
      return { mode: "guest" };
    }

    // Fast start: show this account's subjects, chapters, questions and progress from the
    // copy saved on this device, then refresh everything from the server in the background
    // (revalidateAfterFastBoot). Only a copy saved for this same account is used, and the
    // refresh replaces it completely, so a question that was withdrawn disappears.
    async tryFastBoot(user) {
      if (!this.store || !user?.id) return null;
      try {
        const [saved, bundle, meta] = await Promise.all([
          this.store.getKV("last_auth_session"),
          this.readCatalogCopy(),
          this.store.getKV(`attempts_meta::${user.id}`)
        ]);
        if (!saved?.profile || saved.user?.id !== user.id) return null;
        if (!bundle || bundle.owner !== user.id || !meta) return null;
        this.user = user;
        this.profile = { ...saved.profile };
        if (this.profile.allowed_subjects !== null && !Array.isArray(this.profile.allowed_subjects)) {
          this.profile.allowed_subjects = null;
        }
        this.hydrateCatalog(bundle);
        this._catalogRaw = bundle;
        this.offlineReady = true;
        this.fastBoot = true;
        await this.refreshPendingCount();
        return { mode: "cloud", user: this.user, profile: this.profile, fast: true };
      } catch (_) {
        return null;
      }
    }

    revalidateAfterFastBoot() {
      if (!this.fastBoot || !this.user) return Promise.resolve(false);
      if (this.revalidatePromise) return this.revalidatePromise;
      const uid = this.user.id;
      this.revalidatePromise = (async () => {
        try {
          await this.hydrateUser(this.user, { forceCatalog: true });
          return this.user?.id === uid;
        } catch (err) {
          try { console.warn("[sync] background refresh failed", err); } catch (_) {}
          return false;
        } finally {
          this.fastBoot = false;
          this.revalidatePromise = null;
        }
      })();
      return this.revalidatePromise;
    }

    async tryOfflineBoot() {
      if (!this.store) return null;
      const saved = await this.store.getKV("last_auth_session");
      const savedBundle = await this.readCatalogCopy();
      if (!saved?.user || !savedBundle) return null;
      if (savedBundle.owner && savedBundle.owner !== saved.user.id) return null;

      this.user = saved.user;
      this.profile = saved.profile || {
        id: saved.user.id,
        email: saved.user.email || "",
        display_name: (saved.user.email || "").split("@")[0],
        role: "student",
        // null = show whatever subjects the saved bundle holds (the server only sent allowed ones)
        allowed_subjects: null
      };
      this.hydrateCatalog(savedBundle);
      this.offlineReady = true;
      await this.refreshPendingCount();
      return { mode: "offline", user: this.user, profile: this.profile };
    }

    async hydrateUser(user, { forceCatalog = false } = {}) {
      this.user = user;
      let prof = null;
      try {
        const { data, error } = await this.client
          .from("profiles")
          .select("id, email, display_name, role, allowed_subjects, created_at")
          .eq("id", user.id)
          .maybeSingle();
        if (error) throw error;
        prof = data;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          const saved = await this.store?.getKV("last_auth_session");
          if (saved?.user?.id === user.id && saved.profile) {
            prof = saved.profile;
          }
        }
      }

      this.profile = prof || {
        id: user.id,
        email: user.email || "",
        display_name: (user.email || "").split("@")[0],
        role: "student",
        // Profile unreadable: null = show the subjects the server lets this account read (RLS)
        allowed_subjects: null
      };
      if (this.profile.allowed_subjects !== null && !Array.isArray(this.profile.allowed_subjects)) {
        this.profile.allowed_subjects = null;
      }

      await this.store?.setKV("last_auth_session", {
        user: { id: user.id, email: user.email || "" },
        profile: this.profile,
        savedAt: Date.now()
      });

      if (this.profile.role === "teacher" && this.checkOnline()) {
        try {
          await this.fetchStudents();
        } catch (_) {}
      }

      await this.loadCatalog(forceCatalog);
      await this.refreshPendingCount();

      if (this.checkOnline()) {
        await this.replayOfflineQueue();
        // Background warm-up: download all student strokes & revisions into IndexedDB for Airplane Mode!
        if (!this.isTeacher()) {
          this.warmOfflineCache().catch(() => {});
        }
      }
      this.emitConnectivity();
    }

    async signIn(email, password) {
      if (!this.requireOnline("登入帳號")) {
        throw new Error("目前處於離線狀態，請連線網路後再登入帳號");
      }
      if (this.mockMode) {
        await this.init();
        return this.profile;
      }
      if (!this.client) throw new Error("尚未設定 Supabase 連線資訊");
      const { data, error } = await this.client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      this.isOnline = true;
      await this.hydrateUser(data.user);
      return this.profile;
    }

    // Login expired while work is still queued: sign in again as the SAME account
    // (password only), keep the queue, then upload it. Never clears anything.
    async reauthenticate(password) {
      const email = this.user?.email || this.profile?.email;
      if (!email) throw new Error("找不到目前登入的帳號，請重新整理頁面");
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("目前處於離線狀態，請連線網路後再試");
      }
      if (!this.mockMode && this.client) {
        const prevId = this.user?.id;
        const { data, error } = await this.client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (prevId && data?.user?.id && data.user.id !== prevId) {
          await this.client.auth.signOut();
          throw new Error("登入的帳號和原本的不同，已取消");
        }
      }
      this.authExpired = false;
      this.lastSyncError = null;
      this.isOnline = true;
      this.retryCount = 0;
      await this.replayOfflineQueue({ manual: true });
      return true;
    }

    async signOut() {
      if (typeof navigator !== "undefined" && navigator.onLine !== false && !(this.mockMode && window.__QUIZ_MOCK__?.forceOffline)) {
        this.isOnline = true;
      }
      if (!this.checkOnline()) {
        const msg = this.pendingCount > 0
          ? `目前處於離線且有 ${this.pendingCount} 筆作答尚未上傳雲端，請恢復連線同步後再登出`
          : "目前處於離線狀態，需連線網路才能安全登出帳號";
        this.onGuardBlocked(msg);
        return false;
      }
      this.cancelRetryTimers();
      this.disconnectClassroomRealtime();
      await this.flushAllPending();
      await this.replayOfflineQueue({ manual: true });
      if (this.pendingCount > 0) {
        this.onGuardBlocked(`仍有 ${this.pendingCount} 筆離線作答尚未成功同步，請先確認同步成功後再登出（若登入已過期，請按「重新輸入密碼」）`);
        return false;
      }
      if (this.client) {
        await this.client.auth.signOut();
      }
      await this.store?.delKV("last_auth_session");
      await this.dropCatalogCopy();
      await this.lessons?.signOut();
      this.fastBoot = false;
      this.authExpired = false;
      this.user = null;
      this.profile = null;
      this.students = [];
      this.viewingStudentId = null;
      this.detailCache.clear();
      this.forgetAttemptState();
      this.catalog.loaded = false;
      this.pendingCount = 0;
      this.lastSyncError = null;
      this.onStatusChange("guest", "已登出");
      return true;
    }

    // ------------------------------------------------------------------------
    // Catalog (Supabase + Full IndexedDB Offline Mirror)
    // ------------------------------------------------------------------------
    // The copy on this device: one small record with everything but the questions, and one record per
    // chapter with its questions, so a changed question rewrites its own chapter and not the whole bank.
    async readCatalogCopy() {
      const store = this.store;
      if (!store) return null;
      const meta = await store.getKV("catalog_meta");
      if (!meta) return store.getKV("catalog_bundle"); // saved by a version before 144: all in one record
      const parts = await Promise.all(Object.keys(meta.parts || {}).map((id) => store.getKV(`catalog_part::${id}`)));
      const { parts: _parts, ...rest } = meta;
      const byId = new Map(); // a save cut off halfway can leave a moved question in two chapters
      for (const part of parts) for (const q of Array.isArray(part) ? part : []) byId.set(q.id, q);
      return { ...rest, questions: [...byId.values()] };
    }

    async saveCatalogCopy(bundle) {
      const store = this.store;
      if (!store) return;
      const byChapter = new Map();
      for (const q of bundle.questions || []) {
        const id = String(q.chapter_id || "");
        if (!byChapter.has(id)) byChapter.set(id, []);
        byChapter.get(id).push(q);
      }
      const old = await store.getKV("catalog_meta");
      const same = old && old.owner === bundle.owner ? old.parts || {} : {};
      const parts = {};
      for (const [id, qs] of byChapter) {
        parts[id] = qs.map((q) => `${q.id}@${q.updated_at || ""}`).sort().join("|");
        if (same[id] !== parts[id]) await store.setKV(`catalog_part::${id}`, qs);
      }
      const { questions: _qs, ...rest } = bundle;
      await store.setKV("catalog_meta", { ...rest, parts });
      for (const id of Object.keys(old?.parts || {})) {
        if (!(id in parts)) await store.delKV(`catalog_part::${id}`);
      }
      await store.delKV("catalog_bundle");
    }

    async dropCatalogCopy() {
      if (!this.store) return;
      await this._catalogSaving;
      const meta = await this.store.getKV("catalog_meta");
      await this.store.delKV("catalog_meta");
      for (const id of Object.keys(meta?.parts || {})) await this.store.delKV(`catalog_part::${id}`);
      await this.store.delKV("catalog_bundle");
      this._catalogRaw = null;
    }

    // Every question this account may see. First only id and updated_at (the database moves updated_at on
    // every change), then the questions that are new or changed since the copy in `have`. One that is
    // no longer in the list (taken back, or not for this account) drops out.
    async fetchQuestions(have = []) {
      const list = await fetchAllPages(() => this.client.from("questions").select("id, updated_at").order("id", { ascending: true }));
      if (list.error) return list;
      const known = new Map();
      for (const q of have) known.set(q.id, q);
      const want = list.data.filter((r) => known.get(r.id)?.updated_at !== r.updated_at).map((r) => r.id);
      const batches = [];
      for (let i = 0; i < want.length; i += QUESTION_BATCH) batches.push(want.slice(i, i + QUESTION_BATCH));
      let error = null;
      const worker = async () => {
        while (batches.length && !error) {
          const res = await this.client.from("questions").select("*").in("id", batches.shift());
          if (res.error) { error = res.error; return; }
          for (const q of res.data || []) known.set(q.id, q);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      if (error) return { data: null, error };
      const data = list.data.map((r) => known.get(r.id)).filter(Boolean);
      // Same order as the database gives: sort_order, then id.
      data.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      return { data, error: null, fetched: want.length };
    }

    // A saved catalog is used only by the account it was saved for.
    bundleUsable(bundle) {
      return !!bundle && (!bundle.owner || bundle.owner === this.user?.id);
    }

    async loadCatalog(force = false) {
      if (this.mockMode) {
        this.hydrateCatalog(window.__QUIZ_MOCK__.bundle);
        this.offlineReady = true;
        return this.catalog;
      }
      if (this.catalog.loaded && !force) return this.catalog;

      if (!this.checkOnline() || !this.client) {
        const cached = await this.readCatalogCopy();
        if (cached && this.bundleUsable(cached)) {
          this.hydrateCatalog(cached);
          this.offlineReady = true;
          return this.catalog;
        }
        if (!this.client) return this.catalog;
        throw new Error("離線且本機尚無快取題庫，請連線網路後開啟一次完成下載");
      }

      this.onStatusChange("saving", "載入題庫資料中...");
      try {
        const mine = (b) => (b && this.user?.id && b.owner === this.user.id ? b.questions || [] : null);
        const have = mine(this._catalogRaw) || mine(await this.readCatalogCopy()) || [];
        const [subRes, chRes, rowRes, qRes, examRes] = await Promise.all([
          fetchAllPages(() => this.client.from("subjects").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true })),
          fetchAllPages(() => this.client.from("chapters").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true })),
          fetchAllPages(() => this.client.from("concept_rows").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true })),
          this.fetchQuestions(have),
          fetchAllPages(() => this.client.from("mock_exams").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }))
            .then((r) => r)
            .catch((e) => ({ data: [], error: e }))
        ]);

        const err = subRes.error || chRes.error || rowRes.error || qRes.error;
        if (err) throw err;

        const mockExamsData = (examRes && !examRes.error && Array.isArray(examRes.data))
          ? examRes.data
          : [];

        const bundle = {
          subjects: subRes.data || [],
          chapters: chRes.data || [],
          concept_rows: rowRes.data || [],
          questions: qRes.data || [],
          mock_exams: mockExamsData,
          cachedAt: Date.now(),
          // Whose copy this is: the server only sends each account what it may see.
          owner: this.user?.id || null
        };
        try { this.onBeforeCatalogSwap?.(); } catch (_) {}
        this.hydrateCatalog(bundle);
        this._catalogRaw = bundle;
        // Saved after the screen is ready. One save at a time, and only the newest one waiting.
        this._catalogToSave = bundle;
        this._catalogSaving = (this._catalogSaving || Promise.resolve()).then(async () => {
          const next = this._catalogToSave;
          if (!next || next.owner !== this.user?.id) return;
          this._catalogToSave = null;
          await this.saveCatalogCopy(next);
          this.offlineReady = true;
          this.emitConnectivity();
        }).catch((err) => { try { console.warn("[sync] saving the offline copy failed", err); } catch (_) {} });
        return this.catalog;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          const cached = await this.readCatalogCopy();
          if (cached && this.bundleUsable(cached)) {
            this.hydrateCatalog(cached);
            this.offlineReady = true;
            this.emitConnectivity();
            return this.catalog;
          }
        }
        this.onStatusChange("error", isLikelyNetworkError(err)
          ? "讀取題庫失敗：網路不穩，請連上網路後重新開啟"
          : "讀取題庫失敗，請重新開啟 App，若一直出現請告訴老師");
        try { console.warn("[sync] catalog load failed", err); } catch (_) {}
        throw err;
      }
    }

    hydrateCatalog(raw) {
      const subjects = (raw.subjects || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const chapters = (raw.chapters || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const conceptRows = (raw.concept_rows || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const questions = (raw.questions || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const rawExams = (raw.mock_exams || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

      const bySubjectId = new Map();
      const byChapterId = new Map();
      const byRowId = new Map();
      const byQuestionId = new Map();
      const byMockExamId = new Map();

      for (const s of subjects) {
        bySubjectId.set(s.id, { ...s, chapters: [] });
      }
      // Rows and chapters keep every practice question; their questions list is worked
      // out each time it is read, so 試寫 questions show for the teacher and hide again
      // while the teacher looks at a student's work.
      const shownList = (list) => list.filter((q) => this.isQuestionShown(q));
      for (const c of chapters) {
        const chObj = { ...c, rows: [] };
        const chAll = [];
        Object.defineProperty(chObj, "allQuestions", { value: chAll, enumerable: false });
        Object.defineProperty(chObj, "questions", { get: () => shownList(chAll), enumerable: true, configurable: true });
        byChapterId.set(c.id, chObj);
        const sub = bySubjectId.get(c.subject_id);
        if (sub) sub.chapters.push(chObj);
      }
      for (const r of conceptRows) {
        const rowObj = { ...r };
        const rowAll = [];
        Object.defineProperty(rowObj, "allQuestions", { value: rowAll, enumerable: false });
        Object.defineProperty(rowObj, "questions", { get: () => shownList(rowAll), enumerable: true, configurable: true });
        byRowId.set(r.id, rowObj);
        const ch = byChapterId.get(r.chapter_id);
        if (ch) ch.rows.push(rowObj);
      }
      for (const q of questions) {
        const qObj = {
          ...q,
          is_exam_only: Boolean(q.is_exam_only),
          tags: Array.isArray(q.tags) ? q.tags : [],
          options: Array.isArray(q.options) ? q.options : [],
          answer_keys: Array.isArray(q.answer_keys) ? q.answer_keys : [],
          solution: q.solution && typeof q.solution === "object" ? q.solution : {}
        };
        byQuestionId.set(q.id, qObj);
        // Unexposed exam-only questions stay in byQuestionId (for Mock Exams & Mistake Book),
        // but are strictly excluded from regular Chapter/Row practice browsing!
        if (qObj.is_active !== false && !qObj.is_exam_only) {
          const row = byRowId.get(q.row_id);
          if (row) row.allQuestions.push(qObj);
          const ch = byChapterId.get(q.chapter_id);
          if (ch) ch.allQuestions.push(qObj);
        }
      }

      const mockExams = [];
      for (const ex of rawExams) {
        const exObj = {
          ...ex,
          sections: Array.isArray(ex.sections) ? ex.sections : [],
          time_limit_minutes: Number(ex.time_limit_minutes) || 40,
          total_points: Number(ex.total_points) || 100
        };
        byMockExamId.set(exObj.id, exObj);
        mockExams.push(exObj);
      }

      const allQs = [...byQuestionId.values()];
      // 備用 chapters hold questions taken out for now: only 題庫管理 lists them.
      const inUse = allQs.filter((q) => q.is_active !== false && !this.isSpareChapter(byChapterId.get(q.chapter_id)));
      const activePractice = inUse.filter((q) => !q.is_exam_only);
      const activeAll = inUse;
      this.catalog = {
        loaded: true,
        subjects: [...bySubjectId.values()],
        chapters: [...byChapterId.values()],
        conceptRows: [...byRowId.values()],
        questions: allQs,
        get activeQuestions() { return shownList(activePractice); },
        get allActiveQuestions() { return shownList(activeAll); },
        mockExams,
        bySubjectId,
        byChapterId,
        byRowId,
        byQuestionId,
        byMockExamId
      };
      // In the background, never waited for: without it everything else works the same.
      this.lessons?.loadList();
    }

    // 歷屆試題 subjects (大考中心 past papers) have ids starting with "past_", e.g.
    // past_ast_chem. They get their own page and stay out of the 科目 list on the home
    // page, which follows the curriculum.
    isPastPaperSubject(subjectOrId) {
      const id = typeof subjectOrId === "string" ? subjectOrId : subjectOrId?.id;
      return String(id || "").startsWith("past_");
    }

    getVisibleCurriculumSubjects() {
      return this.getVisibleSubjects().filter((s) => !this.isPastPaperSubject(s));
    }

    getVisiblePastSubjects() {
      return this.getVisibleSubjects().filter((s) => this.isPastPaperSubject(s));
    }

    // subjectId null = every visible subject. includePast false leaves out the
    // 歷屆試題 full papers (the all-subjects 模擬考 list; they live on 歷屆試題).
    getVisibleMockExams(subjectId = null, { includePast = true } = {}) {
      const visibleSubIds = new Set(this.getVisibleSubjects().map((s) => s.id));
      return (this.catalog.mockExams || []).filter((ex) => {
        // A paper that is not open yet is only there for the teacher's own trial.
        if (ex.is_active === false && !this.canSeeTrialQuestions()) return false;
        if (!visibleSubIds.has(ex.subject_id)) return false;
        if (subjectId && ex.subject_id !== subjectId) return false;
        if (!includePast && this.isPastPaperSubject(ex.subject_id)) return false;
        // A student (or the teacher looking at a student) only gets an exam whose
        // questions are all released; one 試寫 question keeps the whole exam back.
        if (!this.canSeeTrialQuestions()) {
          for (const qid of this.mockExamQuestionIds(ex)) {
            const q = this.catalog.byQuestionId.get(qid);
            if (!q || !this.isQuestionPublished(q)) return false;
          }
        }
        return true;
      });
    }

    mockExamQuestionIds(ex) {
      const ids = [];
      for (const sec of (ex?.sections || [])) {
        for (const item of (Array.isArray(sec?.items) ? sec.items : [])) {
          if (item?.question_id) ids.push(String(item.question_id));
        }
      }
      return ids;
    }

    // ------------------------------------------------------------------------
    // 試寫區: questions.review_status = draft (試寫) / published (已發行) / returned (退回).
    // Students only ever receive published rows (database rule); the teacher gets all.
    // Before the database has the column every question counts as published.
    // ------------------------------------------------------------------------
    isQuestionPublished(q) {
      return !q || !q.review_status || q.review_status === "published";
    }

    reviewAvailable() {
      const qs = this.catalog?.questions || [];
      return qs.length > 0 && Object.prototype.hasOwnProperty.call(qs[0], "review_status");
    }

    canSeeTrialQuestions() {
      return this.isTeacher() && !this.isViewingStudent();
    }

    isQuestionShown(q) {
      return this.isQuestionPublished(q) || this.canSeeTrialQuestions();
    }

    // 題號跟目錄一樣：第幾組（章節裡的組序）・組名・組內第幾題。
    // forStudent: 老師看學員作答時，用學員看得到的題目（只算已發行）來數，才會跟學員畫面一致。
    // 不在一般練習組裡的題目（例如只出現在模考的題目）就沿用原本的題目名稱。
    questionPlace(q, { forStudent = false } = {}) {
      if (!q) return null;
      const ch = this.catalog.byChapterId?.get(q.chapter_id) || null;
      const row = this.catalog.byRowId?.get(q.row_id) || null;
      const rowNum = row && ch && Array.isArray(ch.rows) ? ch.rows.indexOf(row) + 1 : 0;
      let list = [];
      if (row) {
        list = forStudent
          ? (row.allQuestions || []).filter((x) => x.id === q.id || this.isQuestionPublished(x))
          : (row.questions || []);
      }
      const qNum = list.findIndex((x) => x.id === q.id) + 1;
      const code = ch?.code || "";
      const place = rowNum > 0 && qNum > 0 ? `${rowNum}. ${row.title || ""}・第 ${qNum} 題` : "";
      const text = place || q.label || q.id || "";
      return { code, place, text, full: [code, text].filter(Boolean).join("・"), label: q.label || "" };
    }

    // 備用: questions taken out of their chapter for now (chem_spare, phys_spare).
    isSpareChapter(ch) {
      return Boolean(ch) && (/_spare$/.test(String(ch.id || "")) || ch.code === "備用");
    }

    // The chapters of a subject to list. A chapter that is not open yet (is_active false) is
    // listed for the teacher only, once it has questions to try.
    visibleChapters(sub) {
      return (sub?.chapters || []).filter((ch) => {
        if (this.isSpareChapter(ch)) return false;
        if (ch.is_active !== false) return true;
        return this.canSeeTrialQuestions() && (ch.allQuestions || []).length > 0;
      });
    }

    // Questions of a chapter that are still 試寫 (not 退回, not taken down), mock-exam-only
    // questions included, so releasing a chapter also releases its exam questions.
    chapterTrialQuestions(chapterId) {
      return (this.catalog.questions || []).filter((q) => q.chapter_id === chapterId
        && q.is_active !== false && q.review_status === "draft");
    }

    // 整單元發行: a unit (concept row) is released with its practice questions. Its
    // exam-only questions stay in 試寫, because a paper reaches students as soon as all of
    // its questions are published, and releasing a unit must not release a paper too.
    rowReviewSummary(rowId) {
      const row = this.catalog.byRowId?.get(rowId) || null;
      const qs = (this.catalog.questions || []).filter((q) => q.row_id === rowId && q.is_active !== false);
      const practice = qs.filter((q) => !q.is_exam_only);
      return {
        row,
        draft: practice.filter((q) => q.review_status === "draft"),
        returned: practice.filter((q) => q.review_status === "returned"),
        examDraft: qs.filter((q) => q.is_exam_only && q.review_status === "draft"),
        closed: Boolean(row && row.is_active === false)
      };
    }

    // Units and chapters that students can't open although they will hold a released practice
    // question. 備用 chapters and their units are left alone.
    closedPlacesForQuestions(questionIds) {
      const rows = new Set();
      const chapters = new Set();
      for (const id of questionIds || []) {
        const q = this.catalog.byQuestionId.get(String(id));
        if (!q || q.is_exam_only || q.is_active === false) continue;
        const row = this.catalog.byRowId?.get(q.row_id);
        const ch = this.catalog.byChapterId?.get(q.chapter_id);
        if (!ch || this.isSpareChapter(ch)) continue;
        if (row && row.is_active === false) rows.add(row.id);
        if (ch.is_active === false) chapters.add(ch.id);
      }
      return { rows: [...rows], chapters: [...chapters] };
    }

    // Papers not open yet whose questions are all released, at least one of them just now.
    closedExamsCompletedBy(questionIds) {
      const ids = new Set((questionIds || []).map(String));
      return (this.catalog.mockExams || []).filter((ex) => ex.is_active === false
        && this.mockExamQuestionIds(ex).some((qid) => ids.has(qid)) && this.isExamReleased(ex)).map((ex) => ex.id);
    }

    isExamReleased(ex) {
      const { draft, returned, missing, total } = this.examReviewSummary(ex);
      return total > 0 && !draft.length && !returned.length && !missing;
    }

    // Opens or closes units, chapters or papers for students. kind: rows / chapters / exams.
    async setPlacesOpen(kind, idList, open) {
      const place = {
        rows: { table: "concept_rows", map: this.catalog.byRowId },
        chapters: { table: "chapters", map: this.catalog.byChapterId },
        exams: { table: "mock_exams", map: this.catalog.byMockExamId }
      }[kind];
      if (!this.isTeacher()) throw new Error("僅管理員可以開關單元、章節和考卷");
      if (!this.requireOnline("開關單元")) throw new Error("離線模式無法開關單元、章節和考卷");
      const ids = Array.from(new Set((idList || []).map(String))).filter(Boolean);
      if (!ids.length) return 0;
      if (this.mockMode) {
        const idSet = new Set(ids);
        (window.__QUIZ_MOCK__.bundle[place.table] || []).forEach((r) => { if (idSet.has(String(r.id))) r.is_active = !!open; });
      } else {
        const { error } = await this.client.from(place.table).update({ is_active: !!open }).in("id", ids);
        if (error) throw error;
      }
      for (const id of ids) {
        const item = place.map?.get(id);
        if (item) item.is_active = !!open;
      }
      return ids.length;
    }

    // Text for the toast after a publish that also opened chapters, units or papers.
    openedPlacesNote() {
      const { rows = [], chapters = [], exams = [] } = this.lastPublishOpened || {};
      const name = (map, id) => map?.get(id)?.title || id;
      const part = (ids, map, word) => (!ids.length ? "" : ids.length === 1 ? `「${name(map, ids[0])}」這${word}` : `${ids.length} ${word}`);
      const parts = [
        part(chapters, this.catalog.byChapterId, "章"),
        part(rows, this.catalog.byRowId, "組"),
        part(exams, this.catalog.byMockExamId, "份考卷")
      ].filter(Boolean);
      return parts.length ? `；${parts.join("、")}也打開給學生了` : "";
    }

    // 整份發行: a paper is released as a whole. Draft questions in it get published
    // together; returned ones stay back (the paper then stays hidden from students).
    examReviewSummary(ex) {
      const draft = [];
      const returned = [];
      let missing = 0;
      const seen = new Set();
      for (const qid of this.mockExamQuestionIds(ex)) {
        if (seen.has(qid)) continue;
        seen.add(qid);
        const q = this.catalog.byQuestionId.get(qid);
        if (!q) { missing += 1; continue; }
        if (q.review_status === "draft") draft.push(q);
        else if (q.review_status === "returned") returned.push(q);
      }
      return { draft, returned, missing, total: seen.size };
    }

    async publishExam(examId) {
      const ex = this.catalog.byMockExamId.get(examId);
      if (!ex) throw new Error("找不到這份考卷");
      const { draft, returned, missing } = this.examReviewSummary(ex);
      this.lastPublishOpened = null;
      const published = draft.length ? await this.setQuestionReview(draft.map((q) => q.id), "published") : 0;
      if (ex.is_active === false && this.isExamReleased(ex)) {
        await this.setPlacesOpen("exams", [ex.id], true);
        this.lastPublishOpened = { rows: [], chapters: [], ...(this.lastPublishOpened || {}), exams: [ex.id] };
      }
      return { published, returned: returned.length, missing };
    }

    // 改回試寫: published questions go back to the trial area. Students stop seeing them;
    // their answers, ink and tokens stay, and come back when the questions are published again.
    async revertToTrial(questionIds) {
      return this.setQuestionReview(questionIds, "draft");
    }

    // The 復原 on the toast after a publish: puts exactly those questions back to 試寫.
    // It is made right after the publish, so it also closes again what that publish opened.
    publishUndoAction(questionIds, rerender) {
      const ids = Array.from(new Set((questionIds || []).map(String))).filter(Boolean);
      const opened = { rows: [], chapters: [], exams: [], ...(this.lastPublishOpened || {}) };
      this.lastPublishOpened = null;
      if (!ids.length && !opened.exams.length) return null;
      return async () => {
        try {
          // Papers first, so that a paper is never open with its questions gone.
          if (opened.exams.length) await this.setPlacesOpen("exams", opened.exams, false);
          const n = ids.length ? await this.revertToTrial(ids) : 0;
          // Close a unit or chapter again only if it has no released practice question left.
          const left = (this.catalog.questions || []).filter((q) =>
            !q.is_exam_only && q.is_active !== false && this.isQuestionPublished(q));
          const rows = opened.rows.filter((id) => !left.some((q) => q.row_id === id));
          const chapters = opened.chapters.filter((id) => !left.some((q) => q.chapter_id === id));
          if (rows.length) await this.setPlacesOpen("rows", rows, false);
          if (chapters.length) await this.setPlacesOpen("chapters", chapters, false);
          if (typeof rerender === "function") rerender();
          window.__APP_TOAST__?.(n ? `已把 ${n} 題改回試寫，學生看不到了` : "考卷收回來了，學生看不到了");
        } catch (err) {
          window.UI?.toastError("改回試寫失敗", err);
        }
      };
    }

    examPublishToast({ published, returned, missing }) {
      if (returned > 0) {
        return `已發行 ${published} 題；另有 ${returned} 題已退回沒有發行，這份考卷要等它們也發行後學生才看得到`;
      }
      if (missing > 0) {
        return `已發行 ${published} 題；這份考卷有 ${missing} 題在題庫裡找不到，學生還看不到`;
      }
      if (!published) return "考卷打開了，學生重新整理後就看得到";
      return `已發行 ${published} 題，整份考卷學生重新整理後就看得到`;
    }

    // openExams: a whole chapter goes out, so papers that become complete with it are opened too.
    async setQuestionReview(questionIds, status, note = "", { openExams = false } = {}) {
      if (!this.isTeacher()) throw new Error("僅管理員可以發行或退回題目");
      if (!["draft", "published", "returned"].includes(status)) throw new Error("狀態不正確");
      if (!this.reviewAvailable()) throw new Error("資料庫還沒有試寫區欄位，請先跑 20261212_question_review.sql");
      if (!this.requireOnline("發行或退回題目")) throw new Error("離線模式無法發行或退回題目");
      const ids = Array.from(new Set((questionIds || []).map(String))).filter(Boolean);
      if (!ids.length) return 0;
      const patch = { review_status: status, review_note: status === "returned" ? String(note || "").trim() : "" };
      // A released question is only seen when its unit and chapter are open, so publishing opens them too.
      const toOpen = status === "published" ? this.closedPlacesForQuestions(ids) : { rows: [], chapters: [] };
      this.lastPublishOpened = null;
      if (this.mockMode) {
        const idSet = new Set(ids);
        window.__QUIZ_MOCK__.bundle.questions.forEach((q) => { if (idSet.has(String(q.id))) Object.assign(q, patch); });
      } else {
        const chunkSize = 50;
        for (let i = 0; i < ids.length; i += chunkSize) {
          const { error } = await this.client
            .from("questions")
            .update(patch)
            .in("id", ids.slice(i, i + chunkSize));
          if (error) throw error;
        }
      }
      // Change the loaded questions in place, so an open page keeps its question objects.
      for (const id of ids) {
        const q = this.catalog.byQuestionId.get(id);
        if (q) Object.assign(q, patch, { reviewed_at: new Date().toISOString() });
      }
      const opened = { rows: [], chapters: [], exams: [] };
      this.lastPublishOpened = opened;
      const open = async (kind, list) => {
        if (!list.length) return;
        await this.setPlacesOpen(kind, list, true);
        opened[kind] = list;
      };
      await open("rows", toOpen.rows);
      await open("chapters", toOpen.chapters);
      if (openExams && status === "published") await open("exams", this.closedExamsCompletedBy(ids));
      return ids.length;
    }

    getVisibleSubjects() {
      const all = this.catalog.subjects.filter((s) => s.is_active !== false);
      if (this.isTeacher() && !this.isViewingStudent()) return all;
      const target = this.isViewingStudent()
        ? this.students.find((st) => st.id === this.viewingStudentId)
        : this.profile;
      // Own profile that couldn't be read: the catalog already holds only subjects the
      // database lets this account read, so show those instead of guessing a subject.
      if (!this.isViewingStudent() && target && target.allowed_subjects === null) return all;
      const allowed = Array.isArray(target?.allowed_subjects) ? target.allowed_subjects : [];
      return all.filter((s) => allowed.includes(s.id));
    }

    // ------------------------------------------------------------------------
    // Attempts Metadata & Offline Background Warm-Up
    // ------------------------------------------------------------------------
    // Lays this device's unsent changes over a list of answers. fromCloud = the list was just read
    // from the cloud; otherwise it is this device's own copy, which already contains them.
    async mergePendingAttemptsIntoMap(targetUserId, baseMap, { fromCloud = false } = {}) {
      const merged = { ...(baseMap || {}) };
      if (this.isViewingStudent() || targetUserId !== this.user?.id) return merged;
      if (this.store) {
        for (const entry of await this.store.getPendingAttempts(targetUserId)) {
          const p = entry.value;
          if (!p?.question_id) continue;
          if (this.mockMode) {
            merged[p.question_id] = { ...(merged[p.question_id] || {}), ...p };
            continue;
          }
          this.adoptQueuedAttempt(p);
          const change = this.unsentAttempt(p.question_id);
          if (!change) {
            // Kept on the device only (isHeldQueueItem): show it, don't send it.
            if (this.isHeldQueueItem(p)) merged[p.question_id] = { ...(merged[p.question_id] || {}), ...p };
            continue;
          }
          if (!fromCloud) merged[p.question_id] = { ...(merged[p.question_id] || {}), ...p };
        }
      }
      for (const qId of new Set([...this.pendingPayloads.keys(), ...this.sendingAttempts.keys()])) {
        const change = this.unsentAttempt(qId);
        if (change && fromCloud) merged[qId] = window.AttemptMerge.overlay(merged[qId] || null, change);
      }
      for (const rec of Object.values(merged)) {
        for (const k of ["_change", "_run", "_queued_at", "_app_version"]) delete rec[k];
        this.rememberRecord(rec);
      }
      return merged;
    }

    // ------------------------------------------------------------------------
    // Unsent answer changes (see js/attempt_merge.js for the rules)
    // ------------------------------------------------------------------------
    forgetAttemptState() {
      this.pendingPayloads.clear();
      this.sendingAttempts.clear();
      this._recordOf.clear();
      this._shownAttempts.clear();
      this._cloudRows.clear();
      this._cloudListRead = false;
      this._inkSeen.clear();
      this.pendingExamPayloads.clear();
      this.sendingExams.clear();
      this._examRecordOf.clear();
      this._cloudExams.clear();
    }

    rememberRecord(rec) {
      if (rec) this._recordSeen.set(rec, window.AttemptMerge.normalize(rec));
    }

    // Everything of this question the cloud has not confirmed yet.
    unsentAttempt(qId) {
      return window.AttemptMerge.join(this.sendingAttempts.get(qId), this.pendingPayloads.get(qId)) || null;
    }

    // A change left in the queue by an earlier start of the app.
    // (What this run of the app queued itself is in memory already, or has been sent.)
    adoptQueuedAttempt(raw) {
      const qId = raw?.question_id;
      if (!qId || this.mockMode || this.isHeldQueueItem(raw) || raw._run === this.realtimeClientId) return;
      const tag = `${qId}::${raw._run || ""}::${raw._queued_at || 0}`;
      if (this._adoptedQueue.has(tag)) return;
      this._adoptedQueue.add(tag);
      if (this.unsentAttempt(qId)) return;
      const AM = window.AttemptMerge;
      const change = raw._change
        ? { ...raw._change, ink: raw._change.ink ? { ...raw._change.ink, strokes: Array.isArray(raw.strokes) ? raw.strokes : [] } : null }
        : AM.fromOldQueueItem(raw);
      this.pendingPayloads.set(qId, change);
      const { strokes, _change, _queued_at, _app_version, _run, ...shown } = raw;
      if (!this._shownAttempts.has(qId)) this._shownAttempts.set(qId, shown);
    }

    // The cloud's rows, never going back to an older read of the same row.
    noteCloudRow(row) {
      if (!row?.question_id) return row;
      const have = this._cloudRows.get(row.question_id);
      const { timeOf } = window.AttemptMerge;
      // (A row that comes back from a save has no marking-notice columns: keep the ones read before.)
      if (have && timeOf(have.updated_at) > timeOf(row.updated_at)) return { ...row, ...have };
      const { strokes, ...meta } = row;
      this._cloudRows.set(row.question_id, { ...(have || {}), ...meta });
      return row;
    }

    // Brings a record the app is showing up to the cloud's copy, keeping what is unsent here.
    // Changes the same object, because open cards hold on to it.
    adoptCloudRow(record, row) {
      if (!record || !row) return;
      const { strokes, teacher_strokes, ...meta } = window.AttemptMerge.overlay(row, this.unsentAttempt(row.question_id));
      Object.assign(record, meta);
      this.rememberRecord(record);
    }

    // The app shows another object for this question than the one it last saved.
    followCloud(qId, record) {
      const row = this._cloudRows.get(qId);
      if (row && record && record !== this._recordOf.get(qId)) this.adoptCloudRow(record, row);
    }

    // Reads the list again and updates the app's records in place. Returns the questions whose
    // answer or ink another device has changed.
    async refreshAttempts(records) {
      const AM = window.AttemptMerge;
      if (!records || !this.user || this.mockMode || this.isViewingStudent() || !this.checkOnline()) return [];
      const fresh = await this.loadAttemptMetadata();
      if (!this.checkOnline()) return [];
      const changed = [];
      for (const [qId, row] of Object.entries(fresh)) {
        const rec = records[qId];
        if (!rec) {
          records[qId] = row;
          continue;
        }
        const cloud = this._cloudRows.get(qId);
        const seen = this._inkSeen.get(qId);
        const inkMoved = Boolean(cloud && seen && !this.unsentAttempt(qId)?.ink && Number(cloud.stroke_count || 0) !== seen.keys.length);
        if (AM.coreOf(rec) !== AM.coreOf(row) || inkMoved) {
          changed.push(qId);
          if (inkMoved) this.detailCache.delete(`${this.user.id}::${qId}`);
        }
        if (cloud) this.adoptCloudRow(rec, cloud);
      }
      return changed;
    }

    // Pages through question_attempts with the light columns, plus the marking
    // notification columns once the database has them.
    async fetchAttemptMetaRows(buildQuery) {
      if (!this._feedbackColsMissing) {
        const res = await fetchAllPages(() => buildQuery(`${ATTEMPT_META_COLS}, ${FEEDBACK_META_COLS}`));
        if (!res.error || !isMissingFeedbackColsError(res.error)) return res;
        this._feedbackColsMissing = true;
      }
      return fetchAllPages(() => buildQuery(ATTEMPT_META_COLS));
    }

    feedbackAvailable() {
      return !this._feedbackColsMissing;
    }

    // The student opened questions that carry new marking. Questions that can't be
    // sent now (offline, error) are kept and sent with the next call.
    async markFeedbackSeen(questionIds) {
      if (!this._pendingSeen) this._pendingSeen = new Set();
      for (const id of questionIds || []) if (id) this._pendingSeen.add(id);
      if (!this._pendingSeen.size || this.mockMode || !this.client || !this.user) return 0;
      if (this.isViewingStudent() || this.isTeacher() || this._feedbackColsMissing) return 0;
      if (!this.checkOnline()) return 0;
      const ids = [...this._pendingSeen];
      const { data, error } = await this.client.rpc("mark_feedback_seen", { p_question_ids: ids });
      if (error) {
        if (isMissingTableError(error) || /mark_feedback_seen|PGRST202/.test(`${error.code || ""} ${error.message || ""}`)) {
          this._pendingSeen.clear();
        }
        return 0;
      }
      for (const id of ids) this._pendingSeen.delete(id);
      return Number(data) || 0;
    }

    async loadAttemptMetadata(targetUserIdOverride = null) {
      const targetUserId = targetUserIdOverride || this.getTargetUserId();
      if (!targetUserId) return {};

      if (this.mockMode) {
        const list = (window.__QUIZ_MOCK__.attempts || []).filter((a) => a.user_id === targetUserId);
        const map = {};
        for (const r of list) map[r.question_id] = { ...r };
        return this.mergePendingAttemptsIntoMap(targetUserId, map);
      }

      const metaKey = `attempts_meta::${targetUserId}`;
      if (this.fastBoot && !targetUserIdOverride && !this.isViewingStudent()) {
        const cached = await this.store?.getKV(metaKey);
        if (cached) return this.mergePendingAttemptsIntoMap(targetUserId, cached);
      }
      if (!this.checkOnline()) {
        const cached = (await this.store?.getKV(metaKey)) || this.readLocalJson("meta", {});
        return this.mergePendingAttemptsIntoMap(targetUserId, cached);
      }

      try {
        const { data, error } = await this.fetchAttemptMetaRows((cols) => this.client
          .from("question_attempts")
          .select(cols)
          .eq("user_id", targetUserId)
          .order("id", { ascending: true }));
        if (error) throw error;

        const map = {};
        const own = targetUserId === this.user?.id && !this.isViewingStudent();
        for (const row of data || []) {
          map[row.question_id] = own ? this.noteCloudRow(row) : row;
        }
        if (own) {
          // Saved here for the first time while the list was on its way.
          for (const [qId, row] of this._cloudRows) if (!map[qId]) map[qId] = { ...row };
          this._cloudListRead = true;
        }
        const merged = await this.mergePendingAttemptsIntoMap(targetUserId, map, { fromCloud: true });
        if (!this.isViewingStudent()) {
          await this._listWrites;
          await this.store?.setKV(metaKey, merged);
          this.writeLocalJson("meta", merged);
        }
        return merged;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          this.emitConnectivity();
        }
        const cached = (await this.store?.getKV(metaKey)) || this.readLocalJson("meta", {});
        return this.mergePendingAttemptsIntoMap(targetUserId, cached);
      }
    }

    // Background 2-query prefetch of ALL student strokes + revisions into IndexedDB for Airplane Mode
    async warmOfflineCache() {
      if (this.mockMode || !this.client || !this.user || !this.store || !this.checkOnline() || this.isViewingStudent()) {
        return false;
      }
      const uid = this.user.id;
      try {
        const fetchAtts = (cols) => fetchAllPages(() => this.client
          .from("question_attempts")
          .select(cols)
          .eq("user_id", uid)
          .order("id", { ascending: true }));
        const fetchAttsWithInk = async () => {
          if (this._teacherInkMissing) return fetchAtts("question_id, strokes, pad_height");
          const res = await fetchAtts("question_id, strokes, pad_height, teacher_strokes");
          if (res.error && /teacher_strokes|42703/i.test(String(res.error.message || "") + String(res.error.code || ""))) {
            this._teacherInkMissing = true;
            return fetchAtts("question_id, strokes, pad_height");
          }
          return res;
        };
        const [attRes, revRes] = await Promise.all([
          fetchAttsWithInk(),
          fetchAllPages(() => this.client
            .from("attempt_revisions")
            // "*" so the archived red pen (teacher_strokes, added by
            // 20261211_archive_teacher_ink.sql) comes along once that SQL has run,
            // without breaking before it has.
            .select("*")
            .eq("user_id", uid)
            .order("revision_no", { ascending: true })
            .order("id", { ascending: true }))
        ]);
        if (attRes.error || revRes.error) return false;

        const pendingAtts = await this.store.getPendingAttempts(uid);
        const pendingQidSet = new Set(pendingAtts.map((e) => e.value?.question_id));
        // Questions saved in this session: the download may have started before the save
        // reached the cloud, so its copy can be older than what this device has.
        for (const qId of this.attemptSeq.keys()) pendingQidSet.add(qId);

        const revsByQid = new Map();
        for (const r of revRes.data || []) {
          if (!revsByQid.has(r.question_id)) revsByQid.set(r.question_id, []);
          revsByQid.get(r.question_id).push(r);
        }

        const entries = [];
        const seen = new Set();
        for (const a of attRes.data || []) {
          if (pendingQidSet.has(a.question_id)) continue; // Never overwrite unsynced local strokes!
          seen.add(a.question_id);
          entries.push([
            `${uid}::${a.question_id}`,
            {
              strokes: Array.isArray(a.strokes) ? a.strokes : [],
              teacher_strokes: Array.isArray(a.teacher_strokes) ? a.teacher_strokes : [],
              pad_height: a.pad_height || 260,
              revisions: revsByQid.get(a.question_id) || [],
              updatedAt: Date.now()
            }
          ]);
        }
        for (const [qId, revs] of revsByQid.entries()) {
          if (seen.has(qId) || pendingQidSet.has(qId)) continue;
          entries.push([
            `${uid}::${qId}`,
            { strokes: [], pad_height: 260, revisions: revs, updatedAt: Date.now() }
          ]);
        }

        if (entries.length > 0) {
          await this.store.setMany("details", entries);
        }
        this.offlineReady = true;
        this.emitConnectivity();
        return true;
      } catch (_) {
        return false;
      }
    }

    // Remembers which strokes this device starts from, so a later save can tell a stroke that
    // was erased here from one that another device added.
    noteInkSeen(userId, qId, strokes, at = null) {
      if (userId !== this.user?.id || this.isViewingStudent() || this.unsentAttempt(qId)?.ink) return;
      this._inkSeen.set(qId, { at, keys: window.AttemptMerge.strokeKeys(strokes) });
    }

    // Load strokes + attempt_revisions (memory cache -> IndexedDB offline -> Supabase online)
    async loadQuestionDetail(questionId, opts = false) {
      const force = typeof opts === "boolean" ? opts : Boolean(opts?.force);
      const expectStrokes = typeof opts === "object" && Boolean(opts?.expectStrokes);
      const targetUserId = this.getTargetUserId();
      if (!targetUserId || !questionId) {
        return { strokes: [], pad_height: 260, revisions: [] };
      }

      const cacheKey = `${targetUserId}::${questionId}`;
      if (!force && this.detailCache.has(cacheKey)) {
        const cached = this.detailCache.get(cacheKey);
        const staleEmpty = expectStrokes && (!cached?.strokes || cached.strokes.length === 0) && !cached?._explicitEmpty && this.checkOnline();
        if (!staleEmpty) {
          return cached;
        }
      }

      if (this.mockMode) {
        const stored = await this.store?.getDetail(targetUserId, questionId);
        const att = (window.__QUIZ_MOCK__.attempts || []).find(
          (a) => a.user_id === targetUserId && a.question_id === questionId
        );
        const revs = (window.__QUIZ_MOCK__.revisions || []).filter(
          (r) => r.user_id === targetUserId && r.question_id === questionId
        );
        const storedHasStrokes = Array.isArray(stored?.strokes) && stored.strokes.length > 0;
        const detail = (stored && (storedHasStrokes || stored._explicitEmpty || !(att?.strokes?.length > 0)))
          ? stored
          : {
              strokes: att?.strokes || [],
              pad_height: att?.pad_height || 260,
              revisions: revs
            };
        this.detailCache.set(cacheKey, detail);
        return detail;
      }

      // If offline, read directly from IndexedDB (never poison detailCache if missing offline!)
      if (!this.checkOnline()) {
        const stored = await this.store?.getDetail(targetUserId, questionId);
        // The list says this card has ink but this device's copy is empty: showing
        // it as empty would let the next save upload [] over the ink in the cloud.
        if (stored && !(expectStrokes && !(Array.isArray(stored.strokes) && stored.strokes.length > 0))) {
          this.detailCache.set(cacheKey, stored);
          this.noteInkSeen(targetUserId, questionId, stored.strokes);
          return stored;
        }
        // Nothing usable on this device: if the cloud has ink we can't see it, so the
        // caller must not treat this as an empty card (it would save over the ink).
        return { strokes: [], pad_height: 260, revisions: [], _loadFailed: expectStrokes };
      }

      // Check if we have unsynced local work for this question; if so, prefer IndexedDB local state!
      if (!this.isViewingStudent() && this.store) {
        const queuedAtt = await this.store.get("pending_attempts", `${targetUserId}::${questionId}`);
        const unsentInk = this.unsentAttempt(questionId)?.ink;
        const pendingAtt = unsentInk || queuedAtt;
        if (pendingAtt && Array.isArray(pendingAtt.strokes)) {
          const stored = await this.store.getDetail(targetUserId, questionId);
          const detail = {
            attemptId: stored?.attemptId || null,
            strokes: pendingAtt.strokes,
            teacher_strokes: Array.isArray(stored?.teacher_strokes) ? stored.teacher_strokes : [],
            pad_height: pendingAtt.pad_height || stored?.pad_height || 260,
            revisions: Array.isArray(stored?.revisions) ? stored.revisions : [],
            _explicitEmpty: pendingAtt.strokes.length === 0
          };
          this.detailCache.set(cacheKey, detail);
          return detail;
        }
      }

      try {
        const fetchAttemptRow = async () => {
          const cols = this._teacherInkMissing
            ? "id, updated_at, strokes, pad_height, teacher_note"
            : "id, updated_at, strokes, pad_height, teacher_note, teacher_strokes";
          const res = await this.client
            .from("question_attempts")
            .select(cols)
            .eq("user_id", targetUserId)
            .eq("question_id", questionId)
            .maybeSingle();
          if (res.error && !this._teacherInkMissing && /teacher_strokes|42703/i.test(String(res.error.message || "") + String(res.error.code || ""))) {
            this._teacherInkMissing = true;
            return this.client
              .from("question_attempts")
              .select("id, updated_at, strokes, pad_height, teacher_note")
              .eq("user_id", targetUserId)
              .eq("question_id", questionId)
              .maybeSingle();
          }
          return res;
        };

        const [attRes, revRes] = await Promise.all([
          fetchAttemptRow(),
          this.client
            .from("attempt_revisions")
            .select("*")
            .eq("user_id", targetUserId)
            .eq("question_id", questionId)
            .order("revision_no", { ascending: true })
        ]);

        if (attRes.error || revRes.error) {
          throw attRes.error || revRes.error;
        }

        const fetchedStrokes = Array.isArray(attRes.data?.strokes) ? attRes.data.strokes : [];
        const fetchedTeacherStrokes = Array.isArray(attRes.data?.teacher_strokes) ? attRes.data.teacher_strokes : [];
        const detail = {
          attemptId: attRes.data?.id || null,
          strokes: fetchedStrokes,
          teacher_strokes: fetchedTeacherStrokes,
          pad_height: attRes.data?.pad_height || 260,
          revisions: Array.isArray(revRes.data) ? revRes.data : [],
          _explicitEmpty: fetchedStrokes.length === 0
        };
        this.detailCache.set(cacheKey, detail);
        if (!this.isViewingStudent()) {
          this.noteInkSeen(targetUserId, questionId, fetchedStrokes, attRes.data?.updated_at || null);
          await this.store?.setDetail(targetUserId, questionId, detail);
        }
        return detail;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          this.emitConnectivity();
        }
        // Fallback to IndexedDB without caching an unverified empty placeholder into detailCache
        const stored = await this.store?.getDetail(targetUserId, questionId);
        // Same rule as offline: an empty local copy of a card that has ink in the
        // cloud is not a stand-in for it (a timed-out request lands here too).
        if (stored && !(expectStrokes && !(Array.isArray(stored.strokes) && stored.strokes.length > 0))) {
          this.noteInkSeen(targetUserId, questionId, stored.strokes);
          return { teacher_strokes: [], ...stored };
        }
        return { strokes: [], teacher_strokes: [], pad_height: 260, revisions: [], _loadFailed: true };
      }
    }

    // ------------------------------------------------------------------------
    // Student Attempt Saving (Immediate IndexedDB Persist + Cloud Upsert Queue)
    // ------------------------------------------------------------------------
    // ink: true only when the ink itself changed (a stroke, an erase, a retry).
    // Every other save (timer tick, option tap, bookmark, reveal) is metadata
    // only, so an out-of-date copy of the ink held in memory can never be
    // uploaded over the saved ink by a save that had nothing to do with ink.
    // leftInk: stroke keys of the page 開新空白重練 just archived.
    scheduleSaveAttempt(question, record, { immediate = false, ink = false, leftInk = null } = {}) {
      if (!question || !this.user || this.isViewingStudent()) return;
      const qId = question.id;
      const uid = this.user.id;
      const strokes = ink && Array.isArray(record.strokes) ? record.strokes : undefined;
      const ids = { user_id: uid, subject_id: question.subject_id, chapter_id: question.chapter_id, question_id: qId };
      const now = window.AttemptMerge.normalize(record);
      const payload = { ...ids, ...now };

      // has_strokes / stroke_count / pad_height travel only with the strokes they
      // describe, so a metadata save can't mark saved ink as gone or shrink its pad.
      if (strokes !== undefined) {
        payload.pad_height = record.pad_height || 260;
        payload.strokes = strokes;
        payload.has_strokes = strokes.length > 0;
        payload.stroke_count = strokes.length;
      }

      // Only touch detailCache / IndexedDB detail store when strokes are actually provided!
      // Otherwise a metadata-only save (e.g., timer tick or opening 基礎觀念 before hydration)
      // would overwrite cached/local strokes with an empty array [].
      const cacheKey = `${uid}::${qId}`;
      let detailToPersist = null;
      if (strokes !== undefined) {
        const prevDetail = this.detailCache.get(cacheKey) || { strokes: [], pad_height: 260, revisions: [] };
        prevDetail.strokes = strokes;
        prevDetail.pad_height = payload.pad_height;
        prevDetail._explicitEmpty = strokes.length === 0;
        this.detailCache.set(cacheKey, prevDetail);
        detailToPersist = prevDetail;
      }

      // Keep only what changed since this record was loaded or last saved. A record nobody loaded
      // (getAttempt made a blank one) counts as changed from blank, so a timer tick on it is just seconds.
      const before = this._recordSeen.get(record) || null;
      const restarted = now.attempt_count > window.AttemptMerge.normalize(before).attempt_count;
      let inkChange = null;
      if (strokes !== undefined) {
        // The strokes to compare with: a fresh page after 重練 starts empty; while another save of this
        // question is on its way, that save's strokes (known once it is done, see uploadAttemptChange).
        const base = restarted ? [] : this.sendingAttempts.get(qId)?.ink ? undefined : (this._inkSeen.get(qId)?.keys || null);
        inkChange = { strokes, pad_height: payload.pad_height, base, tried: [] };
      }
      const change = window.AttemptMerge.diff(before, now, ids, { ink: inkChange });
      if (change && leftInk) change.leftInk = leftInk;
      this._recordOf.set(qId, record);
      this.rememberRecord(record);
      const { strokes: _ink, ...shownNow } = payload;
      this._shownAttempts.set(qId, { ...(this._shownAttempts.get(qId) || {}), ...shownNow });
      if (!change) return immediate ? Promise.resolve(null) : undefined;
      this.pendingPayloads.set(qId, window.AttemptMerge.join(this.pendingPayloads.get(qId), change));

      const seq = (this.attemptSeq.get(qId) || 0) + 1;
      this.attemptSeq.set(qId, seq);

      const onlineNow = this.checkOnline();
      const walWrite = this.persistLocalAttemptSnapshot(uid, qId, detailToPersist, { writeAhead: onlineNow });
      this._walWrites.set(qId, walWrite);

      if (this.mockMode) {
        if (!onlineNow) {
          this.store?.putPendingAttempt(uid, qId, payload).then(() => this.refreshPendingCount());
          return;
        }
        const mock = window.__QUIZ_MOCK__;
        const list = mock.attempts || [];
        const savedAt = new Date().toISOString();
        const idx = list.findIndex((a) => a.user_id === uid && a.question_id === qId);
        if (idx >= 0) list[idx] = { ...list[idx], ...payload, updated_at: savedAt };
        else list.push({ ...payload, updated_at: savedAt });
        // Test pages that give a ledger get the database's 寫新題 rule acted out here.
        if (Array.isArray(mock.ledger) && payload.is_revealed && typeof payload.is_correct === "boolean"
            && !mock.ledger.some((r) => r.rule_code === "answer_question" && r.question_id === qId)) {
          mock.ledger.push({
            id: mock.ledger.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1,
            user_id: uid, amount: payload.is_correct ? 2 : 1, rule_code: "answer_question",
            ref_key: `q:${qId}`, subject_id: payload.subject_id, question_id: qId,
            detail: { source: "practice", correct: payload.is_correct }, created_on: savedAt.slice(0, 10), created_at: savedAt
          });
        }
        this.pendingPayloads.delete(qId);
        this.store?.delPendingAttempt(uid, qId).then(() => this.refreshPendingCount());
        this.onStatusChange("synced", "已自動儲存");
        return immediate ? Promise.resolve(savedAt) : undefined;
      }

      if (!onlineNow) {
        return;
      }

      this.onStatusChange("saving", "同步儲存中...");
      if (this.saveTimers.has(qId)) {
        clearTimeout(this.saveTimers.get(qId));
        this.saveTimers.delete(qId);
      }

      if (immediate) {
        // Resolves to the saved row's updated_at (server time) or null, so the caller
        // can tell whether this very save made the database award tokens.
        return this.commitAttemptPayload(qId);
      } else {
        const timer = setTimeout(() => {
          this.saveTimers.delete(qId);
          this.commitAttemptPayload(qId);
        }, 700);
        this.saveTimers.set(qId, timer);
      }
    }

    // Runs fn after every earlier upload with the same key has finished.
    serialUpload(key, fn) {
      const prev = this._uploadChains.get(key) || Promise.resolve();
      const run = prev.then(fn);
      const tail = run.catch(() => {});
      this._uploadChains.set(key, tail);
      tail.then(() => {
        if (this._uploadChains.get(key) === tail) this._uploadChains.delete(key);
      });
      return run;
    }

    cleanAttemptForUpsert(raw) {
      const out = {
        user_id: raw.user_id,
        subject_id: raw.subject_id,
        chapter_id: raw.chapter_id,
        question_id: raw.question_id,
        selected_options: Array.isArray(raw.selected_options) ? raw.selected_options : [],
        self_checks: Array.isArray(raw.self_checks) ? raw.self_checks : [false, false, false, false],
        is_revealed: !!raw.is_revealed,
        is_correct: raw.is_correct ?? null,
        bookmarked: !!raw.bookmarked,
        review_status: raw.review_status || "none",
        attempt_count: Math.max(1, Number(raw.attempt_count) || 1),
        solve_seconds: Math.max(0, Math.round(Number(raw.solve_seconds) || 0)),
        review_seconds: Math.max(0, Math.round(Number(raw.review_seconds) || 0)),
        opened_concept: !!raw.opened_concept,
        opened_hint: !!raw.opened_hint
      };
      if (Array.isArray(raw.strokes)) {
        out.pad_height = Number(raw.pad_height) || 260;
        out.strokes = raw.strokes;
        out.has_strokes = raw.strokes.length > 0;
        out.stroke_count = raw.strokes.length;
      }
      return out;
    }

    async persistLocalAttemptSnapshot(uid, qId, detail, { writeAhead = false } = {}) {
      if (!this.store) return;
      try {
        if (detail) {
          await this.store.setDetail(uid, qId, detail);
        }
        await this.writeAttemptList(uid, qId, new Date().toISOString());
        if (this.mockMode) return;
        if (writeAhead) this.writeAheadKeys.add(`a::${qId}`);
        else this.writeAheadKeys.delete(`a::${qId}`);
        await this.writeAttemptQueue(uid, qId);
        if (!writeAhead) await this.refreshPendingCount();
      } catch (_) {}
    }

    // This device's saved list of answers (used for a fast or offline start). One write at a time:
    // each reads the whole list, changes one question and puts it back.
    writeAttemptList(uid, qId, updatedAt) {
      const run = (this._listWrites || Promise.resolve()).then(async () => {
        const shown = this._shownAttempts.get(qId);
        if (!this.store || !shown || this.user?.id !== uid) return;
        const metaKey = `attempts_meta::${uid}`;
        const meta = (await this.store.getKV(metaKey)) || {};
        meta[qId] = { ...(meta[qId] || {}), ...shown, updated_at: updatedAt };
        await this.store.setKV(metaKey, meta);
      }).catch(() => {});
      this._listWrites = run;
      return run;
    }

    // Makes the queue on disk match what is unsent in memory: one entry per question, removed once
    // everything is confirmed. One write at a time per question, each reading the latest state.
    writeAttemptQueue(uid, qId) {
      const prev = this._queueWrites.get(qId) || Promise.resolve();
      const run = prev.then(async () => {
        if (!this.store || this.user?.id !== uid) return;
        const change = this.unsentAttempt(qId);
        if (!change) {
          const now = await this.store.get("pending_attempts", `${uid}::${qId}`);
          if (now && !this.unsentAttempt(qId)) await this.store.delPendingAttempt(uid, qId);
          return;
        }
        // The full copy beside the change is only for showing it offline.
        const { strokes: _old, ...blank } = window.AttemptMerge.overlay(null, change);
        const entry = { ...blank, ...(this._shownAttempts.get(qId) || {}), ...change.ids, _run: this.realtimeClientId };
        if (change.ink) {
          const { strokes, ...ink } = change.ink;
          entry.strokes = strokes;
          entry.pad_height = ink.pad_height;
          entry.has_strokes = strokes.length > 0;
          entry.stroke_count = strokes.length;
          entry._change = { ...change, ink: { ...ink, base: ink.base === undefined ? (this._inkSeen.get(qId)?.keys || null) : ink.base } };
        } else {
          entry._change = { ...change, ink: null };
        }
        await this.store.putPendingAttempt(uid, qId, entry);
      }).catch(() => {});
      this._queueWrites.set(qId, run);
      run.then(() => { if (this._queueWrites.get(qId) === run) this._queueWrites.delete(qId); });
      return run;
    }

    async fetchAttemptRow(uid, qId, { ink = false } = {}) {
      const { data, error } = await this.client
        .from("question_attempts")
        .select(ink ? `${ATTEMPT_META_COLS}, strokes` : ATTEMPT_META_COLS)
        .eq("user_id", uid)
        .eq("question_id", qId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    }

    // Writes one change into the cloud. The row is only written if it is still exactly the row the
    // change was laid over (updated_at); if another device wrote in between, read it and lay the
    // change over the new one. Returns { row, lost, inkMerged, inkStale, wrote }.
    async uploadAttemptChange(uid, qId, change, { late = false } = {}) {
      const AM = window.AttemptMerge;
      const seenInk = this._inkSeen.get(qId);
      if (change.ink) {
        if (change.ink.base === undefined) change.ink.base = seenInk?.keys || null;
      }
      const localKeys = change.ink ? AM.strokeKeys(change.ink.strokes) : null;
      let row = this._cloudRows.get(qId) || (this._cloudListRead ? null : undefined);
      let lastError = null;
      for (let tries = 0; tries < 6; tries++) {
        if (row === undefined) row = await this.fetchAttemptRow(uid, qId, { ink: Boolean(change.ink) });
        const plan = AM.plan(row, change, { late });
        const write = { ...plan.write };
        let inkResult = null;
        if (plan.ink !== "none" && plan.ink !== "stale") {
          let strokes = change.ink.strokes;
          let exact = true;
          // Nobody wrote since this device read the ink: the page here is the whole page.
          const upToDate = plan.ink === "replace" || (row && this._inkSeen.get(qId)?.at && this._inkSeen.get(qId).at === row.updated_at);
          let skip = false;
          if (!upToDate) {
            if (!Array.isArray(row.strokes)) {
              // Read it with its ink, and lay the change over that newer copy from the start.
              row = await this.fetchAttemptRow(uid, qId, { ink: true });
              continue;
            }
            const merged = AM.mergeStrokes(row.strokes, change.ink.strokes, change.ink.base, change.ink.tried);
            strokes = merged.strokes;
            exact = merged.sameAsLocal;
            skip = merged.sameAsCloud;
          }
          if (!skip) {
            write.strokes = strokes;
            write.has_strokes = strokes.length > 0;
            write.stroke_count = strokes.length;
            write.pad_height = Math.max(change.ink.pad_height || 260, exact ? 0 : Number(row?.pad_height) || 0);
          }
          inkResult = { exact };
        }
        // 重練 empties the page. If another device drew on the old page after this one read it, that
        // ink is not in the archived copy, so the cloud's page is archived too.
        let archive = plan.archive;
        if (row && change.retry && plan.took && !archive && Number(row.stroke_count) > 0
            && !(this._inkSeen.get(qId)?.at === row.updated_at)) {
          if (!Array.isArray(row.strokes)) {
            row = await this.fetchAttemptRow(uid, qId, { ink: true });
            continue;
          }
          const known = new Set([...(change.leftInk || []), ...(change.ink?.tried || []), ...(localKeys || [])]);
          archive = AM.strokeKeys(row.strokes).some((k) => !known.has(k));
          if (archive) change.leftInk = [...known, ...AM.strokeKeys(row.strokes)];
        }
        if (archive) {
          if (!Array.isArray(row.strokes)) {
            row = await this.fetchAttemptRow(uid, qId, { ink: true });
            continue;
          }
          const no = await this.archiveCloudAnswer(uid, row);
          change.tried = [...(change.tried || []), AM.coreOf(row)];
          change.answer = { ...change.answer, attempt_count: no + 1 };
          row = undefined; // archiving moves the red pen off the row, so read it again
          continue;
        }

        let saved = null;
        let wrote = true;
        if (!row) {
          const fresh = { ...change.ids, ...AM.normalize({ ...write }), ...write };
          const { data, error } = await this.client
            .from("question_attempts")
            .upsert(fresh, { onConflict: "user_id,question_id", ignoreDuplicates: true })
            .select(ATTEMPT_META_COLS);
          if (error) throw error;
          saved = Array.isArray(data) ? data[0] : data;
        } else if (Object.keys(write).length) {
          if (change.ink) change.ink.tried = [...(change.ink.tried || []), ...localKeys];
          if (plan.took) change.tried = [...(change.tried || []), AM.coreOf(change.answer)];
          const { data, error } = await this.client
            .from("question_attempts")
            .update(write)
            .eq("user_id", uid)
            .eq("question_id", qId)
            .eq("updated_at", row.updated_at)
            .select(ATTEMPT_META_COLS);
          if (error) throw error;
          saved = Array.isArray(data) ? data[0] : data;
        } else {
          saved = row;
          wrote = false;
        }
        if (!saved) {
          // Another device wrote first: read the row again.
          lastError = Object.assign(new Error("這題剛在另一台裝置更新，稍後再存一次"), { tryAgain: true });
          row = undefined;
          continue;
        }

        this.noteCloudRow(saved);
        const before = this._inkSeen.get(qId);
        if (inkResult) {
          this._inkSeen.set(qId, { at: inkResult.exact ? saved.updated_at : null, keys: localKeys });
        } else if (before?.at && row && before.at === row.updated_at) {
          this._inkSeen.set(qId, { ...before, at: saved.updated_at });
        }
        return {
          row: saved, wrote, lost: plan.lost,
          inkMerged: Boolean(inkResult && !inkResult.exact), inkStale: plan.ink === "stale"
        };
      }
      throw lastError || new Error("這題存不進雲端");
    }

    // 重練 happened here while another device went on with the old attempt: that answer is kept as
    // a revision before the new page takes its place. Returns its revision number.
    async archiveCloudAnswer(uid, row) {
      const saved = await this.insertRevision({
        user_id: uid,
        question_id: row.question_id,
        revision_no: 0,
        mode: "practice",
        selected_options: row.selected_options || [],
        is_correct: row.is_correct ?? null,
        duration_seconds: Math.max(0, Math.round(Number(row.solve_seconds) || 0)),
        opened_concept: !!row.opened_concept,
        opened_hint: !!row.opened_hint,
        strokes: Array.isArray(row.strokes) ? row.strokes : [],
        pad_height: Number(row.pad_height) || 260,
        created_at: new Date(window.AttemptMerge.timeOf(row.updated_at) || Date.now()).toISOString()
      }, row.id);
      return saved.revision_no;
    }

    // Adds an archived answer. If another device already used this number for a different answer,
    // takes the next free number instead of dropping this one. Sending the same one twice is harmless.
    async insertRevision(revRow, attemptId = undefined) {
      const { timeOf } = window.AttemptMerge;
      let id = attemptId;
      if (id === undefined) {
        const { data: attRow } = await this.client
          .from("question_attempts")
          .select("id")
          .eq("user_id", revRow.user_id)
          .eq("question_id", revRow.question_id)
          .maybeSingle();
        id = attRow?.id || null;
      }
      let no = Number(revRow.revision_no) || 0;
      for (let tries = 0; tries < 6; tries++) {
        if (no > 0) {
          const { data, error } = await this.client
            .from("attempt_revisions")
            .upsert(
              { ...revRow, revision_no: no, attempt_id: id },
              { onConflict: "user_id,question_id,revision_no", ignoreDuplicates: true }
            )
            .select();
          if (error && String(error.code) !== "23505") throw error;
          const saved = Array.isArray(data) ? data[0] : data;
          if (saved) return saved;
        }
        const { data: list, error: listErr } = await this.client
          .from("attempt_revisions")
          .select("id, revision_no, created_at")
          .eq("user_id", revRow.user_id)
          .eq("question_id", revRow.question_id);
        if (listErr) throw listErr;
        const mine = (list || []).find((r) => Math.floor(timeOf(r.created_at)) === Math.floor(timeOf(revRow.created_at)));
        if (mine) return { ...revRow, id: mine.id, revision_no: mine.revision_no };
        no = (list || []).reduce((m, r) => Math.max(m, Number(r.revision_no) || 0), 0) + 1;
      }
      throw new Error("封存紀錄存不進雲端");
    }

    revisionRowOf(uid, raw) {
      return {
        user_id: uid,
        question_id: raw.question_id,
        revision_no: Number(raw.revision_no) || 1,
        mode: raw.mode === "practice" ? "practice" : "review",
        selected_options: Array.isArray(raw.selected_options) ? raw.selected_options : [],
        is_correct: raw.is_correct ?? null,
        duration_seconds: Math.max(0, Math.round(Number(raw.duration_seconds) || 0)),
        opened_concept: !!raw.opened_concept,
        opened_hint: !!raw.opened_hint,
        strokes: Array.isArray(raw.strokes) ? raw.strokes : [],
        pad_height: Number(raw.pad_height) || 260,
        created_at: raw.created_at || new Date(raw._queued_at || Date.now()).toISOString()
      };
    }

    async sendQueuedRevisions(uid, qId) {
      if (!this.store) return;
      for (const entry of await this.store.getPendingRevisions(uid)) {
        if (entry.value?.question_id !== qId || this.isHeldQueueItem(entry.value)) continue;
        await this.insertRevision(this.revisionRowOf(uid, entry.value));
        await this.store.delPendingRevision(entry.key);
      }
    }

    // Uploads what is unsent of one question. Uploads of one question run one after another, so
    // a newer change always goes on top of an older one. Resolves to the saved row's updated_at,
    // null when there was nothing to write. Throws when it could not be sent (still queued).
    sendAttempt(qId, { late = false } = {}) {
      const uid = this.user.id;
      return this.serialUpload(`a::${qId}`, async () => {
        const change = this.pendingPayloads.get(qId);
        if (!change || this.user?.id !== uid) return null;
        this.pendingPayloads.delete(qId);
        this.sendingAttempts.set(qId, change);
        let done = null;
        try {
          // Make sure the write-ahead copy is on disk first.
          try { await this._walWrites.get(qId); } catch (_) {}
          // 重練 made offline: its archived page goes up before the row is emptied.
          if (change.retry) await this.sendQueuedRevisions(uid, qId);
          // Written over a minute ago (offline, or a tab that slept): not "just now" any more.
          done = await this.uploadAttemptChange(uid, qId, change, { late: late || Date.now() - (change.at || 0) > 60000 });
        } catch (err) {
          this.sendingAttempts.delete(qId);
          this.pendingPayloads.set(qId, window.AttemptMerge.join(change, this.pendingPayloads.get(qId)));
          await this.writeAttemptQueue(uid, qId);
          throw err;
        }
        this.sendingAttempts.delete(qId);
        if (done.inkStale) await this.keepStaleInk(uid, qId, change);
        await this.writeAttemptQueue(uid, qId);
        this.settleAttempt(uid, qId, change, done);
        return done.wrote ? done.row?.updated_at || null : null;
      });
    }

    // Ink written on the old page after another device started a new one (重練): it does not belong
    // on the new page, so it stays on this device instead of being thrown away.
    async keepStaleInk(uid, qId, change) {
      try {
        const key = `kept_ink::${uid}::${qId}`;
        const list = (await this.store?.getKV(key)) || [];
        list.push({ at: Date.now(), attempt_count: change.answer?.attempt_count || change.base?.attempt_count || 1, strokes: change.ink.strokes, pad_height: change.ink.pad_height });
        await this.store?.setKV(key, list.slice(-3));
      } catch (_) {}
    }

    // After an upload: the app's record and this device's saved list follow the cloud's row.
    settleAttempt(uid, qId, change, { row, lost, inkMerged, inkStale }) {
      if (!row) return;
      const record = this._recordOf.get(qId);
      const shown = record ? window.AttemptMerge.coreOf(record) : null;
      this.adoptCloudRow(record, row);
      const answer = Boolean(lost || (record && shown !== window.AttemptMerge.coreOf(record)));
      const ink = Boolean(inkMerged || inkStale);
      if (ink) this.detailCache.delete(`${uid}::${qId}`);
      if (answer || ink) {
        try { this.onAttemptReplaced(qId, { answer, ink }); } catch (_) {}
      }
      const { strokes, ...shownRow } = window.AttemptMerge.overlay(row, this.unsentAttempt(qId));
      this._shownAttempts.set(qId, shownRow);
      this.writeAttemptList(uid, qId, row.updated_at);
    }

    async commitAttemptPayload(qId) {
      if (!this.user) return null;
      if (!this.pendingPayloads.has(qId)) {
        // Already on its way with an earlier save; wait for that one.
        try { await this._uploadChains.get(`a::${qId}`); } catch (_) {}
        return null;
      }
      const uid = this.user.id;
      const walKey = `a::${qId}`;
      let savedAt = null;
      try { await this._walWrites.get(qId); } catch (_) {}

      if (!this.checkOnline() || !this.client) {
        this.writeAheadKeys.delete(walKey);
        await this.writeAttemptQueue(uid, qId);
        await this.refreshPendingCount();
        return null;
      }

      try {
        savedAt = await this.sendAttempt(qId);
        this.lastSyncError = null;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          if (typeof navigator !== "undefined" && navigator.onLine !== false) {
            this.scheduleReplayRetry();
          }
        } else if (err?.tryAgain) {
          this.scheduleReplayRetry();
        } else {
          this.lastSyncError = this.formatSyncError(err);
        }
        // Stays queued, now counted as pending.
        this.writeAheadKeys.delete(walKey);
      }
      if (!this.unsentAttempt(qId)) {
        this.writeAheadKeys.delete(walKey);
        this._walWrites.delete(qId);
      }
      await this.refreshPendingCount();
      return savedAt;
    }

    async flushAllPending() {
      if (this.user && this.isTeacher()) await this.flushTeacherInk();
      for (const [qId, timer] of this.saveTimers.entries()) {
        clearTimeout(timer);
        this.saveTimers.delete(qId);
      }
      const keys = [...this.pendingPayloads.keys()];
      for (const qId of keys) {
        await this.commitAttemptPayload(qId);
      }
      for (const [sid, timer] of this.examSaveTimers.entries()) {
        clearTimeout(timer);
        this.examSaveTimers.delete(sid);
      }
      const examKeys = [...this.pendingExamPayloads.keys()];
      for (const sid of examKeys) {
        await this.commitMockExamSession(sid);
      }
      await this.lessons?.flush();
    }

    // Saved on this device by an app older than MIN_COMPAT_VERSION (js/config.js): kept on the
    // device, not uploaded, so an old layout's ink never lands on the server. Items queued before
    // versions were recorded upload as they always did.
    isHeldQueueItem(raw) {
      const v = raw?._app_version;
      const floor = window.CHEM_CONFIG?.MIN_COMPAT_VERSION;
      return Boolean(v && floor && compareAppVersions(v, floor) < 0);
    }

    async replayOfflineQueue({ manual = false } = {}) {
      if (!this.user || !this.store || this.replaying) return 0;
      if (manual && typeof navigator !== "undefined" && navigator.onLine !== false && !(this.mockMode && window.__QUIZ_MOCK__?.forceOffline)) {
        this.isOnline = true;
        this.retryCount = 0;
        this.cancelRetryTimers();
      }
      if (!this.checkOnline()) return 0;
      // js/app.js checks version.json first: an app that must update reloads instead of uploading.
      if (typeof this.beforeReplay === "function") {
        let go = true;
        try { go = await this.beforeReplay(); } catch (_) {}
        if (go === false) return 0;
      }
      if (this.isTeacher() && this.teacherInkPendingCount() > 0) await this.flushTeacherInk();
      await this.lessons?.flush();
      if (!this.user) return 0;

      const uid = this.user.id;
      const pendingRevs = await this.store.getPendingRevisions(uid);
      const pendingAtts = await this.store.getPendingAttempts(uid);
      const pendingExams = await this.store.getPendingExamSessions(uid);
      if (pendingRevs.length === 0 && pendingAtts.length === 0 && pendingExams.length === 0) {
        this.pendingCount = this.lessons?.pendingCount() || 0;
        this.lastSyncError = (this.pendingCount && this.lessons.error) || null;
        this.emitConnectivity();
        return 0;
      }

      this.replaying = true;
      this.lastSyncError = null;
      this.pendingCount = pendingRevs.length + pendingAtts.length + pendingExams.length;
      this.emitConnectivity();

      let synced = 0;
      let hitNetworkError = false;
      let firstHardError = null;

      try {
        // Ensure Supabase JWT is still valid after an extended offline period
        if (!this.mockMode && this.client) {
          try {
            const hasSession = await this.ensureFreshSession();
            if (hasSession) this.authExpired = false;
            if (!hasSession) {
              this.authExpired = true;
              firstHardError = new Error("登入已過期，請重新輸入密碼後同步");
            }
          } catch (err) {
            if (isLikelyNetworkError(err)) {
              hitNetworkError = true;
            } else {
              firstHardError = err;
            }
          }
        }

        // 1. Replay archived revisions FIRST (INSERT ON CONFLICT DO NOTHING so INSERT-only RLS never fails!)
        if (!hitNetworkError && !firstHardError) {
          for (const entry of pendingRevs) {
            const raw = entry.value || {};
            if (this.isHeldQueueItem(raw)) continue;
            if (!raw.question_id) {
              await this.store.delPendingRevision(entry.key);
              continue;
            }
            const revRow = this.revisionRowOf(uid, raw);
            if (this.mockMode) {
              window.__QUIZ_MOCK__.revisions = window.__QUIZ_MOCK__.revisions || [];
              const exists = window.__QUIZ_MOCK__.revisions.some(
                (r) => r.user_id === revRow.user_id && r.question_id === revRow.question_id && r.revision_no === revRow.revision_no
              );
              if (!exists) window.__QUIZ_MOCK__.revisions.push({ id: Date.now(), ...revRow });
              await this.store.delPendingRevision(entry.key);
              synced++;
              continue;
            }
            if (!this.client) break;
            try {
              await this.insertRevision(revRow);
              await this.store.delPendingRevision(entry.key);
              synced++;
            } catch (err) {
              if (isLikelyNetworkError(err)) {
                hitNetworkError = true;
                break;
              }
              if (!firstHardError) firstHardError = err;
            }
          }
        }

        // 2. Replay pending attempt payloads
        if (!hitNetworkError && !firstHardError && this.checkOnline()) {
          for (const entry of pendingAtts) {
            const listed = entry.value || {};
            if (this.isHeldQueueItem(listed)) continue;
            if (!listed.question_id) {
              await this.store.del("pending_attempts", entry.key);
              continue;
            }
            const qid = listed.question_id;
            // A save of this question is about to upload in this session: it carries
            // the newest copy and uploads it itself.
            if (this.saveTimers.has(qid)) continue;
            if (this.mockMode) {
              const payload = this.cleanAttemptForUpsert({ ...listed, user_id: uid });
              const list = window.__QUIZ_MOCK__.attempts || [];
              const idx = list.findIndex((a) => a.user_id === uid && a.question_id === payload.question_id);
              if (idx >= 0) list[idx] = { ...list[idx], ...payload, updated_at: new Date().toISOString() };
              else list.push({ ...payload, updated_at: new Date().toISOString() });
              await this.store.delPendingAttempt(uid, payload.question_id);
              this.pendingPayloads.delete(payload.question_id);
              synced++;
              continue;
            }
            if (!this.client) break;
            try {
              this.adoptQueuedAttempt(listed);
              if (!this.pendingPayloads.has(qid)) continue;
              await this.sendAttempt(qid, { late: true });
              const done = !this.unsentAttempt(qid);
              if (done) this.writeAheadKeys.delete(`a::${qid}`);
              if (done) synced++;
            } catch (err) {
              if (isLikelyNetworkError(err)) {
                hitNetworkError = true;
                break;
              }
              if (!firstHardError) firstHardError = err;
            }
          }
        }

        // 3. Replay pending mock exam sessions
        if (!hitNetworkError && !firstHardError && this.checkOnline()) {
          for (const entry of pendingExams) {
            if (this.isHeldQueueItem(entry.value)) continue;
            const { _queued_at, _app_version: _ignoreVer, id: _ignoreId, updated_at: _ignoreUpd, _change, _run, ...examRow } = entry.value || {};
            if (!examRow.client_session_id || !examRow.exam_id) {
              await this.store.del("pending_exam_sessions", entry.key);
              continue;
            }
            if (this.mockMode) {
              window.__QUIZ_MOCK__.examSessions = window.__QUIZ_MOCK__.examSessions || [];
              const list = window.__QUIZ_MOCK__.examSessions;
              const idx = list.findIndex(
                (s) => s.user_id === uid && s.client_session_id === examRow.client_session_id
              );
              const saved = { ...examRow, updated_at: new Date().toISOString() };
              if (idx >= 0) list[idx] = { ...list[idx], ...saved };
              else list.push({ id: Date.now(), ...saved });
              await this.store.delPendingExamSession(uid, examRow.client_session_id);
              synced++;
              continue;
            }
            if (!this.client) break;
            const cid = examRow.client_session_id;
            if (this.examSaveTimers.has(cid)) continue;
            try {
              this.adoptQueuedExam(entry.value);
              if (!this.pendingExamPayloads.has(cid)) continue;
              await this.sendExam(cid, { late: true });
              const done = !this.unsentExam(cid);
              if (done) this.writeAheadKeys.delete(`e::${cid}`);
              if (done) synced++;
            } catch (err) {
              if (isLikelyNetworkError(err)) {
                hitNetworkError = true;
                break;
              }
              if (!firstHardError) firstHardError = err;
            }
          }
        }
      } finally {
        this.replaying = false;
        if (hitNetworkError) {
          this.lastSyncError = "網路連線尚未穩定，稍後將自動重試";
          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            this.isOnline = false;
          } else {
            this.scheduleReplayRetry();
          }
        } else if (firstHardError) {
          this.lastSyncError = this.formatSyncError(firstHardError);
        } else {
          this.lastSyncError = (this.lessons?.pendingCount() && this.lessons.error) || null;
          this.retryCount = 0;
        }
        await this.refreshPendingCount();
      }
      return synced;
    }

    // ------------------------------------------------------------------------
    // Mock Exam Sessions (Offline-First IndexedDB + Supabase Sync)
    // ------------------------------------------------------------------------
    // Pick between two copies of the same exam paper. A handed-in copy always wins
    // over an in-progress one (a stale tablet must never undo 交卷); otherwise the
    // preferred copy (unsynced local work) wins.
    static pickExamCopy(base, preferred) {
      if (!base) return preferred;
      if (!preferred) return base;
      if (base.status === "submitted" && preferred.status !== "submitted") return base;
      return { ...base, ...preferred };
    }

    async mergePendingExamSessions(targetUserId, baseList) {
      const byCid = new Map();
      for (const s of baseList || []) {
        if (s?.client_session_id) byCid.set(s.client_session_id, s);
      }
      if (this.store && !this.isViewingStudent()) {
        const pending = await this.store.getPendingExamSessions(targetUserId);
        for (const entry of pending) if (!this.mockMode) this.adoptQueuedExam(entry.value);
        const localAll = await this.store.getExamSessions(targetUserId);
        for (const s of localAll) {
          if (!s?.client_session_id) continue;
          const prev = byCid.get(s.client_session_id);
          // The cloud's paper is the one to show; what is not sent yet goes on top of it below.
          // This device's own copy counts only when the cloud has none, or was never told about 交卷.
          if (!prev) byCid.set(s.client_session_id, s);
          else if (prev.status !== "submitted" && s.status === "submitted" && !this.unsentExam(s.client_session_id)) byCid.set(s.client_session_id, s);
          else if (this.mockMode && !(prev.status === "submitted" && s.status !== "submitted")
            && new Date(s.updated_at || 0) >= new Date(prev.updated_at || 0)) byCid.set(s.client_session_id, s);
        }
        for (const entry of pending) {
          const { _queued_at, _app_version, _change, _run, ...s } = entry.value || {};
          if (!s.client_session_id || (!this.mockMode && !this.isHeldQueueItem(entry.value))) continue;
          byCid.set(s.client_session_id, SyncManager.pickExamCopy(byCid.get(s.client_session_id), s));
        }
        if (!this.mockMode) {
          for (const cid of new Set([...this.pendingExamPayloads.keys(), ...this.sendingExams.keys()])) {
            const cloud = (baseList || []).find((s) => s?.client_session_id === cid) || null;
            byCid.set(cid, this.shownExam(cloud, cid) || byCid.get(cid));
          }
        }
      }
      return [...byCid.values()].sort(
        (a, b) => new Date(b.updated_at || b.started_at || 0) - new Date(a.updated_at || a.started_at || 0)
      );
    }

    // ---- 模擬考卷：只送這台改過的部分 (js/exam_merge.js) ----
    unsentExam(cid) {
      return window.ExamMerge.join(this.sendingExams.get(cid), this.pendingExamPayloads.get(cid)) || null;
    }

    examPlanOptions(examId) {
      return {
        limitSeconds: (Number(this.catalog.byMockExamId?.get(examId)?.time_limit_minutes) || 40) * 60,
        grade: (items) => {
          try { return this.gradeExamPaper?.(examId, items) || null; } catch (_) { return null; }
        }
      };
    }

    // The cloud's paper with this device's unsent change on top.
    shownExam(row, cid) {
      const change = this.unsentExam(cid);
      const shown = window.ExamMerge.overlay(row, change, this.examPlanOptions(row?.exam_id || change?.paper?.exam_id));
      if (shown && change) shown.updated_at = new Date(Math.max(change.at || 0, new Date(row?.updated_at || 0).getTime() || 0)).toISOString();
      return shown;
    }

    examInkKeys(entry) {
      let keys = this._examInkKeys.get(entry);
      if (!keys) {
        keys = window.AttemptMerge.strokeKeys(entry?.strokes);
        this._examInkKeys.set(entry, keys);
      }
      return keys;
    }

    // The app opened this paper object: later saves are compared with it.
    rememberExam(session) {
      if (session) this._examSeen.set(session, window.ExamMerge.remember(session));
    }

    // A change left in the queue by an earlier start of the app.
    adoptQueuedExam(raw) {
      const cid = raw?.client_session_id;
      if (!cid || !raw.exam_id || this.isHeldQueueItem(raw) || raw._run === this.realtimeClientId) return;
      const tag = `exam::${cid}::${raw._run || ""}::${raw._queued_at || 0}`;
      if (this._adoptedQueue.has(tag)) return;
      this._adoptedQueue.add(tag);
      if (this.unsentExam(cid)) return;
      const { _queued_at, _app_version, _change, _run, id, updated_at, teacher_strokes_by_question, ...paper } = raw;
      this.pendingExamPayloads.set(cid, _change ? { ..._change, paper } : window.ExamMerge.fromOldQueueItem(paper, _queued_at));
    }

    noteCloudExam(row) {
      const cid = row?.client_session_id;
      if (!cid) return row;
      const have = this._cloudExams.get(cid);
      const { timeOf } = window.AttemptMerge;
      if (have && timeOf(have.updated_at) > timeOf(row.updated_at)) return { ...have };
      this._cloudExams.set(cid, row);
      return row;
    }

    // Brings the open paper up to the cloud's, keeping what is unsent here and the seconds that
    // have ticked since the last save. Another device's ink is only taken in with ink: true, right
    // before the paper is drawn again: until then the canvases don't hold it, and the next stroke
    // saved from them would look as if it had been erased here. Returns true when ink is waiting.
    adoptCloudExam(record, row = this._cloudExams.get(record?.client_session_id), { ink: takeInk = false } = {}) {
      if (!record || !row) return false;
      let waiting = false;
      const seen = this._examSeen.get(record);
      const ticking = seen ? Math.max(0, (Number(record.duration_seconds) || 0) - seen.seconds) : 0;
      const shown = this.shownExam(row, row.client_session_id);
      const ink = {};
      for (const [q, entry] of Object.entries(shown.strokes_by_question || {})) {
        const mine = record.strokes_by_question?.[q];
        if (mine && window.ExamMerge.sameInk(mine, entry)) ink[q] = mine;
        else if (takeInk) ink[q] = entry;
        else {
          waiting = true;
          if (mine) ink[q] = mine;
        }
      }
      for (const f of ["id", "status", "submitted_at", "overtime_seconds", "objective_score", "subjective_score", "total_score", "updated_at"]) {
        if (shown[f] !== undefined) record[f] = shown[f];
      }
      record.item_results = { ...(shown.item_results || {}) };
      record.strokes_by_question = ink;
      record.duration_seconds = Number(shown.duration_seconds) || 0;
      this.rememberExam(record);
      if (record.status !== "submitted") record.duration_seconds += ticking;
      return waiting;
    }

    // Reads the open paper again. { changed, handedIn }: changed = another device's answers or ink
    // came in; handedIn = it was handed in on another device while this one still had it open.
    async refreshExam(record) {
      const none = { changed: false, handedIn: false };
      const cid = record?.client_session_id;
      if (!cid || !this.user || this.mockMode || !this.client || this.isViewingStudent() || !this.checkOnline()) return none;
      const uid = this.user.id;
      const read = await this.fetchExamRow(uid, cid);
      if (!read || this.user?.id !== uid) return none;
      const row = this.noteCloudExam(read);
      if (row.status === "submitted" && record.status !== "submitted") return { changed: true, handedIn: true };
      const { canonical } = window.AttemptMerge;
      const before = canonical(record.item_results || {});
      const inkWaiting = this.adoptCloudExam(record, row);
      return { changed: inkWaiting || before !== canonical(record.item_results), handedIn: false };
    }

    async fetchExamRow(uid, cid) {
      const { data, error } = await this.client
        .from("mock_exam_sessions")
        .select("*")
        .eq("user_id", uid)
        .eq("client_session_id", cid)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    }

    // Queue on disk = what is unsent in memory (see writeAttemptQueue).
    writeExamQueue(uid, cid) {
      const key = `exam::${cid}`;
      const run = (this._queueWrites.get(key) || Promise.resolve()).then(async () => {
        if (!this.store || this.user?.id !== uid) return;
        const change = this.unsentExam(cid);
        if (!change) {
          await this.store.delPendingExamSession(uid, cid);
          return;
        }
        const { paper, ...rest } = change;
        await this.store.putPendingExamSession(uid, cid, { ...paper, _change: rest, _run: this.realtimeClientId });
      }).catch(() => {});
      this._queueWrites.set(key, run);
      run.then(() => { if (this._queueWrites.get(key) === run) this._queueWrites.delete(key); });
      return run;
    }

    // Writes one change into the cloud's paper, only if that paper is still the one the change was
    // laid over (updated_at). Returns { row, dropped, foreign }.
    async uploadExamChange(uid, cid, change, { late = false } = {}) {
      const EM = window.ExamMerge;
      const options = this.examPlanOptions(change.paper.exam_id);
      let row = this._cloudExams.get(cid);
      for (let tries = 0; tries < 6; tries++) {
        if (row === undefined) row = await this.fetchExamRow(uid, cid);
        const plan = EM.plan(row, change, { late, ...options });
        if (plan.dropped) return { row, dropped: true, foreign: true };
        if (!plan.insert && !Object.keys(plan.write).length) return { row, dropped: false, foreign: plan.foreign };
        let query;
        if (plan.insert) {
          query = this.client.from("mock_exam_sessions")
            .upsert({ ...plan.write, user_id: uid }, { onConflict: "user_id,client_session_id", ignoreDuplicates: true });
        } else {
          for (const [q, i] of Object.entries(change.ink)) {
            const entry = change.paper.strokes_by_question?.[q];
            if (entry) i.tried = [...new Set([...(i.tried || []), ...this.examInkKeys(entry)])];
          }
          if (plan.write.duration_seconds !== undefined) change.sent = { from: Number(row.duration_seconds) || 0, to: plan.write.duration_seconds };
          query = this.client.from("mock_exam_sessions")
            .update(plan.write)
            .eq("user_id", uid)
            .eq("client_session_id", cid)
            .eq("updated_at", row.updated_at);
        }
        const { data, error } = await query.select("id, status, submitted_at, updated_at");
        if (error) throw error;
        const saved = Array.isArray(data) ? data[0] : data;
        if (saved) {
          return { row: this.noteCloudExam({ ...(row || {}), ...plan.write, user_id: uid, ...saved }), dropped: false, foreign: plan.foreign };
        }
        row = undefined; // another device wrote first: read it again
      }
      throw Object.assign(new Error("這份考卷剛在另一台裝置更新，稍後再存一次"), { tryAgain: true });
    }

    // Uploads what is unsent of one paper, one upload at a time. Throws when it could not be sent (still queued).
    sendExam(cid, { late = false } = {}) {
      const uid = this.user.id;
      const walKey = `e::${cid}`;
      return this.serialUpload(walKey, async () => {
        let change = this.pendingExamPayloads.get(cid);
        if (!change || this.user?.id !== uid) return;
        // The pen can move a stroke while this is on its way: send a copy of the ink as it is now.
        const ink = { ...(change.paper.strokes_by_question || {}) };
        for (const q of Object.keys(change.ink)) {
          if (!ink[q]) continue;
          const copy = JSON.parse(JSON.stringify(ink[q]));
          this._examInkKeys.set(ink[q], this.examInkKeys(copy));
          ink[q] = copy;
        }
        change = { ...change, paper: { ...change.paper, strokes_by_question: ink } };
        this.pendingExamPayloads.delete(cid);
        this.sendingExams.set(cid, change);
        let done = null;
        try {
          try { await this._walWrites.get(walKey); } catch (_) {}
          done = await this.uploadExamChange(uid, cid, change, { late: late || Date.now() - (change.at || 0) > 60000 });
        } catch (err) {
          this.sendingExams.delete(cid);
          this.pendingExamPayloads.set(cid, window.ExamMerge.join(change, this.pendingExamPayloads.get(cid)));
          await this.writeExamQueue(uid, cid);
          throw err;
        }
        this.sendingExams.delete(cid);
        if (done.dropped) {
          // Handed in on another device: that paper stays. This device keeps its own copy to itself.
          const left = window.ExamMerge.join(change, this.pendingExamPayloads.get(cid));
          this.pendingExamPayloads.delete(cid);
          this.examsSubmittedElsewhere.add(cid);
          try { await this.store?.setKV(`kept_exam::${uid}::${cid}`, { at: Date.now(), paper: left.paper }); } catch (_) {}
        }
        await this.writeExamQueue(uid, cid);
        await this.settleExam(uid, cid, done);
      });
    }

    async settleExam(uid, cid, { row, dropped, foreign }) {
      if (!row) return;
      const record = this._examRecordOf.get(cid);
      if (!dropped) this.adoptCloudExam(record, row);
      try { await this.store?.putExamSession(uid, cid, this.shownExam(row, cid)); } catch (_) {}
      try {
        if (dropped) this.onExamSubmittedElsewhere(cid);
        else if (foreign) this.onExamReplaced(cid);
      } catch (_) {}
    }

    async loadMockExamSessions(targetUserIdOverride = null) {
      const targetUserId = targetUserIdOverride || this.getTargetUserId();
      if (!targetUserId) return [];

      if (this.mockMode) {
        const list = (window.__QUIZ_MOCK__.examSessions || []).filter((s) => s.user_id === targetUserId);
        return this.mergePendingExamSessions(targetUserId, list);
      }

      if (!this.checkOnline() || !this.client) {
        return this.mergePendingExamSessions(targetUserId, []);
      }

      try {
        const { data: pagedRows, error } = await fetchAllPages(() => this.client
          .from("mock_exam_sessions")
          .select("*")
          .eq("user_id", targetUserId)
          .order("id", { ascending: true }));
        const data = pagedRows ? sortByUpdatedDesc(pagedRows) : pagedRows;
        if (error) {
          if (isMissingTableError(error)) return this.mergePendingExamSessions(targetUserId, []);
          throw error;
        }
        const own = !this.isViewingStudent() && targetUserId === this.user?.id;
        const rows = own ? (data || []).map((row) => this.noteCloudExam(row)) : (data || []);
        if (own && this.store) {
          for (const row of rows) {
            if (row?.client_session_id) {
              const hasPend = await this.store.get("pending_exam_sessions", `${targetUserId}::${row.client_session_id}`);
              if (!hasPend) {
                await this.store.putExamSession(targetUserId, row.client_session_id, row);
              }
            }
          }
        }
        return this.mergePendingExamSessions(targetUserId, rows);
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          this.emitConnectivity();
        }
        return this.mergePendingExamSessions(targetUserId, []);
      }
    }

    async loadMockExamSessionDetail(clientSessionId, targetUserIdOverride = null) {
      const targetUserId = targetUserIdOverride || this.getTargetUserId();
      if (!targetUserId || !clientSessionId) return null;

      if (this.mockMode) {
        const local = await this.store?.get("exam_sessions", `${targetUserId}::${clientSessionId}`);
        const cloud = (window.__QUIZ_MOCK__.examSessions || []).find(
          (s) => s.user_id === targetUserId && s.client_session_id === clientSessionId
        );
        return local || cloud || null;
      }

      if (!this.checkOnline() || !this.client) {
        return await this.store?.get("exam_sessions", `${targetUserId}::${clientSessionId}`);
      }

      try {
        const { data, error } = await this.client
          .from("mock_exam_sessions")
          .select("*")
          .eq("user_id", targetUserId)
          .eq("client_session_id", clientSessionId)
          .maybeSingle();
        if (error) {
          if (isMissingTableError(error)) return null;
          throw error;
        }
        // Work not sent yet from this device goes on top of the cloud's paper.
        if (!this.isViewingStudent() && targetUserId === this.user?.id) {
          const row = data ? this.noteCloudExam(data) : null;
          if (this.store) this.adoptQueuedExam(await this.store.get("pending_exam_sessions", `${targetUserId}::${clientSessionId}`));
          const shown = this.shownExam(row, clientSessionId);
          if (shown) return shown;
        }
        return data || (await this.store?.get("exam_sessions", `${targetUserId}::${clientSessionId}`));
      } catch (_) {
        return await this.store?.get("exam_sessions", `${targetUserId}::${clientSessionId}`);
      }
    }

    saveMockExamSession(session, { immediate = false } = {}) {
      if (!session || !session.client_session_id || !session.exam_id || !this.user || this.isViewingStudent()) return;
      const uid = this.user.id;
      const cid = session.client_session_id;
      // Never push an in-progress copy of a paper the cloud already has as handed in.
      if (session.status !== "submitted" && this.examsSubmittedElsewhere.has(cid)) return;
      const payload = {
        client_session_id: cid,
        user_id: uid,
        exam_id: session.exam_id,
        attempt_no: Math.max(1, Number(session.attempt_no) || 1),
        status: session.status === "submitted" ? "submitted" : "in_progress",
        started_at: session.started_at || new Date().toISOString(),
        submitted_at: session.submitted_at || null,
        duration_seconds: Math.max(0, Math.round(Number(session.duration_seconds) || 0)),
        overtime_seconds: Math.max(0, Math.round(Number(session.overtime_seconds) || 0)),
        objective_score: Number((Number(session.objective_score) || 0).toFixed(2)),
        subjective_score: Number((Number(session.subjective_score) || 0).toFixed(2)),
        total_score: Number((Number(session.total_score) || 0).toFixed(2)),
        max_score: Number((Number(session.max_score) || 100).toFixed(2)),
        // Copies: the app goes on editing its own while this waits to be sent.
        item_results: session.item_results && typeof session.item_results === "object" ? { ...session.item_results } : {},
        strokes_by_question: session.strokes_by_question && typeof session.strokes_by_question === "object" ? { ...session.strokes_by_question } : {}
      };

      const localCopy = { ...payload, updated_at: new Date().toISOString() };
      const onlineNow = this.checkOnline();
      if (!this.mockMode) {
        const change = window.ExamMerge.diff(this._examSeen.get(session) || null, payload, (e) => this.examInkKeys(e));
        this._examRecordOf.set(cid, session);
        this.rememberExam(session);
        if (change) this.pendingExamPayloads.set(cid, window.ExamMerge.join(this.pendingExamPayloads.get(cid), change));
        else if (!this.pendingExamPayloads.has(cid)) return;
      }
      this.store?.putExamSession(uid, cid, localCopy);

      // Write-ahead (see writeAheadKeys): queued before upload, removed after success.
      if (!this.mockMode && onlineNow) {
        this.writeAheadKeys.add(`e::${cid}`);
        this._walWrites.set(`e::${cid}`, this.writeExamQueue(uid, cid));
      }
      if (this.mockMode) {
        if (!onlineNow) {
          this.store?.putPendingExamSession(uid, cid, payload).then(() => this.refreshPendingCount());
          return;
        }
        window.__QUIZ_MOCK__.examSessions = window.__QUIZ_MOCK__.examSessions || [];
        const list = window.__QUIZ_MOCK__.examSessions;
        const idx = list.findIndex((s) => s.user_id === uid && s.client_session_id === cid);
        if (idx >= 0) list[idx] = { ...list[idx], ...localCopy };
        else list.push({ id: Date.now(), ...localCopy });
        this.pendingExamPayloads.delete(cid);
        this.store?.delPendingExamSession(uid, cid).then(() => this.refreshPendingCount());
        this.onStatusChange("synced", "模擬考作答已自動儲存");
        return;
      }

      if (!onlineNow) {
        this.writeAheadKeys.delete(`e::${cid}`);
        this.writeExamQueue(uid, cid).then(() => this.refreshPendingCount());
        return;
      }

      this.onStatusChange("saving", "儲存模擬考紀錄中...");
      if (this.examSaveTimers.has(cid)) {
        clearTimeout(this.examSaveTimers.get(cid));
        this.examSaveTimers.delete(cid);
      }
      if (immediate) {
        this.commitMockExamSession(cid);
      } else {
        const timer = setTimeout(() => {
          this.examSaveTimers.delete(cid);
          this.commitMockExamSession(cid);
        }, 800);
        this.examSaveTimers.set(cid, timer);
      }
    }

    async commitMockExamSession(cid) {
      if (!this.pendingExamPayloads.has(cid) || !this.user) return;
      const uid = this.user.id;
      const walKey = `e::${cid}`;
      try { await this._walWrites.get(walKey); } catch (_) {}

      if (!this.checkOnline() || !this.client) {
        this.writeAheadKeys.delete(walKey);
        await this.writeExamQueue(uid, cid);
        await this.refreshPendingCount();
        return;
      }

      try {
        await this.sendExam(cid);
        this.lastSyncError = null;
      } catch (err) {
        if (isLikelyNetworkError(err)) {
          this.isOnline = false;
          if (typeof navigator !== "undefined" && navigator.onLine !== false) {
            this.scheduleReplayRetry();
          }
        } else if (err?.tryAgain) {
          this.scheduleReplayRetry();
        } else {
          this.lastSyncError = this.formatSyncError(err);
        }
        // Stays queued, now counted as pending.
        this.writeAheadKeys.delete(walKey);
      }
      if (!this.unsentExam(cid)) {
        this.writeAheadKeys.delete(walKey);
        this._walWrites.delete(walKey);
      }
      await this.refreshPendingCount();
    }

    // ------------------------------------------------------------------------
    // Archive Previous Attempt to attempt_revisions & Start Clean-Canvas Retry
    // Works 100% OFFLINE (queues revision + fresh attempt in IndexedDB!)
    // ------------------------------------------------------------------------
    async archiveAndStartRetry(question, currentRecord, { mode = "review", durationSeconds = 0 } = {}) {
      if (!question || !this.user || this.isViewingStudent()) return null;
      if (this.checkOnline()) {
        await this.flushAllPending();
      }

      const uid = this.user.id;
      const qId = question.id;
      // Another device may have gone on with this question since this card was drawn: archive the
      // answer as it is in the cloud now, not this device's older copy.
      let staleInk = false;
      if (this.checkOnline() && !this.mockMode && this.client && !this.unsentAttempt(qId)) {
        try {
          const row = await this.fetchAttemptRow(uid, qId);
          if (row) {
            const older = window.AttemptMerge.normalize(currentRecord).attempt_count < (Number(row.attempt_count) || 1);
            staleInk = this._inkSeen.get(qId)?.at !== row.updated_at;
            this.noteCloudRow(row);
            this.adoptCloudRow(currentRecord, row);
            // Already restarted there and still empty: use that page.
            if (older && !window.AttemptMerge.hasWork(row)) {
              const page = await this.loadQuestionDetail(qId, true);
              return { attempt: { ...currentRecord, strokes: page.strokes, teacher_strokes: page.teacher_strokes || [] }, revisions: page.revisions };
            }
          }
        } catch (err) {
          if (!isLikelyNetworkError(err)) throw err;
          this.isOnline = false;
        }
      }
      const detail = await this.loadQuestionDetail(qId, staleInk);
      if (staleInk && !detail._loadFailed) {
        currentRecord.strokes = detail.strokes;
        currentRecord.pad_height = detail.pad_height;
      }
      const maxExistingRev = (detail.revisions || []).reduce((m, r) => Math.max(m, Number(r.revision_no) || 0), 0);
      let nextRevNo = maxExistingRev + 1;
      const revisionRow = {
        user_id: uid,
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

      // The teacher's red pen belongs to the attempt being archived. The database
      // copies it into the revision itself (students can't write teacher fields);
      // the local copy here only keeps the screen right until the next load.
      const archivedTeacherInk = Array.isArray(currentRecord.teacher_strokes)
        ? currentRecord.teacher_strokes
        : (Array.isArray(detail.teacher_strokes) ? detail.teacher_strokes : []);
      const localInserted = { id: `local_${Date.now()}_${nextRevNo}`, ...revisionRow, teacher_strokes: archivedTeacherInk };

      if (!this.checkOnline()) {
        // Offline retry: save archived revision in IndexedDB + queue for auto-sync on reconnect!
        detail.revisions = [...(detail.revisions || []), localInserted];
        await this.store?.putPendingRevision(uid, qId, nextRevNo, revisionRow);
      } else if (this.mockMode) {
        window.__QUIZ_MOCK__.revisions = window.__QUIZ_MOCK__.revisions || [];
        window.__QUIZ_MOCK__.revisions.push(localInserted);
        detail.revisions = [...(detail.revisions || []), localInserted];
      } else {
        try {
          const inserted = await this.insertRevision(revisionRow);
          if (inserted?.revision_no) nextRevNo = Number(inserted.revision_no);
          const savedRev = inserted
            ? { ...localInserted, ...inserted, teacher_strokes: Array.isArray(inserted.teacher_strokes) ? inserted.teacher_strokes : archivedTeacherInk }
            : localInserted;
          detail.revisions = [...(detail.revisions || []), savedRev];
        } catch (err) {
          if (isLikelyNetworkError(err)) {
            this.isOnline = false;
            detail.revisions = [...(detail.revisions || []), localInserted];
            await this.store?.putPendingRevision(uid, qId, nextRevNo, revisionRow);
          } else {
            throw err;
          }
        }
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
        pad_height: 260,
        teacher_strokes: []
      };

      // Same history as the old page, so the save below knows what 重練 changes.
      if (this._recordSeen.has(currentRecord)) this._recordSeen.set(nextAttempt, this._recordSeen.get(currentRecord));

      detail.strokes = [];
      detail.teacher_strokes = [];
      detail.pad_height = 260;
      this.detailCache.set(`${uid}::${qId}`, detail);
      await this.store?.setDetail(uid, qId, detail);

      this.scheduleSaveAttempt(question, nextAttempt, {
        immediate: true, ink: true, leftInk: window.AttemptMerge.strokeKeys(revisionRow.strokes)
      });
      await this.refreshPendingCount();
      return { attempt: nextAttempt, revisions: detail.revisions };
    }

    // ------------------------------------------------------------------------
    // Online-Only Teacher & Admin Operations (Strictly Guarded When Offline)
    // ------------------------------------------------------------------------
    async saveTeacherNote(studentId, questionId, note) {
      if (!this.isTeacher()) throw new Error("僅管理員可撰寫批註");
      if (!this.requireOnline("儲存老師批註")) throw new Error("目前處於離線狀態，無法儲存批註");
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
        this.onStatusChange("error", "批註儲存失敗：" + (window.UI?.errorText ? window.UI.errorText(error).text : error.message));
        throw error;
      }
      this.onStatusChange("synced", "已儲存批註");
      return true;
    }

    // ------------------------------------------------------------------------
    // Teacher red-pen saves: queued until the server confirms
    // Every change is kept in localStorage (per teacher) until its RPC succeeds,
    // so a dropped connection, a failed save or closing the app right after
    // drawing never loses the red pen. Retries on reconnect, on return to the
    // app, on a back-off timer and on the next app start.
    // ------------------------------------------------------------------------
    teacherInkStorageKey() {
      return this.user ? `qb_teacher_ink_pending::${this.user.id}` : null;
    }

    readTeacherInkQueue() {
      if (this._teacherInkQueue) return this._teacherInkQueue;
      let q = {};
      const key = this.teacherInkStorageKey();
      if (key) {
        try { q = JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (_) { q = {}; }
      }
      this._teacherInkQueue = q;
      this._teacherInkQueueUser = this.user?.id || null;
      return q;
    }

    writeTeacherInkQueue() {
      const key = this.teacherInkStorageKey();
      if (!key) return;
      const q = this._teacherInkQueue || {};
      try {
        if (Object.keys(q).length === 0) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(q));
      } catch (_) {
        // Storage full or blocked: the in-memory queue still retries while the app stays open.
      }
    }

    teacherInkPendingCount() {
      if (!this.user || !this.isTeacher()) return 0;
      if (this._teacherInkQueueUser && this._teacherInkQueueUser !== this.user.id) this._teacherInkQueue = null;
      return Object.keys(this.readTeacherInkQueue()).length;
    }

    queueTeacherInkJob(jobKey, job, { immediate = false, delayMs = 650 } = {}) {
      const q = this.readTeacherInkQueue();
      this._teacherInkSeq = (this._teacherInkSeq || 0) + 1;
      q[jobKey] = { ...job, seq: this._teacherInkSeq };
      this.writeTeacherInkQueue();
      if (!this._teacherInkTimers) this._teacherInkTimers = new Map();
      const prevTimer = this._teacherInkTimers.get(jobKey);
      if (prevTimer) clearTimeout(prevTimer);
      if (immediate) {
        this._teacherInkTimers.delete(jobKey);
        return this.flushTeacherInk([jobKey]);
      }
      this._teacherInkTimers.set(jobKey, setTimeout(() => {
        this._teacherInkTimers.delete(jobKey);
        this.flushTeacherInk([jobKey]);
      }, delayMs));
      return undefined;
    }

    async sendTeacherInkJob(job) {
      if (this.mockMode) {
        if (job.type === "note") {
          const existing = (window.__QUIZ_MOCK__.attempts || []).find((a) => a.user_id === job.studentId && a.question_id === job.questionId);
          if (existing) existing.teacher_note = job.note;
        } else if (job.type === "exam") {
          const existing = (window.__QUIZ_MOCK__.examSessions || []).find((x) => x.id === job.sessionId);
          if (existing) existing.teacher_strokes_by_question = job.payload;
        } else {
          const existing = (window.__QUIZ_MOCK__.attempts || []).find((a) => a.user_id === job.studentId && a.question_id === job.questionId);
          if (existing) existing.teacher_strokes = job.strokes;
        }
        return { ok: true };
      }
      if (!this.client) return { ok: false, retry: true };
      if (job.type === "note") {
        const { error: noteErr } = await this.client.rpc("save_teacher_note", {
          p_user_id: job.studentId,
          p_question_id: job.questionId,
          p_note: job.note
        });
        if (noteErr && (Number(noteErr.status) === 401 || /jwt/i.test(String(noteErr.message || "")))) this.authExpired = true;
        return noteErr ? { ok: false, retry: true, text: String(noteErr.message || "") } : { ok: true };
      }
      const { error } = job.type === "exam"
        // mock_exam_sessions.id is a bigint; the RPC takes it as a number.
        ? await this.client.rpc("save_exam_teacher_strokes", { p_session_id: Number(job.sessionId), p_teacher_strokes: job.payload })
        : await this.client.rpc("save_teacher_strokes", { p_user_id: job.studentId, p_question_id: job.questionId, p_strokes: job.strokes });
      if (!error) return { ok: true };
      const msg = String(error.message || "") + String(error.code || "");
      if (Number(error.status) === 401 || /jwt/i.test(msg)) this.authExpired = true;
      if (job.type === "exam" && /save_exam_teacher_strokes|PGRST202|42883|22P02|type uuid/i.test(msg)) {
        return { ok: false, retry: false, text: "請先於 Supabase SQL Editor 執行 supabase/migrations/20261211_fix_exam_teacher_strokes_bigint.sql" };
      }
      if (job.type !== "exam" && /save_teacher_strokes|PGRST202|42883/i.test(msg)) {
        return { ok: false, retry: false, text: "請先於 Supabase SQL Editor 執行 schema_teacher_ink.sql" };
      }
      return { ok: false, retry: true, text: String(error.message || "") };
    }

    async flushTeacherInk(onlyKeys = null) {
      if (!this.user || !this.isTeacher()) return true;
      const q = this.readTeacherInkQueue();
      const keys = (onlyKeys || Object.keys(q)).filter((k) => q[k]);
      if (keys.length === 0) return true;
      if (this._teacherInkTimers) {
        for (const k of keys) {
          const t = this._teacherInkTimers.get(k);
          if (t) { clearTimeout(t); this._teacherInkTimers.delete(k); }
        }
      }
      if (!this.checkOnline()) {
        this.onStatusChange("offline", "老師批改已暫存在這台裝置，恢復連線後會自動上傳");
        await this.refreshPendingCount();
        return false;
      }
      this.onStatusChange("saving", "儲存老師批改中...");
      let allOk = true;
      let lastText = "";
      let canRetry = false;
      for (const k of keys) {
        const job = q[k];
        if (!job) continue;
        let res;
        try {
          res = await this.sendTeacherInkJob(job);
        } catch (err) {
          res = { ok: false, retry: true, text: String(err?.message || err || "") };
        }
        if (res.ok) {
          // Only drop it if no newer stroke was queued while this one was in flight.
          if (q[k] && q[k].seq === job.seq) delete q[k];
        } else {
          allOk = false;
          lastText = res.text || lastText;
          if (res.retry) canRetry = true;
        }
      }
      this.writeTeacherInkQueue();
      if (allOk) {
        this._teacherInkRetryDelay = 0;
        this.onStatusChange("synced", "已儲存老師批改");
      } else {
        this.onStatusChange("error", canRetry
          ? "老師批改還沒存到雲端，已暫存在這台裝置，稍後會自動重試"
          : lastText || "老師批改儲存失敗");
        if (canRetry) this.scheduleTeacherInkRetry();
      }
      await this.refreshPendingCount();
      return allOk;
    }

    scheduleTeacherInkRetry() {
      if (this._teacherInkRetryTimer) return;
      const delay = Math.min(60000, Math.max(3000, (this._teacherInkRetryDelay || 1500) * 2));
      this._teacherInkRetryDelay = delay;
      this._teacherInkRetryTimer = setTimeout(() => {
        this._teacherInkRetryTimer = null;
        this.flushTeacherInk();
      }, delay);
    }

    scheduleSaveTeacherStrokes(studentId, questionId, strokes, { immediate = false } = {}) {
      if (!this.isTeacher() || !studentId || !questionId) return undefined;
      const list = Array.isArray(strokes) ? strokes : [];
      const cacheKey = `${studentId}::${questionId}`;
      const cached = this.detailCache.get(cacheKey);
      if (cached) cached.teacher_strokes = list;
      return this.queueTeacherInkJob(`p::${cacheKey}`, { type: "practice", studentId, questionId, strokes: list }, { immediate });
    }

    // Teacher's written note on one question: saved a moment after typing stops,
    // through the same retry queue as the red pen.
    scheduleSaveTeacherNote(studentId, questionId, note, { immediate = false } = {}) {
      if (!this.isTeacher() || !studentId || !questionId) return undefined;
      const clean = String(note || "");
      const cached = this.detailCache.get(`${studentId}::${questionId}`);
      if (cached) cached.teacher_note = clean;
      return this.queueTeacherInkJob(`n::${studentId}::${questionId}`, { type: "note", studentId, questionId, note: clean }, { immediate, delayMs: 1200 });
    }

    scheduleSaveExamTeacherStrokes(sessionId, teacherStrokesByQ, { immediate = false } = {}) {
      if (!this.isTeacher() || !sessionId) return undefined;
      const payload = teacherStrokesByQ && typeof teacherStrokesByQ === "object" ? teacherStrokesByQ : {};
      return this.queueTeacherInkJob(`e::${sessionId}`, { type: "exam", sessionId, payload }, { immediate });
    }

    // ---- App version report (20261216_app_clients.sql) ----
    // Each device says which version it runs, so 學員管理 can show who is still on an old copy.
    deviceId() {
      const KEY = "quiz_bank_device_id";
      try {
        let id = localStorage.getItem(KEY);
        if (!id || id.length < 8 || id.length > 64) {
          id = (window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
          localStorage.setItem(KEY, id);
        }
        return id;
      } catch (_) {
        return "";
      }
    }

    deviceLabel() {
      const ua = String(navigator.userAgent || "");
      const touch = (navigator.maxTouchPoints || 0) > 1;
      let kind = "電腦";
      if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) kind = "iPad";
      else if (/iPhone|iPod/.test(ua)) kind = "iPhone";
      else if (/Android/.test(ua)) kind = /Mobile/.test(ua) ? "Android 手機" : "Android 平板";
      else if (/Macintosh/.test(ua)) kind = "Mac";
      else if (/Windows/.test(ua)) kind = "Windows";
      else if (/CrOS/.test(ua)) kind = "Chromebook";
      const standalone = window.navigator.standalone === true
        || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
      return `${kind}・${standalone ? "主畫面 App" : "瀏覽器"}`;
    }

    // Quiet: never shows an error. Sent at most every 10 minutes unless the version changed.
    async reportAppClient({ force = false } = {}) {
      if (this.mockMode || !this.client || !this.user || this._appClientsMissing) return;
      if (!this.checkOnline()) return;
      const version = window.CHEM_CONFIG?.APP_VERSION || "";
      const now = Date.now();
      if (!force && this._appReport && this._appReport.version === version && now - this._appReport.at < 10 * 60 * 1000) return;
      const deviceId = this.deviceId();
      if (!deviceId) return;
      this._appReport = { version, at: now };
      try {
        const { error } = await this.client.rpc("report_app_client", {
          p_device_id: deviceId,
          p_app_version: version,
          p_device_label: this.deviceLabel()
        });
        if (error) {
          const msg = `${error.code || ""} ${error.message || ""}`;
          // Not set up in the database yet: stop asking until the next reload.
          if (/PGRST202|42883|report_app_client/.test(msg)) this._appClientsMissing = true;
          else this._appReport = null;
        }
      } catch (_) {
        this._appReport = null;
      }
    }

    // 名片（js/prizes.js）：同學只看得到名字、頭貼、頭像框、橫幅、徽章。
    // 寫入只走 save_profile_card、讀取只走 classmate_cards（supabase/migrations/20261218_profile_cards.sql）。
    // 資料庫還沒加這兩個函式時安靜略過，回 { missing: true }。
    _cardsMissingErr(error) {
      const msg = `${error?.code || ""} ${error?.message || ""}`;
      return /PGRST202|PGRST205|42883|42P01|profile_card|classmate_cards/.test(msg);
    }

    async saveProfileCard(card) {
      if (this.mockMode || !this.client || !this.user || this._cardsMissing) return { missing: Boolean(this._cardsMissing) };
      if (!this.checkOnline()) return { offline: true };
      try {
        const { error } = await this.client.rpc("save_profile_card", { p_card: card });
        if (error) {
          if (this._cardsMissingErr(error)) { this._cardsMissing = true; return { missing: true }; }
          return { error };
        }
        return { ok: true };
      } catch (error) {
        return { error };
      }
    }

    // 兌換獎品（supabase/migrations/20261218_prize_shop.sql）：自己擁有的獎品，和用代幣兌換。
    // 資料庫還沒加表時安靜略過，回 { missing: true }。
    _prizeMissingErr(error) {
      const msg = `${error?.code || ""} ${error?.message || ""}`;
      return /PGRST202|PGRST205|42883|42P01|prize_owned|prize_items|buy_prize/.test(msg) && !/代幣|兌換|已經有|找不到這個獎品|一開始就有|成就/.test(msg);
    }

    async loadOwnedPrizes() {
      if (this.mockMode) {
        const rows = window.__QUIZ_MOCK__?.prizeOwned;
        return Array.isArray(rows) ? { rows } : { missing: true };
      }
      if (!this.client || !this.user) return { rows: [] };
      if (this._prizesMissing) return { missing: true };
      if (!this.checkOnline()) return { offline: true };
      try {
        const { data, error } = await this.client
          .from("prize_owned")
          .select("item_id, how, acquired_at")
          .eq("user_id", this.user.id);
        if (error) {
          if (this._prizeMissingErr(error)) { this._prizesMissing = true; return { missing: true }; }
          return { error };
        }
        return { rows: Array.isArray(data) ? data : [] };
      } catch (error) {
        return { error };
      }
    }

    // 回傳 { ok, item, price, balance } 或 { message }（資料庫給的白話原因，例如代幣不夠）
    async buyPrize(itemId) {
      if (!this.client || !this.user) return { message: "請先登入" };
      if (!this.checkOnline()) return { message: "目前離線，連上網路才能兌換" };
      try {
        const { data, error } = await this.client.rpc("buy_prize", { p_item_id: itemId });
        if (error) {
          if (this._prizeMissingErr(error)) { this._prizesMissing = true; return { missing: true, message: "兌換還沒開放" }; }
          return { message: error.message || "兌換沒有成功，等一下再試" };
        }
        return { ok: true, ...(data || {}) };
      } catch (error) {
        return { message: "兌換沒有成功，等一下再試" };
      }
    }

    // ------------------------------------------------------------------------
    // 每日單字（supabase/migrations/20261219_vocab_daily.sql）。資料表還沒建時安靜地回傳 missing。
    // ------------------------------------------------------------------------
    _vocabMissingErr(error) {
      // 只有「資料表或函式不存在」才算還沒建好；其他錯誤（權限、連線）不要把入口永遠藏起來
      return /^(PGRST202|PGRST205|42883|42P01)$/.test(String(error?.code || ""));
    }

    async _vocabRpc(fn, args, fallback) {
      if (this.mockMode) return { ok: false, missing: true };
      if (!this.client || !this.user) return { ok: false, message: "請先登入" };
      if (this._vocabMissing) return { ok: false, missing: true };
      if (!this.checkOnline()) return { ok: false, message: "目前離線，連上網路才能做每日單字" };
      try {
        const { data, error } = await this.client.rpc(fn, args);
        if (error) {
          if (this._vocabMissingErr(error)) { this._vocabMissing = true; return { ok: false, missing: true }; }
          return { ok: false, message: error.message || fallback };
        }
        return { ok: true, ...(data && typeof data === "object" ? data : { value: data }) };
      } catch (_) {
        return { ok: false, message: fallback };
      }
    }

    // 入口要不要顯示：{ open } 或 { missing }（還沒建表）
    async loadVocabList(listId) {
      if (this.mockMode || !this.client || !this.user) return { missing: true };
      if (this._vocabMissing) return { missing: true };
      if (!this.checkOnline()) return { offline: true };
      try {
        const { data, error } = await this.client.from("vocab_lists").select("id, open_to_students").eq("id", listId).maybeSingle();
        if (error) {
          if (this._vocabMissingErr(error)) { this._vocabMissing = true; return { missing: true }; }
          return { error };
        }
        return data ? { open: !!data.open_to_students } : { missing: true };
      } catch (error) {
        return { error };
      }
    }

    vocabStart(listId) {
      return this._vocabRpc("vocab_daily_start", { p_list: listId }, "讀不到今天的題目，等一下再試");
    }

    vocabAnswer(slot, choice) {
      return this._vocabRpc("vocab_answer", { p_slot: slot, p_choice: choice }, "沒有送出，等一下再試");
    }

    vocabImport(listId, rows) {
      return this._vocabRpc("vocab_import", { p_list: listId, p_rows: rows }, "匯入單字沒有成功");
    }

    // 每日單字提醒（supabase/migrations/20261219_vocab_push.sql）。{ row } / { missing }
    async loadVocabReminder() {
      if (!this.client || !this.user) return { missing: true };
      if (this._vocabPushMissing) return { missing: true };
      if (!this.checkOnline()) return { offline: true };
      try {
        const [rem, subs] = await Promise.all([
          this.client.from("vocab_reminders").select("enabled, remind_at").eq("user_id", this.user.id).maybeSingle(),
          this.client.from("push_subscriptions").select("endpoint").eq("user_id", this.user.id)
        ]);
        const err = rem.error || subs.error;
        if (err) {
          if (/^(PGRST205|42P01)$/.test(String(err.code || ""))) {
            this._vocabPushMissing = true;
            return { missing: true };
          }
          return { error: err };
        }
        return { row: rem.data || null, endpoints: (subs.data || []).map((r) => r.endpoint) };
      } catch (error) {
        return { error };
      }
    }

    // 推播用的公開金鑰：{ key } / { missing }
    async loadVapidPublicKey() {
      if (!this.client || !this.user || this._vocabPushMissing) return { missing: true };
      if (!this.checkOnline()) return { offline: true };
      try {
        const { data, error } = await this.client.rpc("vocab_push_public_key");
        if (error) {
          if (/^(PGRST202|42883)$/.test(String(error.code || ""))) this._vocabPushMissing = true;
          return { missing: true };
        }
        return data ? { key: String(data) } : { missing: true };
      } catch (_) {
        return { missing: true };
      }
    }

    saveVocabReminder(enabled, remindAt) {
      return this._vocabRpc("vocab_reminder_save", { p_enabled: !!enabled, p_remind_at: remindAt }, "提醒時間沒有存到，等一下再試");
    }

    savePushSubscription(sub) {
      const j = sub && typeof sub.toJSON === "function" ? sub.toJSON() : sub;
      return this._vocabRpc("push_subscription_save", {
        p_endpoint: j?.endpoint || "",
        p_p256dh: j?.keys?.p256dh || "",
        p_auth: j?.keys?.auth || "",
        p_user_agent: (typeof navigator !== "undefined" ? navigator.userAgent : "").slice(0, 300)
      }, "這台裝置沒有登記成功，等一下再試");
    }

    deletePushSubscription(endpoint) {
      return this._vocabRpc("push_subscription_delete", { p_endpoint: endpoint }, "沒有取消成功，等一下再試");
    }

    // 每日單字提醒：請伺服器（Edge Function vocab-reminder 測試模式）寄一則測試通知到自己登記過的裝置
    async sendTestPush() {
      if (this.mockMode || !this.client || !this.user) return { ok: false, message: "要先登入才能測試" };
      if (!this.checkOnline()) return { ok: false, message: "目前離線，連上網路再試" };
      try {
        const { data, error } = await this.client.functions.invoke("vocab-reminder", { body: { test: true } });
        if (error) {
          let msg = "";
          try { msg = (await error.context?.json?.())?.error || ""; } catch (_) {}
          return { ok: false, message: `伺服器沒有寄出（${msg || error.message || "錯誤"}）` };
        }
        return { ok: true, ...(data || {}) };
      } catch (err) {
        return { ok: false, message: `連不到伺服器（${String(err?.message || err).slice(0, 60)}）` };
      }
    }

    vocabFeedback(rating, listId) {
      return this._vocabRpc("vocab_feedback_save", { p_rating: rating, p_list: listId }, "沒有存到，等一下再試");
    }

    // 老師：每個學生的新字級數和最近一次「太難 / 剛剛好 / 太簡單」
    async loadVocabClass(listId) {
      if (!this.client || !this.user || !this.isTeacher()) return { rows: [] };
      if (!this.checkOnline()) return { message: "目前離線，連上網路才能看" };
      try {
        const students = await this.fetchStudents();
        const [lv, fb, nb] = await Promise.all([
          this.client.from("vocab_learners").select("user_id, level, updated_at").eq("list_id", listId),
          this.client.from("vocab_feedback").select("user_id, day, rating, level_after").eq("list_id", listId).order("day", { ascending: false }).limit(500),
          this.client.from("vocab_progress").select("user_id").eq("in_notebook", true)
        ]);
        const err = lv.error || fb.error || nb.error;
        if (err) return { message: err.message || "讀不到" };
        const level = new Map((lv.data || []).map((r) => [r.user_id, r.level]));
        const last = new Map();
        (fb.data || []).forEach((r) => { if (!last.has(r.user_id)) last.set(r.user_id, r); });
        const nbCount = new Map();
        (nb.data || []).forEach((r) => nbCount.set(r.user_id, (nbCount.get(r.user_id) || 0) + 1));
        const people = [{ id: this.user.id, display_name: this.profile?.display_name || "管理員" }]
          .concat((students || []).filter((s) => !s.is_archived && s.id !== this.user.id));
        return {
          rows: people.map((s) => ({
            id: s.id,
            name: s.nickname || s.display_name || s.email || "",
            level: level.get(s.id) ?? null,
            last: last.get(s.id) || null,
            notebook: nbCount.get(s.id) || 0
          }))
        };
      } catch (_) {
        return { message: "讀不到，等一下再試" };
      }
    }

    async loadVocabNotebook(listId) {
      if (!this.client || !this.user) return { message: "請先登入" };
      if (this._vocabMissing) return { rows: [] };
      if (!this.checkOnline()) return { message: "目前離線，連上網路才能看單字本" };
      try {
        const { data, error } = await this.client
          .from("vocab_progress")
          .select("word_id, streak, right_n, wrong_n, added_at, vocab_words!inner(w, h, pos, level, zh, zh_full, ex_en, ex_zh, list_id)")
          .eq("user_id", this.user.id)
          .eq("in_notebook", true)
          .eq("vocab_words.list_id", listId)
          .order("added_at", { ascending: false });
        if (error) return { message: error.message || "讀不到單字本" };
        return { rows: Array.isArray(data) ? data : [] };
      } catch (_) {
        return { message: "讀不到單字本，等一下再試" };
      }
    }

    async loadClassmateCards() {
      if (this.mockMode) {
        const rows = window.__QUIZ_MOCK__?.classmateCards;
        return Array.isArray(rows) ? { rows } : { missing: true };
      }
      if (!this.client || !this.user) return { rows: [] };
      if (this._cardsMissing) return { missing: true };
      if (!this.checkOnline()) return { offline: true };
      try {
        const { data, error } = await this.client.rpc("classmate_cards");
        if (error) {
          if (this._cardsMissingErr(error)) { this._cardsMissing = true; return { missing: true }; }
          return { error };
        }
        return { rows: Array.isArray(data) ? data : [] };
      } catch (error) {
        return { error };
      }
    }

    // Teacher only: every device's last report, grouped by user id.
    async fetchAppClients() {
      if (this.mockMode) {
        return Array.isArray(window.__QUIZ_MOCK__?.appClients) ? window.__QUIZ_MOCK__.appClients : null;
      }
      if (!this.client || !this.isTeacher() || this._appClientsMissing) return null;
      try {
        const { data, error } = await this.client
          .from("app_clients")
          .select("user_id, device_id, device_label, app_version, last_seen_at")
          .order("last_seen_at", { ascending: false });
        if (error) {
          const msg = `${error.code || ""} ${error.message || ""}`;
          if (/42P01|PGRST205|app_clients/.test(msg)) this._appClientsMissing = true;
          return null;
        }
        return data || [];
      } catch (_) {
        return null;
      }
    }

    async fetchStudents() {
      if (this.mockMode) {
        const clients = await this.fetchAppClients();
        this.students = (window.__QUIZ_MOCK__.students || []).map((s) => ({
          ...s,
          devices: clients ? clients.filter((c) => c.user_id === s.id) : null
        }));
        return this.students;
      }
      if (!this.client || !this.isTeacher()) return [];
      if (!this.requireOnline("載入學員名單")) throw new Error("離線模式無法讀取學員名單");
      const baseCols = "id, email, display_name, role, allowed_subjects, created_at";
      const loadProfiles = (cols) => fetchAllPages(() => this.client
        .from("profiles")
        .select(cols)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }));
      // is_archived / archived_at come from 20261211_student_accounts.sql;
      // nickname / avatar_data from 20261212_profile_settings.sql (設定頁).
      const colsNow = () => [
        baseCols,
        this._archiveColsMissing ? "" : "is_archived, archived_at",
        this._lookColsMissing ? "" : "nickname, avatar_data"
      ].filter(Boolean).join(", ");
      let { data, error } = await loadProfiles(colsNow());
      for (let tries = 0; error && tries < 2; tries++) {
        const msg = `${error.code || ""} ${error.message || ""}`;
        if (!/42703/.test(msg) && !/is_archived|archived_at|nickname|avatar_data/.test(msg)) break;
        if (!this._lookColsMissing && /nickname|avatar_data/.test(msg)) this._lookColsMissing = true;
        else if (!this._archiveColsMissing && /is_archived|archived_at/.test(msg)) this._archiveColsMissing = true;
        else if (!this._lookColsMissing) this._lookColsMissing = true;
        else if (!this._archiveColsMissing) this._archiveColsMissing = true;
        else break;
        ({ data, error } = await loadProfiles(colsNow()));
      }
      if (!error && Array.isArray(data)) {
        const clients = await this.fetchAppClients();
        const byUser = new Map();
        (clients || []).forEach((c) => {
          if (!byUser.has(c.user_id)) byUser.set(c.user_id, []);
          byUser.get(c.user_id).push(c);
        });
        this.students = data.map((s) => ({
          ...s,
          is_archived: s.is_archived === true,
          allowed_subjects: Array.isArray(s.allowed_subjects) ? s.allowed_subjects : [],
          // null = this site can't read device reports yet (table not set up)
          devices: clients ? (byUser.get(s.id) || []) : null
        }));
      }
      return this.students;
    }

    // 審題記錄: the latest review of every question at every checkpoint, as
    // [{ q, c, r, n, s, at, changed }] (supabase/migrations/20261228_question_reviews.sql).
    async loadQuestionReviews() {
      if (this.mockMode) return window.__QUIZ_MOCK__.questionReviews || [];
      const { data, error } = await this.client.rpc("question_review_board");
      if (error) throw error;
      return Array.isArray(data) ? data : [];
    }

    async fetchAdminOverview() {
      if (!this.isTeacher()) return { students: [], attempts: [], examSessions: [] };
      if (!this.requireOnline("開啟管理儀表板")) throw new Error("離線模式無法載入管理儀表板");
      await this.fetchStudents();
      if (this.mockMode) {
        return {
          students: this.students,
          attempts: (window.__QUIZ_MOCK__.attempts || []).map(({ strokes, ...meta }) => meta),
          examSessions: (window.__QUIZ_MOCK__.examSessions || []).map(({ strokes_by_question, ...meta }) => meta)
        };
      }
      const [attRes, examRes] = await Promise.all([
        this.fetchAttemptMetaRows((cols) => this.client
          .from("question_attempts")
          .select(cols)
          .order("id", { ascending: true })),
        fetchAllPages(() => this.client
          .from("mock_exam_sessions")
          .select("id, client_session_id, user_id, exam_id, attempt_no, status, started_at, submitted_at, duration_seconds, overtime_seconds, objective_score, subjective_score, total_score, max_score, item_results, updated_at")
          .order("id", { ascending: true }))
          .then((r) => r)
          .catch((e) => ({ data: [], error: e }))
      ]);
      if (attRes.error) throw attRes.error;
      const examSessions = (examRes && !examRes.error && Array.isArray(examRes.data)) ? sortByUpdatedDesc(examRes.data) : [];
      return { students: this.students, attempts: sortByUpdatedDesc(attRes.data || []), examSessions };
    }

    // ------------------------------------------------------------------------
    // Tokens（代幣與成就）. Awarded only by database triggers
    // (supabase/migrations/20261211_tokens.sql); the app just reads them.
    // Before that SQL runs the tables don't exist: available=false and the UI hides.
    // ------------------------------------------------------------------------
    async loadTokenData(userId = null) {
      const empty = { available: false, rules: [], ledger: [] };
      if (this.mockMode && Array.isArray(window.__QUIZ_MOCK__?.ledger)) {
        return { available: true, rules: window.__QUIZ_MOCK__.tokenRules || [], ledger: window.__QUIZ_MOCK__.ledger.slice() };
      }
      if (this.mockMode || !this.client || !this.user) return empty;
      if (!this.checkOnline()) return empty;
      const uid = userId || this.user.id;
      const [rulesRes, ledgerRes] = await Promise.all([
        this.client.from("token_rules").select("*").order("sort_order", { ascending: true }).order("code", { ascending: true }),
        fetchAllPages(() => this.client
          .from("token_ledger")
          .select("id, user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on, created_at")
          .eq("user_id", uid)
          .order("id", { ascending: true }))
      ]);
      const err = rulesRes.error || ledgerRes.error;
      if (err) {
        if (isMissingTableError(err)) return empty;
        throw err;
      }
      return { available: true, rules: rulesRes.data || [], ledger: sortTokenLedger(ledgerRes.data) };
    }

    // 寫新題的代幣（answer_question）是不是「這次存檔」發的：資料庫在同一筆交易裡
    // 寫作答和發代幣，兩邊的 now() 一樣，所以代幣的 created_at 會等於作答的 updated_at。
    // 早就拿過的題目（重練、改自評）那筆代幣的時間對不上，就回傳 null，不播動畫。
    async findFreshAnswerToken(questionId, savedAt) {
      if (this.mockMode && Array.isArray(window.__QUIZ_MOCK__?.ledger)) {
        return window.__QUIZ_MOCK__.ledger.find((r) => r.rule_code === "answer_question"
          && r.question_id === questionId && r.created_at === savedAt) || null;
      }
      if (this.mockMode || !this.client || !this.user || !questionId || !savedAt) return null;
      // Postgres sends microseconds; keep milliseconds so every browser can parse it.
      const toMs = (t) => Date.parse(String(t || "").replace(/(\.\d{3})\d+/, "$1"));
      const savedMs = toMs(savedAt);
      if (!Number.isFinite(savedMs)) return null;
      const { data, error } = await this.client
        .from("token_ledger")
        .select("id, user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on, created_at")
        .eq("user_id", this.user.id)
        .eq("rule_code", "answer_question")
        .eq("question_id", questionId)
        .order("id", { ascending: false })
        .limit(1);
      if (error) {
        if (isMissingTableError(error)) return null;
        throw error;
      }
      const row = Array.isArray(data) ? data[0] : null;
      if (!row || !(Number(row.amount) > 0)) return null;
      if (row.created_at !== savedAt) {
        const createdMs = toMs(row.created_at);
        if (!Number.isFinite(createdMs) || Math.abs(createdMs - savedMs) > 2) return null;
      }
      return row;
    }

    // 個人資料頁的統計：每次「看詳解／交卷」的作答事件和模考成績，都由
    // 20261211_tokens.sql 的觸發器寫入，學生只能讀自己的。表還沒建好或離線時回傳空的。
    async loadProfileActivity(userId = null) {
      const empty = { available: false, events: [], examResults: [] };
      if (this.mockMode || !this.client || !this.user) return empty;
      if (!this.checkOnline()) return empty;
      const uid = userId || this.user.id;
      const [evRes, exRes] = await Promise.all([
        fetchAllPages(() => this.client
          .from("answer_events")
          .select("id, question_id, subject_id, source, is_correct, verified, answered_on, answered_at")
          .eq("user_id", uid)
          .order("id", { ascending: true })),
        fetchAllPages(() => this.client
          .from("exam_results")
          .select("session_id, exam_id, subject_id, verified_score, verified_max, is_first_for_exam, submitted_on, submitted_at")
          .eq("user_id", uid)
          .order("session_id", { ascending: true }))
      ]);
      const err = evRes.error || exRes.error;
      if (err) {
        if (isMissingTableError(err)) return empty;
        throw err;
      }
      return { available: true, events: evRes.data || [], examResults: exRes.data || [] };
    }

    async loadAllTokenData() {
      const empty = { available: false, rules: [], ledger: [] };
      if (!this.isTeacher() || this.mockMode || !this.client) return empty;
      if (!this.requireOnline("載入代幣紀錄")) return empty;
      const [rulesRes, ledgerRes] = await Promise.all([
        this.client.from("token_rules").select("*").order("sort_order", { ascending: true }).order("code", { ascending: true }),
        fetchAllPages(() => this.client
          .from("token_ledger")
          .select("id, user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on, created_at, created_by")
          .order("id", { ascending: true }))
      ]);
      const err = rulesRes.error || ledgerRes.error;
      if (err) {
        if (isMissingTableError(err)) return empty;
        throw err;
      }
      return { available: true, rules: rulesRes.data || [], ledger: sortTokenLedger(ledgerRes.data) };
    }

    async adjustTokens(studentId, amount, reason) {
      if (!this.isTeacher()) throw new Error("僅管理員可以調整代幣");
      if (!this.requireOnline("調整代幣")) throw new Error("離線時無法調整代幣");
      const { error } = await this.client.rpc("token_adjust", {
        p_user_id: studentId,
        p_amount: Math.trunc(Number(amount) || 0),
        p_reason: String(reason || "")
      });
      if (error) throw error;
      return true;
    }

    // Create a student, reset a password, disable or restore a student. Runs in the
    // Supabase Edge Function admin-accounts, which holds the service-role key;
    // the app never has it. action: "create" | "reset_password" | "disable" | "enable".
    async manageAccount(action, payload = {}) {
      if (!this.isTeacher()) throw new Error("只有老師帳號可以管理學員帳號");
      if (!this.requireOnline("管理學員帳號")) throw new Error("目前離線，無法管理學員帳號");
      if (this.mockMode) throw new Error("示範模式無法管理帳號");
      const { data, error } = await this.client.functions.invoke("admin-accounts", {
        body: { action, ...payload }
      });
      if (error) {
        let msg = "";
        try {
          const body = await error.context?.json?.();
          msg = body?.error || "";
        } catch (_) {}
        const status = Number(error.context?.status) || 0;
        if (!msg && (status === 404 || /not found|Failed to send|FunctionsRelayError|FunctionsFetchError/i.test(`${error.name || ""} ${error.message || ""}`))) {
          msg = "伺服器上還沒有部署 admin-accounts 功能，請照說明在 Supabase 部署後再試";
        }
        throw new Error(msg || error.message || "操作失敗");
      }
      if (data && data.error) throw new Error(data.error);
      return data || { ok: true };
    }

    async updateStudentProfile(studentId, patch) {
      if (!this.isTeacher()) throw new Error("僅管理員可修改學員設定");
      if (!this.requireOnline("修改學員設定")) throw new Error("離線模式無法修改學員設定");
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
      if (!this.requireOnline("儲存題目至資料庫")) throw new Error("離線模式無法編輯雲端題庫");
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
      if (!this.requireOnline("調整題目上架狀態")) throw new Error("離線模式無法調整題目狀態");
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

    // What the bank has already of a file's rows. A second import may bring newer text, but never
    // changes what students can see: 發行狀態 and 開關 stay as they are now.
    importOverlap(bundle) {
      const here = {
        subjects: this.catalog.bySubjectId, chapters: this.catalog.byChapterId, concept_rows: this.catalog.byRowId,
        questions: this.catalog.byQuestionId, mock_exams: this.catalog.byMockExamId
      };
      const out = {};
      for (const [table, map] of Object.entries(here)) {
        out[table] = new Set((Array.isArray(bundle?.[table]) ? bundle[table] : []).map((r) => String(r?.id)).filter((id) => map?.has(id)));
      }
      return out;
    }

    async importSeedBundle(bundle) {
      if (!this.isTeacher()) throw new Error("僅管理員可匯入題庫");
      if (!this.requireOnline("匯入題庫資料")) throw new Error("離線模式無法匯入題庫");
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
        { table: "questions", rows: bundle.questions },
        { table: "mock_exams", rows: bundle.mock_exams || [] }
      ];

      // Check the whole file before writing anything, so a bad file can't leave half an import.
      for (const st of steps) {
        if (!Array.isArray(st.rows)) throw new Error(`JSON 格式不正確：${st.table} 必須是陣列`);
        const seen = new Set();
        st.rows.forEach((row, idx) => {
          const id = row && row.id != null ? String(row.id).trim() : "";
          if (!id) throw new Error(`JSON 格式不正確：${st.table} 第 ${idx + 1} 筆沒有 id`);
          if (seen.has(id)) throw new Error(`JSON 格式不正確：${st.table} 有重複的 id「${id}」`);
          seen.add(id);
        });
      }

      // Questions that are live now, in the chapters this file has questions for, but missing from the
      // file. Returned to the caller, which asks before taking them down. Other chapters of the subject
      // are left out: a file usually brings a few new chapters, not the whole subject.
      const bundleChapterIds = new Set(bundle.questions.map((q) => String(q.chapter_id)));
      const bundleQuestionIds = new Set(bundle.questions.map((q) => String(q.id)));
      const staleQuestionIds = (this.catalog.questions || [])
        .filter((q) => q.is_active !== false
          && bundleChapterIds.has(String(q.chapter_id))
          && !bundleQuestionIds.has(String(q.id)))
        .map((q) => q.id);

      // Read what is there now, not what this page loaded earlier: something may have been published since.
      await this.loadCatalog(true);
      const known = this.importOverlap(bundle);
      const KEEP = ["is_active", "review_status", "review_note", "reviewed_at", "grant_new_students"];
      let written = 0;
      for (const st of steps) {
        if (!st.rows.length) continue;
        // One request takes one set of columns, so rows that exist already go separately, and so do
        // rows whose file has other columns (a missing column would be written as empty).
        const groups = new Map();
        for (const row of st.rows) {
          let r = row;
          if (known[st.table].has(String(row.id))) {
            r = { ...row };
            KEEP.forEach((k) => { delete r[k]; });
          }
          const cols = Object.keys(r).sort().join();
          if (!groups.has(cols)) groups.set(cols, []);
          groups.get(cols).push(r);
        }
        const chunkSize = 25;
        const chunks = [...groups.values()].flatMap((rows) => {
          const out = [];
          for (let i = 0; i < rows.length; i += chunkSize) out.push(rows.slice(i, i + chunkSize));
          return out;
        });
        for (const chunk of chunks) {
          const { error } = await this.client
            .from(st.table)
            .upsert(chunk, { onConflict: "id" });
          if (error) {
            if (st.table === "mock_exams" && isMissingTableError(error)) break;
            await this.loadCatalog(true).catch(() => {});
            throw new Error(
              `匯入 ${st.table} 失敗：${window.UI?.errorText ? window.UI.errorText(error).text : error.message}（${error.message}）`
              + (written ? `（已先寫入 ${written} 筆；匯入可以重複執行，修正後再匯入同一個檔案即可補齊）` : "")
            );
          }
          written += chunk.length;
        }
      }

      let migrated = 0;
      try {
        const { data } = await this.client.rpc("migrate_legacy_attempts");
        migrated = Number(data) || 0;
      } catch (_) {}

      await this.loadCatalog(true);
      return { questions: bundle.questions.length, updated: known.questions.size, migrated, staleQuestionIds };
    }

    // Soft-take-down many questions at once (attempts and ink are kept; "恢復" brings one back).
    async deactivateQuestions(questionIds) {
      if (!this.isTeacher()) throw new Error("僅管理員可調整題目狀態");
      if (!this.requireOnline("下架題目")) throw new Error("離線模式無法調整題目狀態");
      const ids = Array.from(new Set((questionIds || []).map(String))).filter(Boolean);
      if (!ids.length) return 0;
      if (this.mockMode) {
        const idSet = new Set(ids);
        window.__QUIZ_MOCK__.bundle.questions.forEach((q) => {
          if (idSet.has(String(q.id))) q.is_active = false;
        });
        this.hydrateCatalog(window.__QUIZ_MOCK__.bundle);
        return ids.length;
      }
      const chunkSize = 50;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const { error } = await this.client
          .from("questions")
          .update({ is_active: false })
          .in("id", ids.slice(i, i + chunkSize));
        if (error) {
          await this.loadCatalog(true).catch(() => {});
          throw error;
        }
      }
      await this.loadCatalog(true);
      return ids.length;
    }

    exportCatalogBundle() {
      return {
        schema_version: 5,
        exported_at: new Date().toISOString(),
        subjects: this.catalog.subjects.map(({ chapters, ...s }) => s),
        chapters: this.catalog.chapters.map(({ rows, questions, ...c }) => c),
        concept_rows: this.catalog.conceptRows.map(({ questions, ...r }) => r),
        questions: this.catalog.questions,
        mock_exams: this.catalog.mockExams
      };
    }

    // ------------------------------------------------------------------------
    // Live Classroom Realtime Broadcast & Presence (Zero Extra SQL Tables!)
    // Room: classroom:student:<studentId>
    // - Teacher <-> Student live ink sync (red pen overlay & student ink)
    // - Throttled mid-stroke live preview (~85ms)
    // - Cross-device aligned laser pointer (40ms point batching)
    // ------------------------------------------------------------------------
    emitRealtimeState() {
      this.onRealtimeStateChange({
        status: this.realtimeStatus,
        studentId: this.realtimeRoomStudentId,
        peerOnline: this.realtimePeerOnline,
        peerNames: this.realtimePeerNames
      });
    }

    disconnectClassroomRealtime({ keepDesired = false } = {}) {
      if (this._laserFlushTimer) {
        clearTimeout(this._laserFlushTimer);
        this._laserFlushTimer = 0;
      }
      this._laserBuffer = null;
      if (!keepDesired) {
        this.realtimeDesiredStudentId = null;
      }
      const ch = this.realtimeChannel;
      this.realtimeChannel = null;
      this.realtimeRoomStudentId = null;
      this.realtimeStatus = "disconnected";
      this.realtimePeerOnline = false;
      this.realtimePeerNames = [];
      this._realtimePeerKeys = new Set();
      this._inkChunkBuffers.clear();
      if (this._peerJoinTimer) {
        clearTimeout(this._peerJoinTimer);
        this._peerJoinTimer = 0;
      }
      if (ch) {
        try {
          if (typeof ch.__cleanup === "function") ch.__cleanup();
          else if (this.client && typeof this.client.removeChannel === "function") this.client.removeChannel(ch);
          else if (typeof ch.unsubscribe === "function") ch.unsubscribe();
        } catch (_) {}
      }
      this.emitRealtimeState();
    }

    connectClassroomRealtime(studentId) {
      if (!studentId || !this.user) {
        this.disconnectClassroomRealtime();
        return;
      }
      this.realtimeDesiredStudentId = studentId;
      if (!this.checkOnline()) {
        this.disconnectClassroomRealtime({ keepDesired: true });
        return;
      }
      if (this.realtimeRoomStudentId === studentId && this.realtimeChannel && this.realtimeStatus !== "disconnected") {
        return;
      }

      this.disconnectClassroomRealtime({ keepDesired: true });
      this.realtimeRoomStudentId = studentId;
      this.realtimeStatus = "connecting";
      this.emitRealtimeState();

      const topic = `classroom:student:${studentId}`;
      const myRole = this.isViewingStudent() ? "teacher" : (this.isTeacher() ? "teacher" : "student");
      const myName = this.profile?.display_name || (myRole === "teacher" ? "老師" : "學員");

      const dispatchIncoming = (event, payload) => {
        if (!payload || payload.senderClientId === this.realtimeClientId) return;
        const full = payload.chunk ? this.reassembleInkChunk(payload) : payload;
        if (!full) return;
        this.onRealtimeEvent(event, full);
      };

      // Optional test/local BroadcastChannel hook (enables deterministic two-page E2E tests!)
      if (typeof window !== "undefined" && window.__USE_LOCAL_REALTIME_BUS__ && typeof BroadcastChannel === "function") {
        const bc = new BroadcastChannel(topic);
        const peers = new Map();
        const syncPeers = () => {
          this.realtimePeerOnline = peers.size > 0;
          this.realtimePeerNames = [...peers.values()].map((p) => p.name || p.role);
          this.emitRealtimeState();
          this.notePeerKeys([...peers.keys()]);
        };
        bc.onmessage = (ev) => {
          const msg = ev.data || {};
          if (!msg || msg.senderClientId === this.realtimeClientId) return;
          if (msg.type === "__presence_ping__") {
            peers.set(msg.senderClientId, { role: msg.role, name: msg.name });
            bc.postMessage({ type: "__presence_pong__", senderClientId: this.realtimeClientId, role: myRole, name: myName });
            syncPeers();
          } else if (msg.type === "__presence_pong__") {
            peers.set(msg.senderClientId, { role: msg.role, name: msg.name });
            syncPeers();
          } else if (msg.type === "__presence_leave__") {
            peers.delete(msg.senderClientId);
            syncPeers();
          } else if (msg.type === "broadcast") {
            dispatchIncoming(msg.event, msg.payload);
          }
        };
        this.realtimeChannel = {
          send: (envelope) => bc.postMessage(envelope),
          __cleanup: () => {
            try { bc.postMessage({ type: "__presence_leave__", senderClientId: this.realtimeClientId }); } catch (_) {}
            bc.close();
          }
        };
        this.realtimeStatus = "connected";
        this.emitRealtimeState();
        bc.postMessage({ type: "__presence_ping__", senderClientId: this.realtimeClientId, role: myRole, name: myName });
        return;
      }

      if (!this.client || typeof this.client.channel !== "function") {
        this.realtimeStatus = "disconnected";
        this.emitRealtimeState();
        return;
      }

      // Private channel: Realtime checks the RLS policies on realtime.messages
      // (supabase/migrations/20261211_private_classroom_realtime.sql), so only the
      // student and teacher accounts can join, listen or send in this room.
      const channel = this.client.channel(topic, {
        config: {
          private: true,
          broadcast: { self: false, ack: false },
          presence: { key: this.realtimeClientId }
        }
      });

      ["teacher_ink_sync", "student_ink_sync", "live_stroke", "laser_event"].forEach((evName) => {
        channel.on("broadcast", { event: evName }, (msg) => {
          dispatchIncoming(evName, msg?.payload || msg);
        });
      });

      channel.on("presence", { event: "sync" }, () => {
        if (this.realtimeChannel !== channel) return;
        const pres = channel.presenceState() || {};
        const names = [];
        const keys = [];
        for (const [k, entries] of Object.entries(pres)) {
          if (k === this.realtimeClientId) continue;
          const first = Array.isArray(entries) ? entries[0] : entries;
          if (first) {
            keys.push(k);
            names.push(first.name || (first.role === "teacher" ? "老師" : "學員"));
          }
        }
        this.realtimePeerOnline = names.length > 0;
        this.realtimePeerNames = names;
        this.emitRealtimeState();
        this.notePeerKeys(keys);
      });

      this.realtimeChannel = channel;
      const subscribeWhenAuthed = async () => {
        // Private channels authorize with the signed-in user's token.
        try {
          if (this.client.realtime && typeof this.client.realtime.setAuth === "function") {
            const { data } = await this.client.auth.getSession();
            const token = data?.session?.access_token;
            if (token) await this.client.realtime.setAuth(token);
          }
        } catch (_) {}
        if (this.realtimeChannel !== channel) return;
        channel.subscribe(async (status) => {
          if (this.realtimeChannel !== channel) return;
          if (status === "SUBSCRIBED") {
            this.realtimeStatus = "connected";
            this.emitRealtimeState();
            try {
              await channel.track({
                clientId: this.realtimeClientId,
                role: myRole,
                name: myName,
                joinedAt: Date.now()
              });
            } catch (_) {}
          } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            this.realtimeStatus = "disconnected";
            this.realtimePeerOnline = false;
            this.realtimePeerNames = [];
            this.emitRealtimeState();
          }
        });
      };
      subscribeWhenAuthed();
    }

    broadcastClassroom(event, payload) {
      if (!this.realtimeChannel || this.realtimeStatus !== "connected") return false;
      // Nobody else is in the room: skip the send. Every stroke otherwise costs a
      // message (and battery), and a peer who joins later loads saved ink anyway.
      if (!this.realtimePeerOnline) return false;
      const myRole = this.isViewingStudent() ? "teacher" : (this.isTeacher() ? "teacher" : "student");
      try {
        this.realtimeChannel.send({
          type: "broadcast",
          event,
          payload: {
            ...payload,
            senderClientId: this.realtimeClientId,
            senderRole: myRole
          }
        });
        return true;
      } catch (_) {
        return false;
      }
    }

    flushLaserBuffer() {
      if (this._laserFlushTimer) {
        clearTimeout(this._laserFlushTimer);
        this._laserFlushTimer = 0;
      }
      const buf = this._laserBuffer;
      this._laserBuffer = null;
      if (!buf || !buf.pts.length) return;
      this.broadcastClassroom("laser_event", {
        action: "move",
        stageKey: buf.stageKey,
        pts: buf.pts
      });
    }

    emitRealtimeLaser(ev) {
      if (!ev || !ev.action || this.realtimeStatus !== "connected") return;
      if (ev.action === "move" && ev.pt) {
        if (this._laserBuffer && this._laserBuffer.stageKey !== ev.stageKey) {
          this.flushLaserBuffer();
        }
        if (!this._laserBuffer) {
          this._laserBuffer = { stageKey: ev.stageKey, pts: [] };
        }
        this._laserBuffer.pts.push(ev.pt);
        if (this._laserBuffer.pts.length >= 8) {
          this.flushLaserBuffer();
        } else if (!this._laserFlushTimer) {
          this._laserFlushTimer = setTimeout(() => this.flushLaserBuffer(), 40);
        }
        return;
      }
      this.flushLaserBuffer();
      this.broadcastClassroom("laser_event", {
        action: ev.action,
        stageKey: ev.stageKey,
        mode: ev.mode,
        color: ev.color,
        pts: ev.pt ? [ev.pt] : []
      });
    }

    emitRealtimeLiveStroke(stageKey, stroke, layer = "overlay") {
      if (!stageKey || !stroke || this.realtimeStatus !== "connected") return;
      this.broadcastClassroom("live_stroke", {
        stageKey,
        stroke: {
          tool: stroke.tool,
          color: stroke.color,
          width: stroke.width,
          pts: Array.isArray(stroke.pts) ? stroke.pts : []
        },
        layer
      });
    }

    // A device we hadn't seen (a peer joining, or everyone again after we reconnect)
    // gets our current ink resent, debounced so a burst of presence syncs sends once.
    notePeerKeys(keys) {
      const next = new Set(keys || []);
      let hasNew = false;
      for (const k of next) {
        if (!this._realtimePeerKeys.has(k)) hasNew = true;
      }
      this._realtimePeerKeys = next;
      if (!hasNew) return;
      if (this._peerJoinTimer) clearTimeout(this._peerJoinTimer);
      this._peerJoinTimer = setTimeout(() => {
        this._peerJoinTimer = 0;
        if (this.realtimeStatus !== "connected" || !this.realtimePeerOnline) return;
        try { this.onRealtimePeerJoined(); } catch (_) {}
      }, 400);
    }

    emitRealtimeInkSync(eventName, payload) {
      if (!eventName || !payload || this.realtimeStatus !== "connected") return;
      // Nobody else is watching: skip measuring the whole page of ink on every pen-up.
      // When someone joins, onRealtimePeerJoined sends the current ink.
      if (!this.realtimePeerOnline) return;
      const strokes = Array.isArray(payload.strokes) ? payload.strokes : null;
      let size = 0;
      try { size = JSON.stringify(payload).length; } catch (_) { size = 0; }
      if (!strokes || size <= REALTIME_MAX_PAYLOAD_CHARS || strokes.length < 2) {
        this.broadcastClassroom(eventName, payload);
        return;
      }
      // Too big for one Realtime message (the server drops oversized messages
      // without an error): split the stroke list into parts the receiver puts
      // back together before applying.
      const parts = [];
      let current = [];
      let currentSize = 0;
      const budget = REALTIME_MAX_PAYLOAD_CHARS - 2000;
      for (const st of strokes) {
        let stSize = 0;
        try { stSize = JSON.stringify(st).length + 1; } catch (_) { stSize = 1; }
        if (current.length > 0 && currentSize + stSize > budget) {
          parts.push(current);
          current = [];
          currentSize = 0;
        }
        current.push(st);
        currentSize += stSize;
      }
      if (current.length > 0) parts.push(current);
      const id = `${this.realtimeClientId}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 7)}`;
      parts.forEach((part, idx) => {
        this.broadcastClassroom(eventName, {
          ...payload,
          strokes: part,
          chunk: { id, idx, total: parts.length }
        });
      });
    }

    reassembleInkChunk(payload) {
      const c = payload.chunk;
      if (!c || !c.id || !Number.isInteger(c.idx) || !Number.isInteger(c.total) || c.total < 1 || c.total > 500 || c.idx < 0 || c.idx >= c.total) {
        return null;
      }
      const now = Date.now();
      for (const [key, buf] of this._inkChunkBuffers) {
        if (now - buf.at > 15000) this._inkChunkBuffers.delete(key);
      }
      let buf = this._inkChunkBuffers.get(c.id);
      if (!buf) {
        buf = { at: now, total: c.total, parts: new Array(c.total), got: 0 };
        this._inkChunkBuffers.set(c.id, buf);
      }
      if (!buf.parts[c.idx]) {
        buf.parts[c.idx] = Array.isArray(payload.strokes) ? payload.strokes : [];
        buf.got += 1;
      }
      if (buf.got < buf.total) return null;
      this._inkChunkBuffers.delete(c.id);
      const { chunk, ...rest } = payload;
      return { ...rest, strokes: buf.parts.flat() };
    }
  }

  window.SyncManager = SyncManager;
  window.SyncManager.fetchAllPages = fetchAllPages;
})();
