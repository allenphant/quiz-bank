/**
 * 教學區的讀取和筆跡存檔（資料表 lessons、lesson_ink）。畫面在 js/lesson_page.js。
 *
 * - The list holds only id, row_id, title and review_status; a lesson's content is read when it is opened.
 *   Reading the list never blocks anything else: when it fails, the last list on this device is used, or none.
 * - Ink follows the rules of the question cards (js/attempt_merge.js): kept on this device first, then sent.
 *   The cloud's row is only written if it is still the row this device last read (updated_at). If another
 *   device wrote in between, both are merged stroke by stroke, part by part.
 *
 * doc (one per lesson, in memory and on the device) = {
 *   ink:   what this device shows: { format, width, areas: { "<part>": { strokes, pad_height? } } }
 *   base:  { "<part>": { k: [stroke keys], p: pad height } }, the cloud's ink this device started from
 *   at:    updated_at of that cloud row; "" = the cloud had no row; null = the cloud has moved on, read it first
 *   tried: { "<part>": [stroke keys] } sent once, the reply may have been lost
 *   dirty: something here is not in the cloud yet
 * }
 */
(function () {
  "use strict";
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const list = (v) => (Array.isArray(v) ? v : []);
  const areasOf = (ink) => (ink && ink.areas && typeof ink.areas === "object" ? ink.areas : {});
  const SLOW_MS = 5000; // with a copy on this device, wait this long for the cloud before using the copy

  // The parts of an ink with their stroke keys, as base wants them.
  function keysOf(ink) {
    const out = {};
    for (const [id, a] of Object.entries(areasOf(ink))) out[id] = { k: window.AttemptMerge.strokeKeys(a.strokes), p: Number(a.pad_height) || 0 };
    return out;
  }

  // Lays this device's ink over the cloud's, part by part.
  function mergeInk(cloud, local, base, tried) {
    const theirs = areasOf(cloud), mine = areasOf(local);
    const areas = {};
    let sameAsCloud = true, sameAsLocal = true;
    for (const id of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const m = window.AttemptMerge.mergeStrokes(theirs[id]?.strokes, mine[id]?.strokes, base?.[id]?.k || [], tried?.[id] || []);
      const c = Number(theirs[id]?.pad_height) || 0, l = Number(mine[id]?.pad_height) || 0, b = base?.[id]?.p || 0;
      const pad = l === b ? c : c === b ? l : Math.max(c, l); // only one side changed it: that one; both: the taller
      if (!m.sameAsCloud || pad !== c) sameAsCloud = false;
      if (!m.sameAsLocal || pad !== l) sameAsLocal = false;
      if (m.strokes.length || pad) areas[id] = pad ? { strokes: m.strokes, pad_height: pad } : { strokes: m.strokes };
    }
    return { ink: { ...(cloud || {}), ...(local || {}), areas }, sameAsCloud, sameAsLocal };
  }

  class LessonSync {
    constructor(sync) {
      this.s = sync;
      this.reset();
      this.onList = () => {};          // the list changed: draw the buttons again
      this.onInkReplaced = () => {};   // (lessonId): another device's ink came in, see adopt()
    }

    reset() {
      this.owner = null;
      this.lessons = [];
      this.byRow = new Map();
      this.bodies = new Map();
      this.docs = new Map();
      this.dirty = new Set();   // lessons with ink not in the cloud yet
      this.stuck = new Set();   // of those, the ones whose upload failed or has to wait (counted as 待同步)
      this.busy = new Set();
      (this.timers || new Map()).forEach((t) => clearTimeout(t));
      this.timers = new Map();
      this.error = null;
      this._ready = null;
      this._writes = new Map();
    }

    get uid() { return this.s.user?.id || null; }
    get store() { return this.s.store; }
    get cloudOn() { return Boolean(this.s.client) && this.s.checkOnline(); }

    // This account's list and unsent ink from the last time on this device.
    ready() {
      const uid = this.uid;
      if (!uid) return Promise.resolve();
      if (this.owner !== uid) { this.reset(); this.owner = uid; }
      if (!this._ready) {
        this._ready = (async () => {
          const [rows, waiting] = await Promise.all([this.store?.getKV(`lesson_list::${uid}`), this.store?.getKV(`lesson_ink_waiting::${uid}`)]).catch(() => []);
          if (this.owner !== uid) return;
          for (const id of list(waiting)) { this.dirty.add(id); this.stuck.add(id); }
          if (list(rows).length && !this.lessons.length) this.setList(rows);
        })();
      }
      return this._ready;
    }

    setList(rows) {
      const next = rows.filter((l) => l && l.id && l.row_id);
      if (JSON.stringify(next) === JSON.stringify(this.lessons)) return;
      this.lessons = next;
      this.byRow = new Map(next.map((l) => [l.row_id, l]));
      try { this.onList(); } catch (_) {}
    }

    // Never throws and nobody waits for it.
    async loadList() {
      try {
        const uid = this.uid;
        await this.ready();
        if (!uid || !this.cloudOn) return;
        const { data, error } = await this.s.client.from("lessons").select("id, row_id, title, review_status").order("id", { ascending: true }).range(0, 999);
        if (error || !Array.isArray(data) || this.uid !== uid) return; // keep the list we have
        const gone = this.lessons.filter((l) => !data.some((d) => d.id === l.id));
        this.setList(data);
        await this.store?.setKV(`lesson_list::${uid}`, data);
        for (const l of gone) await this.dropBody(uid, l.id); // taken back: no copy stays on the device
      } catch (err) { try { console.warn("[lessons] list not read", err); } catch (_) {} }
    }

    // The unit's lesson if this person may see it now. The database never sends a student a draft;
    // this also hides it if one was left on the device. Not while looking at a student's work:
    // the writing on a lesson is each person's own.
    forRow(rowId) {
      const l = this.owner === this.uid ? this.byRow.get(rowId) : null;
      const row = l && this.s.catalog.byRowId?.get(rowId);
      if (!row || this.s.isViewingStudent()) return null;
      if (!this.s.isTeacher() && (l.review_status !== "published" || row.is_active === false)) return null;
      return l;
    }

    // ---- content -----------------------------------------------------------
    // { lesson } | { gone: true } (not open to this account any more) | { failed: true }
    async loadBody(id) {
      const uid = this.uid;
      const key = `lesson_body::${uid}::${id}`;
      const saved = this.bodies.get(id) || (await this.store?.getKV(key)) || null;
      const old = saved ? { lesson: saved, old: true } : { failed: true };
      if (!this.cloudOn) return old;
      const read = (async () => {
        try {
          const { data, error } = await this.s.client.from("lessons").select("id, row_id, title, content, review_status").eq("id", id).maybeSingle();
          if (error) return old;
          if (this.uid !== uid) return { failed: true };
          if (!data) { await this.dropBody(uid, id); return { gone: true }; }
          const lesson = { ...data.content, id: data.id, row_id: data.row_id, title: data.title, review_status: data.review_status };
          this.bodies.set(id, lesson);
          await this.store?.setKV(key, lesson);
          return { lesson };
        } catch (_) { return old; }
      })();
      return saved ? Promise.race([read, new Promise((r) => setTimeout(() => r(old), SLOW_MS))]) : read;
    }

    async dropBody(uid, id) {
      this.bodies.delete(id);
      await this.store?.delKV(`lesson_body::${uid}::${id}`);
    }

    // ---- ink ---------------------------------------------------------------
    inkKey(id) { return `lesson_ink::${this.owner}::${id}`; }

    async getDoc(id) {
      if (this.docs.has(id)) return this.docs.get(id);
      const uid = this.uid;
      const saved = await this.store?.getKV(this.inkKey(id));
      if (this.uid !== uid) return null;
      if (saved && !this.docs.has(id)) this.docs.set(id, { ...saved, rev: 0, cloud: null });
      return this.docs.get(id) || null;
    }

    // One write at a time per lesson, always the newest state.
    keep(id) {
      const uid = this.owner;
      const run = (this._writes.get(id) || Promise.resolve()).then(async () => {
        const doc = this.docs.get(id);
        if (!doc || !this.store || this.owner !== uid) return;
        const waiting = async () => this.store.setKV(`lesson_ink_waiting::${uid}`, [...this.dirty]);
        if (doc.dirty) await waiting();
        const { ink, base, at, tried, dirty } = doc;
        const ok = await this.store.setKV(this.inkKey(id), { ink, base, at, tried, dirty, _app_version: window.CHEM_CONFIG?.APP_VERSION || "" });
        if (ok === false) try { console.warn("[lessons] ink not kept on this device", id); } catch (_) {}
        if (!doc.dirty) await waiting();
      }).catch(() => {});
      this._writes.set(id, run);
      return run;
    }

    async fetchInk(id) {
      const { data, error } = await this.s.client.from("lesson_ink").select("ink, updated_at").eq("user_id", this.uid).eq("lesson_id", id).maybeSingle();
      if (error) throw error;
      return data || null;
    }

    // The ink to show, or { failed: true }: then nothing may be written, because there may be ink we can't see.
    async openInk(id) {
      const uid = this.uid;
      await this.ready();
      const inMemory = this.docs.has(id);
      const doc = await this.getDoc(id);
      if (inMemory) return { ink: this.adopt(id) || doc.ink }; // check() brings in what another device wrote
      if (!this.cloudOn) return doc ? { ink: doc.ink } : { failed: true };
      const read = (async () => {
        try {
          const row = await this.fetchInk(id);
          if (this.uid !== uid) return { failed: true };
          const now = this.docs.get(id);
          if (now?.shown) { if (row) this.bringIn(id, row); return { ink: now.ink }; } // it took over SLOW_MS
          this.docs.set(id, this.fromCloud(row, now));
          if (now?.dirty) this.schedule(id);
          this.keep(id);
          return { ink: this.docs.get(id).ink };
        } catch (_) { return doc ? { ink: doc.ink } : { failed: true }; }
      })();
      const out = await (doc ? Promise.race([read, new Promise((r) => setTimeout(() => r({ ink: doc.ink }), SLOW_MS))]) : read);
      if (this.docs.has(id)) this.docs.get(id).shown = true;
      return out;
    }

    fromCloud(row, doc) {
      const cloud = row?.ink || { areas: {} };
      const at = row?.updated_at || "";
      if (!doc?.dirty) return { ink: cloud, base: keysOf(cloud), at, tried: {}, dirty: false, rev: 0, cloud: null };
      const m = mergeInk(cloud, doc.ink, doc.base, doc.tried);
      return { ink: m.ink, base: keysOf(cloud), at, tried: {}, dirty: true, rev: doc.rev + 1, cloud: null };
    }

    // The page changed. Kept on this device at once, sent a moment later.
    saveInk(id, ink) {
      const doc = this.docs.get(id);
      if (!doc || !this.uid || this.owner !== this.uid) return;
      doc.ink = copy(ink); // the page goes on changing its own strokes
      doc.rev += 1;
      doc.dirty = true;
      this.dirty.add(id);
      const kept = this.keep(id);
      if (!this.cloudOn) {
        this.stuck.add(id);
        kept.then(() => this.s.refreshPendingCount());
        return;
      }
      this.s.onStatusChange("saving", "同步儲存中...");
      this.schedule(id);
    }

    schedule(id) {
      clearTimeout(this.timers.get(id));
      const size = this.docs.get(id)?.size || 0;
      // A lesson's ink goes up whole: with a lot of it, wait for a longer pause in the writing.
      this.timers.set(id, setTimeout(() => { this.timers.delete(id); this.send(id); }, size > 300000 ? 3000 : 700));
    }

    // Uploads one lesson's ink. Never throws; a failed one stays on the device and is tried again.
    async send(id) {
      const uid = this.uid;
      clearTimeout(this.timers.get(id));
      this.timers.delete(id);
      if (!uid || this.owner !== uid) return;
      if (!this.cloudOn) { this.stuck.add(id); await this.s.refreshPendingCount(); return; }
      await this.s.serialUpload(`l::${id}`, async () => {
        const doc = await this.getDoc(id);
        if (!doc?.dirty) { this.dirty.delete(id); this.stuck.delete(id); return; }
        if (this.s.isHeldQueueItem(doc)) return;
        this.busy.add(id);
        try {
          await this.upload(uid, id, doc);
          this.stuck.delete(id);
          this.error = null;
        } catch (err) {
          this.stuck.add(id);
          this.failed(err);
        } finally { this.busy.delete(id); }
        if (this.owner === uid) await this.keep(id);
      });
      if (this.uid !== uid) return;
      if (this.docs.get(id)?.cloud) { try { this.onInkReplaced(id); } catch (_) {} }
      await this.s.refreshPendingCount();
    }

    failed(err) {
      const text = `${err?.message || err || ""}`.toLowerCase();
      if (err?.tryAgain) { this.s.scheduleReplayRetry(); return; }
      if ((typeof navigator !== "undefined" && navigator.onLine === false) || /failed to fetch|networkerror|load failed|network request failed|offline|abort/.test(text)) {
        this.s.isOnline = false;
        this.s.scheduleReplayRetry();
        return;
      }
      this.error = this.s.formatSyncError(err);
      this.s.lastSyncError = this.error;
    }

    async upload(uid, id, doc) {
      const rev = doc.rev, local = doc.ink;
      const keys = keysOf(local);
      doc.size = JSON.stringify(local).length;
      const table = () => this.s.client.from("lesson_ink");
      for (let tries = 0; tries < 6; tries++) {
        let write = local, exact = true, over = doc.at, saved = null;
        if (doc.at === null) {
          const row = await this.fetchInk(id);
          if (row) {
            const m = mergeInk(row.ink, local, doc.base, doc.tried);
            write = m.ink;
            exact = m.sameAsLocal;
            over = row.updated_at;
            if (m.sameAsCloud) saved = row;
          } else over = "";
        }
        if (!saved) {
          // The reply may get lost: remember what was sent, so erasing it later still counts.
          for (const [part, a] of Object.entries(keys)) doc.tried[part] = [...new Set([...(doc.tried[part] || []), ...a.k])];
          await this.keep(id);
          const { data, error } = over === ""
            ? await table().upsert({ user_id: uid, lesson_id: id, ink: write }, { onConflict: "user_id,lesson_id", ignoreDuplicates: true }).select("updated_at")
            : await table().update({ ink: write }).eq("user_id", uid).eq("lesson_id", id).eq("updated_at", over).select("updated_at");
          if (error) throw error;
          saved = (Array.isArray(data) ? data[0] : data) || null;
        }
        if (!saved) { doc.at = null; continue; } // another device wrote first
        doc.base = keys;
        doc.tried = {};
        doc.at = exact ? saved.updated_at : null;
        doc.cloud = exact ? null : { ink: write, updated_at: saved.updated_at };
        if (doc.rev === rev) { doc.dirty = false; this.dirty.delete(id); }
        return;
      }
      throw Object.assign(new Error("筆跡剛在另一台裝置更新，稍後再存一次"), { tryAgain: true });
    }

    // Another device's ink is waiting: the ink to draw now, or null (nothing new, or an upload is on its way).
    adopt(id) {
      const doc = this.docs.get(id);
      if (!doc?.cloud || this.busy.has(id)) return null;
      const m = mergeInk(doc.cloud.ink, doc.ink, doc.base, doc.tried);
      doc.ink = m.ink;
      doc.base = keysOf(doc.cloud.ink);
      doc.at = doc.cloud.updated_at;
      doc.tried = {};
      doc.cloud = null;
      doc.rev += 1;
      doc.dirty = !m.sameAsCloud;
      if (doc.dirty) { this.dirty.add(id); this.schedule(id); } else { this.dirty.delete(id); this.stuck.delete(id); }
      this.keep(id);
      return doc.ink;
    }

    bringIn(id, row) {
      const doc = this.docs.get(id);
      if (!doc || this.busy.has(id) || row.updated_at === doc.at) return;
      const m = mergeInk(row.ink, doc.ink, doc.base, doc.tried);
      if (m.sameAsLocal) { doc.base = keysOf(row.ink); doc.at = row.updated_at; this.keep(id); return; }
      doc.cloud = { ink: row.ink, updated_at: row.updated_at };
      try { this.onInkReplaced(id); } catch (_) {}
    }

    // The open lesson, when the app comes back to the front: did another device write on it?
    async check(id) {
      if (!this.docs.has(id) || !this.cloudOn) return;
      try {
        const { data, error } = await this.s.client.from("lesson_ink").select("updated_at").eq("user_id", this.uid).eq("lesson_id", id).maybeSingle();
        if (error || !data || data.updated_at === this.docs.get(id)?.at || this.busy.has(id)) return;
        const row = await this.fetchInk(id);
        if (row) this.bringIn(id, row);
      } catch (_) {}
    }

    // Everything not in the cloud yet, from this run of the app or an earlier one.
    async flush() {
      if (!this.uid) return;
      await this.ready();
      for (const id of [...this.dirty]) await this.send(id);
    }

    pendingCount() { return this.owner && this.owner === this.uid ? this.stuck.size : 0; }

    // 刪除未上傳暫存
    async dropPending() {
      await this.ready();
      const uid = this.owner;
      for (const id of [...this.dirty]) {
        clearTimeout(this.timers.get(id));
        this.timers.delete(id);
        this.docs.delete(id);
        await this.store?.delKV(`lesson_ink::${uid}::${id}`);
      }
      this.dirty.clear();
      this.stuck.clear();
      this.error = null;
      await this.store?.setKV(`lesson_ink_waiting::${uid}`, []);
    }

    // 登出: the list and the contents don't stay on a shared iPad.
    async signOut() {
      const uid = this.owner;
      if (uid) {
        for (const id of new Set([...this.lessons.map((l) => l.id), ...this.bodies.keys()])) await this.dropBody(uid, id);
        await this.store?.delKV(`lesson_list::${uid}`);
      }
      this.reset();
    }
  }

  window.LessonSync = LessonSync;
})();
