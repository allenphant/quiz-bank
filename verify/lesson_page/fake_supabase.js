/*
 * 假的 Supabase，給教學區的測試用：資料都在記憶體裡，不登入、不連雲端。
 * Runs in the page (jsdom or Chrome) in place of lib/supabase-js. __FAKE__ = { role, tables } is set before it.
 * It acts out the database rules that matter here: a student gets published lessons of open units only,
 * lesson_ink is each person's own, one row per person and lesson, updated_at moves on every write.
 * __FAKE__.net: { down: true } no network, { fail: ["lessons"] } these tables answer with an error,
 * { loseReply: true } the next write is done but its answer is lost, { hold: { lessons: ms } } a slow table.
 */
(function () {
  const W = window.__FAKE__;
  W.net = W.net || {};
  W.log = [];
  const UID = (W.user = { id: "u1", email: "test@example.com" }).id;
  W.tables.profiles = [{ ...W.user, display_name: "測試", role: W.role, allowed_subjects: null }];
  const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  let tick = 0;
  W.now = () => new Date().toISOString().replace("Z", String((tick = (tick + 137) % 1000)).padStart(3, "0") + "+00:00");
  const allowed = {
    lessons: (r) => W.role === "teacher" || (r.review_status === "published" && W.tables.concept_rows.some((c) => c.id === r.row_id && c.is_active)),
    questions: (r) => W.role === "teacher" || r.review_status === "published",
    concept_rows: (r) => W.role === "teacher" || r.is_active,
    chapters: (r) => W.role === "teacher" || r.is_active,
    lesson_ink: (r) => r.user_id === UID
  };
  class Query {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; }
    select(c) { this.cols = c || "*"; return this; }
    eq(k, v) { this.f.push((r) => r[k] === v); return this; }
    in(k, v) { this.f.push((r) => v.includes(r[k])); return this; }
    order() { return this; }
    limit() { return this; }
    range(a, b) { this.cut = [a, b + 1]; return this; }
    maybeSingle() { this.one = true; return this; }
    single() { this.one = true; return this; }
    upsert(row, o) { this.op = "upsert"; this.row = copy(row); this.o = o || {}; return this; }
    insert(row) { this.op = "insert"; this.row = copy(row); this.o = {}; return this; }
    update(p) { this.op = "update"; this.row = copy(p); return this; }
    then(a, b) { return this.run().then(a, b); }
    async run() {
      await new Promise((r) => setTimeout(r, W.net.hold?.[this.t] || 2));
      W.log.push({ table: this.t, op: this.op, cols: this.cols });
      if (W.net.down) return { data: null, error: { message: "Failed to fetch" } };
      if (W.net.fail?.includes(this.t)) return { data: null, error: { code: "XX000", message: "internal error" } };
      const rows = W.tables[this.t] || (W.tables[this.t] = []);
      const hit = (r) => (allowed[this.t] ? allowed[this.t](r) : true) && this.f.every((f) => f(r));
      let out = [];
      if (this.op === "select") out = rows.filter(hit);
      else if (this.op === "update") { out = rows.filter(hit); out.forEach((r) => Object.assign(r, this.row, { updated_at: W.now() })); }
      else {
        const keys = String(this.o.onConflict || "id").split(",");
        const old = this.op === "upsert" && rows.find((r) => keys.every((k) => r[k] === this.row[k]));
        if (!old) { const r = { ...this.row, updated_at: W.now() }; rows.push(r); out = [r]; }
        else if (!this.o.ignoreDuplicates) { Object.assign(old, this.row, { updated_at: W.now() }); out = [old]; }
      }
      if (W.net.loseReply && this.op !== "select" && this.t === "lesson_ink") { W.net.loseReply = false; return { data: null, error: { message: "Failed to fetch" } }; }
      if (this.cut) out = out.slice(...this.cut);
      const cols = this.cols && !this.cols.includes("*") ? this.cols.split(",").map((c) => c.trim()) : null;
      const data = copy(out.map((r) => (cols ? Object.fromEntries(cols.map((c) => [c, r[c]])) : r)));
      return { data: this.one ? data[0] || null : data, error: null };
    }
  }
  const channel = () => { const c = { on: () => c, subscribe: () => c, track: async () => {}, send: async () => {}, unsubscribe: async () => {}, presenceState: () => ({}) }; return c; };
  const session = { user: W.user, expires_at: Date.now() / 1000 + 9999 };
  window.supabase = { createClient: () => ({
    from: (t) => new Query(t), rpc: async () => ({ data: null, error: null }), channel, removeChannel: async () => {},
    auth: { getSession: async () => ({ data: { session }, error: null }), refreshSession: async () => ({ data: { session }, error: null }), signOut: async () => ({}), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) }
  }) };
})();
