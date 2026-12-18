/**
 * 每日單字（#viewVocab）
 * - 今天的 5 題：我的單字本 2 題 + 新單字 3 題，題型 英選中 / 中選英 / 例句填空
 * - 我的單字本：答錯的字，連續答對 3 次就離開
 * 出題、改答案、發代幣都在資料庫（supabase/migrations/20261219_vocab_daily.sql 的
 * vocab_daily_start / vocab_answer），這裡只負責畫面。
 * 還沒開放給學生之前只有老師（管理員）看得到入口。
 * 單字表是空的時候，老師打開會自動把 data/vocab/ceec7000.json 匯入資料庫。
 */
(function () {
  const F = window.ChemFormat;
  const esc = (s) => (F?.escapeHtml ? F.escapeHtml(String(s ?? "")) : String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])));
  const LIST_ID = "ceec7000";
  const DATA_URL = "./data/vocab/ceec7000.json";
  const TYPE_NAME = { en_zh: "英選中", zh_en: "中選英", fill: "例句填空" };
  const TYPE_ASK = { en_zh: "這個字的意思是？", zh_en: "哪個英文字是這個意思？", fill: "哪個字放進空格最通順？" };
  const LETTERS = ["A", "B", "C", "D"];

  function toast(msg) {
    if (window.UI?.toastError) window.UI.toastError(msg);
  }

  // 例句裡把這個字標出來（原形、加 s/ed/ing 等都算）
  function highlight(sentence, h) {
    const text = String(sentence || "");
    const word = String(h || "").trim();
    if (!word) return esc(text);
    const re = new RegExp(`(^|[^A-Za-z'-])(${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]*)(?![A-Za-z-])`, "i");
    const m = text.match(re);
    if (!m) return esc(text);
    const start = m.index + m[1].length;
    const end = start + m[2].length;
    return `${esc(text.slice(0, start))}<mark>${esc(text.slice(start, end))}</mark>${esc(text.slice(end))}`;
  }

  class VocabPage {
    constructor(opts) {
      this.sync = opts.sync;
      this.showView = opts.showView;
      this.onBack = opts.onBack;
      this.celebrate = opts.celebrate;
      this.tab = "today";
      this.data = null;
      this.cur = 0;
      this.busy = false;
      this.notebook = null;
      this.message = "";
      this.importing = null;
      this.lastResult = null;
      this.bound = false;
    }

    el(id) { return document.getElementById(id); }

    bind() {
      if (this.bound) return;
      this.bound = true;
      this.el("vocabBackBtn")?.addEventListener("click", () => this.onBack?.());
      this.el("viewVocab")?.addEventListener("click", (e) => this.onClick(e));
    }

    async open() {
      this.bind();
      this.showView("vocab");
      this.tab = "today";
      this.message = "";
      this.lastResult = null;
      this.data = null;
      this.render();
      await this.load();
    }

    async load() {
      const res = await this.sync.vocabStart(LIST_ID);
      if (!res.ok) {
        this.message = res.missing ? "每日單字還沒準備好，資料庫還沒有單字表。" : (res.message || "讀不到今天的題目，等一下再試。");
        this.render();
        return;
      }
      if (Number(res.word_count) === 0 && this.sync.isTeacher()) {
        const ok = await this.importWords();
        if (!ok) return;
        return this.load();
      }
      this.data = res;
      const items = res.items || [];
      const first = items.findIndex((it) => it.chosen === null || it.chosen === undefined);
      this.cur = first < 0 ? items.length : first;
      this.render();
    }

    async importWords() {
      this.importing = { done: 0, total: 0 };
      this.render();
      let words = [];
      try {
        const r = await fetch(DATA_URL, { cache: "no-cache" });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const json = await r.json();
        words = Array.isArray(json?.words) ? json.words : [];
      } catch (err) {
        this.importing = null;
        this.message = "下載單字表失敗，連上網路後再打開一次。";
        this.render();
        return false;
      }
      this.importing.total = words.length;
      this.render();
      for (let i = 0; i < words.length; i += 500) {
        const res = await this.sync.vocabImport(LIST_ID, words.slice(i, i + 500));
        if (!res.ok) {
          this.importing = null;
          this.message = res.message || "匯入單字沒有成功，等一下再打開一次。";
          this.render();
          return false;
        }
        this.importing.done = Math.min(words.length, i + 500);
        this.render();
      }
      this.importing = null;
      return true;
    }

    async loadNotebook() {
      const res = await this.sync.loadVocabNotebook(LIST_ID);
      this.notebook = res.rows || [];
      if (!res.rows) this.message = res.message || "讀不到單字本，等一下再試。";
      if (this.tab === "book") this.render();
    }

    onClick(e) {
      const t = e.target.closest("[data-vc]");
      if (!t || !this.el("viewVocab").contains(t)) return;
      const act = t.dataset.vc;
      if (act === "tab") {
        this.tab = t.dataset.tab;
        this.message = "";
        this.render();
        if (this.tab === "book") this.loadNotebook();
      } else if (act === "pick") {
        this.answer(Number(t.dataset.i), t);
      } else if (act === "next") {
        this.lastResult = null;
        this.cur += 1;
        this.render();
        const top = this.el("vocabBody");
        if (top && typeof top.scrollIntoView === "function") top.scrollIntoView({ block: "start", behavior: "smooth" });
      } else if (act === "row") {
        t.closest(".vc-book-row")?.classList.toggle("open");
      } else if (act === "retry") {
        this.message = "";
        if (this.tab === "book" && this.data) { this.notebook = null; this.render(); this.loadNotebook(); } else this.load();
      }
    }

    async answer(choice, btn) {
      const it = this.data?.items?.[this.cur];
      if (!it || this.busy || (it.chosen !== null && it.chosen !== undefined)) return;
      this.busy = true;
      btn?.classList.add("is-busy");
      const res = await this.sync.vocabAnswer(it.slot, choice);
      this.busy = false;
      if (!res.ok) {
        btn?.classList.remove("is-busy");
        toast(res.message || "沒有送出，等一下再試");
        if (/過了一天/.test(res.message || "")) this.load();
        return;
      }
      const item = res.item || {};
      this.data.items[this.cur] = item;
      this.lastResult = res;
      if (res.added_to_notebook) this.data.notebook_count = Number(this.data.notebook_count || 0) + 1;
      if (res.left_notebook) this.data.notebook_count = Math.max(0, Number(this.data.notebook_count || 0) - 1);
      this.notebook = null;
      const rect = btn?.getBoundingClientRect?.();
      this.render();
      const amount = Number(item.tokens) || 0;
      if (amount > 0 && !res.already) {
        const originEl = this.el("viewVocab")?.querySelector(`[data-vc="pick"][data-i="${choice}"]`) || null;
        this.celebrate?.({ originEl, originRect: rect, amount, refKey: `vocab:${item.day}:${item.slot}` });
      }
    }

    // ---------------------------------------------------------------------
    render() {
      const body = this.el("vocabBody");
      if (!body) return;
      const d = this.data;
      const nb = d ? Number(d.notebook_count || 0) : null;
      this.el("vocabSub").textContent = d ? `已學過 ${d.seen_count || 0} / ${d.word_count || 0} 字` : "每天 5 題，答對一題 1 代幣";
      const tabs = `
        <div class="vc-tabs" role="tablist">
          <button type="button" class="vc-tab ${this.tab === "today" ? "active" : ""}" data-vc="tab" data-tab="today" role="tab">今天的 5 題</button>
          <button type="button" class="vc-tab ${this.tab === "book" ? "active" : ""}" data-vc="tab" data-tab="book" role="tab">我的單字本${nb !== null ? `<span class="vc-tab-count">${nb}</span>` : ""}</button>
        </div>`;
      let main = "";
      if (this.importing) {
        const { done, total } = this.importing;
        main = `<div class="vc-empty"><div class="vc-spin"></div><p>第一次使用，正在把單字放進資料庫${total ? `（${done} / ${total}）` : "…"}</p><p class="vc-muted">只有第一次需要，請先不要離開這一頁。</p></div>`;
      } else if (this.message) {
        main = `<div class="vc-empty"><p>${esc(this.message)}</p><button type="button" class="btn sm" data-vc="retry">再試一次</button></div>`;
      } else if (!d) {
        main = `<div class="vc-empty"><div class="vc-spin"></div><p>正在準備今天的題目…</p></div>`;
      } else if (this.tab === "book") {
        main = this.bookHtml();
      } else {
        main = this.todayHtml();
      }
      const note = d?.list?.source_note ? `<p class="vc-source">${esc(d.list.source_note)}</p>` : "";
      const gate = d?.list && !d.list.open_to_students ? `<div class="vc-gate">還沒開放給學生，現在只有管理員看得到。</div>` : "";
      body.innerHTML = `${gate}${tabs}<div class="vc-main">${main}</div>${note}`;
    }

    dotsHtml(items) {
      return `<div class="vc-dots" aria-label="今天的進度">${items.map((it, i) => {
        const done = it.chosen !== null && it.chosen !== undefined;
        const cls = done ? (it.is_correct ? "ok" : "bad") : (i === this.cur ? "cur" : "");
        return `<span class="vc-dot ${cls}"></span>`;
      }).join("")}</div>`;
    }

    todayHtml() {
      const items = this.data.items || [];
      if (!items.length) {
        return `<div class="vc-empty"><p>單字表裡的字都學過了，單字本也是空的。</p></div>`;
      }
      if (this.cur >= items.length) return this.dotsHtml(items) + this.summaryHtml(items);
      const it = items[this.cur];
      const done = it.chosen !== null && it.chosen !== undefined;
      const p = it.prompt || {};
      let prompt = "";
      if (it.qtype === "en_zh") {
        prompt = `<div class="vc-word">${esc(p.w)}</div><div class="vc-pos">${esc(p.pos)}</div>`;
      } else if (it.qtype === "zh_en") {
        prompt = `<div class="vc-zh">${esc(p.zh)}</div><div class="vc-pos">${esc(p.pos)}</div>`;
      } else {
        const fill = done ? `<span class="vc-fill ${it.is_correct ? "ok" : "bad"}">${esc(it.options?.[it.answer])}</span>` : `<span class="vc-blank"></span>`;
        prompt = `<div class="vc-sentence">${esc(p.before)}${fill}${esc(p.after)}</div>`;
      }
      const opts = (it.options || []).map((o, i) => {
        let cls = "";
        if (done) {
          if (i === it.answer) cls = "ok";
          else if (i === it.chosen) cls = "bad";
          else cls = "dim";
        }
        const isEn = it.qtype !== "en_zh";
        return `<button type="button" class="vc-opt ${cls} ${isEn ? "is-en" : ""}" data-vc="pick" data-i="${i}" ${done ? "disabled" : ""}>
            <span class="vc-opt-key">${LETTERS[i]}</span><span class="vc-opt-text">${esc(o)}</span></button>`;
      }).join("");
      return `
        ${this.dotsHtml(items)}
        <div class="vc-card">
          <div class="vc-card-top">
            <span class="badge">${this.cur + 1} / ${items.length}</span>
            <span class="badge dark">${TYPE_NAME[it.qtype] || ""}</span>
            ${it.from_notebook ? `<span class="badge warn">單字本</span>` : `<span class="badge">新單字</span>`}
          </div>
          <div class="vc-prompt">${prompt}</div>
          <div class="vc-ask">${TYPE_ASK[it.qtype] || ""}</div>
          <div class="vc-opts">${opts}</div>
          ${done ? this.resultHtml(it, items) : ""}
        </div>`;
    }

    notebookLine(it) {
      const r = this.lastResult && this.lastResult.item?.slot === it.slot ? this.lastResult : null;
      if (!r) return "";
      const need = Number(r.need) || 3;
      if (r.left_notebook) return `<div class="vc-note ok">連續答對 ${need} 次，這個字離開單字本了。</div>`;
      if (r.added_to_notebook) return `<div class="vc-note bad">這個字放進「我的單字本」了，之後會再考，連續答對 ${need} 次就會離開。</div>`;
      if (r.in_notebook && it.is_correct) return `<div class="vc-note">單字本：連續答對 ${r.streak} / ${need} 次。</div>`;
      if (r.in_notebook) return `<div class="vc-note bad">還在單字本裡，連續答對重新算。</div>`;
      return "";
    }

    resultHtml(it, items) {
      const w = it.word || {};
      const last = this.cur >= items.length - 1;
      const coin = Number(it.tokens) > 0 ? `<span class="vc-coin">+${it.tokens} 代幣</span>` : "";
      return `
        <div class="vc-result ${it.is_correct ? "ok" : "bad"}">
          <div class="vc-result-head">${it.is_correct ? "答對了" : "答錯了"}${coin}</div>
          <div class="vc-entry"><span class="vc-entry-w">${esc(w.w)}</span></div>
          <div class="vc-entry-zh">${esc(w.zh_full || w.zh)}</div>
          ${w.ex_en ? `<div class="vc-ex"><div class="vc-ex-en">${highlight(w.ex_en, w.h)}</div><div class="vc-ex-zh">${esc(w.ex_zh)}</div></div>` : ""}
          ${this.notebookLine(it)}
          <button type="button" class="btn primary vc-next" data-vc="next">${last ? "看今天的結果" : "下一題"}</button>
        </div>`;
    }

    summaryHtml(items) {
      const right = items.filter((it) => it.is_correct).length;
      const coins = items.reduce((s, it) => s + (Number(it.tokens) || 0), 0);
      const rows = items.map((it) => {
        const w = it.word || {};
        return `<li class="${it.is_correct ? "ok" : "bad"}"><span class="vc-sum-mark">${it.is_correct ? "對" : "錯"}</span>
          <span class="vc-sum-w">${esc(w.w)}</span><span class="vc-sum-zh">${esc(w.zh)}</span></li>`;
      }).join("");
      return `
        <div class="vc-card vc-summary">
          <div class="vc-sum-title">今天的 5 題做完了</div>
          <div class="vc-sum-stats">
            <div><strong>${right}</strong><span>答對</span></div>
            <div><strong>${coins}</strong><span>代幣</span></div>
            <div><strong>${Number(this.data.notebook_count || 0)}</strong><span>單字本</span></div>
          </div>
          <ul class="vc-sum-list">${rows}</ul>
          <p class="vc-muted">明天會有新的 5 題。</p>
        </div>`;
    }

    bookHtml() {
      if (!this.notebook) return `<div class="vc-empty"><div class="vc-spin"></div><p>正在讀單字本…</p></div>`;
      if (!this.notebook.length) {
        return `<div class="vc-empty"><p>單字本是空的。</p><p class="vc-muted">每日單字答錯的字會放在這裡，連續答對 3 次就會離開。</p></div>`;
      }
      const need = Number(this.data?.list?.leave_after_streak) || 3;
      const rows = this.notebook.map((r) => {
        const w = r.vocab_words || {};
        const streak = Number(r.streak) || 0;
        const dots = Array.from({ length: need }, (_, i) => `<span class="vc-sdot ${i < streak ? "on" : ""}"></span>`).join("");
        return `
          <li class="vc-book-row">
            <button type="button" class="vc-book-head" data-vc="row">
              <span class="vc-book-w">${esc(w.w)}</span>
              <span class="vc-book-zh">${esc(w.zh)}</span>
              <span class="vc-sdots" title="連續答對 ${streak} / ${need} 次">${dots}</span>
            </button>
            <div class="vc-book-more">
              <div class="vc-entry-zh">${esc(w.zh_full || w.zh)}</div>
              ${w.ex_en ? `<div class="vc-ex"><div class="vc-ex-en">${highlight(w.ex_en, w.h)}</div><div class="vc-ex-zh">${esc(w.ex_zh)}</div></div>` : ""}
              <div class="vc-muted">答錯 ${Number(r.wrong_n) || 0} 次・答對 ${Number(r.right_n) || 0} 次</div>
            </div>
          </li>`;
      }).join("");
      return `<p class="vc-muted vc-book-tip">共 ${this.notebook.length} 個字。每天的測驗會從這裡出 2 題，連續答對 ${need} 次就離開。</p><ul class="vc-book">${rows}</ul>`;
    }
  }

  window.VocabPage = VocabPage;
  window.VocabPage.LIST_ID = LIST_ID;
})();
