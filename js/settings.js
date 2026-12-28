/**
 * 設定頁（Settings）
 *
 * 兩種設定：
 * - 跟著帳號走（換一台 iPad 也一樣）：暱稱、頭貼、快捷顏色、預設畫筆顏色與粗細、通知。
 *   存在 profiles.nickname / avatar_data / settings（supabase/migrations/20261212_profile_settings.sql），
 *   本機也留一份（依帳號分開），離線或 SQL 還沒跑時照樣能用，只是不會跟到別台裝置。
 * - 跟著這台裝置走：外觀（淺色／深色／跟隨系統）、工具列位置與對齊、文字大小。
 *   螢幕大小、拿法每台不同，所以不跟帳號。
 *
 * 題目卡永遠排成 792px 寬再整張縮放（js/zoom_pan.js），存好的筆跡才對得齊。
 * 所以「文字大小」只放大題目卡以外的頁面（科目、章節、錯題本、考卷列表、設定頁），
 * 題目本身請用兩指放大。改題目字級會讓字跑位、壓到舊筆跡，這裡刻意不做。
 *
 * 對外：window.AppSettings
 *   get(key) / set(key, value)
 *   getQuickColors()
 *   getProfileLook() -> { nickname, avatarData, displayName, email }
 *   open() / close()
 *   attachAccount()（登入後呼叫，讀帳號上的設定、頭貼、暱稱）
 *   resolveTheme() -> "light" | "dark"
 * 事件（window）：
 *   "app-settings-changed" detail { key, value }
 *   "qb-quick-colors-rendered"：工具列的顏色點重畫好了，app.js / mock_exam.js 會重新綁定
 *   "qb-pick-color" detail { color, dockId }：從全色盤挑了一個顏色要拿來寫
 */
(function () {
  const DEVICE_KEY = "quiz_bank_device_settings_v1";
  const ACCOUNT_KEY_PREFIX = "quiz_bank_account_settings_v1::";
  const LEGACY_THEME_KEY = "quiz_bank_theme_v4";

  const DEFAULT_QUICK = ["#18181b", "#2563eb", "#dc2626", "#0d9488"];
  const MAX_QUICK = 8;
  const MIN_QUICK = 1;
  const PEN_WIDTHS = [
    { value: 1.6, label: "細" },
    { value: 2.4, label: "中" },
    { value: 4.0, label: "粗" }
  ];
  const UI_SCALES = [
    { value: 1, label: "標準" },
    { value: 1.12, label: "大" },
    { value: 1.25, label: "特大" }
  ];
  const NAMED = {
    "#18181b": "墨黑", "#2563eb": "藍", "#dc2626": "紅", "#0d9488": "綠",
    "#7c3aed": "紫", "#ea580c": "橘", "#db2777": "粉紅", "#ca8a04": "黃",
    "#0891b2": "青", "#16a34a": "草綠", "#78716c": "灰", "#92400e": "咖啡"
  };
  const PRESETS = [
    "#18181b", "#52525b", "#a1a1aa", "#ffffff",
    "#dc2626", "#ea580c", "#ca8a04", "#16a34a",
    "#0d9488", "#0891b2", "#2563eb", "#4f46e5",
    "#7c3aed", "#c026d3", "#db2777", "#92400e",
    "#fca5a5", "#fdba74", "#fde047", "#86efac",
    "#5eead4", "#93c5fd", "#c4b5fd", "#f9a8d4"
  ];

  const ACCOUNT_DEFAULTS = {
    quickColors: DEFAULT_QUICK.slice(),
    penColor: "#18181b",
    penWidth: 2.4,
    notifyFeedback: true,
    notifyTokens: true,
    // 左撇子模式：作答頂列的題號導覽、目錄、狀態點、頭貼換到右邊（body.hand-left）
    leftHanded: false
  };
  const DEVICE_DEFAULTS = {
    themeMode: null, // null = use the old light/dark key; "light" | "dark" | "system"
    toolbarPos: "top", // "top" | "bottom"
    // "hand" = 寫字那隻手那一側, "other" = 另一側（跟著左撇子模式自動換邊）.
    // Before v.81 this was "left" | "right"; readDevice() maps right→hand, left→other.
    toolbarAlign: "center", // "hand" | "center" | "other"
    uiScale: 1
  };
  const ACCOUNT_KEYS = Object.keys(ACCOUNT_DEFAULTS);

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function normHex(v) {
    let s = String(v || "").trim().toLowerCase();
    if (!s.startsWith("#")) s = `#${s}`;
    if (/^#[0-9a-f]{3}$/.test(s)) s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    return /^#[0-9a-f]{6}$/.test(s) ? s : null;
  }
  function colorName(hex) {
    return NAMED[hex] || hex.toUpperCase();
  }
  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (_) { return null; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }
  function cleanAccount(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.quickColors)) {
      const list = [];
      raw.quickColors.forEach((c) => {
        const h = normHex(c);
        if (h && !list.includes(h) && list.length < MAX_QUICK) list.push(h);
      });
      if (list.length >= MIN_QUICK) out.quickColors = list;
    }
    const pc = normHex(raw.penColor);
    if (pc) out.penColor = pc;
    const pw = Number(raw.penWidth);
    if (PEN_WIDTHS.some((w) => w.value === pw)) out.penWidth = pw;
    if (typeof raw.notifyFeedback === "boolean") out.notifyFeedback = raw.notifyFeedback;
    if (typeof raw.notifyTokens === "boolean") out.notifyTokens = raw.notifyTokens;
    if (typeof raw.leftHanded === "boolean") out.leftHanded = raw.leftHanded;
    return out;
  }
  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgbToHex(r, g, b) {
    return `#${[r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("")}`;
  }
  function rgbToHsv({ r, g, b }) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
      if (h < 0) h += 360;
    }
    return { h, s: max ? d / max : 0, v: max };
  }
  function hsvToHex(h, s, v) {
    const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
  }
  function sync() { return window.__SYNC__ || null; }
  function toast(msg) {
    if (typeof window.__APP_TOAST__ === "function") { window.__APP_TOAST__(msg); return; }
    const el = document.getElementById("appToast");
    const txt = document.getElementById("toastText");
    document.getElementById("toastUndoBtn")?.classList.add("hidden");
    if (el && txt) {
      txt.textContent = msg;
      el.classList.add("show");
      clearTimeout(toast._t);
      toast._t = setTimeout(() => el.classList.remove("show"), 2600);
    }
  }
  // Pencil taps on toolbar buttons: act on pointerdown for the pen (no 300ms wait,
  // no scroll gesture), and on click for fingers and mice. Same as the dock's own buttons.
  function bindTap(el, handler) {
    if (!el) return;
    let lastPenAt = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "pen") return;
      e.preventDefault();
      lastPenAt = performance.now();
      handler(e);
    });
    el.addEventListener("click", (e) => {
      if (lastPenAt && performance.now() - lastPenAt < 450) { e.preventDefault(); return; }
      handler(e);
    });
  }

  // 舊版存的是「靠左／靠右」；換成「靠寫字的手／靠另一手」，右手的人看起來一樣。
  function migrateDevice(d) {
    if (d.toolbarAlign === "right") d.toolbarAlign = "hand";
    else if (d.toolbarAlign === "left") d.toolbarAlign = "other";
    else if (!["hand", "center", "other"].includes(d.toolbarAlign)) d.toolbarAlign = "center";
    return d;
  }

  // ------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------
  const st = {
    device: migrateDevice({ ...DEVICE_DEFAULTS, ...(readJson(DEVICE_KEY) || {}) }),
    account: { ...ACCOUNT_DEFAULTS },
    accountUserId: null,
    profile: { nickname: "", avatarData: null },
    // "unknown" until read; "ok"; "missing" = SQL not run yet; "offline"
    cloud: "unknown",
    pushTimer: null,
    pageEl: null,
    pickerEl: null
  };

  function loadAccountCache(uid) {
    const cached = readJson(ACCOUNT_KEY_PREFIX + (uid || "anon")) || {};
    st.account = { ...ACCOUNT_DEFAULTS, ...cleanAccount(cached.settings || cached) };
    st.profile = {
      nickname: typeof cached.nickname === "string" ? cached.nickname : "",
      avatarData: typeof cached.avatarData === "string" ? cached.avatarData : null
    };
  }
  function saveAccountCache() {
    writeJson(ACCOUNT_KEY_PREFIX + (st.accountUserId || "anon"), {
      settings: pickAccount(),
      nickname: st.profile.nickname,
      avatarData: st.profile.avatarData
    });
  }
  function pickAccount() {
    const o = {};
    ACCOUNT_KEYS.forEach((k) => { o[k] = st.account[k]; });
    return o;
  }

  function get(key) {
    if (key in DEVICE_DEFAULTS) return st.device[key];
    if (key in ACCOUNT_DEFAULTS) {
      const v = st.account[key];
      return Array.isArray(v) ? v.slice() : v;
    }
    return undefined;
  }

  function set(key, value) {
    if (key in DEVICE_DEFAULTS) {
      st.device[key] = value;
      writeJson(DEVICE_KEY, st.device);
    } else if (key in ACCOUNT_DEFAULTS) {
      const cleaned = cleanAccount({ [key]: value });
      if (!(key in cleaned)) return;
      st.account[key] = cleaned[key];
      saveAccountCache();
      schedulePush();
    } else {
      return;
    }
    applyDevice();
    if (key === "quickColors") renderDockColors();
    window.dispatchEvent(new CustomEvent("app-settings-changed", { detail: { key, value: get(key) } }));
  }

  // ------------------------------------------------------------------
  // Theme / device classes
  // ------------------------------------------------------------------
  function themeMode() {
    if (st.device.themeMode) return st.device.themeMode;
    let legacy = null;
    try { legacy = localStorage.getItem(LEGACY_THEME_KEY); } catch (_) {}
    return legacy === "dark" ? "dark" : "light";
  }
  function systemDark() {
    return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function resolveTheme() {
    const m = themeMode();
    if (m === "system") return systemDark() ? "dark" : "light";
    return m === "dark" ? "dark" : "light";
  }

  function applyDevice() {
    const b = document.body;
    if (!b) return;
    b.classList.toggle("tb-bottom", st.device.toolbarPos === "bottom");
    // 工具列對齊跟著慣用手：右手的「慣用手那側」是右邊，左撇子是左邊
    const lefty = st.account.leftHanded === true;
    const align = st.device.toolbarAlign;
    const side = align === "hand" ? (lefty ? "left" : "right") : align === "other" ? (lefty ? "right" : "left") : "center";
    b.classList.toggle("tb-align-left", side === "left");
    b.classList.toggle("tb-align-right", side === "right");
    const sc = Number(st.device.uiScale) || 1;
    document.documentElement.style.setProperty("--ui-scale", String(sc));
    b.classList.toggle("ui-scaled", sc !== 1);
    b.classList.toggle("hand-left", st.account.leftHanded === true);
  }

  // ------------------------------------------------------------------
  // Pen toolbar colours (both docks)
  // ------------------------------------------------------------------
  const PALETTE_BTN = `<button type="button" class="color-dot color-more-btn" data-color-more="1" title="全色盤（挑任何顏色）" aria-label="全色盤"></button>`;

  function renderDockColors() {
    const colors = st.account.quickColors;
    document.querySelectorAll(".pencil-dock").forEach((dock) => {
      const group = dock.querySelector('.dock-group[aria-label="筆色"]');
      if (!group) return;
      const activeHex = group.querySelector(".color-dot.active")?.dataset.color || null;
      group.innerHTML = colors.map((c) => `<button type="button" class="color-dot${c === activeHex ? " active" : ""}" data-color="${c}" style="background:${c};" title="${esc(colorName(c))}" aria-label="${esc(colorName(c))}"></button>`).join("") + PALETTE_BTN;
      const more = group.querySelector("[data-color-more]");
      bindTap(more, () => openDockPicker(more, dock.id));
    });
    window.dispatchEvent(new CustomEvent("qb-quick-colors-rendered"));
  }

  // The full colour picker opened from the pen toolbar: pick one colour to write with
  // now, and optionally keep it in the quick slots.
  function openDockPicker(anchor, dockId) {
    const dock = document.getElementById(dockId);
    const current = dock?.querySelector(".color-dot.active")?.dataset.color || st.account.penColor;
    openPicker({
      anchor,
      initial: current,
      title: "挑一個顏色",
      primaryLabel: "用這個顏色",
      secondaryLabel: st.account.quickColors.length < MAX_QUICK ? "加到快捷欄並使用" : null,
      onPick: (hex, addToQuick) => {
        if (addToQuick && !st.account.quickColors.includes(hex)) {
          set("quickColors", [...st.account.quickColors, hex]);
        }
        window.dispatchEvent(new CustomEvent("qb-pick-color", { detail: { color: hex, dockId } }));
      }
    });
  }

  // ------------------------------------------------------------------
  // Full colour picker (saturation/brightness square + hue bar + hex + presets)
  // ------------------------------------------------------------------
  function closePicker() {
    st.pickerEl?.remove();
    st.pickerEl = null;
  }

  function openPicker({ anchor = null, initial = "#2563eb", title = "選顏色", primaryLabel = "確定", secondaryLabel = null, onPick }) {
    closePicker();
    let { h, s, v } = rgbToHsv(hexToRgb(normHex(initial) || "#2563eb"));
    const wrap = document.createElement("div");
    wrap.className = "cp-backdrop";
    wrap.innerHTML = `
      <div class="cp-panel" role="dialog" aria-label="${esc(title)}">
        <div class="cp-head">
          <strong>${esc(title)}</strong>
          <button type="button" class="btn sm cp-close" aria-label="關閉">取消</button>
        </div>
        <div class="cp-sv" tabindex="0" aria-label="飽和度與亮度"><div class="cp-sv-white"></div><div class="cp-sv-black"></div><div class="cp-sv-knob"></div></div>
        <div class="cp-hue" aria-label="色相"><div class="cp-hue-knob"></div></div>
        <div class="cp-row">
          <span class="cp-preview"></span>
          <label class="cp-hex-label">色碼 <input type="text" class="input cp-hex" maxlength="7" spellcheck="false" autocomplete="off"></label>
        </div>
        <div class="cp-presets">${PRESETS.map((c) => `<button type="button" class="cp-preset" data-hex="${c}" style="background:${c};" aria-label="${esc(colorName(c))}"></button>`).join("")}</div>
        <div class="cp-actions">
          ${secondaryLabel ? `<button type="button" class="btn cp-secondary">${esc(secondaryLabel)}</button>` : ""}
          <button type="button" class="btn primary cp-primary">${esc(primaryLabel)}</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    st.pickerEl = wrap;
    const panel = wrap.querySelector(".cp-panel");
    const sv = wrap.querySelector(".cp-sv");
    const svKnob = wrap.querySelector(".cp-sv-knob");
    const hue = wrap.querySelector(".cp-hue");
    const hueKnob = wrap.querySelector(".cp-hue-knob");
    const hexIn = wrap.querySelector(".cp-hex");
    const preview = wrap.querySelector(".cp-preview");

    const current = () => hsvToHex(h, s, v);
    const paint = (fromHexInput = false) => {
      sv.style.background = hsvToHex(h, 1, 1);
      svKnob.style.left = `${s * 100}%`;
      svKnob.style.top = `${(1 - v) * 100}%`;
      hueKnob.style.left = `${(h / 360) * 100}%`;
      const hex = current();
      preview.style.background = hex;
      if (!fromHexInput) hexIn.value = hex.toUpperCase();
      wrap.querySelectorAll(".cp-preset").forEach((b) => b.classList.toggle("active", b.dataset.hex === hex));
    };
    const drag = (el, onMove) => {
      el.style.touchAction = "none";
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        const move = (ev) => {
          const r = el.getBoundingClientRect();
          onMove(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height)));
          paint();
        };
        move(e);
        const up = () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      });
    };
    drag(sv, (x, y) => { s = x; v = 1 - y; });
    drag(hue, (x) => { h = Math.min(359.9, x * 360); });
    hexIn.addEventListener("input", () => {
      const hx = normHex(hexIn.value);
      if (!hx) return;
      ({ h, s, v } = rgbToHsv(hexToRgb(hx)));
      paint(true);
    });
    wrap.querySelectorAll(".cp-preset").forEach((b) => {
      b.addEventListener("click", () => {
        ({ h, s, v } = rgbToHsv(hexToRgb(b.dataset.hex)));
        paint();
      });
    });
    const finish = (extra) => {
      const hex = current();
      closePicker();
      onPick?.(hex, extra);
    };
    wrap.querySelector(".cp-primary").addEventListener("click", () => finish(false));
    wrap.querySelector(".cp-secondary")?.addEventListener("click", () => finish(true));
    wrap.querySelector(".cp-close").addEventListener("click", closePicker);
    wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) closePicker(); });
    // Stylus on the panel should not scroll or write on the page underneath.
    panel.addEventListener("touchstart", (e) => {
      const t = e.touches && e.touches[0];
      if (t && t.touchType === "stylus" && !e.target.closest("input")) e.preventDefault();
    }, { passive: false });

    paint();
    if (anchor && window.innerWidth >= 560) {
      const r = anchor.getBoundingClientRect();
      const pw = panel.offsetWidth || 300;
      const ph = panel.offsetHeight || 420;
      const left = Math.max(10, Math.min(window.innerWidth - pw - 10, r.left + r.width / 2 - pw / 2));
      let top = r.bottom + 10;
      if (top + ph > window.innerHeight - 10) top = Math.max(10, r.top - ph - 10);
      wrap.classList.add("anchored");
      panel.style.left = `${Math.round(left)}px`;
      panel.style.top = `${Math.round(top)}px`;
    }
  }

  // ------------------------------------------------------------------
  // Account (profiles.nickname / avatar_data / settings)
  // ------------------------------------------------------------------
  function isMissingColumn(err) {
    return /42703|nickname|avatar_data|column .*settings/i.test(`${err?.code || ""} ${err?.message || ""}`);
  }

  async function attachAccount({ force = false } = {}) {
    const sm = sync();
    const uid = sm?.user?.id || null;
    if (!uid) return;
    if (!force && st.fetchedFor === uid && st.cloud === "ok") return;
    if (st.accountUserId !== uid) {
      st.accountUserId = uid;
      loadAccountCache(uid);
      applyDevice();
      renderDockColors();
      window.dispatchEvent(new CustomEvent("app-settings-changed", { detail: { key: "*", value: null } }));
    }
    if (sm.mockMode || !sm.client || !sm.checkOnline?.()) {
      if (st.cloud === "unknown") st.cloud = "offline";
      return;
    }
    try {
      const { data, error } = await sm.client
        .from("profiles")
        .select("nickname, avatar_data, settings")
        .eq("id", uid)
        .maybeSingle();
      if (error) throw error;
      st.cloud = "ok";
      st.fetchedFor = uid;
      if (data) {
        const remote = cleanAccount(data.settings);
        const before = JSON.stringify(pickAccount());
        st.account = { ...st.account, ...remote };
        st.profile = { nickname: data.nickname || "", avatarData: data.avatar_data || null };
        saveAccountCache();
        if (JSON.stringify(pickAccount()) !== before) {
          applyDevice();
          renderDockColors();
          window.dispatchEvent(new CustomEvent("app-settings-changed", { detail: { key: "*", value: null } }));
        }
        // Settings changed on this device before the account had any: send them up.
        if (!Object.keys(remote).length && before !== JSON.stringify(ACCOUNT_DEFAULTS)) schedulePush();
      }
      window.dispatchEvent(new CustomEvent("app-settings-changed", { detail: { key: "profile", value: null } }));
    } catch (err) {
      st.cloud = isMissingColumn(err) ? "missing" : "offline";
    }
    if (st.pageEl) renderPage();
  }

  function schedulePush() {
    clearTimeout(st.pushTimer);
    st.pushTimer = setTimeout(pushSettings, 800);
  }
  async function pushSettings() {
    const sm = sync();
    if (!sm?.user?.id || !sm.client || sm.mockMode || st.cloud === "missing") return;
    if (!sm.checkOnline?.()) return;
    try {
      const { error } = await sm.client.from("profiles").update({ settings: pickAccount() }).eq("id", sm.user.id);
      if (error) throw error;
      st.cloud = "ok";
    } catch (err) {
      if (isMissingColumn(err)) st.cloud = "missing";
    }
  }

  async function saveProfile(patch) {
    const sm = sync();
    if (!sm?.user?.id || !sm.client) throw new Error("請先登入");
    if (!sm.checkOnline?.()) throw new Error("離線中，連上網路後再改");
    const row = {};
    if ("nickname" in patch) row.nickname = patch.nickname;
    if ("avatarData" in patch) row.avatar_data = patch.avatarData;
    const { error } = await sm.client.from("profiles").update(row).eq("id", sm.user.id);
    if (error) {
      if (isMissingColumn(error)) {
        st.cloud = "missing";
        throw new Error("資料庫還沒更新，暫時不能存頭貼和暱稱");
      }
      throw error;
    }
    st.cloud = "ok";
    if ("nickname" in patch) st.profile.nickname = patch.nickname;
    if ("avatarData" in patch) st.profile.avatarData = patch.avatarData;
    saveAccountCache();
    window.dispatchEvent(new CustomEvent("app-settings-changed", { detail: { key: "profile", value: null } }));
  }

  // Look of another account (a student the teacher is viewing): from its profiles row.
  function lookOf(row) {
    const nick = typeof row?.nickname === "string" ? row.nickname.trim() : "";
    const data = typeof row?.avatar_data === "string" && /^data:image\/(jpeg|png);base64,/.test(row.avatar_data) ? row.avatar_data : null;
    return {
      nickname: nick,
      avatarData: data,
      displayName: nick || row?.display_name || String(row?.email || "").split("@")[0] || "",
      realName: row?.display_name || "",
      email: row?.email || ""
    };
  }

  function getProfileLook() {
    const sm = sync();
    const p = sm?.profile || {};
    return {
      nickname: st.profile.nickname || "",
      avatarData: st.profile.avatarData || null,
      displayName: st.profile.nickname || p.display_name || (p.email || "").split("@")[0] || "",
      realName: p.display_name || "",
      email: p.email || ""
    };
  }

  // Resize to a 128×128 centre-cropped JPEG on this device, so the database only
  // ever holds a small picture.
  function resizeAvatar(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || "image/")) { reject(new Error("請選一張圖片")); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const size = 128;
          const c = document.createElement("canvas");
          c.width = size; c.height = size;
          const ctx = c.getContext("2d");
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = (img.naturalWidth - side) / 2;
          const sy = (img.naturalHeight - side) / 2;
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          let q = 0.82;
          let out = c.toDataURL("image/jpeg", q);
          while (out.length > 38000 && q > 0.4) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
          URL.revokeObjectURL(url);
          resolve(out);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("這張圖片打不開，換一張試試")); };
      img.src = url;
    });
  }

  function avatarHtml(look, cls = "settings-avatar") {
    if (look.avatarData) return `<span class="${cls}"><img src="${esc(look.avatarData)}" alt=""></span>`;
    const ch = (look.displayName || "?").trim().charAt(0) || "?";
    return `<span class="${cls} is-initial">${esc(ch)}</span>`;
  }

  // ------------------------------------------------------------------
  // Settings page
  // ------------------------------------------------------------------
  const GEAR_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;

  function seg(name, options, current) {
    return `<div class="settings-seg" role="radiogroup" data-seg="${name}">${options.map((o) => `<button type="button" role="radio" aria-checked="${String(o.value) === String(current)}" class="${String(o.value) === String(current) ? "active" : ""}" data-val="${esc(o.value)}">${esc(o.label)}</button>`).join("")}</div>`;
  }
  function toggle(name, on) {
    return `<button type="button" class="settings-switch${on ? " on" : ""}" role="switch" aria-checked="${on}" data-toggle="${name}"><span></span></button>`;
  }

  function renderPage() {
    const page = st.pageEl;
    if (!page) return;
    const body = page.querySelector(".settings-body");
    const look = getProfileLook();
    const sm = sync();
    const isTeacher = sm?.isTeacher?.() || false;
    const cloudNote = st.cloud === "missing"
      ? `<p class="settings-note warn">${isTeacher
        ? "頭貼、暱稱要先跑 supabase/migrations/20261212_profile_settings.sql 才能存。下面的畫筆設定先存在這台裝置。"
        : "頭貼和暱稱還不能存，請老師先更新資料庫。下面的畫筆設定先存在這台裝置。"}</p>`
      : st.cloud === "offline" ? `<p class="settings-note">離線中：頭貼和暱稱要連上網路才能改；其他設定會先存在這台裝置。</p>` : "";
    const canEditProfile = st.cloud === "ok";
    const quick = st.account.quickColors;
    const penColor = st.account.penColor;
    const themeOpt = themeMode();

    body.innerHTML = `
      <section class="settings-card">
        <h3>個人資料</h3>
        ${cloudNote}
        <div class="settings-profile">
          <div class="settings-avatar-wrap">${avatarHtml(look, "settings-avatar lg")}</div>
          <div class="settings-profile-main">
            <div class="settings-profile-name">${esc(look.displayName || "—")}</div>
            <div class="settings-profile-sub">${esc(look.realName && look.nickname ? `本名：${look.realName}` : (look.email || ""))}</div>
            <div class="settings-profile-actions">
              <label class="btn sm${canEditProfile ? "" : " disabled"}">
                <input type="file" accept="image/*" class="settings-avatar-input" hidden ${canEditProfile ? "" : "disabled"}>
                ${look.avatarData ? "更換頭貼" : "上傳頭貼"}
              </label>
              ${look.avatarData ? `<button type="button" class="btn sm settings-avatar-remove" ${canEditProfile ? "" : "disabled"}>移除頭貼</button>` : ""}
            </div>
          </div>
        </div>
        <form class="settings-row settings-nick-form">
          <label for="settingsNickname">暱稱<span class="settings-hint">個人資料頁和老師的學員表會顯示，最多 20 字</span></label>
          <div class="settings-inline">
            <input type="text" class="input" id="settingsNickname" maxlength="20" value="${esc(look.nickname)}" placeholder="${esc(look.realName || "還沒設定")}" ${canEditProfile ? "" : "disabled"}>
            <button type="submit" class="btn sm primary" ${canEditProfile ? "" : "disabled"}>儲存</button>
          </div>
        </form>
      </section>

      <section class="settings-card">
        <h3>畫筆</h3>
        <div class="settings-row">
          <label>快捷顏色<span class="settings-hint">工具列上的顏色，${MIN_QUICK} 到 ${MAX_QUICK} 個。點一下可以換成別的顏色</span></label>
          <div class="settings-quick">
            ${quick.map((c, i) => `
              <span class="settings-quick-item">
                <button type="button" class="settings-swatch" data-quick-edit="${i}" style="background:${c};" aria-label="換掉${esc(colorName(c))}" title="${esc(colorName(c))}"></button>
                ${quick.length > MIN_QUICK ? `<button type="button" class="settings-quick-del" data-quick-del="${i}" aria-label="移除${esc(colorName(c))}">×</button>` : ""}
              </span>`).join("")}
            ${quick.length < MAX_QUICK ? `<button type="button" class="settings-swatch add" data-quick-add="1" aria-label="新增顏色">＋</button>` : ""}
          </div>
          <div class="settings-inline" style="margin-top:8px;">
            <button type="button" class="btn sm" data-quick-reset="1">恢復預設 4 色</button>
            ${quick.length > 1 ? `<button type="button" class="btn sm" data-quick-left="1" title="把最後一個顏色移到最前面">順序往前轉</button>` : ""}
          </div>
        </div>
        <div class="settings-row">
          <label>預設顏色<span class="settings-hint">打開 App 時拿在手上的顏色</span></label>
          <div class="settings-quick">
            ${quick.map((c) => `<button type="button" class="settings-swatch pick${c === penColor ? " active" : ""}" data-pen-color="${c}" style="background:${c};" aria-label="${esc(colorName(c))}"></button>`).join("")}
            ${quick.includes(penColor) ? "" : `<button type="button" class="settings-swatch pick active" data-pen-color="${penColor}" style="background:${penColor};" aria-label="${esc(colorName(penColor))}"></button>`}
            <button type="button" class="settings-swatch more" data-pen-color-more="1" aria-label="從全色盤挑"></button>
          </div>
        </div>
        <div class="settings-row">
          <label>預設粗細</label>
          ${seg("penWidth", PEN_WIDTHS, st.account.penWidth)}
        </div>
        <p class="settings-note">深色模式下，墨黑會自動顯示成白色；其他很深的顏色在深色模式可能不容易看清楚。</p>
      </section>

      <section class="settings-card">
        <h3>慣用手</h3>
        <div class="settings-row switch-row">
          <label>左撇子模式<span class="settings-hint">題號圓點、目錄、狀態點和頭貼換到右上方，工具列、縮放還原鈕和橡皮擦選單也跟著換邊，左手寫字不會遮住。這個設定跟著帳號走</span></label>
          ${toggle("leftHanded", st.account.leftHanded)}
        </div>
      </section>

      <section class="settings-card">
        <h3>工具列<span class="settings-tag">這台裝置</span></h3>
        <div class="settings-row">
          <label>位置</label>
          ${seg("toolbarPos", [{ value: "top", label: "上方" }, { value: "bottom", label: "下方" }], st.device.toolbarPos)}
        </div>
        <div class="settings-row">
          <label>對齊<span class="settings-hint">左右會跟著左撇子模式自動換邊</span></label>
          ${seg("toolbarAlign", [{ value: "other", label: "靠另一手" }, { value: "center", label: "置中" }, { value: "hand", label: "靠寫字的手" }], st.device.toolbarAlign)}
        </div>
      </section>

      <section class="settings-card">
        <h3>外觀<span class="settings-tag">這台裝置</span></h3>
        <div class="settings-row">
          <label>主題<span class="settings-hint">頭貼選單裡也可以切換</span></label>
          ${seg("themeMode", [{ value: "light", label: "淺色" }, { value: "dark", label: "深色" }, { value: "system", label: "跟隨系統" }], themeOpt)}
        </div>
        <div class="settings-row">
          <label>文字大小<span class="settings-hint">放大科目、章節、錯題本、考卷列表和這一頁。題目卡要對齊筆跡，大小固定，請用兩指放大</span></label>
          ${seg("uiScale", UI_SCALES, st.device.uiScale)}
        </div>
      </section>

      <section class="settings-card">
        <h3>通知</h3>
        <div class="settings-row switch-row">
          <label>老師批改好時跳出提醒<span class="settings-hint">首頁的「老師新批改」卡片一直都在</span></label>
          ${toggle("notifyFeedback", st.account.notifyFeedback)}
        </div>
        <div class="settings-row switch-row">
          <label>拿到代幣時跳出提醒</label>
          ${toggle("notifyTokens", st.account.notifyTokens)}
        </div>
      </section>

      <section class="settings-card">
        <h3>手掌偵測<span class="settings-tag">這台裝置</span></h3>
        <div class="settings-row">
          <label>測試區<span class="settings-hint">用指尖、兩指、平放的手掌分別按下面的框，看本站把它當成手指還是手掌。被當成手掌時不能放大或捲動題目卡，按鈕照樣按得到</span></label>
        </div>
        <div class="palm-test-pad" data-palm-test="1">
          <div class="palm-test-out">把手指或手掌放上來</div>
        </div>
        <div class="settings-row">
          <label>最近沒反應的紀錄<span class="settings-hint">按鈕或滑動突然沒反應時，回來這裡看是被當成手掌，還是畫面在忙</span></label>
          <button type="button" class="btn sm" data-touch-log-clear="1">清除</button>
        </div>
        <div class="touch-log" data-touch-log="1"></div>
      </section>

      <section class="settings-card">
        <h3>使用說明</h3>
        <ol class="help-list">
          <li><strong>寫題：</strong>用 Apple Pencil 直接寫在題目卡上，會自動存起來。手指捲動、兩指放大，不會畫到。</li>
          <li><strong>工具列：</strong>橡皮擦再點一次可換筆畫擦／局部擦；套索圈起來能移動、複製、換色、刪除；寫錯按復原，按太多用重做拿回來。</li>
          <li><strong>計算機：</strong>練習時按工具列的「計算機」就會打開，按住最上面可以拖到不擋題目的地方，再按一次就收起來。灰色的數字是算到目前的結果，按「=」才是最後答案。</li>
          <li><strong>對答案：</strong>寫完按「核對詳解」。手寫題對照詳解後自己選「我答對了」或「這題答錯」，選了就不能改，要重寫請按「開新空白重練」。</li>
          <li><strong>錯題本：</strong>自評答錯、模擬考答錯，或按題目上的星號，都會收進錯題本。重練答對後按「標記已攻克」，或在考卷上訂正好，就會移出去。</li>
          <li><strong>模擬考：</strong>限時作答，中途離開會先存好。交卷前會列出還沒寫的題號，交卷後才能看詳解。</li>
          <li><strong>沒有網路：</strong>寫的東西先存在這台 iPad，連上網後自動上傳。畫面上方的同步小圓點變綠色，就代表都存好了。</li>
        </ol>
        <div class="settings-row">
          <label>工具列導覽<span class="settings-hint">第一次打開題目時出現的那幾步</span></label>
          <button type="button" class="btn sm" data-replay-tour="1">下次打開題目時再看一次</button>
        </div>
      </section>

      <section class="settings-card">
        <h3>本站網址</h3>
        <div class="settings-row">
          <label>網址<span class="settings-hint">${sm?.isTeacher?.() ? "傳給學生，或在別台裝置打開" : "要在別台裝置打開時用"}</span></label>
          <div class="settings-inline">
            <span class="settings-site-url">${esc(siteUrl())}</span>
            <button type="button" class="btn sm primary" data-copy-site-url="1">複製</button>
          </div>
        </div>
      </section>

      <p class="settings-foot">版本 ${esc(window.CHEM_CONFIG?.APP_VERSION || "")}${st.cloud === "ok" ? "・畫筆和通知設定已跟著帳號儲存" : ""}</p>`;

    bindPage(body);
  }

  // 網站根目錄：去掉檔名和 ?、# 之後的東西
  function siteUrl() {
    return location.origin + location.pathname.replace(/[^/]*$/, "");
  }
  async function copySiteUrl(box) {
    const url = siteUrl();
    try {
      await navigator.clipboard.writeText(url);
      toast("已複製");
      return;
    } catch (_) { /* iPad 主畫面 App 有時不讓寫剪貼簿，改用選取 */ }
    const sel = window.getSelection();
    sel.removeAllRanges();
    const range = document.createRange();
    range.selectNodeContents(box);
    sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
    toast(ok ? "已複製" : "網址已選取，請長按選「拷貝」");
  }

  // 手掌偵測測試區：顯示每個接觸點的半徑，和題目卡上會把它當成什麼。
  function bindPalmTest(pad) {
    const out = pad?.querySelector(".palm-test-out");
    const guard = window.QBPalmGuard;
    if (!pad || !out || !guard) return;
    let maxR = 0;
    let verdict = "";
    const show = (e) => {
      if (e.cancelable) e.preventDefault();
      const fingers = [];
      for (let i = 0; i < e.touches.length; i++) {
        if (e.touches[i].touchType !== "stylus") fingers.push(e.touches[i]);
      }
      if (e.type === "touchstart" && fingers.length === e.touches.length && fingers.length <= 1) {
        maxR = 0;
        verdict = "";
      }
      const lines = fingers.map((t, i) => {
        const r = guard.touchRadius(t);
        maxR = Math.max(maxR, r);
        return `第 ${i + 1} 點：半徑 ${r ? r.toFixed(1) : "讀不到"} px${guard.isPalmTouch(t) ? "（手掌）" : ""}`;
      });
      const why = guard.palmReason(fingers);
      if (why) verdict = { big: "接觸面太大", many: "三點以上同時接觸", close: "兩點靠太近" }[why] || why;
      if (fingers.length === 0) {
        out.textContent = `這次最大半徑 ${maxR.toFixed(1)} px（捲動、縮放 ${guard.settings.radius} px 以上算手掌；手指寫字 ${guard.settings.drawRadius || 40} px 以上不畫線）・${verdict ? `判定：手掌，${verdict}` : "判定：手指"}`;
        return;
      }
      lines.push(verdict ? `判定：手掌，${verdict}` : "判定：手指");
      out.textContent = lines.join("\n");
    };
    ["touchstart", "touchmove", "touchend", "touchcancel"].forEach((t) =>
      pad.addEventListener(t, show, { passive: false }));
  }

  const TOUCH_LOG_TEXT = {
    palm: "手掌擋下觸控",
    button: "手掌擋下按鈕",
    "pen-stuck": "筆的狀態卡住，已自動放開",
    stale: "上一個手勢沒收尾，已自動結束",
    freeze: "畫面忙碌，暫時沒反應",
    zoom: "雙指縮放被擋",
    "zoom-end": "縮放結束後頁面被拉走，已拉回",
    fling: "滑太快的滑行被限制",
    speed: "像手掌的滑動，改成限速捲動",
    top: "頁面被捲到最上面（不是 App 做的）",
    anchor: "上方的題目變高變矮，畫面已停在原處",
    "anchor-skip": "捲動中上方的題目變高變矮，你已經捲走了，沒有拉回",
    clamp: "縮放結束時頁面還不夠長（下面的題目還在載入），等載入後補回"
  };
  const TOUCH_WHY_TEXT = {
    big: "接觸面太大", many: "三點以上", close: "兩點太近", jump: "接觸點跳動",
    pen: "剛寫完字", "after-palm": "剛放開手掌", hand: "手還在螢幕上", moved: "手指有滑動", "pen-move": "筆有滑動", still: "兩指沒有拉開或合起", "pen-glass": "筆壓在螢幕上"
  };
  function renderTouchLog(box) {
    const guard = window.QBPalmGuard;
    if (!box || !guard) return;
    const list = guard.readLog().slice(-12).reverse();
    if (!list.length) {
      box.textContent = "目前沒有紀錄";
      return;
    }
    box.innerHTML = list.map((it) => {
      const d = new Date(it.t);
      const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      const what = TOUCH_LOG_TEXT[it.kind] || it.kind;
      const why = TOUCH_WHY_TEXT[it.detail] || it.detail || "";
      return `<div class="touch-log-row"><span>${esc(when)}</span><span>${esc(what)}${why ? "・" + esc(why) : ""}</span></div>`;
    }).join("");
  }

  function bindPage(body) {
    bindPalmTest(body.querySelector("[data-palm-test]"));
    const logBox = body.querySelector("[data-touch-log]");
    renderTouchLog(logBox);
    body.querySelector("[data-touch-log-clear]")?.addEventListener("click", () => {
      window.QBPalmGuard?.clearLog();
      renderTouchLog(logBox);
    });
    const siteBox = body.querySelector(".settings-site-url");
    body.querySelector("[data-copy-site-url]")?.addEventListener("click", () => copySiteUrl(siteBox));
    body.querySelector("[data-replay-tour]")?.addEventListener("click", () => {
      // Same key as app.js maybeShowDockTour.
      try { localStorage.removeItem("quiz_dock_tour_seen_v1"); } catch (_) {}
      toast("好，下次打開題目時會再帶你看一次");
    });
    body.querySelectorAll(".settings-seg").forEach((g) => {
      g.querySelectorAll("button").forEach((b) => {
        b.addEventListener("click", () => {
          const key = g.dataset.seg;
          let val = b.dataset.val;
          if (key === "penWidth" || key === "uiScale") val = Number(val);
          if (key === "themeMode") {
            set("themeMode", val);
            window.dispatchEvent(new CustomEvent("qb-theme-mode", { detail: { mode: val } }));
          } else {
            set(key, val);
            if (key === "penWidth") window.dispatchEvent(new CustomEvent("qb-pick-width", { detail: { width: val } }));
          }
          renderPage();
        });
      });
    });
    body.querySelectorAll("[data-toggle]").forEach((b) => {
      b.addEventListener("click", () => {
        set(b.dataset.toggle, !st.account[b.dataset.toggle]);
        renderPage();
      });
    });
    body.querySelectorAll("[data-quick-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const i = Number(b.dataset.quickEdit);
        openPicker({
          anchor: b,
          initial: st.account.quickColors[i],
          title: "換成這個顏色",
          primaryLabel: "換上",
          onPick: (hex) => {
            const list = st.account.quickColors.slice();
            const old = list[i];
            if (list.includes(hex) && list[i] !== hex) { toast("快捷欄已經有這個顏色"); return; }
            list[i] = hex;
            set("quickColors", list);
            if (st.account.penColor === old) set("penColor", hex);
            renderPage();
          }
        });
      });
    });
    body.querySelectorAll("[data-quick-del]").forEach((b) => {
      b.addEventListener("click", () => {
        const list = st.account.quickColors.slice();
        list.splice(Number(b.dataset.quickDel), 1);
        set("quickColors", list);
        renderPage();
      });
    });
    body.querySelector("[data-quick-add]")?.addEventListener("click", (e) => {
      openPicker({
        anchor: e.currentTarget,
        initial: "#7c3aed",
        title: "新增快捷顏色",
        primaryLabel: "加進去",
        onPick: (hex) => {
          if (st.account.quickColors.includes(hex)) { toast("快捷欄已經有這個顏色"); return; }
          set("quickColors", [...st.account.quickColors, hex]);
          renderPage();
        }
      });
    });
    body.querySelector("[data-quick-reset]")?.addEventListener("click", () => {
      set("quickColors", DEFAULT_QUICK.slice());
      renderPage();
    });
    body.querySelector("[data-quick-left]")?.addEventListener("click", () => {
      const list = st.account.quickColors.slice();
      list.unshift(list.pop());
      set("quickColors", list);
      renderPage();
    });
    const pickPen = (hex) => {
      set("penColor", hex);
      window.dispatchEvent(new CustomEvent("qb-pick-color", { detail: { color: hex, dockId: null } }));
      renderPage();
    };
    body.querySelectorAll("[data-pen-color]").forEach((b) => b.addEventListener("click", () => pickPen(b.dataset.penColor)));
    body.querySelector("[data-pen-color-more]")?.addEventListener("click", (e) => {
      openPicker({
        anchor: e.currentTarget,
        initial: st.account.penColor,
        title: "預設顏色",
        primaryLabel: "設為預設",
        secondaryLabel: st.account.quickColors.length < MAX_QUICK ? "設為預設並加到快捷欄" : null,
        onPick: (hex, add) => {
          if (add && !st.account.quickColors.includes(hex)) set("quickColors", [...st.account.quickColors, hex]);
          pickPen(hex);
        }
      });
    });

    const fileIn = body.querySelector(".settings-avatar-input");
    fileIn?.addEventListener("change", async () => {
      const f = fileIn.files && fileIn.files[0];
      fileIn.value = "";
      if (!f) return;
      try {
        const data = await resizeAvatar(f);
        await saveProfile({ avatarData: data });
        toast("頭貼已更新");
      } catch (err) {
        toast(err?.message || "頭貼存不進去，請再試一次");
      }
      renderPage();
    });
    body.querySelector(".settings-avatar-remove")?.addEventListener("click", async () => {
      try {
        await saveProfile({ avatarData: null });
        toast("已移除頭貼");
      } catch (err) {
        toast(err?.message || "移除失敗，請再試一次");
      }
      renderPage();
    });
    body.querySelector(".settings-nick-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const val = String(body.querySelector("#settingsNickname")?.value || "").trim().slice(0, 20);
      try {
        await saveProfile({ nickname: val });
        toast(val ? "暱稱已儲存" : "已清除暱稱");
      } catch (err) {
        toast(err?.message || "暱稱存不進去，請再試一次");
      }
      renderPage();
    });
  }

  function open() {
    if (st.pageEl) return;
    const page = document.createElement("div");
    page.className = "settings-page";
    page.setAttribute("role", "dialog");
    page.setAttribute("aria-label", "設定");
    page.innerHTML = `
      <header class="topbar settings-topbar">
        <div class="topbar-inner">
          <div class="brand-group">
            <button type="button" class="btn sm settings-back" aria-label="返回">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"></path></svg>
              <span>返回</span>
            </button>
            <div class="brand-title">設定</div>
          </div>
        </div>
      </header>
      <main class="settings-body"></main>`;
    document.body.appendChild(page);
    document.body.classList.add("settings-open");
    st.pageEl = page;
    page.querySelector(".settings-back").addEventListener("click", close);
    renderPage();
    attachAccount({ force: true });
  }

  function close() {
    closePicker();
    st.pageEl?.remove();
    st.pageEl = null;
    document.body.classList.remove("settings-open");
  }

  // Gear button next to the theme button on every page that has one, except the
  // question pages (their top bar is already full) and the login page.
  function injectEntryButtons() {
    document.querySelectorAll(".view-screen:not(#viewLogin):not(#viewWorkspace):not(#viewExamPaper) .theme-toggle-btn").forEach((themeBtn) => {
      if (themeBtn.parentNode.querySelector(".settings-entry-btn")) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn icon-only settings-entry-btn";
      b.title = "設定";
      b.setAttribute("aria-label", "設定");
      b.innerHTML = GEAR_SVG;
      b.addEventListener("click", open);
      themeBtn.parentNode.insertBefore(b, themeBtn);
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (st.pickerEl) closePicker();
    else if (st.pageEl) close();
  });

  // Boot: device classes, this device's last account cache (so the toolbar shows the
  // right colours before sign-in finishes) and the gear buttons.
  (function boot() {
    let lastUid = null;
    try { lastUid = (readJson("quiz_bank_last_settings_uid") || {}).uid || null; } catch (_) {}
    loadAccountCache(lastUid);
    st.accountUserId = lastUid;
    applyDevice();
    renderDockColors();
    window.addEventListener("app-settings-changed", () => {
      if (st.accountUserId) writeJson("quiz_bank_last_settings_uid", { uid: st.accountUserId });
    });
  })();

  window.AppSettings = {
    get,
    set,
    getQuickColors: () => st.account.quickColors.slice(),
    getProfileLook,
    lookOf,
    avatarHtml: (cls) => avatarHtml(getProfileLook(), cls),
    open,
    close,
    attachAccount,
    resolveTheme,
    themeMode,
    injectEntryButtons,
    renderDockColors,
    openPicker
  };
})();
