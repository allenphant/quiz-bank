/**
 * High-Capacity IndexedDB Offline Store (with graceful localStorage fallback)
 * - Stores cached auth session, full question catalog, attempt metadata, per-question strokes/revisions,
 *   and durable offline sync queues (pending_attempts & pending_revisions).
 * - Designed for iPadOS PWA offline study: avoids 5MB localStorage limits when storing Apple Pencil strokes.
 */
(function () {
  const DB_NAME = "chem_quiz_offline_v1";
  const DB_VERSION = 2;
  const STORES = ["kv", "details", "pending_attempts", "pending_revisions", "exam_sessions", "pending_exam_sessions"];

  class OfflineStore {
    constructor() {
      this.dbPromise = null;
      this.fallbackPrefix = "chem_quiz_idb_fb::";
    }

    isIdbSupported() {
      return typeof indexedDB !== "undefined";
    }

    open() {
      if (!this.isIdbSupported()) return Promise.resolve(null);
      if (this.dbPromise) return this.dbPromise;
      this.dbPromise = new Promise((resolve) => {
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            for (const name of STORES) {
              if (!db.objectStoreNames.contains(name)) {
                db.createObjectStore(name);
              }
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
      return this.dbPromise;
    }

    fbKey(store, key) {
      return `${this.fallbackPrefix}${store}::${key}`;
    }

    fbGet(store, key) {
      try {
        const raw = localStorage.getItem(this.fbKey(store, key));
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    fbSet(store, key, val) {
      try {
        localStorage.setItem(this.fbKey(store, key), JSON.stringify(val));
      } catch (_) {}
    }

    fbDel(store, key) {
      try {
        localStorage.removeItem(this.fbKey(store, key));
      } catch (_) {}
    }

    fbAll(store) {
      const out = [];
      const prefix = `${this.fallbackPrefix}${store}::`;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) {
            const raw = localStorage.getItem(k);
            if (raw) out.push({ key: k.slice(prefix.length), value: JSON.parse(raw) });
          }
        }
      } catch (_) {}
      return out;
    }

    async get(store, key) {
      const db = await this.open();
      if (!db) return this.fbGet(store, key);
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(store, "readonly");
          const req = tx.objectStore(store).get(key);
          req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
          req.onerror = () => resolve(this.fbGet(store, key));
        } catch (_) {
          resolve(this.fbGet(store, key));
        }
      });
    }

    async set(store, key, value) {
      const db = await this.open();
      if (!db) {
        this.fbSet(store, key, value);
        return true;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(store, "readwrite");
          tx.objectStore(store).put(value, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => {
            this.fbSet(store, key, value);
            resolve(false);
          };
        } catch (_) {
          this.fbSet(store, key, value);
          resolve(false);
        }
      });
    }

    async setMany(store, entries) {
      if (!entries || !entries.length) return true;
      const db = await this.open();
      if (!db) {
        for (const [k, v] of entries) this.fbSet(store, k, v);
        return true;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(store, "readwrite");
          const os = tx.objectStore(store);
          for (const [k, v] of entries) {
            os.put(v, k);
          }
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    }

    async del(store, key) {
      const db = await this.open();
      if (!db) {
        this.fbDel(store, key);
        return true;
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(store, "readwrite");
          tx.objectStore(store).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    }

    async getAllEntries(store) {
      const db = await this.open();
      if (!db) return this.fbAll(store);
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(store, "readonly");
          const os = tx.objectStore(store);
          const out = [];
          const req = os.openCursor();
          req.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              out.push({ key: cursor.key, value: cursor.value });
              cursor.continue();
            } else {
              resolve(out);
            }
          };
          req.onerror = () => resolve(this.fbAll(store));
        } catch (_) {
          resolve(this.fbAll(store));
        }
      });
    }

    // Convenience typed helpers
    getKV(key) { return this.get("kv", key); }
    setKV(key, val) { return this.set("kv", key, val); }
    delKV(key) { return this.del("kv", key); }

    getDetail(userId, qId) { return this.get("details", `${userId}::${qId}`); }
    setDetail(userId, qId, detail) {
      const value = {
        strokes: Array.isArray(detail?.strokes) ? detail.strokes : [],
        pad_height: detail?.pad_height || 260,
        revisions: Array.isArray(detail?.revisions) ? detail.revisions : [],
        updatedAt: Date.now()
      };
      // Keep the teacher's red pen on the device too, so it still shows offline.
      if (Array.isArray(detail?.teacher_strokes)) value.teacher_strokes = detail.teacher_strokes;
      if (detail?.attemptId) value.attemptId = detail.attemptId;
      return this.set("details", `${userId}::${qId}`, value);
    }

    putPendingAttempt(userId, qId, payload) {
      return this.set("pending_attempts", `${userId}::${qId}`, {
        ...payload,
        _queued_at: Date.now(),
        // Which app version queued it (see MIN_COMPAT_VERSION in js/config.js).
        _app_version: window.CHEM_CONFIG?.APP_VERSION || ""
      });
    }
    delPendingAttempt(userId, qId) {
      return this.del("pending_attempts", `${userId}::${qId}`);
    }
    async getPendingAttempts(userId) {
      const all = await this.getAllEntries("pending_attempts");
      return all.filter((e) => !userId || e.value?.user_id === userId);
    }

    putPendingRevision(userId, qId, revNo, row) {
      return this.set("pending_revisions", `${userId}::${qId}::${revNo}`, {
        ...row,
        _queued_at: Date.now(),
        // Which app version queued it (see MIN_COMPAT_VERSION in js/config.js).
        _app_version: window.CHEM_CONFIG?.APP_VERSION || ""
      });
    }
    delPendingRevision(key) {
      return this.del("pending_revisions", key);
    }
    async getPendingRevisions(userId) {
      const all = await this.getAllEntries("pending_revisions");
      return all
        .filter((e) => !userId || e.value?.user_id === userId)
        .sort((a, b) => (a.value?._queued_at || 0) - (b.value?._queued_at || 0));
    }

    putExamSession(userId, clientSessionId, session) {
      return this.set("exam_sessions", `${userId}::${clientSessionId}`, {
        ...session,
        updated_at: session?.updated_at || new Date().toISOString()
      });
    }
    async getExamSessions(userId) {
      const all = await this.getAllEntries("exam_sessions");
      return all
        .filter((e) => !userId || e.value?.user_id === userId)
        .map((e) => e.value)
        .sort((a, b) => new Date(b?.updated_at || b?.started_at || 0) - new Date(a?.updated_at || a?.started_at || 0));
    }

    putPendingExamSession(userId, clientSessionId, session) {
      return this.set("pending_exam_sessions", `${userId}::${clientSessionId}`, {
        ...session,
        _queued_at: Date.now(),
        // Which app version queued it (see MIN_COMPAT_VERSION in js/config.js).
        _app_version: window.CHEM_CONFIG?.APP_VERSION || ""
      });
    }
    delPendingExamSession(userId, clientSessionId) {
      return this.del("pending_exam_sessions", `${userId}::${clientSessionId}`);
    }
    async getPendingExamSessions(userId) {
      const all = await this.getAllEntries("pending_exam_sessions");
      return all
        .filter((e) => !userId || e.value?.user_id === userId)
        .sort((a, b) => (a.value?._queued_at || 0) - (b.value?._queued_at || 0));
    }

    async countPending(userId) {
      const [atts, revs, exams] = await Promise.all([
        this.getPendingAttempts(userId),
        this.getPendingRevisions(userId),
        this.getPendingExamSessions(userId)
      ]);
      return atts.length + revs.length + exams.length;
    }
  }

  window.OfflineStore = new OfflineStore();
})();
