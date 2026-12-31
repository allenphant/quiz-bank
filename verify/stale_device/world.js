// 假的雲端＋假的裝置，讓 js/supabase_sync.js 在 node 裡照常跑（給 run.js 用）。
// One in-memory "cloud" (tables + the two database triggers that matter here) and any number of
// devices, each with its own storage, network switch and copy of the app's sync code.
const vm = require("vm");
const fs = require("fs");
const path = require("path");
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
// Postgres jsonb gives object keys back in its own order.
const jsonb = (v) => {
  if (Array.isArray(v)) return v.map(jsonb);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map((k) => [k, jsonb(v[k])]));
  return v;
};
const same = (a, b) => JSON.stringify(jsonb(a)) === JSON.stringify(jsonb(b));

const DEFAULTS = {
  question_attempts: {
    selected_options: [], self_checks: [false, false, false, false], is_revealed: false, is_correct: null,
    bookmarked: false, review_status: "none", attempt_count: 1, solve_seconds: 0, review_seconds: 0,
    opened_concept: false, opened_hint: false, has_strokes: false, stroke_count: 0, strokes: [], pad_height: 260,
    teacher_note: "", teacher_strokes: [], teacher_feedback_at: null, feedback_seen_at: null, student_updated_at: null
  },
  mock_exam_sessions: {
    attempt_no: 1, status: "in_progress", submitted_at: null, duration_seconds: 0, overtime_seconds: 0, objective_score: 0, subjective_score: 0,
    total_score: 0, max_score: 100, item_results: {}, strokes_by_question: {}, teacher_strokes_by_question: {}
  },
  attempt_revisions: { mode: "practice", selected_options: [], is_correct: null, duration_seconds: 0, strokes: [], pad_height: 260, teacher_strokes: [] }
};

class Cloud {
  constructor() {
    this.tables = { question_attempts: [], attempt_revisions: [], mock_exam_sessions: [], profiles: [] };
    this.handedIn = []; // what the token trigger sees: the first hand-in of each paper, never again
    this.nextId = 1;
    this.micro = 0;
    this.log = [];
  }
  now() {
    // PostgREST style: microseconds, trailing zeros cut, "+00:00"
    this.micro = (this.micro + 137) % 1000;
    return new Date().toISOString().replace("Z", String(this.micro).padStart(3, "0")).replace(/0+$/, "") + "+00:00";
  }
  insert(table, row) {
    const full = { id: this.nextId++, ...clone(DEFAULTS[table] || {}), ...jsonb(clone(row)), updated_at: this.now() };
    this.tables[table].push(full);
    if (full.status === "submitted") this.handedIn.push(clone(full));
    return full;
  }
  update(row, patch) {
    // supabase/migrations/20261211_keep_submitted_exam.sql
    const undoes = row.status === "submitted" && patch.status && patch.status !== "submitted";
    const first = row.status !== "submitted" && patch.status === "submitted";
    Object.assign(row, undoes ? {} : jsonb(clone(patch)), { updated_at: this.now() });
    if (first) this.handedIn.push(clone(row));
  }
  paper(cid) { return clone(this.tables.mock_exam_sessions.find((r) => !cid || r.client_session_id === cid)) || null; }
  attempt(uid, qid) { return clone(this.tables.question_attempts.find((r) => r.user_id === uid && r.question_id === qid)) || null; }
}

function makeClient(cloud, net) {
  class Query {
    constructor(table) { this.t = table; this.filters = []; this.op = "select"; this.cols = null; }
    select(c) { this.cols = c || "*"; return this; }
    eq(k, v) { this.filters.push([k, v]); return this; }
    in(k, v) { this.filters.push([k, v, "in"]); return this; }
    order() { return this; }
    limit(n) { this.rng = [0, n - 1]; return this; }
    range(a, b) { this.rng = [a, b]; return this; }
    maybeSingle() { this.single = true; return this; }
    upsert(row, opts) { this.op = "upsert"; this.row = clone(row); this.opts = opts || {}; return this; }
    insert(row) { this.op = "insert"; this.row = clone(row); return this; }
    update(patch) { this.op = "update"; this.patch = clone(patch); return this; }
    then(ok, bad) { return this.run().then(ok, bad); }
    async run() {
      const fail = () => ({ data: null, error: { message: "Failed to fetch" } });
      if (!net.online) return fail();
      await new Promise((r) => setTimeout(r, net.latency));
      if (!net.online) return fail();
      const out = this.exec();
      if (net.loseNextAnswer && this.op !== "select") { net.loseNextAnswer = false; return fail(); }
      return out;
    }
    exec() {
      const rows = cloud.tables[this.t] || (cloud.tables[this.t] = []);
      const hit = (r) => this.filters.every(([k, v, op]) => (op === "in" ? v.includes(r[k]) : (v !== null && typeof v === "object" ? same(r[k], v) : r[k] === v)));
      let out = [];
      if (this.op === "select") out = rows.filter(hit);
      else if (this.op === "update") { out = rows.filter(hit); out.forEach((r) => cloud.update(r, this.patch)); }
      else {
        const list = Array.isArray(this.row) ? this.row : [this.row];
        for (const row of list) {
          const keys = this.op === "upsert" ? String(this.opts.onConflict || "id").split(",") : null;
          const old = keys && rows.find((r) => keys.every((k) => r[k] === row[k]));
          if (old) { if (!this.opts.ignoreDuplicates) { cloud.update(old, row); out.push(old); } }
          else out.push(cloud.insert(this.t, row));
        }
      }
      if (this.op !== "select") cloud.log.push({ table: this.t, op: this.op, keys: Object.keys(this.patch || this.row || {}), hits: out.length });
      if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
      const pick = (r) => (this.cols && !this.cols.includes("*") ? Object.fromEntries(this.cols.split(",").map((c) => c.trim()).map((c) => [c, r[c]])) : r);
      const data = this.cols === null ? null : clone(out.map(pick));
      if (this.single) return { data: data[0] || null, error: null };
      return { data, error: null };
    }
  }
  return {
    from: (t) => new Query(t),
    rpc: async () => ({ data: null, error: null }),
    auth: {
      getSession: async () => ({ data: { session: { expires_at: Date.now() / 1000 + 9999, user: { id: net.uid, email: "t@x" } } }, error: null }),
      refreshSession: async () => ({ data: { session: {} }, error: null }), signOut: async () => ({})
    }
  };
}

const UID = "u1";
// A small paper: e1–e3 choice (20 each, key B), e4 written (40, scored by the student).
const EXAM = { id: "x1", title: "A 卷", time_limit_minutes: 40, total_points: 100, sections: [] };
function gradePaper(items) {
  const out = {};
  let objective = 0, subjective = 0;
  for (const q of ["e1", "e2", "e3"]) {
    const selected = items[q]?.selected || [], ok = selected.join() === "B";
    out[q] = { selected, score: ok ? 20 : 0, max_points: 20, is_correct: ok, diff_count: ok ? 0 : 1 };
    objective += out[q].score;
  }
  const e4 = items.e4 || {};
  out.e4 = { ...e4, score: e4.self_graded ? e4.score : 0, max_points: 40, self_graded: Boolean(e4.self_graded), is_correct: null };
  subjective += out.e4.score;
  return { item_results: out, objective_score: objective, subjective_score: subjective, total_score: objective + subjective };
}
// What js/app.js getAttempt() gives for a question this device knows nothing about.
const blankAttempt = (q) => ({
  question_id: q.id, subject_id: q.subject_id, chapter_id: q.chapter_id, selected_options: [], self_checks: [false, false, false, false],
  is_revealed: false, is_correct: null, bookmarked: false, review_status: "none", attempt_count: 1, solve_seconds: 0, review_seconds: 0,
  opened_concept: false, opened_hint: false, has_strokes: false, stroke_count: 0, pad_height: 260, teacher_note: ""
});

class Device {
  constructor(cloud, name, root) {
    this.cloud = cloud; this.name = name; this.root = root;
    this.disk = new Map();
    this.net = { online: true, latency: 2, uid: UID };
    this.attempts = {};
  }
  // Starts (or restarts) the app on this device. fast = page drawn from the saved copy, like a real start.
  async start({ fast = false } = {}) {
    const disk = this.disk, net = this.net;
    const localStorage = {
      getItem: (k) => (disk.has(k) ? disk.get(k) : null), setItem: (k, v) => disk.set(k, String(v)), removeItem: (k) => disk.delete(k),
      key: (i) => [...disk.keys()][i] ?? null, get length() { return disk.size; }
    };
    const timers = new Set();
    this.dead = { v: false };
    const dead = this.dead;
    const win = { addEventListener() {}, CHEM_CONFIG: { APP_VERSION: this.appVersion || "2026.12.08.999", MIN_COMPAT_VERSION: "2026.12.08.43", SUPABASE_URL: "x", SUPABASE_ANON_KEY: "y" } };
    const client = makeClient(this.cloud, net);
    win.supabase = { createClient: () => client };
    const ctx = {
      window: win, localStorage, document: { addEventListener() {}, visibilityState: "visible" },
      navigator: { get onLine() { return net.online; }, userAgent: this.name }, console: { ...console, warn() {} },
      setTimeout: (fn, ms) => { const t = setTimeout(() => { if (!dead.v) fn(); }, (ms || 0) / 20); timers.add(t); return t; },
      clearTimeout, Date, Promise, URL, performance, structuredClone, crypto: globalThis.crypto
    };
    win.localStorage = localStorage; win.navigator = ctx.navigator; ctx.globalThis = ctx;
    vm.createContext(ctx);
    for (const f of ["offline_store.js", "attempt_merge.js", "exam_merge.js", "lesson_sync.js", "supabase_sync.js"]) {
      const p = path.join(this.root, "js", f);
      if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, "utf8"), ctx, { filename: f });
    }
    const s = (this.sync = new win.SyncManager());
    s.client = s.client || client;
    s.user = { id: UID, email: "t@x" };
    s.profile = { id: UID, role: "student", allowed_subjects: null };
    s.isOnline = net.online;
    s.lostNotices = [];
    s.onAttemptReplaced = (qId, info) => s.lostNotices.push({ qId, ...info });
    s.catalog.byMockExamId.set(EXAM.id, EXAM);
    s.gradeExamPaper = (examId, items) => gradePaper(items);
    s.onExamReplaced = (cid, info) => s.lostNotices.push({ cid, ...info });
    s.onExamSubmittedElsewhere = (cid) => { s.lostNotices.push({ cid, handedIn: true }); this.reopenHandedIn = true; };
    s.fastBoot = fast;
    this.attempts = await s.loadAttemptMetadata();
    if (!fast) await this.syncNow();
    return this;
  }
  // The background refresh that follows a fast start.
  async finishFastStart() {
    await this.sync.replayOfflineQueue();
    this.sync.fastBoot = false;
    if (this.sync.refreshAttempts) await this.sync.refreshAttempts(this.attempts);
  }
  kill() { this.dead.v = true; }
  att(q) { return this.attempts[q.id] || (this.attempts[q.id] = blankAttempt(q)); }
  async open(q) {
    const a = this.att(q);
    const d = await this.sync.loadQuestionDetail(q.id, { expectStrokes: Boolean(a.has_strokes) });
    a.strokes = clone(d.strokes) || [];
    a.pad_height = d.pad_height || 260;
    return d;
  }
  save(q, opts) { return this.sync.scheduleSaveAttempt(q, this.att(q), opts); }
  // The timer in js/app.js: seconds only.
  tick(q, sec = 15) { const a = this.att(q); if (a.is_revealed) a.review_seconds += sec; else a.solve_seconds += sec; return this.save(q); }
  pick(q, letters) { this.att(q).selected_options = letters.slice(); return this.save(q); }
  reveal(q, correct) {
    const a = this.att(q);
    a.is_revealed = true; a.is_correct = correct;
    if (correct === false) { a.bookmarked = true; a.review_status = "needs_review"; }
    return this.save(q, { immediate: true });
  }
  grade(q, ok) { const a = this.att(q); a.is_correct = ok; return this.save(q, { immediate: true }); }
  star(q, on) { const a = this.att(q); a.bookmarked = on; a.review_status = on ? "needs_review" : "dismissed"; return this.save(q, { immediate: true }); }
  draw(q, ...names) { return this.ink(q, [...(this.att(q).strokes || []), ...names.map(stroke)]); }
  erase(q, name) { return this.ink(q, (this.att(q).strokes || []).filter((s) => s.color !== name)); }
  ink(q, strokes) { const a = this.att(q); a.strokes = strokes; a.has_strokes = strokes.length > 0; a.stroke_count = strokes.length; return this.save(q, { ink: true }); }
  async retry(q) {
    const res = await this.sync.archiveAndStartRetry(q, this.att(q), { mode: "review" });
    if (res) this.attempts[q.id] = res.attempt;
    return res;
  }
  // ---- 模擬考 (what js/mock_exam.js does with the sync code) ----
  startPaper() {
    this.paper = { client_session_id: "p1", user_id: UID, exam_id: EXAM.id, attempt_no: 1, status: "in_progress", started_at: new Date().toISOString(), submitted_at: null,
      duration_seconds: 0, overtime_seconds: 0, objective_score: 0, subjective_score: 0, total_score: 0, max_score: 100, item_results: {}, strokes_by_question: {} };
    this.sync.saveMockExamSession(this.paper, { immediate: true });
    this.hold(this.paper);
  }
  hold(row) {
    this.paper = { ...row, item_results: { ...row.item_results }, strokes_by_question: { ...row.strokes_by_question } };
    this.sync.rememberExam?.(this.paper);
  }
  async openPaper() { this.hold((await this.sync.loadMockExamSessions()).find((s) => s.exam_id === EXAM.id)); }
  savePaper(immediate = false) { return this.sync.saveMockExamSession(this.paper, { immediate }); }
  choose(q, ...letters) { this.paper.item_results[q] = { ...(this.paper.item_results[q] || {}), selected: letters }; this.savePaper(); }
  chooseSub(q, id, letter) { const p = this.paper.item_results[q] || {}; this.paper.item_results[q] = { ...p, sub_selected: { ...(p.sub_selected || {}), [id]: letter } }; this.savePaper(); }
  write(q, ...names) {
    const old = this.paper.strokes_by_question[q]?.strokes || [];
    this.paper.strokes_by_question[q] = { strokes: [...old, ...names.map(stroke)], pad_height: 220 }; this.savePaper();
  }
  // The exam clock: one second at a time, saved every 15.
  clock(sec) { for (let i = 0; i < sec; i++) if (++this.paper.duration_seconds % 15 === 0) this.savePaper(); }
  redraw() { this.sync.adoptCloudExam && this.sync.adoptCloudExam(this.paper, undefined, { ink: true }); }
  leavePaper() { this.savePaper(true); }
  async handIn({ pull = true } = {}) {
    if (pull && this.sync.refreshExam && this.net.online) {
      const r = await this.sync.refreshExam(this.paper);
      if (r.handedIn) return "already";
      if (r.changed) this.redraw();
    }
    const g = gradePaper(this.paper.item_results);
    Object.assign(this.paper, g, { status: "submitted", submitted_at: new Date().toISOString() });
    this.savePaper(true);
    return "ok";
  }
  scoreSelf(q, score) {
    this.paper.item_results[q] = { ...this.paper.item_results[q], score, max_points: 40, self_graded: true, is_correct: score >= 40 };
    const sum = Object.values(this.paper.item_results);
    this.paper.subjective_score = sum.filter((r) => r.self_graded).reduce((a, r) => a + r.score, 0);
    this.paper.total_score = this.paper.objective_score + this.paper.subjective_score;
    this.savePaper(true);
  }

  async syncNow() {
    for (let i = 0; i < 6; i++) { await sleep(60); await this.sync.flushAllPending(); await this.sync.replayOfflineQueue(); }
    await sleep(30);
  }
  setOnline(v) { this.net.online = v; this.sync.isOnline = v; }
}
const stroke = (name) => ({ tool: "pen", color: name, width: 2, pts: [{ y: 10.5, nx: 0.1, p: 0.5 }, { nx: 0.2, y: 20, p: 0.25 }] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inkOf = (row) => (row?.strokes || []).map((s) => s.color).join("");
module.exports = { makeClient, Cloud, Device, UID, inkOf, sleep, clone };
