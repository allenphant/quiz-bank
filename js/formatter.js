/**
 * Safe Rich-Text (incl. math) Formatter, Sanitizer & Display Helpers
 * - Supports friendly editor syntax: [[numerator / denominator]] -> stacked fraction, **bold**, newlines -> <br>
 * - Preserves safe existing tags (<b>, <strong>, <sub>, <sup>, <br>, <span>, <table>...) while stripping unsafe scripts/handlers
 */
(function () {
  const TYPE_LABELS = {
    single_choice: "單選題",
    multi_choice: "多選題",
    free_response: "非選題"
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

  // Final pass on HTML we are about to put into the page. The regex in sanitizeHtml
  // runs first on raw text (it must not parse "$x<y$" as markup), but regexes are
  // easy to slip past (e.g. <img/src/onerror=...>). Here the browser's own parser
  // reads the finished HTML exactly as innerHTML will, and we drop anything that can
  // run script: dangerous elements, every on* handler, srcdoc, and any attribute
  // value that turns into a javascript:/vbscript:/data:text/html URL.
  const BLOCKED_TAGS = new Set(["script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "form", "base", "meta", "link", "template", "portal"]);
  const DANGEROUS_URL = /(?:javascript|vbscript|livescript)\s*:|data\s*:\s*text\/html/i;

  function scrubHtml(html) {
    const str = String(html || "");
    if (!str || str.indexOf("<") === -1) return str;
    if (typeof DOMParser !== "function") return sanitizeHtml(str);
    let doc;
    try {
      doc = new DOMParser().parseFromString(`<!doctype html><body>${str}</body>`, "text/html");
    } catch (_) {
      return sanitizeHtml(str);
    }
    const body = doc.body;
    if (!body) return "";
    const all = Array.from(body.querySelectorAll("*"));
    for (const el of all) {
      const tag = String(el.localName || el.tagName || "").toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        // Strip control characters and whitespace browsers ignore inside URLs ("java\tscript:")
        const value = String(attr.value || "").replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
        if (name.startsWith("on") || name === "srcdoc" || DANGEROUS_URL.test(value)) {
          el.removeAttribute(attr.name);
        }
      }
    }
    return body.innerHTML;
  }

  // A table wider than the card scrolls sideways inside its own box instead of being
  // cut off. Only the outermost tables get a box.
  function wrapWideTables(html) {
    const str = String(html || "");
    if (!/<table\b/i.test(str) || typeof DOMParser !== "function") return str;
    let doc;
    try {
      doc = new DOMParser().parseFromString(`<!doctype html><body>${str}</body>`, "text/html");
    } catch (_) {
      return str;
    }
    const body = doc.body;
    if (!body) return str;
    for (const tbl of Array.from(body.querySelectorAll("table"))) {
      if (tbl.parentElement && tbl.parentElement.closest("table, .rt-table-scroll")) continue;
      const box = doc.createElement("div");
      box.className = "rt-table-scroll";
      tbl.parentNode.insertBefore(box, tbl);
      box.appendChild(tbl);
    }
    return body.innerHTML;
  }

  // KaTeX reads "·" as \cdotp, which exists only in math mode, so a unit such as
  // \text{°C·kg/mol} showed a red "\cdotp". Inside text it becomes a math \cdot; in
  // math it stays the same punctuation dot as before. A new object every call, because
  // KaTeX writes into it.
  function katexOptions(displayMode, throwOnError) {
    return {
      displayMode,
      throwOnError,
      strict: false,
      trust: false,
      macros: { "\\cdotp": "\\TextOrMath{$\\cdot$}{\\mathpunct{\\cdot}}" }
    };
  }

  // The KaTeX error message for one expression, or "" when it typesets. With
  // throwOnError off KaTeX still draws an unknown command as red text instead of
  // failing, so a strict pass is the only way to notice it.
  function mathError(expr) {
    const clean = decodeMathEntities(expr).trim();
    if (!clean || !window.katex || typeof window.katex.renderToString !== "function") return "";
    try {
      window.katex.renderToString(clean, katexOptions(false, true));
      return "";
    } catch (err) {
      return String(err && err.message || err || "KaTeX error").replace(/^KaTeX parse error:\s*/, "");
    }
  }

  function renderKatex(expr, displayMode = false) {
    const clean = decodeMathEntities(expr).trim();
    if (!clean) return "";
    if (window.katex && typeof window.katex.renderToString === "function") {
      try {
        let html;
        try {
          html = window.katex.renderToString(clean, katexOptions(displayMode, true));
        } catch (err) {
          // A formula that does not typeset is drawn the lenient way (red text where it
          // breaks) inside a marker. Students see it as before; the teacher account sees
          // a dashed red box and the reason (css .math-render-error).
          const problem = String(err && err.message || err || "KaTeX error").replace(/^KaTeX parse error:\s*/, "");
          html = window.katex.renderToString(clean, katexOptions(displayMode, false));
          html = `<span class="math-render-error" title="${escapeHtml(`公式排版失敗：${problem}`)}">${html}</span>`;
        }
        return displayMode ? `<div class="math-block">${html}</div>` : html;
      } catch (_) {
        // Fallback below
      }
    }
    return displayMode
      ? `<div class="math-block"><code>${escapeHtml(clean)}</code></div>`
      : `<code>${escapeHtml(clean)}</code>`;
  }

  function legacySubToLatex(str) {
    return String(str || "")
      .replace(/<sub>([^<]+)<\/sub>/gi, (_, s) => `_{\\text{${s}}}`)
      .replace(/<sup>([^<]+)<\/sup>/gi, (_, s) => `^{${s}}`)
      .replace(/<[^>]+>/g, "")
      .replace(/%/g, "\\%")
      .replace(/±/g, "\\pm ")
      .replace(/×/g, "\\times ")
      .replace(/·/g, "\\cdot ")
      .replace(/°C/g, "^\\circ\\text{C}")
      .replace(/([一-龥]+)/g, "\\text{$1}");
  }

  const KNOWN_TAGS = new Set((
    "a abbr b big blockquote br caption center code col colgroup dd del details div dl dt em figcaption figure font "
    + "h1 h2 h3 h4 h5 h6 hr i img ins kbd label li mark ol p pre q rp rt ruby s section small span strike strong sub "
    + "summary sup table tbody td tfoot th thead tr tt u ul var wbr math "
    + "svg g path line rect circle ellipse polygon polyline text tspan textpath defs marker use symbol title desc "
    + "lineargradient radialgradient stop clippath mask pattern image foreignobject "
    + "o article aside footer header main nav cite dfn bdi bdo time address "
    + "mi mo mn ms mrow msub msup msubsup mfrac msqrt mroot mtext mspace mtable mtr mtd munder mover munderover semantics annotation"
  ).split(" "));

  // A real tag is a known name followed by space, "/" or ">", and closed by ">" before
  // the next "<". Anything else ("Q<K", "0<x<1", "a<b 時") is text.
  function escapeStrayLessThan(html) {
    const str = String(html);
    return str.replace(/<(?!!--)(\/?)([a-zA-Z][a-zA-Z0-9]*)?/g, (m, slash, name, offset) => {
      if (name && KNOWN_TAGS.has(name.toLowerCase())) {
        const from = offset + m.length;
        const close = str.indexOf(">", from);
        const nextOpen = str.indexOf("<", from);
        if (/[\s/>:]/.test(str.charAt(from)) && close !== -1 && (nextOpen === -1 || close < nextOpen)) {
          return m;
        }
      }
      return `&lt;${slash || ""}${name || ""}`;
    });
  }

  // Entities inside $...$ (text saved HTML-escaped, e.g. "$K_c &lt; 1$") reach KaTeX
  // as raw text and show as a red error. Turn them back into characters first.
  function decodeMathEntities(expr) {
    return String(expr || "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&amp;/g, "&");
  }

  // Math-looking text left outside $...$ after the formulas are taken out. KaTeX never
  // sees it, so it shows as raw text ("T_f", "\frac{1}{2}", a lone "$"). Each hit is
  // [{ expr, message }]. URLs and tags are ignored; ids like ch3_solution_q01 or
  // single_choice do not match (a subscript needs 1-3 letters right before "_").
  function findUnrenderedMath(rest) {
    const found = [];
    let text = String(rest || "")
      .replace(/<[A-Za-z\/!][^>]*>/g, " ")
      .replace(/https?:\/\/\S+/g, " ");
    text = decodeMathEntities(text);
    const seen = new Set();
    const add = (expr, message) => {
      const key = `${message}|${expr}`;
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ expr, message });
    };
    // A LaTeX command written as text: \frac{1}{2}, \Delta, \text{...}
    for (const m of text.matchAll(/\\[A-Za-z]+(?:\{[^{}\n]*\})*/g)) {
      add(m[0], "公式沒有用 $ 包住（LaTeX 指令會照原樣顯示）");
    }
    // A "$" with no partner: "$K_f" or "K_f$"
    if (text.indexOf("$") !== -1) {
      const i = text.indexOf("$");
      add(text.slice(Math.max(0, i - 8), i + 12).trim(), "有一個 $ 沒有配對，後面的公式不會排版");
    }
    // Subscript written as text: T_f, P_ext, n_{y}, ΔT_b
    for (const m of text.matchAll(/(^|[^A-Za-z0-9_\\])((?:Δ|\u0394)?[A-Za-z]{1,3}_(?:\{[^{}\n]*\}|[A-Za-z0-9]{1,4}))(?![A-Za-z0-9_])/g)) {
      add(m[2], "下標沒有用 $ 包住（底線會照原樣顯示）");
    }
    // Power written as text: x^2, 10^{-3}, cm^3
    for (const m of text.matchAll(/[A-Za-z0-9.)\]}]{1,6}\^(?:\{[^{}\n]*\}|[-+\u2212]?[0-9A-Za-z]+)/g)) {
      add(m[0], "次方沒有用 $ 包住（^ 會照原樣顯示）");
    }
    return found;
  }

  // Math typed as plain text: a fraction like 11/7, 246×760, √2, ≈ 0.73, CO₂, T<sub>b</sub>,
  // Kb, α. KaTeX never sees it, so it shows in the body font instead of being typeset.
  // subject "chem" also asks for chemical formulas (NaCl, H2O) and a number with its unit
  // (88.0 mmHg, 27℃) to be typeset; "sci" (biology, earth science) asks for formulas only.
  // Not errors: a bond (C=C, C–H), pH = 7, a unit with no number (（atm·L/(mol·K)）),
  // and in other subjects a unit after a number (2 m/s², 5 cm).
  const PLAIN_ELEMENTS = new Set(("H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn " +
    "Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pt Au Hg Tl Pb Bi Rn Ra U").split(" "));
  const PLAIN_UPPER_SKIP = new Set(["PV", "RT", "II", "III", "IV", "VI", "VII", "SI", "NV", "VT", "PT", "HB", "CV", "NP",
    "PS", "BC", "CD", "PC", "PB", "PA", "YB", "HC", "CFC", "HFC", "HCFC", "BHT", "PCB", "SOP", "IPCC", "PCR", "SNP", "CPU", "LCD", "NPC"]);
  function isPlainFormula(tok, subject) {
    const parts = tok.match(/[A-Z][a-z]?|\d+|[()]/g);
    if (!parts || parts.join("") !== tok) return false;
    const els = parts.filter((p) => /^[A-Z]/.test(p));
    if (!els.length || !els.every((e) => PLAIN_ELEMENTS.has(e))) return false;
    if (/[A-Za-z)]\d/.test(tok)) return true;                     // H2O, Ca(OH)2
    if (subject !== "chem") return false;
    if (els.length >= 2 && /[a-z]/.test(tok)) return true;         // NaCl, HCl
    if (els.length === 1 && tok.length === 2) return true;         // Cl, Na
    return els.length >= 2 && /^[A-Z()]+$/.test(tok) && !PLAIN_UPPER_SKIP.has(tok); // KOH, CO
  }
  const UNIT_POWER = /^(?:[kcmdμ]?m|[kmμ]?g|s|[mμd]?L|M)<sup>[−\-]?\d<\/sup>$/;
  function findPlainMath(rest, subject) {
    const found = [];
    const seen = new Set();
    const add = (expr, message) => {
      const key = `${message}|${expr}`;
      if (seen.has(key)) return;
      seen.add(key);
      found.push({ expr: expr.trim(), message });
    };
    let text = String(rest || "");
    for (const m of text.matchAll(/(?:[A-Za-z\u0394)\]]{0,6})<(su[bp])>(?:(?!<\/su[bp]>)[\s\S]){0,40}<\/\1>/g)) {
      if (UNIT_POWER.test(m[0]) && !/\d\s*$/.test(text.slice(Math.max(0, m.index - 3), m.index))) continue; // g/cm<sup>3</sup>: a unit label
      add(m[0], "上下標是用 HTML 寫的，沒有排版（請改成 $...$）");
    }
    text = decodeMathEntities(text.replace(/<[A-Za-z\/!][^>]*>/g, " ").replace(/https?:\/\/\S+/g, " "));
    const chem = subject === "chem";
    for (const m of text.matchAll(/[A-Za-z)\]]{1,6}[\u2080-\u2089]+[A-Za-z\u2080-\u2089()]*/g)) {
      add(m[0], "下標是用文字打的，沒有排版（請改成 $...$）");
    }
    for (const m of text.matchAll(/([0-9A-Za-z)\]]{1,6})([\u2070\u00b9\u00b2\u00b3\u2074-\u2079\u207a\u207b]+)/g)) {
      // a unit's power after a number (2 m/s², 5 cm³) is plain text outside chemistry
      // a unit's power (g/cm³, 2 m/s²) is a unit label, not a formula
      if (/^(?:[kcmdμ]?m|[kmμ]?g|s|[mμd]?L|M)$/.test(m[1].replace(/^.*?(?=[kcmdμ]?m$|[kmμ]?g$|s$|[mμd]?L$|M$)/, "")) && /^[A-Za-zμ]{1,3}$/.test(m[1])) continue;
      add(m[0], "上標是用文字打的，沒有排版（請改成 $...$）");
    }
    for (const m of text.matchAll(/√\s*[\w(（]{0,6}/g)) add(m[0], "根號是用文字打的，沒有排版");
    for (const m of text.matchAll(/[\w.)\]]{1,8}\s*[×÷]\s*[\w.(]{1,8}/g)) add(m[0], "乘除算式是用文字打的，沒有排版");
    for (const m of text.matchAll(/(?:[\w.)\]]{1,8}\s*)?[≒≈]\s*[−-]?\d[\d.]*/g)) add(m[0], "約等於的算式是用文字打的，沒有排版");
    for (const m of text.matchAll(/(?<![\w./])(\d+(?:\.\d+)?|[A-Za-z\u03b1-\u03c9]?\d*[\u03b1-\u03c9])\s*\/\s*(\d+(?:\.\d+)?|[A-Za-z\u03b1-\u03c9])(?![\w./])/g)) {
      if (!/\d/.test(m[1] + m[2]) && !/[\u03b1-\u03c9]/.test(m[0])) continue; // m/s, g/L: a unit
      if (m[1] === "1" && /^[smgLKMhJN]$/.test(m[2])) continue; // 1/s: a unit
      add(m[0], "分數是用斜線打的，沒有排版（請改成 \\frac）");
    }
    for (const m of text.matchAll(/(?<![A-Za-z])(?:\u0394[A-Za-z]{0,2}|[\u03b1-\u03b4\u03b8\u03bb\u03bd\u03c0\u03c1\u03c3\u03c9\u03a3]|\u03bc(?![A-Za-z]))(?![A-Za-z])/g)) {
      add(m[0], "希臘字母是用文字打的，沒有排版");
    }
    const subVar = chem ? /(?<![A-Za-z])(\u0394?(?:K[bfaw]|Ksp|T[bf]|E_?a)|[PXY][AB])(?![A-Za-z])/g
      : /(?<![A-Za-z])(\u0394?(?:K[bfaw]|Ksp|T[bf])|\u03bc[sk])(?![A-Za-z])/g;
    for (const m of text.matchAll(subVar)) add(m[1], "帶下標的變數打成一般文字（例如 Kb 應為 K_b）");
    if (subject === "chem" || subject === "sci") {
      for (const m of text.matchAll(/(?<![A-Za-z0-9=≡–\-(])\d*((?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+)(?![A-Za-z0-9=≡–\-])/g)) {
        if (/\([A-Z][a-z]?\)(?!\d)/.test(m[1])) continue; // (A)(B): option labels
        if (isPlainFormula(m[1], subject)) add(m[1], "化學式沒有排版（請改成 $\\text{...}$）");
      }
    }
    if (chem) {
      for (const m of text.matchAll(/(?<![\w.])[−-]?\d+(?:\.\d+)?(?:\s?(?:mmHg|cmHg|atm|torr|kPa|hPa|Pa|mmol|mol|mL|kg|mg|kJ|kcal|cal|nm|pm|ppm)|\s(?:g|L|M|K|J|m|s))(?![A-Za-z])/g)) {
        add(m[0], "數字和單位沒有一起排版（例如 $88.0\\ \\text{mmHg}$）");
      }
      for (const m of text.matchAll(/(?<![·⋅/(（])[−-]?[\d.]*\s?(?:°C|℃)/g)) add(m[0], "溫度單位沒有排版（例如 $27^\\circ\\text{C}$）"); // J/(g·°C) is a unit label
      for (const m of text.matchAll(/(?<![A-Za-z])(?!pH\b)([A-Za-z])\s*=\s*[−-]?\d/g)) add(m[0], "等式是用文字打的，沒有排版");
    }
    return found;
  }

  // Every formula problem in one rich-text field, found the same way formatRichText
  // finds formulas: [{ expr, message }]. Two kinds: a formula KaTeX cannot typeset (red
  // in the app), and math-looking text outside $...$ that is never typeset at all.
  // Used by the teacher's 檢查公式 scan, the JSON import check and verify/render_check.
  function findMathErrors(raw, subject = "") {
    const found = [];
    if (!raw) return found;
    const check = (expr) => {
      const message = mathError(expr);
      if (message) found.push({ expr: decodeMathEntities(expr).trim(), message });
      return " @@MATH@@ ";
    };
    let out = sanitizeHtml(String(raw)).replace(/\\\$/g, " @@ESC_DOLLAR@@ ");
    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => check(expr));
    out = out.replace(/\$([^$\n]+?)\$/g, (_, expr) => check(expr));
    out = out.replace(/\[\[\s*((?:<[^>]*>|[^[\]/<])+?)\s*\/\s*([^[\]]+?)\s*\]\]/g, (m, num, den) => {
      if (!/@@MATH@@/.test(num) && !/@@MATH@@/.test(den)) {
        return check(`\\dfrac{${legacySubToLatex(num.trim())}}{${legacySubToLatex(den.trim())}}`);
      }
      return m;
    });
    const rest = out.replace(/@@MATH@@|@@ESC_DOLLAR@@/g, " ");
    for (const e of findUnrenderedMath(rest)) found.push(e);
    const seenExpr = new Set(found.map((e) => e.expr));
    for (const e of findPlainMath(rest, subject)) if (!seenExpr.has(e.expr)) found.push(e);
    return found;
  }

  // The same check over a whole question, only on what the app shows: stem, given,
  // options, the answer (answer_text only when there is no solution.final_answer, as
  // in the solution view) and every text in the solution. svg and the figure's "at"
  // and quality_tier are not text. [{ field, expr, message }], empty when all is fine.
  // Which plain-text rules apply: "chem" for chemistry, "sci" for biology and earth science.
  function mathSubject(q) {
    const key = String((q && (q.subject_id || q.id)) || "");
    if (/chem|^ch[23]_/.test(key)) return "chem";
    if (/^(bio|earth)/.test(key)) return "sci";
    return "";
  }

  function questionMathErrors(q) {
    const out = [];
    if (!q) return out;
    // cues[].stem_text is matched against the stem as written, it is not shown as rich text
    const SKIP = new Set(["svg", "svg_markup", "at", "quality_tier", "id", "strategy_index", "stem_text"]);
    const subject = mathSubject(q);
    const walk = (value, field) => {
      if (typeof value === "string") {
        for (const e of findMathErrors(value, subject)) out.push({ field, ...e });
      } else if (Array.isArray(value)) {
        value.forEach((v, i) => walk(v, `${field}[${i}]`));
      } else if (value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) {
          if (SKIP.has(k) || /_id$/.test(k)) continue;
          // core_formulas[].latex and cues[].formula are bare LaTeX, typeset whole.
          if ((k === "latex" || k === "formula") && typeof v === "string") {
            const message = mathError(v);
            if (message) out.push({ field: `${field}.${k}`, expr: decodeMathEntities(v).trim(), message });
            continue;
          }
          walk(v, `${field}.${k}`);
        }
      }
    };
    const parsed = {};
    for (const key of ["stem_html", "given_text", "options", "answer_text", "solution"]) {
      let v = q[key];
      if (typeof v === "string" && (key === "options" || key === "solution") && /^\s*[[{]/.test(v)) {
        try { v = JSON.parse(v); } catch (_) { /* keep the string */ }
      }
      parsed[key] = v;
    }
    const hasFinal = Boolean(parsed.solution && typeof parsed.solution === "object" && String(parsed.solution.final_answer || "").trim());
    for (const key of ["stem_html", "given_text", "options", "answer_text", "solution"]) {
      if (key === "answer_text" && hasFinal) continue;
      walk(parsed[key], key);
    }
    return out;
  }

  function formatRichText(raw) {
    if (!raw) return "";
    let out = sanitizeHtml(String(raw));
    // Collapse whitespace/newlines inside <table> markup so browsers never foster-parent <br> above tables
    out = out.replace(/<table[\s\S]*?<\/table>/gi, (tbl) => tbl.replace(/>\s+</g, "><"));

    // Protect & render LaTeX math BEFORE markdown/newline passes so underscores/stars stay intact
    const mathSlots = [];
    const stash = (html) => {
      const idx = mathSlots.length;
      mathSlots.push(html);
      return `@@MATHSLOT_${idx}@@`;
    };

    // Protect escaped \$ without relying on regex lookbehind (full iPadOS Safari compatibility)
    out = out.replace(/\\\$/g, "@@ESC_DOLLAR@@");

    // 1. Display math: $$ ... $$
    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => stash(renderKatex(expr, true)));

    // 2. Inline math: $ ... $
    out = out.replace(/\$([^$\n]+?)\$/g, (_, expr) => stash(renderKatex(expr, false)));
    out = out.replace(/@@ESC_DOLLAR@@/g, "$");

    // 2b. A "<" that does not start a real tag is text (Q<K, 0<x<1). Left as is, the
    // browser reads "<K 時..." as an unknown tag and the rest of the field disappears.
    out = escapeStrayLessThan(out);

    // 3. Legacy friendly stacked fraction syntax: [[ numerator / denominator ]] -> KaTeX dfrac!
    // The numerator may hold tags (H<sub>2</sub>O): the "/" of "</sub>" is not the fraction bar.
    out = out.replace(/\[\[\s*((?:<[^>]*>|[^[\]/<])+?)\s*\/\s*([^[\]]+?)\s*\]\]/g, (_, num, den) => {
      const hasMath = /@@MATHSLOT_/.test(num) || /@@MATHSLOT_/.test(den);
      if (!hasMath && window.katex && typeof window.katex.renderToString === "function") {
        const latex = `\\dfrac{${legacySubToLatex(num.trim())}}{${legacySubToLatex(den.trim())}}`;
        return stash(renderKatex(latex, false));
      }
      return `<span class="frac"><span class="num">${num.trim()}</span><span class="den">${den.trim()}</span></span>`;
    });

    // 4. Friendly bold syntax: **text**
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    // 5. Strip newlines immediately before/after block, table, <br>, or display math blocks
    out = out.replace(/(<\/?(?:table|thead|tbody|tr|th|td|div|ul|ol|li|p|br)[^>]*>)\s*\r?\n\s*/gi, "$1");
    out = out.replace(/\s*\r?\n\s*(<\/?(?:table|thead|tbody|tr|th|td|div|ul|ol|li|p)[^>]*>)/gi, "$1");
    out = out.replace(/\r?\n/g, "<br>");

    // 6. Restore rendered KaTeX math slots & clean redundant <br> directly hugging display math blocks
    out = out.replace(/@@MATHSLOT_(\d+)@@/g, (_, i) => mathSlots[Number(i)] || "");
    out = out.replace(/(?:<br\s*\/?>\s*)+(<div class="math-block">)/gi, "$1");
    out = out.replace(/(<\/div>)(?:\s*<br\s*\/?>)+/gi, "$1");
    return wrapWideTables(scrubHtml(out));
  }

  function sanitizeSvg(svg) {
    if (!svg) return "";
    // Files saved from Inkscape / Illustrator start with <?xml ...>, a DOCTYPE or comments.
    const body = String(svg).trim()
      .replace(/^(?:\s*(?:<\?xml[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->))+\s*/i, "");
    let s = sanitizeHtml(body);
    if (!/^<svg\b/i.test(s)) return "";
    // Guarantee explicit width/height from viewBox so flex containers on Safari/WebKit never collapse SVG to 0px
    s = s.replace(/<svg\b([^>]*)>/i, (full, attrs) => {
      const hasW = /\bwidth\s*=/i.test(attrs);
      const hasH = /\bheight\s*=/i.test(attrs);
      if (hasW && hasH) return full;
      const vb = attrs.match(/\bviewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
      if (!vb) return full;
      const vbW = Math.round(Number(vb[1]) || 340);
      const vbH = Math.round(Number(vb[2]) || 210);
      let extra = "";
      if (!hasW) extra += ` width="${vbW}"`;
      if (!hasH) extra += ` height="${vbH}"`;
      return `<svg${extra}${attrs}>`;
    });
    return scrubHtml(s);
  }

  // A figure under a solution block: solution.figures = [{ at: "story" | "step1" | "step2" ..., svg, caption }].
  // White box in both themes, like the question's own picture, so the drawing's colours never change.
  function solutionFiguresHtml(sol, at) {
    return ((sol && sol.figures) || []).filter((f) => f && f.at === at && f.svg).map((f) => {
      const svg = sanitizeSvg(f.svg);
      if (!svg) return "";
      return `<figure class="sol-fig">${svg}${f.caption ? `<figcaption>${formatRichText(f.caption)}</figcaption>` : ""}</figure>`;
    }).join("");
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

  // One line of a stem for a list: no figures, tables or line breaks, formulas typeset.
  function stemPreviewHtml(html) {
    const flat = String(html || "")
      .replace(/<(svg|figure|table)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/?(?:br|p|div|span|ul|ol|li|strong|b|i|em|u|img|h[1-6]|hr|small|a|code)(?:\s[^<>]*)?\/?>/gi, " ")
      .replace(/\$\$/g, "$")
      .replace(/\s+/g, " ")
      .trim();
    return formatRichText(flat);
  }

  function visibleTextLength(raw) {
    const plain = stripHtml(raw)
      .replace(/\$\$?/g, "")
      .replace(/\\(?:dfrac|frac|text|cdot|times|circ|Delta|approx|to|ge|le|propto|div)\b/g, " ")
      // Any other command (\rightleftharpoons, \alpha) shows as one symbol, not its name.
      .replace(/\\[a-zA-Z]+/g, "x")
      .replace(/[{}_^\\]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return plain.length;
  }

  // Where a choice question shows its options. Statement questions (「下列敘述哪些正確」)
  // are worked out option by option, so the options stay right under the question. In every
  // other one the student needs the question and the writing area side by side, and the
  // options come below them. A statement question asks which statement is right or wrong,
  // or lets several be picked, and its longest option reads as a sentence.
  const STATEMENT_ASK = /敘述|說法|(哪些|何者|哪一?[項個些])[^，。？]{0,8}(正確|錯誤)|(正確|錯誤)的[^，。？]{0,4}(哪|何)/;
  const STATEMENT_MIN_HAN = 7;
  function optionsBelowPad(q) {
    const options = Array.isArray(q?.options) ? q.options : [];
    if (!options.length || q.question_type === "free_response") return false;
    const asksStatements = q.question_type === "multi_choice"
      || STATEMENT_ASK.test(stripHtml(q.stem_html || ""));
    const longest = options.reduce((m, o) => Math.max(m, (stripHtml(o).match(/[\u4e00-\u9fff]/g) || []).length), 0);
    return !(asksStatements && longest >= STATEMENT_MIN_HAN);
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
    scrubHtml,
    renderKatex,
    formatRichText,
    findMathErrors,
    findUnrenderedMath,
    findPlainMath,
    mathSubject,
    questionMathErrors,
    sanitizeSvg,
    formatSeconds,
    solutionFiguresHtml,
    formatClock,
    formatShortDate,
    formatMonthDay,
    stripHtml,
    stemPreviewHtml,
    visibleTextLength,
    optionsBelowPad,
    getTypeLabel,
    getReviewLabel
  };

  /**
   * Inline Button Loading Helper
   * Turns a button's text/icon into a centered CSS spinner (zero width/height shift),
   * guarantees one animation frame paint before synchronous/async work starts,
   * prevents double-clicks, and restores cleanly in finally.
   */
  window.withButtonLoading = async function withButtonLoading(btn, fn) {
    if (typeof fn !== "function") return;
    if (!btn || !(btn instanceof Element)) {
      return await fn();
    }
    if (btn.dataset.btnLoading === "1") return;
    btn.dataset.btnLoading = "1";
    btn.classList.add("is-loading");
    btn.setAttribute("aria-busy", "true");
    try {
      await new Promise((resolve) => {
        if (typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => setTimeout(resolve, 0));
        } else {
          setTimeout(resolve, 0);
        }
      });
      return await fn();
    } finally {
      btn.classList.remove("is-loading");
      btn.removeAttribute("aria-busy");
      delete btn.dataset.btnLoading;
    }
  };
})();
