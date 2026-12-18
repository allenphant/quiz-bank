/**
 * UI kit: small shared pieces of the interface.
 *
 * - UI.errorText(err): an error from Supabase, the network or the browser, in plain Chinese.
 * - UI.toastError(title, err): an error message that stays until it is closed.
 * - UI.confirm / UI.prompt / UI.alert: the app's own dialog in place of the browser's
 *   confirm() / prompt() / alert(), which on iPad show the site address and whose text
 *   cannot be copied. UI.alert can carry a 複製 button (copyText).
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

  window.UI = UI;
})();
