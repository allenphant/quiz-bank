// 模擬考卷會不會被另一台的舊資料蓋掉：node verify/stale_device/exam.js [App 資料夾]
// 兩台裝置、同一份考卷、一個假雲端，跑的是 App 真正的同步程式。每一行都要是 OK（約 3 秒）。
// 想看修好以前的樣子：git worktree add /tmp/old bfea7d6 && node verify/stale_device/exam.js /tmp/old
const path = require("path");
const { Cloud, Device, sleep } = require("./world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
const inkIn = (r, q) => (r?.strokes_by_question?.[q]?.strokes || []).map((s) => s.color).sort().join("");
const sel = (r, q) => (r?.item_results?.[q]?.selected || []).join("");
const brief = (r) => r && `${r.status} ${["e1", "e2", "e3"].map((q) => sel(r, q) || "-").join("/")} sub=${JSON.stringify(r.item_results.e4?.sub_selected || {})} 分數=${r.objective_score}+${r.subjective_score}=${r.total_score} 時間=${r.duration_seconds} ink=${["e1", "e2", "e3", "e4"].map((q) => inkIn(r, q) || "-").join("/")}`;

// Both devices have the paper open with e1 = B, ink "a" on e1 and 30 seconds on the clock.
async function both() {
  const cloud = new Cloud();
  const ipad = new Device(cloud, "iPad", root), phone = new Device(cloud, "phone", root);
  await ipad.start(); await phone.start();
  ipad.startPaper(); await sleep(20); ipad.choose("e1", "B"); ipad.write("e1", "a"); ipad.clock(30); await ipad.syncNow();
  await phone.openPaper();
  return { cloud, ipad, phone, row: () => cloud.paper() };
}

const cases = {
  "1 手機開著舊考卷，計時存檔": async () => {
    const { ipad, phone, row } = await both();
    ipad.choose("e2", "B"); ipad.write("e2", "b"); ipad.clock(60); await ipad.syncNow();
    phone.clock(15); await phone.syncNow();
    const r = row();
    return [sel(r, "e1") === "B" && sel(r, "e2") === "B" && inkIn(r, "e2") === "b" && r.duration_seconds >= 90, brief(r)];
  },
  "2 手機開著舊考卷，選了別題": async () => {
    const { ipad, phone, row } = await both();
    ipad.choose("e2", "B"); ipad.write("e2", "b"); await ipad.syncNow();
    phone.choose("e3", "D"); await phone.syncNow();
    const r = row();
    return [sel(r, "e2") === "B" && sel(r, "e3") === "D" && inkIn(r, "e2") === "b", brief(r)];
  },
  "3 同一題兩台都寫了筆跡": async () => {
    const { ipad, phone, row } = await both();
    ipad.write("e1", "b"); await ipad.syncNow();
    phone.write("e1", "c"); await phone.syncNow();
    return [inkIn(row(), "e1") === "abc", brief(row())];
  },
  "4 非選小題兩台各選一格": async () => {
    const { ipad, phone, row } = await both();
    ipad.chooseSub("e4", "1", "A"); await ipad.syncNow();
    phone.chooseSub("e4", "2", "C"); await phone.syncNow();
    const s = row().item_results.e4?.sub_selected || {};
    return [s["1"] === "A" && s["2"] === "C", brief(row())];
  },
  "5 手機離線存的舊考卷，之後才上傳": async () => {
    const { ipad, phone, row } = await both();
    phone.setOnline(false); phone.clock(15); phone.choose("e3", "C"); await sleep(40); phone.kill();
    ipad.choose("e1", "C"); ipad.choose("e2", "B"); ipad.write("e2", "b"); ipad.clock(30); await ipad.syncNow();
    phone.setOnline(true); await phone.start(); await phone.syncNow();
    const r = row();
    return [sel(r, "e1") === "C" && sel(r, "e2") === "B" && sel(r, "e3") === "C" && inkIn(r, "e2") === "b" && phone.sync.pendingCount === 0, brief(r)];
  },
  "6 離線時改的同一題，比另一台後來改的舊": async () => {
    const { ipad, phone, row } = await both();
    phone.setOnline(false); phone.choose("e1", "D"); await sleep(40); phone.kill();
    ipad.choose("e1", "C"); await ipad.syncNow();
    phone.setOnline(true); await phone.start(); await phone.syncNow();
    return [sel(row(), "e1") === "C", brief(row())];
  },
  "7 iPad 交卷後，手機那份舊的還開著": async () => {
    const { cloud, ipad, phone, row } = await both();
    ipad.choose("e2", "B"); ipad.choose("e3", "B"); await ipad.handIn(); await ipad.syncNow();
    const before = JSON.stringify(row().item_results);
    phone.clock(15); phone.choose("e2", "A"); phone.write("e2", "x"); await phone.syncNow();
    const r = row();
    return [r.status === "submitted" && JSON.stringify(r.item_results) === before && r.total_score === 60 && inkIn(r, "e2") === "" && cloud.handedIn.length === 1 && phone.reopenHandedIn, brief(r)];
  },
  "8 iPad 交卷後，手機用舊的那份又交一次": async () => {
    const { cloud, ipad, phone, row } = await both();
    ipad.choose("e2", "B"); ipad.choose("e3", "B"); await ipad.handIn(); await ipad.syncNow(); ipad.scoreSelf("e4", 30); await ipad.syncNow();
    await phone.handIn(); await phone.syncNow();
    const r = row();
    return [r.total_score === 90 && sel(r, "e3") === "B" && cloud.handedIn.length === 1, brief(r)];
  },
  "9 手機離線時交舊的那份，iPad 之後寫完交卷": async () => {
    const { cloud, ipad, phone, row } = await both();
    phone.setOnline(false); await phone.handIn(); await sleep(40); phone.kill();
    ipad.choose("e2", "B"); ipad.choose("e3", "B"); await ipad.handIn(); await ipad.syncNow(); ipad.scoreSelf("e4", 30); await ipad.syncNow();
    phone.setOnline(true); await phone.start(); await phone.syncNow();
    const r = row();
    return [r.total_score === 90 && sel(r, "e3") === "B" && cloud.handedIn.length === 1 && phone.sync.pendingCount === 0, brief(r)];
  },
  "10 手機開著舊考卷直接交卷：要連 iPad 寫的一起交": async () => {
    const { cloud, ipad, phone, row } = await both();
    ipad.choose("e2", "B"); ipad.choose("e3", "B"); ipad.write("e4", "w"); await ipad.syncNow();
    await phone.handIn(); await phone.syncNow();
    const r = row();
    return [r.status === "submitted" && r.total_score === 60 && inkIn(r, "e4") === "w" && cloud.handedIn.length === 1 && cloud.handedIn[0].total_score === 60, brief(r)];
  },
  "11 同上，但交卷前沒來得及問雲端（離線交卷）": async () => {
    const { cloud, ipad, phone, row } = await both();
    phone.setOnline(false); phone.choose("e3", "B"); await phone.handIn(); await sleep(40); phone.kill();
    ipad.choose("e2", "B"); ipad.write("e4", "w"); await ipad.syncNow();
    phone.setOnline(true); await phone.start(); await phone.syncNow();
    const r = row();
    return [r.status === "submitted" && r.total_score === 60 && sel(r, "e2") === "B" && r.item_results.e2.is_correct === true && inkIn(r, "e4") === "w" && cloud.handedIn[0].total_score === 60, brief(r)];
  },
  "12 交卷後，另一台的舊畫面自評和寫筆跡": async () => {
    const { ipad, phone, row } = await both();
    await ipad.handIn(); await ipad.syncNow();
    await phone.openPaper();
    ipad.scoreSelf("e4", 30); ipad.write("e1", "b"); await ipad.syncNow();
    phone.write("e2", "c"); await phone.syncNow();
    const r = row();
    return [r.subjective_score === 30 && r.total_score === 50 && r.item_results.e4.score === 30 && inkIn(r, "e1") === "ab" && inkIn(r, "e2") === "c", brief(r)];
  },
  "13 一般流程：寫、改、擦、交卷、自評、改分數": async () => {
    const { cloud, ipad, row } = await both();
    ipad.choose("e2", "A"); ipad.write("e2", "b", "c"); await sleep(50); ipad.choose("e2", "B"); ipad.clock(45);
    ipad.paper.strokes_by_question.e2 = { strokes: ipad.paper.strokes_by_question.e2.strokes.slice(1), pad_height: 220 }; ipad.savePaper();
    ipad.leavePaper(); await ipad.syncNow();
    await ipad.openPaper(); await ipad.handIn(); ipad.scoreSelf("e4", 20); await sleep(50); ipad.scoreSelf("e4", 40); await ipad.syncNow();
    const r = row();
    return [r.status === "submitted" && r.objective_score === 40 && r.total_score === 80 && inkIn(r, "e2") === "c" && r.duration_seconds === 75
      && cloud.handedIn.length === 1 && cloud.tables.mock_exam_sessions.length === 1 && ipad.sync.pendingCount === 0, brief(r)];
  },
  "14 整份離線寫、離線交卷、重開後上傳": async () => {
    const cloud = new Cloud(), ipad = new Device(cloud, "iPad", root);
    await ipad.start(); ipad.setOnline(false);
    ipad.startPaper(); ipad.choose("e1", "B"); ipad.write("e1", "a"); ipad.clock(30); await sleep(40); ipad.kill();
    await ipad.start(); await ipad.openPaper(); ipad.choose("e2", "B"); ipad.write("e1", "b"); await ipad.handIn(); await sleep(40); ipad.kill();
    ipad.setOnline(true); await ipad.start(); await ipad.syncNow();
    const r = cloud.paper();
    return [r?.status === "submitted" && r.total_score === 40 && inkIn(r, "e1") === "ab" && r.duration_seconds === 30 && ipad.sync.pendingCount === 0 && cloud.handedIn.length === 1, brief(r)];
  },
  "15 交卷時雲端收到了但回應沒傳回來": async () => {
    const { cloud, ipad, row } = await both();
    ipad.choose("e2", "B"); await ipad.syncNow();
    ipad.net.loseNextAnswer = true; await ipad.handIn(); await sleep(30); ipad.scoreSelf("e4", 40); await ipad.syncNow();
    const r = row();
    return [r.status === "submitted" && r.total_score === 80 && cloud.handedIn.length === 1 && ipad.sync.pendingCount === 0, brief(r)];
  },
  "16 兩台同時開著，時間不能加倍": async () => {
    const { ipad, phone, row } = await both();
    for (let i = 0; i < 4; i++) { ipad.clock(15); phone.clock(15); await sleep(90); }
    await Promise.all([ipad.syncNow(), phone.syncNow()]);
    const d = row().duration_seconds;
    return [d >= 90 && d <= 105, brief(row())];
  },
  "17 舊版 App 留在平板裡的整份舊考卷": async () => {
    const { cloud, ipad, phone, row } = await both();
    const { id, updated_at, teacher_strokes_by_question, ...old } = cloud.paper();
    await phone.sync.store.putPendingExamSession("u1", "p1", { ...old, duration_seconds: 45 }); phone.kill();
    await sleep(5); ipad.choose("e1", "C"); ipad.choose("e2", "B"); ipad.write("e2", "b"); await ipad.syncNow();
    await phone.start(); await phone.syncNow();
    const r = row();
    return [sel(r, "e1") === "C" && sel(r, "e2") === "B" && inkIn(r, "e1") === "a" && inkIn(r, "e2") === "b" && phone.sync.pendingCount === 0, brief(r)];
  },
  "19 另一台的筆跡還沒畫出來就繼續寫，不能當成擦掉": async () => {
    const { ipad, phone, row } = await both();
    ipad.write("e1", "b"); ipad.write("e4", "w"); await ipad.syncNow();
    phone.clock(15); await phone.syncNow(); // 手機這時才知道有新筆跡，畫面還沒換
    phone.write("e1", "c"); phone.write("e4", "v"); await phone.syncNow();
    phone.redraw?.(); phone.write("e1", "d");
    phone.paper.strokes_by_question.e4 = { strokes: phone.paper.strokes_by_question.e4.strokes.filter((s) => s.color !== "w"), pad_height: 220 }; phone.savePaper();
    await phone.syncNow();
    return [inkIn(row(), "e1") === "abcd" && inkIn(row(), "e4") === "v", brief(row())];
  },
  "18 計時存檔只送時間": async () => {
    const { cloud, ipad } = await both();
    cloud.log.length = 0; ipad.clock(15); await ipad.syncNow();
    const sent = cloud.log.map((x) => x.keys.join()).join(" ; ");
    return [sent === "duration_seconds", "送出的欄位：" + sent];
  }
};

(async () => {
  let bad = 0;
  const only = process.argv[3];
  const results = await Promise.all(Object.entries(cases).filter(([n]) => !only || n.startsWith(only + " ")).map(async ([name, fn]) => {
    try { return [name, ...(await fn())]; } catch (e) { return [name, false, "ERROR " + (e?.stack || e)]; }
  }));
  for (const [name, ok, text] of results) {
    if (!ok) bad++;
    console.log(`${ok ? "OK  " : "FAIL"} ${name}\n       ${text}`);
  }
  console.log(bad ? `\n${bad} / ${results.length} 項沒過` : `\n${results.length} 項全部通過`);
  process.exit(bad ? 1 : 0);
})();
