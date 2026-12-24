/**
 * 作答存檔的合併規則：舊的那台裝置不能蓋掉較新的作答。
 *
 * A save sends only what this device changed ("change"), never its whole copy of the answer.
 * Before writing, the change is laid over the answer that is in the cloud right now:
 *   - seconds are added to whatever the cloud has
 *   - the answer itself (options, checked, right/wrong, attempt number) is written only if this
 *     device had seen the cloud's current answer; otherwise the cloud's finished answer stays
 *   - ink is merged stroke by stroke against the strokes this device started from
 * No network or storage in here, so verify/stale_device/run.js can test it. Used by js/supabase_sync.js.
 *
 * change = {
 *   ids:    { user_id, subject_id, chapter_id, question_id },
 *   base:   the answer this device had before its first unsent change (null = unknown, old app version),
 *   answer: { ...ANSWER_FIELDS } | null    this device's answer, when it changed it
 *   tried:  [answer cores already sent once, the reply may have been lost]
 *   retry:  true when 開新空白重練 is part of the change, leftInk: stroke keys of the page it archived
 *   mark:   { bookmarked, review_status } | null,  markByHand: the student pressed the star themselves
 *   opened: { opened_concept?, opened_hint? },
 *   add:    { solve_seconds, review_seconds },
 *   ink:    { strokes, pad_height, base: [stroke keys] | null, tried: [stroke keys] } | null,
 *   at:     when the student last changed it (ms, this device's clock)
 * }
 */
(function () {
  const ANSWER_FIELDS = ["selected_options", "self_checks", "is_revealed", "is_correct", "attempt_count"];
  const MARK_FIELDS = ["bookmarked", "review_status"];
  const OPENED_FIELDS = ["opened_concept", "opened_hint"];
  const SECONDS_FIELDS = ["solve_seconds", "review_seconds"];
  const BLANK = {
    selected_options: [], self_checks: [false, false, false, false], is_revealed: false, is_correct: null, attempt_count: 1,
    bookmarked: false, review_status: "none", opened_concept: false, opened_hint: false, solve_seconds: 0, review_seconds: 0
  };

  const seconds = (v) => Math.max(0, Math.round(Number(v) || 0));

  // The metadata of an answer with every field filled in.
  function normalize(r) {
    const x = r || {};
    return {
      selected_options: Array.isArray(x.selected_options) ? x.selected_options.slice() : [],
      self_checks: Array.isArray(x.self_checks) ? x.self_checks.slice() : BLANK.self_checks.slice(),
      is_revealed: !!x.is_revealed,
      is_correct: typeof x.is_correct === "boolean" ? x.is_correct : null,
      attempt_count: Math.max(1, Number(x.attempt_count) || 1),
      bookmarked: !!x.bookmarked,
      review_status: x.review_status || "none",
      opened_concept: !!x.opened_concept,
      opened_hint: !!x.opened_hint,
      solve_seconds: seconds(x.solve_seconds),
      review_seconds: seconds(x.review_seconds)
    };
  }

  const pick = (o, fields) => Object.fromEntries(fields.map((f) => [f, o[f]]));
  const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const differs = (a, b, fields) => fields.some((f) => !sameValue(a[f], b[f]));

  // The part of an answer that must not be lost: which attempt, checked or not, right or wrong, the picks.
  function coreOf(r) {
    const n = normalize(r);
    return `${n.attempt_count}|${n.is_revealed ? 1 : 0}|${n.is_correct}|${n.selected_options.slice().sort().join(",")}`;
  }

  function hasWork(r) {
    const n = normalize(r);
    return n.is_revealed || n.selected_options.length > 0 || Number(r?.stroke_count) > 0 || (Array.isArray(r?.strokes) && r.strokes.length > 0);
  }

  // How far an answer got, for comparing two copies when nothing else is known.
  function progress(r) {
    const n = normalize(r);
    return n.attempt_count * 8 + (n.is_revealed ? 4 : 0) + (n.is_correct !== null ? 2 : 0) + (n.selected_options.length ? 1 : 0);
  }

  // Server times ("2026-12-24T00:36:35.001104+00:00") to the microsecond; plain ISO works too.
  function timeOf(ts) {
    const s = String(ts || "");
    const frac = (s.match(/\.(\d+)/) || [])[1] || "";
    const ms = Date.parse(s.replace(/(\.\d{3})\d+/, "$1").replace(/\.(\d{1,2})(?=\D|$)/, (_, d) => `.${d.padEnd(3, "0")}`)) || 0;
    return ms + Number(frac.padEnd(6, "0").slice(3, 6) || 0) / 1000;
  }

  // ---- strokes -------------------------------------------------------------
  // A stroke has no id, so its content is its identity. Key order must not matter: the
  // database gives object keys back in its own order.
  function hashText(text, seed = 0) {
    let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  function canonical(v) {
    if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
    if (v && typeof v === "object") {
      return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${k}:${canonical(v[k])}`).join(",")}}`;
    }
    const s = JSON.stringify(v);
    return s === undefined ? "null" : s;
  }

  // The points are most of a stroke. Their hash is remembered per points array, so a save right
  // after writing does not go through the whole page again. Moving or resizing a stroke changes
  // its points in place; the first, middle and last point give that away.
  const pointsCache = new WeakMap();
  function pointsKey(pts) {
    const mark = [pts.length, pts[0], pts[pts.length >> 1], pts[pts.length - 1]].map(canonical).join("|");
    const hit = pointsCache.get(pts);
    if (hit && hit.mark === mark) return hit.key;
    const key = hashText(canonical(pts));
    pointsCache.set(pts, { mark, key });
    return key;
  }

  // z, dy and lf only say which part of the card a stroke is drawn on (js/option_layout.js). They
  // are added when old ink is opened, so with or without them it is the same stroke.
  function strokeKey(s) {
    const { pts, z, dy, lf, ...rest } = s;
    if (!Array.isArray(pts)) return hashText(canonical({ ...rest, pts }));
    return hashText(canonical(rest)) + pointsKey(pts);
  }
  const strokeKeys = (list) => (Array.isArray(list) ? list : []).filter(Boolean).map(strokeKey);

  // Three-way merge. base = keys of the strokes this device started from.
  //   in the cloud, unknown here            -> another device drew it: keep
  //   in the cloud, known here, gone here   -> erased here: remove
  //   here, not in the cloud, was in base   -> erased on another device: remove
  //   here, not in the cloud, not in base   -> drawn here: add
  // base = null (saved by an old app version): keep everything from both sides.
  function mergeStrokes(cloud, local, base, tried) {
    const mine = Array.isArray(local) ? local.filter(Boolean) : [];
    const theirs = Array.isArray(cloud) ? cloud.filter(Boolean) : [];
    const myKeys = strokeKeys(mine);
    const theirKeys = strokeKeys(theirs);
    const inMine = new Set(myKeys);
    const inTheirs = new Set(theirKeys);
    const inBase = new Set(base || []);
    const known = new Set([...(base || []), ...(tried || [])]);
    const strokes = theirs.filter((_, i) => inMine.has(theirKeys[i]) || !known.has(theirKeys[i]));
    mine.forEach((s, i) => { if (!inTheirs.has(myKeys[i]) && !inBase.has(myKeys[i])) strokes.push(s); });
    const keys = strokeKeys(strokes);
    return {
      strokes,
      sameAsLocal: keys.length === myKeys.length && keys.every((k) => inMine.has(k)),
      sameAsCloud: keys.length === theirKeys.length && keys.every((k) => inTheirs.has(k))
    };
  }

  // ---- collecting ----------------------------------------------------------
  // What changed between the last copy of this record the app saved or loaded and now.
  // Returns null when nothing did.
  function diff(before, now, ids, { ink = null, at = Date.now() } = {}) {
    const a = normalize(before);
    const b = normalize(now);
    const answerChanged = differs(a, b, ANSWER_FIELDS);
    const markChanged = differs(a, b, MARK_FIELDS);
    const retry = b.attempt_count > a.attempt_count;
    const opened = {};
    for (const f of OPENED_FIELDS) if (a[f] !== b[f]) opened[f] = b[f];
    const add = {};
    for (const f of SECONDS_FIELDS) add[f] = b[f] - a[f];
    if (!answerChanged && !markChanged && !Object.keys(opened).length && !add.solve_seconds && !add.review_seconds && !ink) return null;
    return {
      ids, base: a, answer: answerChanged ? pick(b, ANSWER_FIELDS) : null, tried: [], retry,
      mark: markChanged ? pick(b, MARK_FIELDS) : null, markByHand: markChanged && !answerChanged,
      opened, add, ink, at
    };
  }

  // Two unsent changes of one question, older first, as one.
  function join(older, newer) {
    if (!older) return newer;
    if (!newer) return older;
    let ink = newer.ink || (newer.retry ? null : older.ink);
    if (newer.ink && older.ink && !newer.retry) {
      ink = { ...newer.ink, base: older.ink.base, tried: [...(older.ink.tried || []), ...(newer.ink.tried || [])] };
    }
    return {
      ids: newer.ids,
      base: older.base,
      answer: newer.answer || older.answer,
      tried: [...(older.tried || []), ...(newer.tried || [])].slice(-12),
      retry: older.retry || newer.retry,
      leftInk: [...(older.leftInk || []), ...(newer.leftInk || [])],
      mark: newer.mark || older.mark,
      markByHand: newer.mark ? (newer.markByHand || (older.markByHand && !!older.mark)) : older.markByHand,
      opened: { ...older.opened, ...newer.opened },
      add: Object.fromEntries(SECONDS_FIELDS.map((f) => [f, (older.add?.[f] || 0) + (newer.add?.[f] || 0)])),
      atLeast: older.atLeast || newer.atLeast,
      ink,
      at: Math.max(older.at || 0, newer.at || 0)
    };
  }

  // A save queued on the device by a version that stored whole copies (before v.137). What the
  // student changed is unknown, so it only counts where it is further along than the cloud.
  function fromOldQueueItem(raw) {
    const n = normalize(raw);
    return {
      ids: pick(raw, ["user_id", "subject_id", "chapter_id", "question_id"]),
      base: null, answer: pick(n, ANSWER_FIELDS), tried: [], retry: false,
      mark: pick(n, MARK_FIELDS), markByHand: false,
      opened: Object.fromEntries(OPENED_FIELDS.filter((f) => n[f]).map((f) => [f, true])),
      add: {}, atLeast: pick(n, SECONDS_FIELDS),
      ink: Array.isArray(raw.strokes) ? { strokes: raw.strokes, pad_height: Number(raw.pad_height) || 260, base: null, tried: [] } : null,
      at: Number(raw._queued_at) || 0
    };
  }

  // ---- merging -------------------------------------------------------------
  // Lays a change over the cloud's current row (null = no row yet).
  //   late: the change waited in the offline queue, so "newer" is decided by the clock
  // Returns { write, lost, archive, ink }
  //   write:   columns to write (without ink)
  //   took:    this device's answer is written
  //   lost:    this device's answer was dropped, the cloud's stays
  //   archive: the cloud's answer has to be kept as a revision before writing (重練 on both devices)
  //   ink:     "none" | "replace" (write change.ink as it is) | "merge" (mergeStrokes) | "stale" (belongs to an older attempt)
  function plan(row, change, { late = false } = {}) {
    const cloud = normalize(row);
    const out = { write: {}, took: false, lost: false, archive: false, ink: "none" };
    const answer = change.answer;
    const base = change.base;
    const cloudCore = coreOf(cloud);
    const cloudTime = timeOf(row?.updated_at);
    const seen = !row || (base && (cloudCore === coreOf(base) || (change.tried || []).includes(cloudCore)))
      || (answer && cloudCore === coreOf(answer));
    let take = false;
    if (answer) {
      if (seen) take = true;
      else if (!base) {
        const d = progress(answer) - progress(cloud);
        take = d > 0 || (d === 0 && change.at > cloudTime);
      } else if (change.retry) {
        take = answer.attempt_count > cloud.attempt_count;
        out.archive = take && hasWork(row);
      } else if (cloud.attempt_count !== base.attempt_count || cloud.is_revealed) take = false;
      else if (answer.is_revealed) take = true;
      else take = !late || change.at > cloudTime;
      out.took = take;
      if (take) Object.assign(out.write, answer);
      else out.lost = cloudCore !== coreOf(answer);
    }

    if (change.mark) {
      const markSeen = !row || (base ? !differs(cloud, base, MARK_FIELDS) : !differs(cloud, BLANK, MARK_FIELDS));
      const byHand = change.markByHand && (markSeen || !late || change.at > cloudTime);
      // Marked wrong by the app itself: goes with the answer it belongs to.
      if (byHand || (answer ? take && (base || markSeen || !row) : markSeen)) Object.assign(out.write, change.mark);
    }

    const sameAttempt = !row || (change.retry ? take : (base || answer || cloud).attempt_count === cloud.attempt_count);
    if (sameAttempt) Object.assign(out.write, change.opened);

    for (const f of SECONDS_FIELDS) {
      let v = cloud[f] + (change.add?.[f] || 0);
      if (change.atLeast) v = Math.max(v, change.atLeast[f] || 0);
      if (v !== cloud[f]) out.write[f] = seconds(v);
    }

    if (change.ink) {
      const inkAttempt = (answer || base || cloud).attempt_count;
      if (!row) out.ink = "replace";
      else if (change.retry && take) out.ink = "replace";
      else if (cloud.attempt_count > inkAttempt) out.ink = "stale";
      else out.ink = "merge";
    }

    if (row) for (const k of Object.keys(out.write)) if (sameValue(out.write[k], cloud[k])) delete out.write[k];
    return out;
  }

  // The row as this device should show it: the cloud's copy with the unsent change on top.
  function overlay(row, change) {
    if (!change) return row ? { ...row } : null;
    const p = plan(row, change, { late: true });
    const out = { ...(row || {}), ...change.ids, ...normalize({ ...(row || {}), ...p.write }) };
    if (change.ink && p.ink !== "stale") {
      out.strokes = change.ink.strokes;
      out.has_strokes = change.ink.strokes.length > 0;
      out.stroke_count = change.ink.strokes.length;
      out.pad_height = change.ink.pad_height;
    }
    return out;
  }

  window.AttemptMerge = {
    canonical, normalize, coreOf, hasWork, timeOf, strokeKeys, mergeStrokes, diff, join, fromOldQueueItem, plan, overlay,
    ANSWER_FIELDS, MARK_FIELDS
  };
})();
