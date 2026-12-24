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
  const RATINGS = [
    { key: "hard", label: "太難" },
    { key: "ok", label: "剛剛好" },
    { key: "easy", label: "太簡單" }
  ];
  const RATING_NAME = { hard: "太難", ok: "剛剛好", easy: "太簡單" };

  // 提醒時間的選項：06:00 到 22:45，每 15 分鐘（寄通知的排程每 15 分鐘跑一次）
  const TIMES = [];
  for (let m = 6 * 60; m <= 22 * 60 + 45; m += 15) TIMES.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);


  function b64ToBytes(b64) {
    const pad = "=".repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }

  function isIOS() {
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  }

  function isStandalone() {
    return window.navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)")?.matches);
  }

  function isAndroid() {
    return /Android/i.test(navigator.userAgent || "");
  }

  // 通知被封鎖時，照裝置說要去哪裡打開（只顯示這一段，不另外再跳一行）
  function deniedHelp() {
    if (isIOS()) {
      return "通知被關掉了：到 iPad 的「設定 → 通知」找到這個 App，把「允許通知」打開，再回來按「再試一次」。";
    }
    if (isAndroid() && isStandalone()) {
      return "通知被關掉了：長按主畫面上這個 App 的圖示 →「應用程式資訊」→「通知」，把通知打開，再回來按「再試一次」。如果手機那邊的通知已經是開的，這裡還寫「封鎖」，是 Chrome 裡這個網站被封鎖了：打開 Chrome，點右上角「⋮」→「設定」→「網站設定」→「所有網站」，找到 allenphant.github.io 點進去 →「通知」改成「允許」。";
    }
    if (isAndroid()) {
      return "通知被關掉了：打開 Chrome，點右上角「⋮」→「設定」→「網站設定」→「所有網站」，找到 allenphant.github.io 點進去 →「通知」改成「允許」，再回來按「再試一次」。如果還是不行，到手機的「設定 → 應用程式 → Chrome → 通知」把通知打開。";
    }
    return "通知被關掉了：到瀏覽器的網站設定，把這個網站的「通知」改成允許，再回來按「再試一次」。";
  }

  // 這台裝置能不能收推播：ok / need_home（iPad 要先加到主畫面）/ unsupported
  function pushSupport() {
    const has = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (has && (!isIOS() || isStandalone())) return "ok";
    if (isIOS() && !isStandalone()) return "need_home";
    return "unsupported";
  }

  // navigator.serviceWorker.ready 在背景程式沒裝好時會一直等，按了像沒反應
  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
  }

  function clockNow() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  }

  // 按了卻沒跳出「允許通知」詢問時的說明（安卓主畫面 App 常見）
  function noPromptHelp() {
    if (isAndroid()) {
      return "手機沒有跳出「允許通知」的詢問。Chrome 在詢問被略過幾次之後會暫停詢問一陣子，這時網站設定裡也看不到「通知」這一項。要讓它重新詢問：先確認右上角是「雲端已同步」，再到 Chrome「⋮」→「設定」→「網站設定」→「所有網站」→ https://allenphant.github.io →「刪除資料並重設權限」（之後要重新登入），回來再按「在這台裝置收通知」。";
    }
    return "沒有跳出「允許通知」的詢問。到瀏覽器的網站設定把這個網站的通知改成「允許」，回到這裡會自動接著登記。";
  }

  function permLabel(p) {
    return p === "granted" ? "允許" : p === "denied" ? "封鎖" : "還沒選";
  }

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
      // 去手機設定打開通知再回來時，畫面要跟著變
      document.addEventListener("visibilitychange", () => { if (!document.hidden) this.refreshPerm(); });
      window.addEventListener("focus", () => this.refreshPerm());
      // 安卓的詢問會自己消失、晚一點才答，或去設定改：權限一變就跟上
      try {
        navigator.permissions?.query?.({ name: "notifications" })
          .then((st) => { st.onchange = () => this.refreshPerm(); })
          .catch(() => {});
      } catch (_) {}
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
      this.vapid = ""; // 寄通知用的公開金鑰（資料庫 vocab_push_public_key）
      this.rem = null; // 提醒：{ missing, enabled, time, endpoints, here, perm, open, busy, note }
    }

    el(id) { return document.getElementById(id); }

    bind() {
      if (this.bound) return;
      this.bound = true;
      this.el("vocabBackBtn")?.addEventListener("click", () => this.onBack?.());
      this.el("viewVocab")?.addEventListener("click", (e) => this.onClick(e));
      this.el("viewVocab")?.addEventListener("change", (e) => {
        const t = e.target.closest("[data-vc-change='time']");
        if (t && this.rem) this.saveTime(t.value, this.rem.enabled);
      });
    }

    async open() {
      this.bind();
      this.showView("vocab");
      this.tab = "today";
      this.message = "";
      this.lastResult = null;
      this.data = null;
      this.render();
      this.remReady = this.loadReminder();
      await this.load();
    }

    // 第一次：帶著看提醒設定（app.js 的首頁引導點進來時呼叫）
    async openWithReminderTour() {
      await this.open();
      try { await this.remReady; } catch (_) {}
      const r = this.rem;
      if (!r || !window.UI?.coachmark || this.message || this.importing) return;
      r.open = true;
      r.note = "";
      this.render();
      const support = pushSupport();
      const deviceText = support === "ok"
        ? "按這裡，手機或 iPad 問要不要允許通知時按「允許」。每台裝置要各按一次。"
        : support === "need_home"
          ? "iPad 要先用 Safari 的「分享 → 加入主畫面」，從主畫面打開 App 後再回來按這裡。"
          : "這個瀏覽器收不到通知，換到手機或 iPad 的主畫面 App 再設定。";
      await new Promise((res) => setTimeout(res, 120));
      window.UI.coachmark([
        { target: "#vcRemTime", title: "選每天幾點提醒", text: "選一個你通常有空的時間。到了這個時間，如果今天的 5 題還沒做完，就會跳通知提醒你。" },
        { target: ".vc-rem-device", title: "在這台裝置收通知", text: deviceText },
        { target: "[data-vc='rem-toggle']", title: "隨時可以關掉", text: "不想被提醒時把這裡關掉。之後點上方的「設定」可以再改時間。" }
      ]);
    }

    async loadReminder() {
      if (!this.vapid) {
        const k = await this.sync.loadVapidPublicKey();
        this.vapid = k.key || "";
      }
      if (!this.vapid) { this.rem = null; this.render(); return; }
      const res = await this.sync.loadVocabReminder();
      if (res.missing || res.error || res.offline) { this.rem = null; this.render(); return; }
      const open = this.rem?.open || false;
      this.rem = {
        enabled: res.row ? !!res.row.enabled : true,
        time: res.row?.remind_at ? String(res.row.remind_at).slice(0, 5) : "20:00",
        saved: !!res.row,
        endpoints: res.endpoints || [],
        here: null,
        perm: "Notification" in window ? Notification.permission : "default",
        open,
        busy: false,
        note: ""
      };
      if (pushSupport() === "ok") {
        try {
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager.getSubscription();
          this.rem.here = sub ? sub.endpoint : null;
        } catch (_) {}
      }
      this.render();
    }

    hereOn() {
      return Boolean(this.rem?.here && this.rem.endpoints.includes(this.rem.here));
    }

    async saveTime(time, enabled) {
      const r = this.rem;
      if (!r) return;
      r.busy = true;
      this.render();
      const res = await this.sync.saveVocabReminder(enabled, time);
      r.busy = false;
      if (!res.ok) {
        toast(res.message || "提醒時間沒有存到");
      } else {
        r.time = res.remind_at || time;
        r.enabled = !!res.enabled;
        r.saved = true;
        r.note = r.enabled ? `存好了，每天 ${r.time} 提醒。` : "存好了，先不提醒。";
      }
      this.render();
    }

    async turnOnHere() {
      const r = this.rem;
      if (!r || r.busy) return;
      if (pushSupport() !== "ok") { this.render(); return; }
      r.wantOn = true; // 之後權限變成允許，就自動接著登記
      r.busy = true;
      r.note = `${clockNow()} 檢查中…`;
      r.warn = false;
      this.render();
      try {
        // 有些安卓手機不會跳出詢問，Promise 也不回來：最多等 60 秒（夠時間看完再按），之後寫出來
        const ask = Notification.requestPermission();
        let perm;
        try {
          perm = await withTimeout(ask, 60000);
        } catch (_) {
          ask.then(() => this.refreshPerm()).catch(() => {});
          r.warn = true;
          r.note = `${clockNow()} 等了 60 秒。${noPromptHelp()}`;
          return;
        }
        r.lastAsk = { perm, now: "Notification" in window ? Notification.permission : "", at: clockNow() };
        // Chrome 暫停詢問時會直接回「封鎖」，但權限其實還是「還沒選」：當成沒跳出詢問，不說封鎖
        const now = "Notification" in window ? Notification.permission : perm;
        if (perm === "denied" && now === "default") {
          r.perm = "default";
          r.warn = true;
          r.note = `${clockNow()} ${noPromptHelp()}`;
          return;
        }
        r.perm = perm;
        if (perm !== "granted") {
          // 封鎖時手機不會再跳詢問，所以每按一次都寫出檢查的時間，看得出有按到
          r.warn = true;
          r.note = perm === "denied"
            ? `${clockNow()} 查過：這台裝置還是封鎖通知，手機沒有跳出詢問。照上面的步驟打開後，再按一次「再試一次」。`
            : `${clockNow()} ${noPromptHelp()}`;
          return;
        }
        let reg;
        try {
          reg = await withTimeout(navigator.serviceWorker.ready, 8000);
        } catch (_) {
          r.warn = true;
          r.note = "App 的背景程式還沒準備好。把 App 完全關掉再打開，再按一次。";
          return;
        }
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          try {
            sub = await withTimeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(this.vapid) }), 20000);
          } catch (e) {
            r.warn = true;
            r.note = `${clockNow()} 手機的推播服務沒有回應（${String(e?.name || e?.message || e).slice(0, 40)}）。確認有網路、Chrome 是最新版，把 App 完全關掉再打開，再按一次。`;
            return;
          }
        }
        const res = await this.sync.savePushSubscription(sub);
        if (!res.ok) { r.warn = true; r.note = res.message || "這台裝置沒有登記成功，等一下再試一次。"; return; }
        if (!r.saved) {
          const s = await this.sync.saveVocabReminder(true, r.time);
          if (s.ok) { r.saved = true; r.enabled = true; }
        }
        r.here = sub.endpoint;
        if (!r.endpoints.includes(sub.endpoint)) r.endpoints.push(sub.endpoint);
        r.note = r.enabled ? `好了，這台裝置每天 ${r.time} 會收到提醒（今天做完就不會跳）。` : "這台裝置登記好了，記得把「每天提醒」打開。";
      } catch (err) {
        r.warn = true;
        r.note = `這台裝置沒辦法開通知（${String(err?.message || err).slice(0, 60)}），等一下再試一次。`;
        try { console.warn("[vocab push]", err); } catch (_) {}
      } finally {
        r.busy = false;
        this.render();
        this.loadDiag().catch(() => {});
      }
    }

    // 只在這台裝置跳一則測試通知（不經過伺服器），看手機能不能顯示通知
    async testHere() {
      const r = this.rem;
      if (!r || r.busy) return;
      r.warn = false;
      const perm = "Notification" in window ? Notification.permission : "default";
      r.perm = perm;
      if (perm !== "granted") {
        r.warn = true;
        r.note = perm === "denied"
          ? `${clockNow()} 測試：通知被封鎖，跳不出來。照上面的步驟打開後再試。`
          : "還沒允許通知：先按「在這台裝置收通知」，跳出詢問時選「允許」。";
        this.render();
        return;
      }
      try {
        const reg = await withTimeout(navigator.serviceWorker.ready, 8000);
        await reg.showNotification("每日單字（測試）", {
          body: "看得到這則，就代表這台裝置可以跳通知。點一下會打開每日單字。",
          tag: "vocab-test",
          data: { url: "./?open=vocab" }
        });
        r.note = `${clockNow()} 已經跳出測試通知。沒看到的話，往下拉通知欄看看，或檢查手機的勿擾模式。`;
      } catch (err) {
        r.warn = true;
        r.note = `測試通知跳不出來（${String(err?.message || err).slice(0, 60)}）。把 App 完全關掉再打開，再試一次。`;
      }
      this.render();
    }

    // 請伺服器寄測試通知（走每天提醒同一條路），只寄到自己登記過的裝置，60 秒一次
    async serverTest() {
      const r = this.rem;
      if (!r || r.busy) return;
      r.busy = true;
      r.warn = false;
      r.note = `${clockNow()} 請伺服器寄測試通知…`;
      this.render();
      try {
        const res = await this.sync.sendTestPush();
        if (!res.ok && res.reason === "no_device") {
          r.warn = true;
          r.note = "伺服器找不到你登記過的裝置，所以沒有寄。先按「在這台裝置收通知」登記這台，再按一次。";
        } else if (!res.ok && res.reason === "too_soon") {
          r.warn = true;
          r.note = `剛剛才寄過，${res.wait || 60} 秒後再按。`;
        } else if (!res.ok && res.message) {
          r.warn = true;
          r.note = res.message;
        } else if (res.sent > 0) {
          r.note = `${clockNow()} 伺服器已經寄給 ${res.sent} 台裝置${res.failed ? `（${res.failed} 台沒寄成功）` : ""}。幾秒到一分鐘內會跳出「每日單字（伺服器測試）」。`;
        } else {
          r.warn = true;
          r.note = `${clockNow()} 伺服器寄了但沒有成功${res.gone ? `：${res.gone} 台裝置已經失效被拿掉，再按「在這台裝置收通知」重新登記` : res.codes?.length ? `（推播服務回 ${res.codes.join("、")}）` : ""}。`;
        }
      } finally {
        r.busy = false;
        this.render();
        this.loadDiag().catch(() => {});
      }
    }

    // 診斷：權限、背景程式、推播功能、這台有沒有登記，給 Allen 截圖用
    async loadDiag() {
      const r = this.rem;
      if (!r) return;
      const parts = [];
      const ver = window.CHEM_CONFIG?.APP_VERSION ? `v.${String(window.CHEM_CONFIG.APP_VERSION).split(".").pop()}` : "v.?";
      parts.push(ver);
      parts.push(`權限 ${"Notification" in window ? permLabel(Notification.permission) : "沒有"}`);
      if (r.lastAsk) parts.push(`上次詢問 ${r.lastAsk.at} 回答 ${r.lastAsk.perm}／當下權限 ${r.lastAsk.now}`);
      parts.push(`推播 ${"PushManager" in window ? "有" : "沒有"}`);
      parts.push(isStandalone() ? "主畫面 App" : "瀏覽器分頁");
      let sw = "沒有";
      let sub = "?";
      try {
        if ("serviceWorker" in navigator) {
          sw = navigator.serviceWorker.controller ? "運作中" : "沒接上";
          const reg = await withTimeout(navigator.serviceWorker.getRegistration(), 4000);
          if (!reg) sw = "沒裝";
          else if (reg.pushManager) {
            const s0 = await withTimeout(reg.pushManager.getSubscription(), 4000);
            sub = s0 ? (r.endpoints.includes(s0.endpoint) ? "已登記" : "手機有、資料庫沒有") : "沒有";
          }
        }
      } catch (e) {
        sub = `查不到（${String(e?.name || e?.message || e).slice(0, 20)}）`;
      }
      parts.push(`背景程式 ${sw}`);
      parts.push(`這台訂閱 ${sub}`);
      parts.push(`資料庫登記 ${r.endpoints.length} 台`);
      r.diag = parts.join("・");
      this.render();
    }

    // 從手機設定回來時，重新看一次通知權限
    refreshPerm() {
      const r = this.rem;
      if (!r || !("Notification" in window)) return;
      const p = Notification.permission;
      if (p !== r.perm) { r.perm = p; r.note = ""; r.warn = false; this.render(); }
      if (p === "granted" && r.wantOn && !r.busy && !this.hereOn()) {
        r.wantOn = false;
        this.turnOnHere();
        return;
      }
      if (r.open) this.loadDiag().catch(() => {});
    }

    async turnOffHere() {
      const r = this.rem;
      if (!r || r.busy) return;
      r.busy = true;
      this.render();
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        const endpoint = sub?.endpoint || r.here;
        if (endpoint) await this.sync.deletePushSubscription(endpoint);
        if (sub) await sub.unsubscribe();
        r.endpoints = r.endpoints.filter((e) => e !== endpoint);
        r.here = null;
        r.note = "這台裝置不會再收到提醒。";
      } catch (_) {
        r.note = "沒有取消成功，等一下再試。";
      } finally {
        r.busy = false;
        this.render();
      }
    }

    reminderHtml() {
      const r = this.rem;
      if (!r) return "";
      const support = pushSupport();
      const on = this.hereOn();
      const summary = r.enabled
        ? `每天 ${esc(r.time)} 提醒・這台裝置${on ? "會收到" : "還沒開通知"}`
        : "提醒關著";
      if (!r.open) {
        return `<button type="button" class="vc-rem-bar" data-vc="rem-open"><span class="vc-rem-icon" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path></svg>
          </span><span>${summary}</span><span class="vc-rem-edit">設定</span></button>`;
      }
      let device = "";
      if (support === "need_home") {
        device = `<p class="vc-muted">iPad 要先把這個網站加到主畫面才收得到通知：用 Safari 打開，點「分享」→「加入主畫面」，再從主畫面打開 App 回到這裡。iPad 需要 iOS 16.4 以上。</p>`;
      } else if (support === "unsupported") {
        device = `<p class="vc-muted">這個瀏覽器不支援通知。</p>`;
      } else if (r.perm === "denied") {
        device = `<p class="vc-muted">${esc(deniedHelp())}</p>
          <button type="button" class="btn sm" data-vc="rem-here-on" ${r.busy ? "disabled" : ""}>再試一次</button>`;
      } else if (on) {
        device = `<div class="vc-rem-row"><span>這台裝置會收到通知</span><button type="button" class="btn sm" data-vc="rem-here-off" ${r.busy ? "disabled" : ""}>這台不要收</button></div>`;
      } else {
        device = `${r.enabled ? `<p class="vc-muted">還差一步：這台裝置還沒開通知，現在不會跳提醒。</p>` : ""}
          <button type="button" class="btn primary sm" data-vc="rem-here-on" ${r.busy ? "disabled" : ""}>在這台裝置收通知</button>`;
      }
      // 測試按鈕和診斷只給管理員；學生開好通知後可以試跳一則。
      const staff = this.sync.isTeacher();
      if (support === "ok" && !staff && on) {
        device += `<div class="vc-rem-row vc-rem-test"><span class="vc-muted">想知道通知長什麼樣子</span>
          <button type="button" class="btn sm" data-vc="rem-test" ${r.busy ? "disabled" : ""}>試跳一則</button></div>`;
      }
      if (support === "ok" && staff) {
        const p = "Notification" in window ? Notification.permission : "default";
        device += `<div class="vc-rem-row vc-rem-test"><span class="vc-muted">這台的通知權限：${permLabel(p)}</span>
          <button type="button" class="btn sm" data-vc="rem-test" ${r.busy ? "disabled" : ""}>跳測試通知</button></div>
          <div class="vc-rem-row vc-rem-test"><span class="vc-muted">從伺服器寄一則，跟每天提醒走同一條路</span>
          <button type="button" class="btn sm" data-vc="rem-server-test" ${r.busy ? "disabled" : ""}>從伺服器寄測試通知</button></div>`;
      }
      const opts = TIMES.concat(TIMES.includes(r.time) ? [] : [r.time]).map((t) => `<option value="${t}" ${t === r.time ? "selected" : ""}>${t}</option>`).join("");
      return `
        <div class="vc-rem-card">
          <div class="vc-rem-head"><strong>每日單字提醒</strong><button type="button" class="btn ghost sm" data-vc="rem-close">收起</button></div>
          <p class="vc-muted">到了你選的時間，如果今天的 5 題還沒做完，就跳一則通知提醒你。</p>
          <div class="vc-rem-row">
            <label class="vc-rem-label" for="vcRemTime">每天幾點</label>
            <select id="vcRemTime" class="vc-rem-select" data-vc-change="time" ${r.busy ? "disabled" : ""}>${opts}</select>
          </div>
          <div class="vc-rem-row">
            <span class="vc-rem-label">每天提醒</span>
            <button type="button" class="vc-switch ${r.enabled ? "on" : ""}" role="switch" aria-checked="${r.enabled}" data-vc="rem-toggle" ${r.busy ? "disabled" : ""}><span></span></button>
          </div>
          <div class="vc-rem-device">${device}</div>
          ${r.note ? `<p class="vc-rem-note ${r.warn ? "warn" : ""}" role="status">${esc(r.note)}</p>` : ""}
          ${r.diag && staff ? `<p class="vc-rem-diag">${esc(r.diag)}</p>` : ""}
        </div>`;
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
      try {
        this.handleClick(e);
      } catch (err) {
        if (this.rem) {
          this.rem.busy = false;
          this.rem.warn = true;
          this.rem.note = `${clockNow()} 出錯了：${String(err?.message || err).slice(0, 80)}`;
          this.render();
        }
        try { console.warn("[vocab]", err); } catch (_) {}
      }
    }

    handleClick(e) {
      const t = e.target.closest("[data-vc]");
      if (!t || !this.el("viewVocab").contains(t)) return;
      const act = t.dataset.vc;
      if (act === "tab") {
        this.tab = t.dataset.tab;
        this.message = "";
        this.render();
        if (this.tab === "book") this.loadNotebook();
        if (this.tab === "class") this.loadClass();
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
      } else if (act === "rem-open" || act === "rem-close") {
        if (this.rem) {
          this.rem.open = act === "rem-open"; this.rem.note = ""; this.render();
          if (this.rem.open) this.loadDiag().catch(() => {});
        }
      } else if (act === "rem-toggle") {
        if (this.rem) this.saveTime(this.rem.time, !this.rem.enabled);
      } else if (act === "rem-server-test") {
        this.serverTest();
      } else if (act === "rem-test") {
        this.testHere();
      } else if (act === "rem-here-on") {
        this.turnOnHere();
      } else if (act === "rem-here-off") {
        this.turnOffHere();
      } else if (act === "rate") {
        this.rate(t.dataset.rating);
      } else if (act === "retry") {
        this.message = "";
        if (this.tab === "book" && this.data) { this.notebook = null; this.render(); this.loadNotebook(); } else this.load();
      }
    }

    async rate(rating) {
      const d = this.data;
      if (!d || this.busy || !RATING_NAME[rating]) return;
      this.busy = true;
      const res = await this.sync.vocabFeedback(rating, LIST_ID);
      this.busy = false;
      if (!res.ok) { toast(res.message || "沒有存到"); return; }
      d.feedback = res.rating;
      d.level = res.level;
      d.rateNote = res.level > res.level_before
        ? `好，明天的新字從第 ${res.level} 級開始。`
        : res.level < res.level_before
          ? `好，明天的新字改從第 ${res.level} 級開始。`
          : `好，明天的新字維持第 ${res.level} 級。`;
      this.render();
    }

    async loadClass() {
      const res = await this.sync.loadVocabClass(LIST_ID);
      this.classRows = res.rows || [];
      if (!res.rows) this.message = res.message || "讀不到";
      if (this.tab === "class") this.render();
    }

    classHtml() {
      if (!this.classRows) return `<div class="vc-empty"><div class="vc-spin"></div><p>正在讀…</p></div>`;
      if (!this.classRows.length) return `<div class="vc-empty"><p>還沒有學生。</p></div>`;
      const start = Number(this.data?.list?.start_level) || 3;
      const rows = this.classRows.map((r) => `
        <tr>
          <td>${esc(r.name)}</td>
          <td>第 ${r.level ?? start} 級${r.level === null ? "（還沒選過）" : ""}</td>
          <td>${r.last ? `${esc(RATING_NAME[r.last.rating] || "")}・${esc(String(r.last.day).slice(5).replace("-", "/"))}` : "—"}</td>
          <td>${r.notebook}</td>
        </tr>`).join("");
      return `<p class="vc-muted vc-book-tip">只有管理員看得到這一頁。級數是每個人明天新字從第幾級開始。</p>
        <div class="vc-class-wrap"><table class="vc-class"><thead><tr><th>學生</th><th>新字級數</th><th>最近一次選擇</th><th>單字本</th></tr></thead><tbody>${rows}</tbody></table></div>`;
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
      if (!item.from_notebook && !res.already) this.data.seen_count = Number(this.data.seen_count || 0) + 1;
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
    // 首頁卡片用：今天的 5 題還剩幾題（只記在這台裝置）
    noteToday() {
      const items = this.data?.items || [];
      if (!items.length || !this.sync.user) return;
      const left = items.filter((it) => it.chosen === null || it.chosen === undefined).length;
      this.sync.writeLocalJson("vocab_today", { day: String(items[0].day || ""), left });
    }

    render() {
      this.noteToday();
      const body = this.el("vocabBody");
      if (!body) return;
      const d = this.data;
      const nb = d ? Number(d.notebook_count || 0) : null;
      this.el("vocabSub").textContent = d
        ? `已學過 ${d.seen_count || 0} / ${d.word_count || 0} 字${d.level !== undefined ? `・新字第 ${d.level} 級` : ""}`
        : "每天 5 題，答對一題 1 代幣";
      const tabs = `
        <div class="vc-tabs" role="tablist">
          <button type="button" class="vc-tab ${this.tab === "today" ? "active" : ""}" data-vc="tab" data-tab="today" role="tab">今天的 5 題</button>
          <button type="button" class="vc-tab ${this.tab === "book" ? "active" : ""}" data-vc="tab" data-tab="book" role="tab">我的單字本${nb !== null ? `<span class="vc-tab-count">${nb}</span>` : ""}</button>
          ${this.sync.isTeacher() && d && d.level !== undefined ? `<button type="button" class="vc-tab ${this.tab === "class" ? "active" : ""}" data-vc="tab" data-tab="class" role="tab">學生</button>` : ""}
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
      } else if (this.tab === "class") {
        main = this.classHtml();
      } else {
        main = this.todayHtml();
      }
      const note = d?.list?.source_note ? `<p class="vc-source">${esc(d.list.source_note)}</p>` : "";
      const gate = d?.list && !d.list.open_to_students ? `<div class="vc-gate">還沒開放給學生，現在只有管理員看得到。</div>` : "";
      const rem = d && !this.importing && !this.message ? this.reminderHtml() : "";
      body.innerHTML = `${gate}${rem}${tabs}<div class="vc-main">${main}</div>${note}`;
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
          ${this.rateHtml()}
          <p class="vc-muted">明天會有新的 5 題。</p>
        </div>`;
    }

    // 做完 5 題後：今天的單字對你來說？（資料庫還沒加這個功能時 level 是 undefined，就不顯示）
    rateHtml() {
      const d = this.data;
      if (!d || d.level === undefined) return "";
      const btns = RATINGS.map((r) => `<button type="button" class="vc-rate ${d.feedback === r.key ? "on" : ""}" data-vc="rate" data-rating="${r.key}">${r.label}</button>`).join("");
      const note = d.rateNote || (d.feedback ? `你選了「${RATING_NAME[d.feedback]}」，明天的新字從第 ${d.level} 級開始，想改可以再按一次。` : "選了之後，明天的新字會跟著調整難度。");
      return `<div class="vc-rate-box"><div class="vc-rate-q">今天的單字對你來說？</div><div class="vc-rate-row">${btns}</div><p class="vc-muted">${esc(note)}</p></div>`;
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
