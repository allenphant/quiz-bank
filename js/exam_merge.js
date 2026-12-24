/**
 * 模擬考卷的合併規則：舊的那台裝置不能蓋掉較新的考卷（練習題的規則在 js/attempt_merge.js）。
 *
 * A save of a paper carries only the questions this device changed. Before writing, they are laid
 * over the paper that is in the cloud right now, question by question:
 *   - an answer changed only here is written, one changed only on another device stays
 *   - ink is merged stroke by stroke
 *   - a paper that is handed in keeps its answers and score; a second 交卷 from an older copy is dropped
 *   - 交卷 hands in the merged paper, marked again if another device had answered more of it
 * No network or storage in here: verify/stale_device/exam.js tests it. Used by js/supabase_sync.js.
 *
 * change = {
 *   paper: this device's whole paper as last saved (for showing it, and for a first upload),
 *   base:  { status, items: { qId: the answer before this device changed it, null = none } },
 *   ink:   { qId: { base: [stroke keys], tried: [stroke keys] } }   questions whose ink changed
 *   seconds: added to the clock here, from: when this device started adding them (ms),
 *   baseSeconds: the clock before that, sent: { from, to } the last clock value sent
 *   submit: true when 交卷 is part of the change, whole: true = a copy queued by an old app version,
 *   at: when the student last changed it (ms, this device's clock)
 * }
 */
(function () {
  const AM = window.AttemptMerge;
  const SCORE_FIELDS = ["objective_score", "subjective_score", "total_score"];
  const same = (a, b) => AM.canonical(a ?? null) === AM.canonical(b ?? null);
  const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const objOf = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  const secondsOf = (v) => Math.max(0, Math.round(Number(v) || 0));
  const strokesOf = (v) => (Array.isArray(v?.strokes) ? v.strokes : []);

  // The student's answer inside an item, without the marking.
  function answerOf(item) {
    const sub = {};
    for (const [k, v] of Object.entries(objOf(item?.sub_selected))) if (v) sub[k] = String(v);
    return { selected: (Array.isArray(item?.selected) ? item.selected : []).map(String).sort(), sub };
  }
  const answered = (item) => { const a = answerOf(item); return a.selected.length > 0 || Object.keys(a.sub).length > 0; };
  const sameAnswer = (a, b) => same(answerOf(a), answerOf(b));

  // What this device knew about a paper when it loaded or last saved it.
  function remember(paper) {
    return {
      status: paper?.status === "submitted" ? "submitted" : "in_progress",
      seconds: secondsOf(paper?.duration_seconds),
      items: { ...objOf(paper?.item_results) },
      ink: { ...objOf(paper?.strokes_by_question) }
    };
  }

  // before = remember() of the same paper, null for a new one. inkKeys(entry) = stroke keys of a
  // saved ink entry. Returns null when nothing changed.
  function diff(before, paper, inkKeys, { at = Date.now() } = {}) {
    const a = before || remember(null);
    const b = remember(paper);
    const items = {};
    for (const q of new Set([...Object.keys(a.items), ...Object.keys(b.items)])) {
      if (a.items[q] !== b.items[q] && !same(a.items[q], b.items[q])) items[q] = a.items[q] ?? null;
    }
    const ink = {};
    for (const q of Object.keys(b.ink)) {
      if (a.ink[q] === b.ink[q]) continue;
      ink[q] = { base: a.ink[q] ? inkKeys(a.ink[q]) : [], tried: [] };
    }
    const seconds = b.seconds - a.seconds;
    const submit = b.status === "submitted" && a.status !== "submitted";
    if (before && !Object.keys(items).length && !Object.keys(ink).length && !seconds && !submit) return null;
    return {
      paper, base: { status: a.status, items }, ink, seconds, baseSeconds: a.seconds,
      from: at - Math.max(0, seconds) * 1000, sent: null, submit, whole: false, at
    };
  }

  // Two unsent changes of one paper, older first, as one.
  function join(older, newer) {
    if (!older) return newer;
    if (!newer) return older;
    const ink = { ...newer.ink };
    for (const [q, i] of Object.entries(older.ink)) {
      ink[q] = { base: i.base, tried: [...(i.tried || []), ...(newer.ink[q]?.tried || [])] };
    }
    return {
      paper: newer.paper,
      base: { status: older.base.status, items: { ...newer.base.items, ...older.base.items } },
      ink,
      seconds: older.seconds + newer.seconds,
      baseSeconds: older.baseSeconds,
      from: Math.min(older.from, newer.from),
      sent: newer.sent || older.sent,
      submit: older.submit || newer.submit,
      whole: older.whole || newer.whole,
      at: Math.max(older.at, newer.at)
    };
  }

  // A whole paper queued by an app version before v.139: what the student changed is unknown.
  function fromOldQueueItem(paper, queuedAt) {
    const ink = {};
    for (const q of Object.keys(objOf(paper.strokes_by_question))) ink[q] = { base: null, tried: [] };
    return {
      paper, base: { status: "in_progress", items: Object.fromEntries(Object.keys(objOf(paper.item_results)).map((q) => [q, null])) }, ink,
      seconds: 0, baseSeconds: 0, from: 0, sent: null, submit: paper.status === "submitted", whole: true, at: Number(queuedAt) || 0
    };
  }

  // One question answered while the paper is still open.
  function mergeAnswer(cloud, mine, base, change, localIsNewer) {
    if (cloud === undefined || sameAnswer(cloud, mine)) return mine;
    if (change.whole) return !answered(cloud) || (answered(mine) && localIsNewer) ? mine : cloud;
    if (sameAnswer(mine, base)) return cloud;
    if (sameAnswer(cloud, base)) return mine;
    const c = answerOf(cloud), m = answerOf(mine), b = answerOf(base);
    const out = { ...cloud };
    if (!same(m.selected, b.selected)) out.selected = same(c.selected, b.selected) || localIsNewer ? mine.selected || [] : cloud.selected || [];
    if (!same(m.sub, b.sub)) {
      out.sub_selected = { ...c.sub };
      for (const id of new Set([...Object.keys(m.sub), ...Object.keys(b.sub)])) {
        if (m.sub[id] === b.sub[id] || (c.sub[id] !== b.sub[id] && !localIsNewer)) continue;
        if (m.sub[id]) out.sub_selected[id] = m.sub[id];
        else delete out.sub_selected[id];
      }
    }
    return out;
  }

  // Lays a change over the cloud's paper (null = not there yet).
  //   late:         the change waited, so "newer" is decided by the clock
  //   limitSeconds: the paper's time limit
  //   grade(items): marks a paper: { item_results, objective_score, subjective_score, total_score }
  // Returns { insert, write, dropped, foreign }
  //   dropped: the cloud's paper was handed in without this change; nothing is written
  //   foreign: the result holds something this device does not show yet
  function plan(row, change, { late = false, limitSeconds = 0, grade = null } = {}) {
    const paper = change.paper;
    if (!row) return { insert: true, write: { ...paper }, dropped: false, foreign: false };
    const write = {};
    const cloudItems = objOf(row.item_results);
    const myItems = objOf(paper.item_results);
    const cloudIn = row.status === "submitted";
    const mineIn = paper.status === "submitted";
    // Handed in by this device, or this device had the handed-in paper open.
    const samePaper = cloudIn && mineIn && Math.abs(AM.timeOf(row.submitted_at) - AM.timeOf(paper.submitted_at)) < 1;
    if (cloudIn && !samePaper) return { insert: false, write, dropped: true, foreign: true };

    const localIsNewer = !late || change.at > AM.timeOf(row.updated_at);
    let items = { ...cloudItems };
    let scores = null;
    if (cloudIn) {
      // After 交卷 only the self-given score of a written question can change. Two devices gave the
      // same question a score: the one already in the cloud stays.
      let gained = 0;
      for (const [q, base] of Object.entries(change.base.items)) {
        const c = cloudItems[q], m = myItems[q];
        if (m === undefined || same(c, m)) continue;
        const take = change.whole ? !c?.self_graded && m.self_graded : change.submit || same(c, base);
        if (!take) continue;
        items[q] = m;
        gained += (Number(m.score) || 0) - (Number(c?.score) || 0);
      }
      if (gained) {
        scores = same(items, myItems)
          ? Object.fromEntries(SCORE_FIELDS.map((f) => [f, round2(paper[f])]))
          : { subjective_score: round2(Number(row.subjective_score) + gained), total_score: round2(Number(row.total_score) + gained) };
      }
    } else {
      for (const [q, base] of Object.entries(change.base.items)) {
        if (myItems[q] !== undefined) items[q] = mergeAnswer(cloudItems[q], myItems[q], base, change, localIsNewer);
      }
      if (change.submit) {
        const all = new Set([...Object.keys(items), ...Object.keys(myItems)]);
        const marked = [...all].every((q) => sameAnswer(items[q], myItems[q])) ? paper : grade?.(items) || paper;
        items = { ...objOf(marked.item_results) };
        scores = Object.fromEntries(SCORE_FIELDS.map((f) => [f, round2(marked[f])]));
        write.status = "submitted";
        write.submitted_at = paper.submitted_at;
      }
    }
    if (!same(items, cloudItems)) write.item_results = items;
    for (const [f, v] of Object.entries(scores || {})) if (v !== round2(row[f])) write[f] = v;

    // Ink
    const cloudInk = objOf(row.strokes_by_question);
    const myInk = objOf(paper.strokes_by_question);
    let strokes = null;
    for (const [q, i] of Object.entries(change.ink)) {
      if (!myInk[q]) continue;
      const m = AM.mergeStrokes(strokesOf(cloudInk[q]), strokesOf(myInk[q]), i.base, i.tried);
      const pad = Math.max(Number(myInk[q].pad_height) || 0, m.sameAsLocal ? 0 : Number(cloudInk[q]?.pad_height) || 0) || 220;
      if (cloudInk[q] && m.sameAsCloud && pad === Number(cloudInk[q].pad_height)) continue;
      strokes = strokes || { ...cloudInk };
      strokes[q] = { ...myInk[q], strokes: m.strokes, pad_height: pad };
    }
    if (strokes) write.strokes_by_question = strokes;

    // The clock. Time spent here is added to the cloud's. When another device was running it during
    // the same minutes (both screens on), those minutes count once.
    if (!cloudIn) {
      const had = secondsOf(row.duration_seconds);
      let total = had;
      if (change.whole) total = Math.max(had, secondsOf(paper.duration_seconds));
      else if (change.seconds > 0) {
        const added = change.sent && change.sent.to === had && change.sent.to !== change.sent.from
          ? Math.max(0, change.seconds - (change.sent.to - change.sent.from)) // that save did arrive
          : change.seconds;
        const together = had !== change.baseSeconds && !(change.sent && change.sent.to === had) && AM.timeOf(row.updated_at) > change.from;
        total = together ? Math.max(had, change.baseSeconds + change.seconds) : had + added;
      }
      if (total !== had) {
        write.duration_seconds = total;
        const over = limitSeconds ? Math.max(0, total - limitSeconds) : secondsOf(paper.overtime_seconds);
        if (over !== secondsOf(row.overtime_seconds)) write.overtime_seconds = over;
      }
    }

    const out = { ...row, ...write };
    const outInk = objOf(out.strokes_by_question);
    const foreign = !same(objOf(out.item_results), myItems)
      || [...new Set([...Object.keys(outInk), ...Object.keys(myInk)])].some((q) => !sameInk(outInk[q], myInk[q]));
    return { insert: false, write, dropped: false, foreign };
  }

  function sameInk(a, b) {
    if (a === b) return true;
    const x = strokesOf(a), y = strokesOf(b);
    if (x.length !== y.length) return false;
    const keys = new Set(AM.strokeKeys(x));
    return AM.strokeKeys(y).every((k) => keys.has(k));
  }

  // The paper as this device should show it: the cloud's copy with the unsent change on top.
  function overlay(row, change, opts = {}) {
    if (!change) return row ? { ...row } : null;
    if (!row) return { ...change.paper };
    const p = plan(row, change, { late: true, ...opts });
    return { ...row, ...p.write };
  }

  window.ExamMerge = { remember, diff, join, fromOldQueueItem, plan, overlay, sameInk, sameAnswer };
})();
