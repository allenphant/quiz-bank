/**
 * 個人資料頁 (#viewProfile)
 * - 頭貼（目前是名字第一個字）、名字、帳號；設定頁還在規劃，先留位置
 * - 四個數字：持有代幣、寫過的題目、答對率、練習天數
 * - 代幣與成就：每條規則給多少、達成幾次（原本在首頁）
 * - 三張圖：近 14 天作答題數、各章答對率、代幣累積
 * - 紀錄分頁：作答、模考、代幣獲得、兌換（兌換還沒開放）
 * 只讀資料，不改任何東西。學生看自己的；老師看自己的，或從後台檢視學員時看那位學員的。
 * 資料來源：question_attempts（作答）、answer_events（每次看詳解／交卷，代幣 SQL 建的）、
 * mock_exam_sessions（模考）、token_ledger（代幣）。
 */
(function () {
  const F = window.ChemFormat;
  const PAGE = 20;
  const DAYS = 14;

  function taipeiDay(d = new Date()) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    } catch (_) {
      return d.toISOString().slice(0, 10);
    }
  }

  function addDays(day, n) {
    const [y, m, dd] = String(day).split("-").map(Number);
    const t = new Date(Date.UTC(y, m - 1, dd + n));
    return t.toISOString().slice(0, 10);
  }

  function md(day) {
    const s = String(day || "");
    return s.length >= 10 ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}` : "";
  }

  function minutesText(sec) {
    const s = Number(sec) || 0;
    if (s <= 0) return "";
    if (s < 60) return `${s} 秒`;
    return `${Math.round(s / 60)} 分鐘`;
  }

  function scoreText(v) {
    const n = Math.round((Number(v) || 0) * 10) / 10;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  class ProfilePage {
    constructor(deps) {
      this.d = deps;
      this.sync = deps.sync;
      this.tab = "answers";
      this.shown = { answers: PAGE, exams: PAGE, tokens: PAGE };
      this.data = null;
      this.origin = "subjects";
      this.seq = 0;
      this.bind();
    }

    bind() {
      document.getElementById("profileBackBtn")?.addEventListener("click", () => {
        const btn = document.getElementById("profileBackBtn");
        window.withButtonLoading(btn, () => this.d.onBack(this.origin));
      });
      const root = document.getElementById("profileContent");
      root?.addEventListener("click", (e) => {
        const tabBtn = e.target.closest("[data-profile-tab]");
        if (tabBtn) {
          this.tab = tabBtn.dataset.profileTab;
          this.renderRecords();
          return;
        }
        const more = e.target.closest("[data-profile-more]");
        if (more) {
          const k = more.dataset.profileMore;
          this.shown[k] = (this.shown[k] || PAGE) + PAGE;
          this.renderRecords();
          return;
        }
        const bar = e.target.closest("[data-chart-tip]");
        if (bar) {
          const cap = bar.closest(".pf-chart")?.querySelector(".pf-chart-cap");
          if (cap) cap.textContent = bar.dataset.chartTip;
          bar.closest(".pf-chart")?.querySelectorAll(".is-picked").forEach((el) => el.classList.remove("is-picked"));
          bar.classList.add("is-picked");
          return;
        }
        const qBtn = e.target.closest("[data-open-question]");
        if (qBtn) {
          const q = this.sync.catalog.byQuestionId?.get(qBtn.dataset.openQuestion);
          if (q) window.withButtonLoading(qBtn, () => this.d.openQuestion(q));
          return;
        }
        if (e.target.closest("#profileShopBtn")) {
          this.d.openShop?.();
          return;
        }
        const pzCard = e.target.closest("[data-pz-card]");
        if (pzCard) {
          this.d.openNameCard?.(pzCard.dataset.pzCard, this.mates?.rows || []);
          return;
        }
        const pzShop = e.target.closest("[data-pz-shop]");
        if (pzShop) {
          this.d.openShop?.(pzShop.dataset.pzShop);
          return;
        }
        if (e.target.closest("#profileSettingsBtn")) {
          window.AppSettings?.open();
        }
      });
    }

    // 暱稱和頭貼來自設定頁（js/settings.js）；沒設定就用原本的顯示名稱和第一個字。
    targetLook() {
      const s = this.sync;
      const AS = window.AppSettings;
      if (s.isViewingStudent()) {
        const row = s.students?.find((x) => x.id === s.viewingStudentId) || {};
        return AS?.lookOf ? AS.lookOf(row) : { displayName: row.display_name || "", nickname: "", avatarData: null, realName: row.display_name || "" };
      }
      return AS?.getProfileLook ? AS.getProfileLook() : { displayName: s.profile?.display_name || "", nickname: "", avatarData: null, realName: s.profile?.display_name || "" };
    }

    targetName() {
      const s = this.sync;
      const look = this.targetLook();
      if (look.displayName) return look.displayName;
      if (s.isViewingStudent()) return "學員";
      return String(s.profile?.email || "").split("@")[0] || "我";
    }

    targetAccount() {
      const s = this.sync;
      const email = s.isViewingStudent()
        ? (s.students?.find((x) => x.id === s.viewingStudentId)?.email || "")
        : (s.profile?.email || s.user?.email || "");
      const domain = window.CHEM_CONFIG?.DEFAULT_EMAIL_DOMAIN;
      return domain && email.endsWith(`@${domain}`) ? email.slice(0, -domain.length - 1) : email;
    }

    async open({ origin = "subjects" } = {}) {
      this.origin = origin;
      this.tab = "answers";
      this.shown = { answers: PAGE, exams: PAGE, tokens: PAGE };
      this.data = null;
      this.mates = null;
      const viewing = this.sync.isViewingStudent();
      document.getElementById("profileTitle").textContent = viewing ? "學員個人資料" : "個人資料";
      document.getElementById("profileSub").textContent = this.targetName();
      document.getElementById("profileContent").innerHTML = `<div class="pf-loading">正在整理你的紀錄...</div>`;
      this.d.showView("profile");
      await this.load();
    }

    async load() {
      const seq = ++this.seq;
      const s = this.sync;
      const uid = s.getTargetUserId();
      const online = s.checkOnline();
      const safe = (p, fallback) => p.catch((err) => {
        try { console.warn("[profile] load failed", err); } catch (_) {}
        return fallback;
      });
      if (!s.catalog?.byQuestionId?.size) await safe(s.loadCatalog(), null);
      const [attempts, tokens, activity, sessions] = await Promise.all([
        safe(s.loadAttemptMetadata(), {}),
        online ? safe(s.loadTokenData(uid), null) : Promise.resolve(null),
        online ? safe(s.loadProfileActivity(uid), null) : Promise.resolve(null),
        safe(s.loadMockExamSessions(), [])
      ]);
      if (seq !== this.seq) return;
      this.data = {
        online,
        attempts: attempts || {},
        tokens: tokens?.available ? tokens : null,
        activity: activity?.available ? activity : null,
        sessions: (sessions || []).filter((x) => x.status === "submitted")
      };
      this.render();
    }

    // ---------------------------------------------------------------- numbers
    // 每一題最近一次的對錯，練習和模擬考都算。模擬考答對的題目不會留下練習紀錄
    // （只有答錯的才收進錯題本），只看練習紀錄的話，考卷就只剩下答錯的。
    // Returns Map: question id -> true / false.
    verdicts() {
      const { attempts, activity, sessions } = this.data;
      const byId = this.sync.catalog.byQuestionId;
      const time = (v) => new Date(v || 0).getTime() || 0;
      // When the practice answer was marked. The record's own time also moves with a star or a few
      // seconds of reading, so it is only used when the answer log can't be read (offline).
      const marked = new Map();
      for (const e of activity?.events || []) {
        if (e.source !== "practice") continue;
        marked.set(e.question_id, Math.max(marked.get(e.question_id) || 0, time(e.answered_at)));
      }
      const last = new Map();
      const put = (qid, ok, at) => {
        if (typeof ok !== "boolean" || !byId?.get(qid)) return;
        const cur = last.get(qid);
        if (!cur || at >= cur.at) last.set(qid, { ok, at });
      };
      for (const att of Object.values(attempts)) {
        if (!att?.question_id) continue;
        put(att.question_id, att.is_correct, activity
          ? marked.get(att.question_id) || 0
          : time(att.student_updated_at || att.updated_at));
      }
      for (const x of sessions) {
        const at = time(x.submitted_at || x.updated_at);
        for (const [qid, r] of Object.entries(x.item_results || {})) put(qid, r?.is_correct, at);
      }
      return new Map([...last].map(([qid, v]) => [qid, v.ok]));
    }

    stats() {
      const { attempts, tokens, activity } = this.data;
      const s = this.sync;
      const verdicts = this.verdicts();
      const done = new Set(verdicts.keys());
      for (const att of Object.values(attempts)) {
        if (!att?.question_id || !s.catalog.byQuestionId?.get(att.question_id)) continue;
        if (this.d.isAttemptDone(att)) done.add(att.question_id);
      }
      const correct = [...verdicts.values()].filter(Boolean).length;
      const days = new Set((activity?.events || []).map((e) => e.answered_on));
      return {
        balance: tokens ? this.d.tokenBalance(tokens) : null,
        doneCount: done.size,
        judgedCount: verdicts.size,
        correctCount: correct,
        accuracy: verdicts.size ? Math.round((correct / verdicts.size) * 100) : null,
        practiceDays: activity ? days.size : null
      };
    }

    render() {
      const root = document.getElementById("profileContent");
      if (!root || !this.data) return;
      const st = this.stats();
      const viewing = this.sync.isViewingStudent();
      const name = this.targetName();
      const account = this.targetAccount();
      const role = viewing ? "學生" : (this.sync.isTeacher?.() ? "老師帳號" : "學生");
      const initial = Array.from(String(name).trim())[0] || "我";
      const look = this.targetLook();
      const avatarInner = look.avatarData
        ? `<img src="${F.escapeHtml(look.avatarData)}" alt="">`
        : F.escapeHtml(initial);
      const realName = look.nickname && look.realName && look.realName !== look.nickname ? look.realName : "";
      const kpi = (label, value, sub) => `
        <div class="pf-kpi">
          <div class="pf-kpi-label">${label}</div>
          <div class="pf-kpi-value">${value}</div>
          ${sub ? `<div class="pf-kpi-sub">${sub}</div>` : ""}
        </div>`;
      const offlineNote = this.data.online ? "" : `<div class="pf-note">目前離線，代幣、練習天數和圖表要連上網路才看得到。</div>`;
      // 獎品位置（js/prizes.js）：只有管理員看自己的頁面時才出現，學生看到的還是原本的樣子
      const prizesOn = !viewing && Boolean(this.d.prizesOn?.()) && Boolean(window.Prizes);
      const pz = prizesOn ? window.Prizes : null;
      const tried = pz ? pz.readTry() : null;
      const settingsBtn = `
          ${viewing ? "" : `
            <button type="button" class="btn sm pf-settings-btn" id="profileSettingsBtn" aria-label="設定">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle></svg>
              <span>設定</span>
            </button>`}`;
      const heroText = `
          <div class="pf-hero-text">
            <div class="pf-name">${F.escapeHtml(name)}</div>
            <div class="pf-meta">${F.escapeHtml(role)}${account ? `・${F.escapeHtml(account)}` : ""}${realName ? `・${F.escapeHtml(realName)}` : ""}</div>
          </div>
`;
      const avatarHtml = `<div class="pf-avatar${look.avatarData ? " has-img" : ""}" aria-hidden="true">${avatarInner}</div>`;
      const hero = pz ? `
        <section class="pf-hero pz-hero">
          ${tried.banner ? pz.bannerHtml(tried.banner) : `<button type="button" class="pz-hero-banner-empty" data-pz-shop="banner">橫幅的位置（3:1）・到商店試放一張</button>`}
          <div class="pz-hero-row">
            ${pz.framedAvatar(tried.frame, avatarInner)}
            ${heroText}
            ${settingsBtn}
          </div>
        </section>` : `
        <section class="pf-hero">
          ${avatarHtml}
${heroText}
${settingsBtn}
        </section>`;
      root.innerHTML = `
        ${hero}
        ${offlineNote}
        <section class="pf-kpis">
          ${kpi("持有代幣", st.balance === null ? "—" : `<span class="pf-coin">${st.balance}</span>`, "")}
          ${kpi("寫過的題目", `${st.doneCount}<small> 題</small>`, "")}
          ${kpi("答對率", st.accuracy === null ? "—" : `${st.accuracy}<small>%</small>`, st.judgedCount ? `${st.judgedCount} 題裡對 ${st.correctCount} 題` : "")}
          ${kpi("練習天數", st.practiceDays === null ? "—" : `${st.practiceDays}<small> 天</small>`, "")}
        </section>
        ${this.achievementsHtml()}
        ${pz ? pz.badgeCaseHtml() + pz.collectionHtml() + pz.classmatesHtml(this.matesView(look, name)) : ""}
        <section class="pf-charts">
          ${this.dailyChartHtml()}
          ${this.tokenChartHtml()}
          ${this.chapterChartHtml()}
        </section>
        <section class="pf-records">
          <div class="pf-tabs" role="tablist" id="profileTabs"></div>
          <div class="pf-list" id="profileList"></div>
        </section>`;
      this.renderRecords();
      if (pz && !this.mates) this.loadMates(look, name);
    }

    // ---------------------------------------------------------------- 同學名片（目前只有管理員）
    // 自己的名片用這台裝置的試戴；同學的名片從資料庫的 classmate_cards 來。
    matesView(look, name) {
      if (!this.mates || this.mates.loading) return { loading: true };
      const card = window.Prizes.cardOf();
      const me = { user_id: this.sync.user?.id || "me", name, avatar_data: look.avatarData,
        is_teacher: Boolean(this.sync.isTeacher?.()), frame: card.frame, banner: card.banner, badges: card.badges };
      return { ...this.mates, me };
    }

    async loadMates(look, name) {
      const seq = this.seq;
      this.mates = { loading: true };
      let res;
      try { res = (await this.d.loadClassmates?.()) || { rows: [] }; } catch (error) { res = { error }; }
      if (seq !== this.seq || this.sync.isViewingStudent()) return;
      this.mates = res;
      const box = document.getElementById("pzMatesBox");
      if (box && window.Prizes) box.outerHTML = window.Prizes.classmatesHtml(this.matesView(look, name));
    }

    // ---------------------------------------------------------------- 成就
    // 代幣與成就 moved here from the home page: each active rule, what it pays and
    // how many times it was earned. What tokens buy is still to be decided.
    achievementsHtml() {
      const data = this.data.tokens;
      const grid = data && this.d.tokenAchievementsHtml ? this.d.tokenAchievementsHtml(data) : "";
      if (!grid) return "";
      const viewing = this.sync.isViewingStudent();
      return `
        <section class="pf-achieve">
          <div class="pf-achieve-head">
            <div class="pf-chart-title">代幣與成就</div>
            ${this.d.openShop ? `<button type="button" class="btn sm" id="profileShopBtn">商店</button>` : ""}
          </div>
          <div class="pf-achieve-note">${viewing ? "學員練習時做到下面這些，就會自動拿到代幣。" : "練習時做到下面這些，就會自動拿到代幣。代幣會一直保留，之後可以在商店兌換獎品。"}</div>
          ${grid}
        </section>`;
    }

    // ---------------------------------------------------------------- charts
    // 近 14 天作答題數：每次看詳解或交卷算一題（answer_events，練習和模考都算）
    dailyChartHtml() {
      const ev = this.data.activity?.events;
      if (!ev) return this.chartShell("近 14 天作答題數", `<div class="pf-chart-empty">連上網路後才看得到。</div>`, "");
      const today = taipeiDay();
      const counts = new Map();
      for (const e of ev) counts.set(e.answered_on, (counts.get(e.answered_on) || 0) + 1);
      const days = [];
      for (let i = DAYS - 1; i >= 0; i -= 1) {
        const d = addDays(today, -i);
        days.push({ d, n: counts.get(d) || 0 });
      }
      const total = days.reduce((a, b) => a + b.n, 0);
      const max = Math.max(1, ...days.map((x) => x.n));
      const bars = days.map((x, i) => {
        const h = x.n ? Math.max(3, Math.round((x.n / max) * 100)) : 0;
        const label = (days.length - 1 - i) % 3 === 0 ? md(x.d) : "";
        const tip = `${md(x.d)}：作答 ${x.n} 題`;
        return `
          <button type="button" class="pf-col" data-chart-tip="${F.escapeHtml(tip)}" title="${F.escapeHtml(tip)}" aria-label="${F.escapeHtml(tip)}">
            <span class="pf-col-track"><span class="pf-col-bar" style="height:${h}%"></span></span>
            <span class="pf-col-x">${label}</span>
          </button>`;
      }).join("");
      const body = `
        <div class="pf-cols-wrap">
          <div class="pf-y"><span>${max}</span><span>0</span></div>
          <div class="pf-cols">${bars}</div>
        </div>`;
      return this.chartShell("近 14 天作答題數", body, `這 14 天共作答 ${total} 題。點長條看當天的數字。`);
    }

    // 代幣累積：每天結束時手上有幾個代幣
    tokenChartHtml() {
      const ledger = this.data.tokens?.ledger;
      if (!ledger) return this.chartShell("代幣累積", `<div class="pf-chart-empty">${this.data.online ? "還沒有代幣紀錄。" : "連上網路後才看得到。"}</div>`, "");
      if (!ledger.length) return this.chartShell("代幣累積", `<div class="pf-chart-empty">還沒有代幣紀錄。寫完一題看詳解，就會拿到第一筆代幣。</div>`, "");
      const today = taipeiDay();
      const byDay = new Map();
      let first = today;
      for (const r of ledger) {
        const d = String(r.created_on || "").slice(0, 10);
        if (!d) continue;
        byDay.set(d, (byDay.get(d) || 0) + (Number(r.amount) || 0));
        if (d < first) first = d;
      }
      let start = addDays(first, -1);
      if (start > addDays(today, -6)) start = addDays(today, -6);
      const pts = [];
      let bal = 0;
      for (let d = start; d <= today; d = addDays(d, 1)) {
        bal += byDay.get(d) || 0;
        pts.push({ d, v: bal });
        if (pts.length > 400) break;
      }
      const max = Math.max(1, ...pts.map((p) => p.v));
      const n = pts.length;
      const x = (i) => (n === 1 ? 50 : (i / (n - 1)) * 100);
      const y = (v) => 100 - (v / max) * 100;
      const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.v).toFixed(2)}`).join(" ");
      const area = `${line} L${x(n - 1).toFixed(2)} 100 L${x(0).toFixed(2)} 100 Z`;
      // 有變動的那幾天放點，點了看數字
      const marks = pts.map((p, i) => ({ p, i })).filter(({ p, i }) => byDay.has(p.d) || i === n - 1);
      const dots = marks.map(({ p, i }) => {
        const tip = `${md(p.d)}：${p.v} 代幣${byDay.get(p.d) ? `（當天 ${byDay.get(p.d) > 0 ? "+" : ""}${byDay.get(p.d)}）` : ""}`;
        return `<button type="button" class="pf-dot" style="left:${x(i)}%;top:${y(p.v)}%" data-chart-tip="${F.escapeHtml(tip)}" title="${F.escapeHtml(tip)}" aria-label="${F.escapeHtml(tip)}"></button>`;
      }).join("");
      const body = `
        <div class="pf-cols-wrap">
          <div class="pf-y"><span>${max}</span><span>0</span></div>
          <div class="pf-line-box">
            <div class="pf-line-plot">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <path class="pf-area" d="${area}"></path>
                <path class="pf-line" d="${line}" vector-effect="non-scaling-stroke"></path>
              </svg>
              ${dots}
            </div>
            <div class="pf-line-x"><span>${md(pts[0].d)}</span><span>${md(pts[n - 1].d)}</span></div>
          </div>
        </div>`;
      return this.chartShell("代幣累積", body, `現在有 ${bal} 代幣。點圓點看那天的數字。`);
    }

    // 各章答對率：已經判定對錯的題目裡答對幾成（每題算最近一次，模擬考也算）
    chapterChartHtml() {
      const s = this.sync;
      const byCh = new Map();
      for (const [qid, ok] of this.verdicts()) {
        const q = s.catalog.byQuestionId.get(qid);
        const key = q.chapter_id;
        const cur = byCh.get(key) || { n: 0, ok: 0 };
        cur.n += 1;
        if (ok) cur.ok += 1;
        byCh.set(key, cur);
      }
      if (!byCh.size) return this.chartShell("各章答對率", `<div class="pf-chart-empty">寫完題目、對過答案之後，這裡會列出每一章答對幾成。</div>`, "", "wide");
      const rows = [...byCh.entries()].map(([chId, v]) => {
        const ch = s.catalog.byChapterId?.get(chId);
        return {
          label: [ch?.code, ch?.title].filter(Boolean).join(" ") || chId,
          sort: Number(ch?.sort_order ?? 0),
          subject: ch?.subject_id || "",
          pct: Math.round((v.ok / v.n) * 100),
          ...v
        };
      }).sort((a, b) => a.subject.localeCompare(b.subject) || a.sort - b.sort || a.label.localeCompare(b.label));
      const body = `<div class="pf-hbars">${rows.map((r) => `
        <div class="pf-hbar">
          <div class="pf-hbar-label">${F.escapeHtml(r.label)}</div>
          <div class="pf-hbar-track"><span class="pf-hbar-fill" style="width:${Math.max(r.pct, r.pct ? 2 : 0)}%"></span></div>
          <div class="pf-hbar-val"><strong>${r.pct}%</strong><span>${r.ok}/${r.n} 題</span></div>
        </div>`).join("")}</div>`;
      return this.chartShell("各章答對率", body, "每一題算最近一次作答，模擬考也算在內。", "wide");
    }

    chartShell(title, body, cap, extra = "") {
      return `
        <div class="pf-chart ${extra}">
          <div class="pf-chart-title">${title}</div>
          ${body}
          ${cap ? `<div class="pf-chart-cap">${F.escapeHtml(cap)}</div>` : ""}
        </div>`;
    }

    // ---------------------------------------------------------------- records
    renderRecords() {
      const tabsEl = document.getElementById("profileTabs");
      const listEl = document.getElementById("profileList");
      if (!tabsEl || !listEl || !this.data) return;
      const tabs = [
        ["answers", "作答紀錄"],
        ["exams", "模考紀錄"],
        ["tokens", "代幣紀錄"],
        ["redeem", "兌換紀錄"]
      ];
      tabsEl.innerHTML = tabs.map(([k, label]) => `
        <button type="button" class="pf-tab ${this.tab === k ? "active" : ""}" role="tab" aria-selected="${this.tab === k}" data-profile-tab="${k}">${label}</button>`).join("");
      let html = "";
      if (this.tab === "answers") html = this.answersHtml();
      else if (this.tab === "exams") html = this.examsHtml();
      else if (this.tab === "tokens") html = this.tokensHtml();
      else html = `<div class="pf-empty">還沒有兌換紀錄。獎品和兌換方式還在規劃，開放之後，用代幣換過的東西會列在這裡。</div>`;
      listEl.innerHTML = html;
    }

    moreBtn(key, total) {
      const shown = this.shown[key] || PAGE;
      return total > shown ? `<button type="button" class="btn sm pf-more" data-profile-more="${key}">再顯示 ${Math.min(PAGE, total - shown)} 筆（還有 ${total - shown} 筆）</button>` : "";
    }

    answersHtml() {
      const s = this.sync;
      const rows = [];
      for (const att of Object.values(this.data.attempts)) {
        if (!att?.question_id) continue;
        if (!this.d.isAttemptDone(att) && !att.is_revealed) continue;
        const q = s.catalog.byQuestionId?.get(att.question_id);
        if (!q) continue;
        const at = att.student_updated_at || att.updated_at || "";
        rows.push({ att, q, at, ts: new Date(at).getTime() || 0 });
      }
      rows.sort((a, b) => b.ts - a.ts);
      if (!rows.length) return `<div class="pf-empty">還沒有作答紀錄。寫完一題、看過詳解，就會出現在這裡。</div>`;
      const shown = rows.slice(0, this.shown.answers);
      return `${shown.map(({ att, q, at }) => {
        const ch = s.catalog.byChapterId?.get(q.chapter_id);
        let badge = `<span class="badge">看過詳解</span>`;
        if (att.is_correct === true) badge = `<span class="badge ok">答對</span>`;
        else if (att.is_correct === false) badge = `<span class="badge err">答錯</span>`;
        else if (att.review_status === "mastered") badge = `<span class="badge ok">已掌握</span>`;
        const extra = [];
        if (this.d.isInMistakeBook(att)) extra.push("在錯題本");
        if (Number(att.attempt_count) > 1) extra.push(`寫了 ${att.attempt_count} 次`);
        const t = minutesText(att.solve_seconds);
        if (t) extra.push(`用時 ${t}`);
        const canOpen = q.is_active !== false && (!q.is_exam_only || this.d.isInMistakeBook(att));
        const inner = `
          <span class="pf-row-date">${F.escapeHtml(at ? F.formatShortDate(at).slice(0, 5) : "")}</span>
          <span class="pf-row-main">
            <strong>${F.escapeHtml(this.sync.questionPlace(q).full)}</strong>
            ${extra.length ? `<span>${F.escapeHtml(extra.join("・"))}</span>` : ""}
          </span>
          <span class="pf-row-end">${badge}</span>`;
        return canOpen
          ? `<button type="button" class="pf-row pf-row-btn" data-open-question="${F.escapeHtml(q.id)}" aria-label="打開這題">${inner}</button>`
          : `<div class="pf-row">${inner}</div>`;
      }).join("")}${this.moreBtn("answers", rows.length)}`;
    }

    examsHtml() {
      const s = this.sync;
      const list = [...this.data.sessions].sort((a, b) => String(b.submitted_at || "").localeCompare(String(a.submitted_at || "")));
      if (!list.length) return `<div class="pf-empty">還沒有交過模擬考。交卷後，成績會列在這裡。</div>`;
      const firstByExam = new Map();
      for (const x of [...list].reverse()) if (!firstByExam.has(x.exam_id)) firstByExam.set(x.exam_id, x.client_session_id);
      const shown = list.slice(0, this.shown.exams);
      return `${shown.map((x) => {
        const ex = s.catalog.byMockExamId?.get(x.exam_id);
        const max = Number(x.max_score) || 0;
        const pct = max ? Math.round((Number(x.total_score) / max) * 100) : null;
        const extra = [];
        if (firstByExam.get(x.exam_id) === x.client_session_id) extra.push("第一次交卷");
        else extra.push(`第 ${x.attempt_no || "?"} 次`);
        const t = minutesText(x.duration_seconds);
        if (t) extra.push(`用時 ${t}`);
        return `
          <div class="pf-row">
            <span class="pf-row-date">${F.escapeHtml(x.submitted_at ? F.formatShortDate(x.submitted_at).slice(0, 5) : "")}</span>
            <span class="pf-row-main">
              <strong>${F.escapeHtml(ex?.title || x.exam_id)}</strong>
              <span>${F.escapeHtml(extra.join("・"))}</span>
            </span>
            <span class="pf-row-end pf-score"><strong>${scoreText(x.total_score)}</strong>/${scoreText(max)}${pct === null ? "" : `<span>${pct}%</span>`}</span>
          </div>`;
      }).join("")}${this.moreBtn("exams", list.length)}`;
    }

    tokensHtml() {
      const data = this.data.tokens;
      if (!data) return `<div class="pf-empty">${this.data.online ? "代幣紀錄還沒開放。" : "目前離線，連上網路後才看得到代幣紀錄。"}</div>`;
      const ledger = data.ledger || [];
      if (!ledger.length) return `<div class="pf-empty">還沒有代幣紀錄。寫完一題看詳解，就會拿到第一筆代幣。</div>`;
      const rulesByCode = new Map((data.rules || []).map((r) => [r.code, r]));
      const earned = ledger.filter((r) => Number(r.amount) > 0).reduce((a, r) => a + Number(r.amount), 0);
      const shown = ledger.slice(0, this.shown.tokens);
      return `
        <div class="pf-list-head">共 ${ledger.length} 筆，累積獲得 ${earned} 代幣。</div>
        ${shown.map((row) => {
          const t = this.d.tokenEntryText(row, rulesByCode);
          const amt = Number(row.amount) || 0;
          return `
            <div class="pf-row">
              <span class="pf-row-date">${F.escapeHtml(md(row.created_on))}</span>
              <span class="pf-row-main"><strong>${F.escapeHtml(t.title)}</strong>${t.sub ? `<span>${F.escapeHtml(t.sub)}</span>` : ""}</span>
              <span class="pf-row-end pf-amt ${amt < 0 ? "neg" : ""}">${amt > 0 ? "+" : ""}${amt}</span>
            </div>`;
        }).join("")}${this.moreBtn("tokens", ledger.length)}`;
    }
  }

  window.ProfilePage = ProfilePage;
})();
