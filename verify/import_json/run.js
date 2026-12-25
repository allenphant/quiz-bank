// 匯入題庫 JSON：node verify/import_json/run.js [App 資料夾，預設是這個 repo]
// 新題照檔案放進去；重複匯入只換內容，發行狀態和開關不變；別的章節不會被說成「少了」。每一行都要是 OK。
const path = require("path");
const { Cloud, Device } = require("../stale_device/world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
let bad = 0;
const line = (name, ok, info = "") => { if (!ok) bad += 1; console.log(`${ok ? "OK " : "BAD"} ${name}${info !== "" ? `  ${info}` : ""}`); };

(async () => {
  const cloud = new Cloud();
  const put = (t, rows) => { cloud.tables[t] = rows.map((r) => ({ ...r, updated_at: cloud.now() })); };
  put("subjects", [{ id: "s", title: "S", is_active: true, sort_order: 1 }]);
  put("chapters", [{ id: "old", subject_id: "s", title: "舊章", is_active: true, sort_order: 1 }]);
  put("concept_rows", [{ id: "o1", chapter_id: "old", title: "舊組", is_active: true, sort_order: 1 }]);
  put("questions", [{ id: "a", subject_id: "s", chapter_id: "old", row_id: "o1", sort_order: 1, stem_html: "舊題", review_status: "published", is_active: true }]);
  put("mock_exams", []);
  const q = (id, stem, more = {}) => ({ id, subject_id: "s", chapter_id: "new", row_id: "n1", sort_order: 1, stem_html: stem, review_status: "draft", is_active: true, ...more });
  const file = (stem) => ({
    subjects: [{ id: "s", title: "S", is_active: true, sort_order: 1 }],
    chapters: [{ id: "new", subject_id: "s", title: "新章", is_active: false, sort_order: 2 }],
    concept_rows: [{ id: "n1", chapter_id: "new", title: "新組", is_active: false, sort_order: 1 }],
    questions: [q("b", stem), q("c", stem), q("d", stem)],
    mock_exams: [{ id: "p", subject_id: "s", chapter_id: "new", title: "新卷", is_active: false, sort_order: 1, sections: [{ items: [{ question_id: "b", points: 5 }] }] }]
  });
  const row = (t, id) => cloud.tables[t].find((r) => r.id === id);
  const d = new Device(cloud, "iPad", root);
  await d.start();
  const s = d.sync;
  s.profile = { ...(s.profile || {}), id: s.user?.id, role: "teacher", allowed_subjects: ["s"] };
  await s.loadCatalog(true);

  let r = await s.importSeedBundle(file("第一版"));
  line("第一次匯入：3 題都進來，都是試寫", ["b", "c", "d"].every((id) => row("questions", id)?.review_status === "draft") && r.updated === 0 && r.questions === 3);
  line("新章節和考卷沒有打開", row("chapters", "new").is_active === false && row("mock_exams", "p").is_active === false);
  line("原本的題目沒動，也不會被說成少了", row("questions", "a").review_status === "published" && r.staleQuestionIds.length === 0, r.staleQuestionIds.join());

  await s.setQuestionReview(["b", "c"], "published");
  await s.publishExam("p");
  cloud.update(row("questions", "c"), { is_active: false });
  line("（發行 2 題、打開考卷、下架 1 題）", row("chapters", "new").is_active && row("mock_exams", "p").is_active && row("questions", "b").review_status === "published");
  const over = s.importOverlap(file("x"));
  line("先數得出有幾題已經在題庫裡", over.questions.size === 3 && over.chapters.size === 1);

  r = await s.importSeedBundle(file("第二版"));
  line("重複匯入：題目換成新內容", ["b", "c", "d"].every((id) => row("questions", id).stem_html === "第二版") && r.updated === 3);
  line("已發行的還是已發行，試寫的還是試寫", row("questions", "b").review_status === "published" && row("questions", "d").review_status === "draft");
  line("下架的還是下架", row("questions", "c").is_active === false);
  line("打開的章節、組、考卷還是打開", row("chapters", "new").is_active && row("concept_rows", "n1").is_active && row("mock_exams", "p").is_active);

  const part = file("第三版"); part.questions = [q("b", "第三版"), (() => { const x = q("e", "沒寫狀態"); delete x.review_status; return x; })()];
  r = await s.importSeedBundle(part);
  line("檔案少了這一章的題目：會列出來問", r.staleQuestionIds.join() === "d", r.staleQuestionIds.join());
  line("沒寫發行狀態的題目：交給資料庫的預設值，不會寫成空的", row("questions", "e") && !("review_status" in row("questions", "e")));
  console.log(bad ? `有 ${bad} 項不對` : "全部 OK");
  process.exit(bad ? 1 : 0);
})();
