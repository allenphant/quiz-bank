/**
 * 科目的類別和圖示（化學、物理、數學…）
 * - 類別從科目名稱判斷，名稱看不出來再看科目 id，資料庫不用多一個欄位；新增科目時取名有寫到
 *   「化學」「微積分」這類字，圖示和首頁的篩選就會自己出現。
 * - 都對不上的歸到「其他」，用書本圖示。
 * - 要加新的類別：在 KINDS 加一筆，在 css/style.css 的 [data-subject-kind] 加它的顏色。
 * The order matters: 微積分 before 數學, 地球科學 before 地理. `group` puts a kind under another
 * kind's filter button (微積分 has its own icon and is found under 數學).
 */
(() => {
  const KINDS = [
    { key: "calculus", label: "微積分", group: "math", word: /微積分/, id: /calc/,
      art: `<path d="M16.6 5.6C16.6 4 15.7 3 14.4 3c-1.8 0-2.3 1.7-2.5 4l-.8 10c-.2 2.4-.8 4-2.5 4-1.3 0-2.2-1-2.2-2.6"></path>` },
    { key: "chemistry", label: "化學", word: /化學/, id: /chem/,
      art: `<path d="M9 3h6"></path><path d="M10 3v6.2L4.9 18a2 2 0 0 0 1.7 3h10.8a2 2 0 0 0 1.7-3L14 9.2V3"></path><path d="M7.6 15h8.8"></path>` },
    { key: "physics", label: "物理", word: /物理/, id: /phys/,
      art: `<ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(45 12 12)"></ellipse><ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(-45 12 12)"></ellipse><circle cx="12" cy="12" r="1.3" fill="currentColor"></circle>` },
    { key: "biology", label: "生物", word: /生物|生命科學/, id: /(^|_)bio/,
      art: `<path d="M5.5 18.5C2.5 10 9.5 4 20.5 3.5 21 14.5 14 21.5 5.5 18.5Z"></path><path d="M3 21 14 10"></path>` },
    { key: "earth", label: "地科", word: /地球科學|地科/, id: /earth/,
      art: `<circle cx="17.5" cy="6" r="2.5"></circle><path d="M2 20 9 7.5l4.3 7.6L16 11l6 9Z"></path>` },
    { key: "math", label: "數學", word: /數學|數甲|數乙|數 ?[AB]/, id: /math/,
      art: `<path d="M2.5 13.5h3l3 6.5 4-16h9"></path><path d="m14 11 5.5 7"></path><path d="m19.5 11-5.5 7"></path>` },
    { key: "chinese", label: "國文", word: /國文|國語文/, id: /chinese/,
      art: `<path d="M12 3v3.2"></path><path d="M4 6.8h16"></path><path d="M7.3 6.8C8.6 13 12.6 17.6 20 20.5"></path><path d="M16.7 6.8C15.4 13 11.4 17.6 4 20.5"></path>` },
    { key: "english", label: "英文", word: /英文|英語/, id: /english/,
      art: `<path d="M2.5 19 8 5l5.5 14"></path><path d="M4.5 14.2h7"></path><circle cx="18" cy="15.8" r="3.2"></circle><path d="M21.2 12.4V19"></path>` },
    { key: "history", label: "歷史", word: /歷史/, id: /history/,
      art: `<path d="M6 3h12"></path><path d="M6 21h12"></path><path d="M7.5 3v3c0 3 4.5 3.8 4.5 6s-4.5 3-4.5 6v3"></path><path d="M16.5 3v3c0 3-4.5 3.8-4.5 6s4.5 3 4.5 6v3"></path>` },
    { key: "geography", label: "地理", word: /地理/, id: /geo/,
      art: `<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18"></path><ellipse cx="12" cy="12" rx="4" ry="9"></ellipse>` },
    { key: "civics", label: "公民", word: /公民/, id: /civic/,
      art: `<path d="M12 3.5V20"></path><path d="M8 20h8"></path><path d="M5 7h14"></path><path d="m5 7-3 7a3 3 0 0 0 6 0Z"></path><path d="m19 7-3 7a3 3 0 0 0 6 0Z"></path>` },
    { key: "science", label: "自然", word: /自然/, id: /science/,
      art: `<circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m15.4 15.4 5.6 5.6"></path>` }
  ];
  const OTHER = { key: "other", label: "其他",
    art: `<path d="M5 19.5V5a2 2 0 0 1 2-2h12v18H6.5A1.5 1.5 0 0 1 5 19.5Zm0 0A1.5 1.5 0 0 1 6.5 18H19"></path><path d="M9 7.5h6"></path>` };
  const byKey = new Map([...KINDS, OTHER].map((k) => [k.key, k]));

  function kindOf(sub) {
    const title = String(sub?.title || sub?.name || "");
    const id = String(sub?.id || "");
    return KINDS.find((k) => k.word.test(title)) || KINDS.find((k) => k.id.test(id)) || OTHER;
  }

  // The kind whose filter button the subject is under.
  function groupOf(sub) {
    const k = kindOf(sub);
    return byKey.get(k.group) || k;
  }

  function svg(kind, size) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${kind.art}</svg>`;
  }

  // The square in front of a subject's name.
  function iconHtml(sub, cls = "") {
    const k = kindOf(sub);
    return `<span class="subject-icon${cls ? ` ${cls}` : ""}" data-subject-kind="${k.key}" aria-hidden="true">${svg(k, 21)}</span>`;
  }

  // One entry per filter button, in the order the subjects stand: [{ kind, count }].
  function groups(subjects) {
    const map = new Map();
    (subjects || []).forEach((s) => {
      const g = groupOf(s);
      map.set(g.key, { kind: g, count: (map.get(g.key)?.count || 0) + 1 });
    });
    const list = [...map.values()];
    return [...list.filter((x) => x.kind !== OTHER), ...list.filter((x) => x.kind === OTHER)];
  }

  window.SubjectKind = { kindOf, groupOf, groups, iconHtml, svg };
})();
