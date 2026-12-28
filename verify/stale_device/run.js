// 換裝置會不會蓋掉作答的模擬：node verify/stale_device/run.js [App 資料夾，預設是這個 repo]
// 兩台裝置、同一個帳號、一個假雲端，跑的是 App 真正的同步程式。每一行都要是 OK（約 3 秒）。
// 想看修好以前的樣子：git worktree add /tmp/old c93d729 && node verify/stale_device/run.js /tmp/old
const path = require("path");
const { Cloud, Device, UID, inkOf, sleep } = require("./world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const Q = { id: "q1", subject_id: "s", chapter_id: "c" };
const brief = (r) => r && `${JSON.stringify(r.selected_options)} revealed=${r.is_revealed} correct=${r.is_correct} n=${r.attempt_count} solve=${r.solve_seconds} review=${r.review_seconds} ink="${inkOf(r)}" ${r.review_status}`;

async function pair() {
  const cloud = new Cloud();
  const ipad = new Device(cloud, "iPad", root), phone = new Device(cloud, "phone", root);
  await phone.start(); await ipad.start();
  return { cloud, ipad, phone, row: () => cloud.attempt(UID, Q.id), revs: () => cloud.tables.attempt_revisions };
}
// iPad answers the question the evening before: ink, option B, checked (right), some review time.
async function answerOn(d, { letters = ["B"], ok = true, ink = "ab" } = {}) {
  await d.open(Q);
  d.draw(Q, ...ink); d.tick(Q, 40); d.pick(Q, letters);
  await d.reveal(Q, ok); d.tick(Q, 20);
  await d.syncNow();
}

const cases = {
  "1 手機用舊資料開題目，計時存檔（12/24 早上那次）": async () => {
    const { ipad, phone, row } = await pair();
    await answerOn(ipad);
    await phone.start({ fast: true });
    phone.tick(Q); await sleep(80); phone.tick(Q, 7); await sleep(80);
    await phone.finishFastStart(); await phone.syncNow();
    const r = row();
    return [r.is_revealed && r.is_correct === true && r.selected_options[0] === "B" && inkOf(r) === "ab" && r.solve_seconds + r.review_seconds === 82
      && (!phone.sync.refreshAttempts || phone.att(Q).is_revealed), brief(r)];
  },
  "2 手機用舊資料點了別的選項": async () => {
    const { ipad, phone, row } = await pair();
    await answerOn(ipad);
    await phone.start({ fast: true });
    phone.pick(Q, ["D"]); await phone.syncNow();
    return [row().is_revealed && row().selected_options[0] === "B", brief(row())];
  },
  "3 手機用舊資料直接核對（答錯）": async () => {
    const { ipad, phone, row } = await pair();
    await answerOn(ipad);
    await phone.start({ fast: true });
    phone.pick(Q, ["D"]); await phone.reveal(Q, false); await phone.syncNow();
    const r = row();
    return [r.is_correct === true && r.selected_options[0] === "B" && r.review_status === "none", brief(r)];
  },
  "4 放在背景很久的分頁回來繼續計時": async () => {
    const { ipad, phone, row } = await pair();
    await phone.open(Q); phone.tick(Q); await phone.syncNow();
    await answerOn(ipad);
    phone.tick(Q); await phone.syncNow();
    const r = row();
    return [r.is_revealed && r.is_correct === true && r.selected_options[0] === "B" && r.solve_seconds === 70, brief(r)];
  },
  "5 離線時存的計時，隔天才上傳": async () => {
    const { ipad, phone, row } = await pair();
    phone.setOnline(false); phone.tick(Q); await sleep(60); phone.kill();
    await answerOn(ipad);
    phone.setOnline(true); await phone.start(); await phone.syncNow();
    const r = row();
    return [r.is_revealed && r.selected_options[0] === "B" && inkOf(r) === "ab" && r.solve_seconds === 55, brief(r)];
  },
  "6 離線時選的答案，比另一台核對過的舊": async () => {
    const { ipad, phone, row } = await pair();
    phone.setOnline(false); phone.pick(Q, ["D"]); await sleep(60);
    await answerOn(ipad);
    phone.setOnline(true); await phone.syncNow();
    return [row().is_revealed && row().selected_options[0] === "B", brief(row())];
  },
  "7 舊筆跡上再寫一筆：兩台的筆跡都要在": async () => {
    const { ipad, phone, row } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    ipad.draw(Q, "b"); await ipad.syncNow();
    phone.draw(Q, "c"); await phone.syncNow();
    return [inkOf(row()).split("").sort().join("") === "abc", brief(row())];
  },
  "8 這台擦掉的筆跡不會被另一台帶回來": async () => {
    const { ipad, phone, row } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a", "b"); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    ipad.draw(Q, "c"); await ipad.syncNow();
    phone.erase(Q, "a"); await phone.syncNow();
    ipad.draw(Q, "d"); await ipad.syncNow();
    return [inkOf(row()).split("").sort().join("") === "bcd", brief(row())];
  },
  "9 離線寫的筆跡，另一台也寫過：都要在": async () => {
    const { ipad, phone, row } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); await ipad.syncNow();
    ipad.setOnline(false); ipad.draw(Q, "b"); await sleep(60); ipad.kill();
    await phone.start(); await phone.open(Q); phone.draw(Q, "c"); await phone.syncNow();
    ipad.setOnline(true); await ipad.start(); await ipad.syncNow();
    return [inkOf(row()).split("").sort().join("") === "abc", brief(row())];
  },
  "10 一般作答照常存（選、改選、核對、加星、擦掉）": async () => {
    const { ipad, row, cloud } = await pair();
    await ipad.open(Q);
    ipad.draw(Q, "a", "b"); ipad.pick(Q, ["A"]); await sleep(50); ipad.pick(Q, ["C"]); ipad.erase(Q, "a");
    const savedAt = await ipad.reveal(Q, false); ipad.tick(Q, 9); await ipad.syncNow();
    await ipad.star(Q, false); await ipad.syncNow();
    const r = row();
    return [savedAt && r.selected_options[0] === "C" && r.is_revealed && r.is_correct === false && r.review_status === "dismissed" && !r.bookmarked
      && inkOf(r) === "b" && r.review_seconds === 9 && cloud.tables.question_attempts.length === 1, brief(r)];
  },
  "11 離線一般作答，關掉 App 再開後上傳": async () => {
    const { ipad, row } = await pair();
    await ipad.open(Q);
    ipad.setOnline(false);
    ipad.draw(Q, "a"); ipad.pick(Q, ["C"]); ipad.tick(Q, 30); await sleep(40); ipad.kill();
    await ipad.start(); await ipad.open(Q); ipad.draw(Q, "b"); ipad.reveal(Q, true); await sleep(40); ipad.kill();
    ipad.setOnline(true); await ipad.start(); await ipad.syncNow();
    const r = row();
    return [r.selected_options[0] === "C" && r.is_correct === true && inkOf(r) === "ab" && r.solve_seconds === 30 && ipad.sync.pendingCount === 0, brief(r)];
  },
  "12 開新空白重練": async () => {
    const { ipad, row, revs } = await pair();
    await answerOn(ipad);
    await ipad.retry(Q); await ipad.syncNow();
    const mid = row();
    ipad.draw(Q, "z"); ipad.pick(Q, ["A"]); await ipad.syncNow();
    const r = row(), v = revs();
    return [mid.attempt_count === 2 && !mid.is_revealed && inkOf(mid) === "" && v.length === 1 && inkOf(v[0]) === "ab" && v[0].is_correct === true
      && r.selected_options[0] === "A" && inkOf(r) === "z" && !r.is_revealed, brief(r) + ` revs=${v.map(inkOf)}`];
  },
  "13 離線開新空白重練": async () => {
    const { ipad, row, revs } = await pair();
    await answerOn(ipad);
    ipad.setOnline(false);
    await ipad.retry(Q); ipad.draw(Q, "z"); ipad.pick(Q, ["A"]); await sleep(60); ipad.kill();
    ipad.setOnline(true); await ipad.start(); await ipad.syncNow();
    const r = row(), v = revs();
    return [r.attempt_count === 2 && inkOf(r) === "z" && r.selected_options[0] === "A" && v.length === 1 && inkOf(v[0]) === "ab", brief(r) + ` revs=${v.map(inkOf)}`];
  },
  "14 手機用舊資料按重練：封存的是較新的作答": async () => {
    const { ipad, phone, row, revs } = await pair();
    await phone.open(Q);
    await answerOn(ipad);
    await phone.retry(Q); await phone.syncNow();
    const r = row(), v = revs();
    return [r.attempt_count === 2 && !r.is_revealed && v.length === 1 && inkOf(v[0]) === "ab" && v[0].is_correct === true && v[0].selected_options[0] === "B", brief(r) + ` revs=${v.map((x) => inkOf(x) + x.is_correct)}`];
  },
  "15 另一台已開新頁重練：舊頁的計時和筆跡不能蓋掉新頁": async () => {
    const { ipad, phone, row, revs } = await pair();
    await answerOn(ipad);
    await phone.start(); await phone.open(Q);
    await ipad.retry(Q); ipad.draw(Q, "z"); await ipad.syncNow();
    phone.tick(Q); phone.draw(Q, "q"); await phone.syncNow();
    const r = row();
    return [r.attempt_count === 2 && inkOf(r) === "z" && !r.is_revealed && inkOf(revs()[0]) === "ab", brief(r)];
  },
  "16 離線重練，同時另一台把第 1 次寫完：兩份都要留著": async () => {
    const { ipad, phone, row, revs } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); ipad.pick(Q, ["A"]); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    ipad.setOnline(false); await ipad.retry(Q); ipad.draw(Q, "z"); await sleep(60);
    phone.draw(Q, "p"); phone.pick(Q, ["B"]); await phone.reveal(Q, true); await phone.syncNow();
    ipad.setOnline(true); await ipad.syncNow();
    const all = [inkOf(row()), ...revs().map(inkOf)].join("|");
    return [inkOf(row()) === "z" && !row().is_revealed && revs().some((v) => v.is_correct === true && v.selected_options[0] === "B" && inkOf(v).includes("p")), brief(row()) + ` revs=${all}`];
  },
  "17 兩台都離線重練同一題：兩份舊筆跡都要封存": async () => {
    const { ipad, phone, row, revs } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    ipad.setOnline(false); phone.setOnline(false);
    ipad.draw(Q, "i"); await ipad.retry(Q); await sleep(5); phone.draw(Q, "p"); await phone.retry(Q); await sleep(60);
    ipad.setOnline(true); await ipad.syncNow(); phone.setOnline(true); await phone.syncNow();
    const v = revs().map(inkOf).sort().join("|");
    return [v === "ai|ap" && row().attempt_count >= 2, brief(row()) + ` revs=${v}`];
  },
  "18 雲端收到了但回應沒傳回來：再送一次結果一樣": async () => {
    const { ipad, row } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); ipad.pick(Q, ["B"]); await ipad.syncNow();
    ipad.net.loseNextAnswer = true;
    ipad.att(Q).is_revealed = true; await ipad.save(Q, { immediate: true });
    ipad.draw(Q, "b"); await ipad.grade(Q, true); await ipad.syncNow();
    const r = row();
    return [r.is_revealed && r.is_correct === true && inkOf(r) === "ab", brief(r)];
  },
  "19 舊版 App 留在平板裡的空白計時存檔": async () => {
    const { ipad, phone, row } = await pair();
    const { blank } = { blank: { user_id: UID, ...Q, question_id: Q.id, selected_options: [], self_checks: [false, false, false, false], is_revealed: false, is_correct: null, bookmarked: false, review_status: "none", attempt_count: 1, solve_seconds: 15, review_seconds: 0, opened_concept: false, opened_hint: false } };
    delete blank.id;
    await phone.sync.store.putPendingAttempt(UID, Q.id, blank); phone.kill();
    await answerOn(ipad);
    await phone.start(); await phone.syncNow();
    return [row().is_revealed && row().selected_options[0] === "B" && inkOf(row()) === "ab", brief(row())];
  },
  "21 離線重練，同時另一台只在舊頁加了筆跡：那些筆跡要留著": async () => {
    const { ipad, phone, row, revs } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    ipad.setOnline(false); await ipad.retry(Q); ipad.draw(Q, "z"); await sleep(60);
    phone.draw(Q, "p"); await phone.syncNow();
    ipad.setOnline(true); await ipad.syncNow();
    return [inkOf(row()) === "z" && revs().some((v) => inkOf(v).includes("p")), brief(row()) + ` revs=${revs().map(inkOf)}`];
  },
  "22 兩台同時線上，一直輪流存同一題": async () => {
    const { ipad, phone, row } = await pair();
    await ipad.open(Q); await phone.open(Q);
    for (let i = 0; i < 6; i++) { ipad.draw(Q, "abcdef"[i]); phone.draw(Q, "ghijkl"[i]); ipad.tick(Q, 1); phone.tick(Q, 1); await sleep(45); }
    await Promise.all([ipad.syncNow(), phone.syncNow()]);
    return [inkOf(row()).split("").sort().join("") === "abcdefghijkl" && row().solve_seconds === 12, brief(row())];
  },
  "23 計時存檔不帶作答欄位": async () => {
    const { ipad, cloud } = await pair();
    await answerOn(ipad); cloud.log.length = 0;
    ipad.tick(Q, 15); await ipad.syncNow();
    const sent = cloud.log.map((x) => x.keys.join()).join(" ; ");
    return [sent === "review_seconds", "送出的欄位：" + sent];
  },
  "24 清除整題（連基礎觀念、解題思路）：重開、舊的那台存檔都不會跑回來，復原會存回去": async () => {
    const { ipad, phone, row } = await pair();
    const on = (name, layer) => ({ tool: "pen", color: name, width: 2, ...(layer ? { layer } : {}), pts: [{ nx: 0.1, y: 10, p: 0.5 }, { nx: 0.2, y: 20, p: 0.5 }] });
    const all = [on("a"), on("s", "sol"), on("r", "assist_bar"), on("c", "concept"), on("h", "hint")];
    await ipad.open(Q); ipad.ink(Q, all); await ipad.syncNow();
    await phone.start(); await phone.open(Q);
    const before = inkOf(row());
    // js/canvas.js clearTogether saves after each area it clears
    let left = all;
    for (const layer of [undefined, "assist_bar", "concept", "hint"]) { left = left.filter((s) => s.layer !== layer); ipad.ink(Q, left); }
    await ipad.syncNow();
    phone.tick(Q); await phone.syncNow();
    phone.ink(Q, [...phone.att(Q).strokes, on("p")]); await phone.syncNow();
    await ipad.start(); await ipad.open(Q);
    const cleared = inkOf(ipad.att(Q));
    ipad.ink(Q, [...ipad.att(Q).strokes, ...all.filter((s) => s.layer !== "sol")]); await ipad.syncNow();
    const back = inkOf(row()).split("").sort().join("");
    return [before === "asrch" && cleared === "sp" && back === "achprs", `${before} → 清除後重開 ${cleared} → 復原後 ${back}`];
  },
  "20 手機自己後來重新作答（資料是新的）照常存": async () => {
    const { ipad, phone, row } = await pair();
    await ipad.open(Q); ipad.draw(Q, "a"); ipad.pick(Q, ["A"]); await ipad.syncNow();
    await phone.start(); await phone.open(Q); phone.pick(Q, ["C"]); await phone.reveal(Q, true); await phone.syncNow();
    return [row().selected_options[0] === "C" && row().is_correct === true && inkOf(row()) === "a", brief(row())];
  }
};

(async () => {
  let bad = 0;
  const only = process.argv[3];
  // Every case has its own cloud and devices, so they can run side by side.
  const results = await Promise.all(Object.entries(cases).filter(([n]) => !only || n.startsWith(only + " ")).map(async ([name, fn]) => {
    try { return [name, ...(await fn())]; } catch (e) { return [name, false, "ERROR " + (e?.stack || e)]; }
  }));
  for (const [name, ok, text] of results) {
    if (!ok) bad++;
    console.log(`${ok ? "OK  " : "FAIL"} ${name}\n       ${text}`);
  }
  console.log(bad ? `\n${bad} / ${Object.keys(cases).length} 項沒過` : `\n${Object.keys(cases).length} 項全部通過`);
  process.exit(bad ? 1 : 0);
})();
