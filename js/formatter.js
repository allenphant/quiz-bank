/**
 * Safe Chemistry/Math Rich-Text Formatter, Sanitizer & Display Helpers
 * - Supports friendly editor syntax: [[numerator / denominator]] -> stacked fraction, **bold**, newlines -> <br>
 * - Preserves safe existing tags (<b>, <strong>, <sub>, <sup>, <br>, <span>, <table>...) while stripping unsafe scripts/handlers
 */
(function () {
  const TYPE_LABELS = {
    single_choice: "單選題",
    multi_choice: "多選題",
    free_response: "非選計算題"
  };

  const REVIEW_LABELS = {
    none: "一般",
    needs_review: "錯題本待複習",
    mastered: "已攻克",
    dismissed: "已移出"
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeHtml(html) {
    if (!html) return "";
    // Remove script/style/iframe/object tags and inline event handlers
    return String(html)
      .replace(/<\s*(script|style|iframe|object|embed|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/javascript:/gi, "");
  }

  function formatRichText(raw) {
    if (!raw) return "";
    let out = sanitizeHtml(String(raw));
    // Collapse whitespace/newlines inside <table> markup so browsers never foster-parent <br> above tables
    out = out.replace(/<table[\s\S]*?<\/table>/gi, (tbl) => tbl.replace(/>\s+</g, "><"));
    // Friendly stacked fraction syntax: [[ numerator / denominator ]]
    out = out.replace(/\[\[\s*([^[\]/]+?)\s*\/\s*([^[\]]+?)\s*\]\]/g, (_, num, den) => {
      return `<span class="frac"><span class="num">${num.trim()}</span><span class="den">${den.trim()}</span></span>`;
    });
    // Friendly bold syntax: **text**
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Strip newlines immediately before/after block or table tags or <br>, then convert remaining plain newlines
    out = out.replace(/(<\/?(?:table|thead|tbody|tr|th|td|div|ul|ol|li|p|br)[^>]*>)\s*\r?\n\s*/gi, "$1");
    out = out.replace(/\s*\r?\n\s*(<\/?(?:table|thead|tbody|tr|th|td|div|ul|ol|li|p)[^>]*>)/gi, "$1");
    out = out.replace(/\r?\n/g, "<br>");
    return out;
  }

  function sanitizeSvg(svg) {
    if (!svg) return "";
    const s = String(svg).trim();
    if (!s.startsWith("<svg")) return "";
    return sanitizeHtml(s);
  }

  function formatSeconds(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) return rem > 0 ? `${m} 分 ${rem} 秒` : `${m} 分`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return remM > 0 ? `${h} 時 ${remM} 分` : `${h} 時`;
  }

  function formatClock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${pad(m)}:${pad(rem)}`;
  }

  function formatShortDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}/${dd} ${hh}:${mi}`;
  }

  function formatMonthDay(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  function stripHtml(html) {
    return String(html || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  function getTypeLabel(type) {
    return TYPE_LABELS[type] || type || "單選題";
  }

  function getReviewLabel(status) {
    return REVIEW_LABELS[status] || "一般";
  }

  window.ChemFormat = {
    escapeHtml,
    sanitizeHtml,
    formatRichText,
    sanitizeSvg,
    formatSeconds,
    formatClock,
    formatShortDate,
    formatMonthDay,
    stripHtml,
    getTypeLabel,
    getReviewLabel
  };
})();
