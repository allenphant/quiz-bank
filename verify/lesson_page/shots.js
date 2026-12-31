/*
 * 截圖：node verify/lesson_page/shots.js <輸出資料夾> [<教學區.json> <題目.json>]
 * 用真正的 App 開每一份教學區（答案和步驟都打開），手機 390、iPad 直 820、iPad 橫 1180，淺色和深色。
 * Also reports anything wider than the page, formulas that failed and $ signs left over.
 * Without the two files it uses made_up.js. Real content stays outside the repo.
 */
const fs = require("fs"), path = require("path");
const { launch, sleep } = require("./browser.js");
const [out, lessonsFile, bankFile] = process.argv.slice(2);
const only = process.env.ONLY; // e.g. "390" or "820dark"
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

function tables() {
  if (!lessonsFile) return require("./made_up.js")();
  const bank = read(bankFile), t = {};
  for (const k of ["subjects", "chapters", "concept_rows", "questions"]) t[k] = bank[k].map((r) => ({ updated_at: "2026-01-01T00:00:00+00:00", ...r, is_active: true }));
  t.subjects.forEach((s) => { s.name = s.title; });
  t.chapters.forEach((c) => { c.checks = c.checks || []; c.overview = c.overview || []; });
  t.lessons = read(lessonsFile).lessons.map((l) => { const { id, row_id, subject_id, chapter_id, review_status, ...content } = l; return { id, row_id, subject_id, chapter_id, title: l.title, review_status, content, updated_at: "2026-01-01T00:00:00+00:00" }; });
  t.mock_exams = []; t.lesson_ink = [];
  return t;
}
(async () => {
  if (!out) throw new Error("要給輸出資料夾");
  fs.mkdirSync(out, { recursive: true });
  const p = await launch();
  p.world.tables = tables();
  const rows = p.world.tables.lessons.map((l) => l.row_id);
  let bad = 0;
  for (const [w, h] of [[390, 844], [820, 1180], [1180, 820]]) for (const dark of [false, true]) {
    const tag = `${w}${dark ? "深色" : ""}`;
    if (only && only !== `${w}${dark ? "dark" : ""}`) continue;
    await p.size(w, h, dark);
    await p.start({ device: { themeMode: dark ? "dark" : "light" } });
    await p.click(".enter-sub-btn"); await sleep(400);
    await p.shot(path.join(out, `入口1_章節卡_${tag}.png`));
    await p.click("[data-lesson-ch]"); await sleep(500);
    await p.shot(path.join(out, `入口2_單元清單_${tag}.png`));
    await p.eval(() => document.getElementById("closeDrawerBtn").click());
    await p.click(".enter-ch-btn"); await sleep(900);
    await p.shot(path.join(out, `入口3_做題頁_${tag}.png`));
    await p.click("#openDrawerBtn"); await sleep(500);
    await p.shot(path.join(out, `入口4_目錄_${tag}.png`));
    await p.click("#closeDrawerBtn"); await p.click("#wsBackBtn");
    for (const [i, row] of rows.entries()) {
      await p.click("[data-lesson-ch]"); await p.click(`[data-open-lesson="${row}"]`);
      await p.until("教學區", () => document.querySelector("#viewLesson.active .ls-page") && document.querySelector("#viewLesson .ls-canvas"));
      await sleep(400);
      if (i === 0) await p.shot(path.join(out, `教學區1_剛打開_${tag}.png`));
      await p.eval(async () => {
        document.querySelectorAll("#viewLesson [data-ls-fold]").forEach((b) => b.click());
        await document.fonts.ready;
        document.querySelectorAll("#viewLesson [data-ls-frame]").forEach((f) => { f.hidden = false; }); // every step at once
        dispatchEvent(new Event("resize"));
      });
      await sleep(500);
      const found = await p.eval(() => {
        const page = document.querySelector("#viewLesson .ls-page"), box = page.getBoundingClientRect(), list = [];
        if (document.documentElement.scrollWidth > innerWidth) list.push(`頁面寬 ${document.documentElement.scrollWidth}`);
        page.querySelectorAll("*").forEach((e) => {
          const r = e.getBoundingClientRect();
          if (!r.width || e.closest(".katex-mathml, canvas")) return;
          for (let a = e.parentElement; a && a !== page; a = a.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(a).overflowX)) return;
          if (r.right > box.right + 1 || r.left < box.left - 1) list.push(`超出 ${e.className?.baseVal ?? e.className}`.slice(0, 60));
          if (e.children.length === 0 && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== "inline") list.push(`被切 ${e.className}`.slice(0, 60));
        });
        const katex = page.querySelectorAll(".katex-error").length;
        if (katex) list.push(`公式錯誤 ${katex}`);
        const plain = page.cloneNode(true); plain.querySelectorAll(".katex, svg").forEach((x) => x.remove());
        if (plain.textContent.includes("$")) list.push("留下 $");
        const scroll = [...page.querySelectorAll("*")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 2).map((e) => `可左右滑 ${e.className} ${e.scrollWidth}/${e.clientWidth}`);
        return { bad: [...new Set(list)], scroll: [...new Set(scroll)] };
      });
      bad += found.bad.length;
      console.log(tag, `第 ${i + 1} 份`, found.bad.join("；") || "ok", found.scroll.join("；"));
      const height = await p.eval(() => { scrollTo(0, 0); return document.documentElement.scrollHeight; });
      // The whole page in pieces a person can read.
      const step = 1700;
      for (let n = 0; n * step < height; n++) {
        const r = await p.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: n * step, width: w, height: Math.min(step, height - n * step), scale: 1 } });
        fs.writeFileSync(path.join(out, `全頁_單元${i + 1}_${tag}_${n + 1}.png`), Buffer.from(r.data, "base64"));
      }
      if (w < 640 && i === 0) { await p.click("#lessonPaperBtn"); await sleep(400); await p.shot(path.join(out, `教學區2_手寫版面_${tag}.png`)); }
      const tops = await p.eval(() => { const z = document.querySelector("#viewLesson .ls-page").getBoundingClientRect(); return [...document.querySelectorAll("#viewLesson [data-ls-ink]")].map((e) => Math.round((e.getBoundingClientRect().top - z.top) * 792 / z.width)); });
      fs.writeFileSync(path.join(out, `位置_單元${i + 1}_${tag}.json`), JSON.stringify(tops));
      await p.click("#lessonBackBtn"); await sleep(250);
    }
  }
  await p.close();
  console.log(bad ? `${bad} 個要看` : "沒有超出或壞掉的公式");
})().catch((e) => { console.error(e); process.exit(1); });
