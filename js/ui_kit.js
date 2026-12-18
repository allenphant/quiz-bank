/**
 * UI kit: small shared pieces of the interface.
 *
 * - UI.errorText(err): an error from Supabase, the network or the browser, in plain Chinese.
 * - UI.toastError(title, err): an error message that stays until it is closed.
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

  window.UI = UI;
})();
