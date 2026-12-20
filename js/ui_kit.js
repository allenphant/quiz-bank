/**
 * UI kit: small shared pieces of the interface.
 *
 * - UI.errorText(err): an error from Supabase, the network or the browser, in plain Chinese.
 * - UI.toastError(title, err): an error message that stays until it is closed.
 * - UI.confirm / UI.prompt / UI.alert: the app's own dialog in place of the browser's
 *   confirm() / prompt() / alert(), which on iPad show the site address and whose text
 *   cannot be copied. UI.alert can carry a 複製 button (copyText).
 * - UI.coachmark(steps): a short guided look at parts of the page (first-time help).
 *
 * The look of these pieces follows Master UI (https://ui.master.co, MIT License,
 * Copyright (c) Aoyue Design LLC). Only the shapes and spacing are taken; the code is
 * written for this app in plain CSS and JS (no Master CSS, no popover, no light-dark()),
 * so it runs on older iPads too. See css/style.css "UI kit".
 */
(function () {
  "use strict";

  const UI = window.UI || {};

  // Errors arrive in English ("Load failed", "JWT expired", "new row violates row-level
  // security policy"). Turn the common ones into a sentence a student or teacher can act on.
  // Returns { text, detail }: text is the Chinese sentence, detail the raw message (or "").
  UI.errorText = function errorText(err) {
    const raw = String(err?.message || err?.error_description || err?.error || err || "").trim();
    const code = String(err?.code || "");
    const status = Number(err?.status || err?.statusCode || 0);
    const t = (text) => ({ text, detail: raw && raw !== text ? raw : "" });
    if (!raw && !code) return t("發生了不明的錯誤，請再試一次");
    // Our own code already throws Chinese sentences; pass those through as they are.
    if (/[\u4e00-\u9fff]/.test(raw)) return { text: raw, detail: "" };
    if (/fetch|network|load failed|abort|timeout|timed out|offline|ECONN|ENOTFOUND/i.test(raw)) {
      return t("連不上伺服器，請確認網路後再試一次");
    }
    if (/jwt|refresh token|not authenticated|session.*(missing|expired)|auth session/i.test(raw) || status === 401) {
      return t("登入已過期，請重新登入後再試一次");
    }
    if (/row-level security|permission denied|not allowed|forbidden|insufficient/i.test(raw) || code === "42501" || status === 403) {
      return t("沒有權限做這件事，資料庫擋下了");
    }
    if (/already (been )?registered|already exists|duplicate key/i.test(raw) || code === "23505") {
      return t("這筆資料已經存在，換一個名稱或帳號再試");
    }
    if (/password.*(at least|should be|too short)/i.test(raw)) return t("密碼太短，至少要 6 個字");
    if (/invalid.*email|email.*invalid|unable to validate email/i.test(raw)) return t("帳號格式不正確，只能用英文、數字和 - _ .");
    if (/rate limit|too many/i.test(raw) || status === 429) return t("操作太頻繁，請等一分鐘再試");
    if (/does not exist|could not find the (function|table)|schema cache/i.test(raw) || ["42P01", "42883", "42703", "PGRST202", "PGRST204"].includes(code)) {
      return t("資料庫還沒更新到這一版，請先執行對應的 SQL 再試");
    }
    if (/violates (check|not-null|foreign key)|invalid input|out of range/i.test(raw) || /^23/.test(code) || code === "22P02") {
      return t("內容不符合資料庫的規定，請檢查填的內容");
    }
    if (/json|unexpected token|syntax/i.test(raw)) return t("檔案內容的格式不對，請檢查檔案");
    if (/quota|storage.*full/i.test(raw)) return t("這台裝置的儲存空間不夠了");
    if (status >= 500) return t("伺服器暫時出了問題，請稍後再試");
    return t("出了點問題，請再試一次；一直失敗的話，把下面的細節傳給老師");
  };

  // title: what failed, e.g. "發行失敗". The message stays until the person closes it.
  UI.toastError = function toastError(title, err) {
    const { text, detail } = UI.errorText(err);
    const msg = title ? `${title}：${text}` : text;
    if (typeof window.__APP_TOAST__ === "function") {
      window.__APP_TOAST__(msg, null, { error: true, detail });
    } else {
      console.warn(msg, detail);
    }
  };

  // --------------------------------------------------------------------------
  // Dialog (after Master UI's dialog: 20px corners, 24px padding, actions at the end,
  // the main action last). A plain fixed layer, not <dialog>.showModal(): the top layer
  // would sit above .pwa-status-shield and bring back the iPad status-bar blur.
  // One dialog at a time; a second call waits for the first to close.
  // --------------------------------------------------------------------------
  let dialogChain = Promise.resolve();

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // "a\n\nb" -> two paragraphs; single \n -> line break.
  function messageHtml(message) {
    return String(message ?? "")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
      .join("");
  }

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* fall back below */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }
  UI.copyText = copyToClipboard;

  // kind: "confirm" | "prompt" | "alert"
  function openDialog(kind, opts) {
    return new Promise((resolve) => {
      const o = typeof opts === "string" ? { message: opts } : (opts || {});
      const layer = document.createElement("div");
      layer.className = "ui-dialog-layer";
      const titleId = `uiDialogTitle${Date.now()}`;
      const okText = o.okText || (kind === "alert" ? "知道了" : "確定");
      const cancelText = o.cancelText || "取消";
      const fieldHtml = kind === "prompt"
        ? (o.multiline
          ? `<textarea class="input ui-dialog-input" rows="3" placeholder="${escapeHtml(o.placeholder || "")}">${escapeHtml(o.defaultValue || "")}</textarea>`
          : `<input class="input ui-dialog-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${escapeHtml(o.placeholder || "")}" value="${escapeHtml(o.defaultValue || "")}">`)
        : "";
      const copyHtml = o.copyText
        ? `<div class="ui-dialog-copy">
             <code class="ui-dialog-copy-text">${escapeHtml(o.copyText)}</code>
             <button type="button" class="btn sm" data-ui-copy>${escapeHtml(o.copyLabel || "複製")}</button>
           </div>`
        : "";
      layer.innerHTML = `
        <div class="ui-dialog${o.danger ? " danger" : ""}" role="${kind === "alert" ? "alertdialog" : "dialog"}" aria-modal="true" aria-labelledby="${titleId}">
          <h3 class="ui-dialog-title" id="${titleId}">${escapeHtml(o.title || (kind === "alert" ? "提醒" : "確認"))}</h3>
          <div class="ui-dialog-body">${messageHtml(o.message)}${copyHtml}${fieldHtml}</div>
          <p class="ui-dialog-error hidden" role="alert"></p>
          <div class="ui-dialog-actions">
            ${kind === "alert" ? "" : `<button type="button" class="btn" data-ui-cancel>${escapeHtml(cancelText)}</button>`}
            <button type="button" class="btn ${o.danger ? "danger-solid" : "primary"}" data-ui-ok>${escapeHtml(okText)}</button>
          </div>
        </div>`;
      document.body.appendChild(layer);
      document.body.classList.add("ui-dialog-open");
      const input = layer.querySelector(".ui-dialog-input");
      const okBtn = layer.querySelector("[data-ui-ok]");
      const errEl = layer.querySelector(".ui-dialog-error");

      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        document.removeEventListener("keydown", onKey, true);
        layer.remove();
        if (!document.querySelector(".ui-dialog-layer")) document.body.classList.remove("ui-dialog-open");
        resolve(value);
      };
      const cancelValue = kind === "confirm" ? false : kind === "prompt" ? null : undefined;
      const ok = () => {
        if (kind === "prompt") {
          const v = input.value;
          const problem = typeof o.validate === "function" ? o.validate(v) : "";
          if (problem) {
            errEl.textContent = problem;
            errEl.classList.remove("hidden");
            input.focus();
            return;
          }
          finish(v);
        } else {
          finish(kind === "confirm" ? true : undefined);
        }
      };
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(cancelValue); }
        else if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement) && !e.isComposing) {
          e.preventDefault(); e.stopPropagation(); ok();
        }
      }
      document.addEventListener("keydown", onKey, true);
      okBtn.addEventListener("click", ok);
      layer.querySelector("[data-ui-cancel]")?.addEventListener("click", () => finish(cancelValue));
      // Tapping the dimmed page closes a question (as 取消) but never an alert that carries a copy.
      layer.addEventListener("pointerdown", (e) => {
        if (e.target === layer && kind !== "alert") finish(cancelValue);
      });
      layer.querySelector("[data-ui-copy]")?.addEventListener("click", async (e) => {
        const btn = e.currentTarget;
        const okCopy = await copyToClipboard(o.copyText);
        btn.textContent = okCopy ? "已複製" : "請長按上面的字複製";
        btn.classList.toggle("copied", okCopy);
      });
      // Keep pen and finger strokes on the page underneath from drawing while it is open.
      layer.addEventListener("touchmove", (e) => { if (!e.target.closest(".ui-dialog-body")) e.preventDefault(); }, { passive: false });
      requestAnimationFrame(() => {
        if (input) {
          input.focus();
          if (input.select) input.select();
        } else {
          okBtn.focus({ preventScroll: true });
        }
      });
    });
  }

  function queued(kind) {
    return (opts) => {
      const run = dialogChain.then(() => openDialog(kind, opts));
      dialogChain = run.catch(() => {});
      return run;
    };
  }

  // await UI.confirm({ title, message, okText, cancelText, danger }) -> true / false
  UI.confirm = queued("confirm");
  // await UI.prompt({ title, message, defaultValue, placeholder, multiline, validate(v) -> "error" | "" }) -> string / null
  UI.prompt = queued("prompt");
  // await UI.alert({ title, message, okText, copyText, copyLabel })
  UI.alert = queued("alert");

  // ---------------------------------------------------------------------------
  // UI.coachmark(steps, { onDone, doneText, skipOnLast, skipText }): a short guided look at parts of the page.
  // steps = [{ target: Element | selector | [Element...], title, text }]. Each step dims
  // the page around its target and shows a card next to it. Steps whose target isn't on
  // screen are skipped. Resolves true when the last step is read, false when skipped.
  // The layer sits under the iPad status-bar shield (never above it).
  // ---------------------------------------------------------------------------
  function resolveTargets(target) {
    const list = Array.isArray(target) ? target : [target];
    return list
      .map((t) => (typeof t === "string" ? document.querySelector(t) : t))
      .filter((el) => {
        if (!el || !el.isConnected) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
  }

  function unionRect(els) {
    let top = Infinity, left = Infinity, right = -Infinity, bottom = -Infinity;
    els.forEach((el) => {
      const r = el.getBoundingClientRect();
      top = Math.min(top, r.top); left = Math.min(left, r.left);
      right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom);
    });
    return { top, left, right, bottom, width: right - left, height: bottom - top };
  }

  UI.coachmark = function coachmark(steps, opts = {}) {
    const live = (steps || []).filter((st) => resolveTargets(st.target).length);
    if (!live.length || document.querySelector(".ui-coach-layer")) return Promise.resolve(false);
    return new Promise((resolve) => {
      const layer = document.createElement("div");
      layer.className = "ui-coach-layer";
      const ring = document.createElement("div");
      ring.className = "ui-coach-ring";
      const card = document.createElement("div");
      card.className = "ui-coach-card";
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-modal", "true");
      card.innerHTML = `
        <div class="ui-coach-step"></div>
        <div class="ui-coach-title"></div>
        <div class="ui-coach-text"></div>
        <div class="ui-coach-actions">
          <button type="button" class="btn sm" data-coach="skip">略過</button>
          <button type="button" class="btn sm primary" data-coach="next"></button>
        </div>`;
      layer.append(ring, card);
      document.body.appendChild(layer);
      const titleId = `uiCoachTitle${Date.now()}`;
      card.querySelector(".ui-coach-title").id = titleId;
      card.setAttribute("aria-labelledby", titleId);
      const nextBtn = card.querySelector('[data-coach="next"]');
      const skipBtn = card.querySelector('[data-coach="skip"]');
      let index = 0;

      const place = () => {
        const step = live[index];
        const els = resolveTargets(step.target);
        if (!els.length) return;
        const r = unionRect(els);
        const pad = 6;
        Object.assign(ring.style, {
          top: `${r.top - pad}px`, left: `${r.left - pad}px`,
          width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`
        });
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const cw = Math.min(320, vw - 24);
        card.style.width = `${cw}px`;
        const ch = card.offsetHeight;
        const below = r.bottom + pad + 12;
        const above = r.top - pad - 12 - ch;
        let top = (r.top + r.height / 2 < vh / 2 || above < 12) ? below : above;
        top = Math.max(12, Math.min(top, vh - ch - 12));
        let left = r.left + r.width / 2 - cw / 2;
        left = Math.max(12, Math.min(left, vw - cw - 12));
        card.style.top = `${top}px`;
        card.style.left = `${left}px`;
      };

      const show = () => {
        const step = live[index];
        card.querySelector(".ui-coach-step").textContent = live.length > 1 ? `${index + 1} / ${live.length}` : "";
        card.querySelector(".ui-coach-title").textContent = step.title || "";
        card.querySelector(".ui-coach-text").textContent = step.text || "";
        const last = index === live.length - 1;
        nextBtn.textContent = last ? (opts.doneText || "知道了") : "下一步";
        skipBtn.classList.toggle("hidden", last && !opts.skipOnLast);
        skipBtn.textContent = last && opts.skipText ? opts.skipText : "略過";
        place();
        nextBtn.focus({ preventScroll: true });
      };

      const close = (done) => {
        window.removeEventListener("resize", place);
        document.removeEventListener("keydown", onKey, true);
        layer.remove();
        if (typeof opts.onDone === "function") opts.onDone(done);
        resolve(done);
      };
      const onKey = (e) => {
        if (e.key === "Escape") { e.preventDefault(); close(false); }
        else if (e.key === "Enter" || e.key === "ArrowRight") { e.preventDefault(); nextBtn.click(); }
      };
      nextBtn.addEventListener("click", () => {
        if (index < live.length - 1) { index += 1; show(); } else close(true);
      });
      skipBtn.addEventListener("click", () => close(false));
      // Taps outside the card do nothing: the page under the guide stays as it was.
      layer.addEventListener("pointerdown", (e) => { if (!card.contains(e.target)) e.preventDefault(); });
      layer.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
      window.addEventListener("resize", place);
      document.addEventListener("keydown", onKey, true);
      show();
    });
  };

  // 打勾圖示（v.105，照 Kinetics 的 Success Check 點子自己寫）：drawing 為 true 時一筆畫出來，
  // 只在剛按下的那一刻用；之後畫面重畫時直接顯示打好的勾。
  UI.checkMarkHtml = (drawing) =>
    `<svg class="check-mark${drawing ? " is-drawing" : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

  window.UI = UI;
})();
