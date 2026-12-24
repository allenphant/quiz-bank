// 還沒打開的章節、觀念組、考卷：node verify/draft_places/run.js [App 資料夾，預設是這個 repo]
// 老師看得到、能試寫；學生（和老師看學員時）看不到；發行時一起打開，復原時一起收回。備用章節永遠不列。
const path = require("path");
const { Cloud, Device } = require("../stale_device/world.js");
const root = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
let bad = 0;
const line = (name, ok, info = "") => { if (!ok) bad += 1; console.log(`${ok ? "OK " : "BAD"} ${name}${info !== "" ? `  ${info}` : ""}`); };

(async () => {
  const cloud = new Cloud();
  const put = (t, rows) => { cloud.tables[t] = rows.map((r) => ({ ...r, updated_at: cloud.now() })); };
  const q = (id, ch, row, status = "draft", more = {}) => ({ id, subject_id: "s", chapter_id: ch, row_id: row, sort_order: 1, stem_html: id, review_status: status, is_active: true, ...more });
  const paper = (id, ids, more = {}) => ({ id, subject_id: "s", chapter_id: "new", title: "卷 " + id, is_active: false, sort_order: 1, sections: [{ items: ids.map((x) => ({ question_id: x, points: 5 })) }], ...more });
  const reset = () => {
    put("subjects", [{ id: "s", title: "S", is_active: true, sort_order: 1 }]);
    put("chapters", [["old", true], ["new", false], ["empty", false], ["chem_spare", false]].map(([id, on], i) => ({ id, subject_id: "s", title: "章 " + id, is_active: on, sort_order: i })));
    put("concept_rows", [["o1", "old", true], ["o2", "old", false], ["n1", "new", false], ["n2", "new", false], ["sp", "chem_spare", false]].map(([id, ch, on], i) => ({ id, chapter_id: ch, title: "組 " + id, is_active: on, sort_order: i })));
    put("questions", [q("a", "old", "o1", "published"), q("b", "old", "o2"), q("c", "new", "n1"), q("d", "new", "n2"), q("e", "new", "n2", "draft", { is_exam_only: true }), q("x", "chem_spare", "sp")]);
    put("mock_exams", [paper("p1", ["c", "e"]), paper("p2", ["e"]), paper("p3", ["a"], { chapter_id: "old" }), paper("open", ["a"], { chapter_id: "old", is_active: true })]);
  };
  const on = (t) => cloud.tables[t].filter((r) => r.is_active).map((r) => r.id).join(" ");
  const live = () => cloud.tables.questions.filter((r) => r.review_status === "published").map((r) => r.id).join(" ");
  const d = new Device(cloud, "iPad", root);
  await d.start();
  const s = d.sync;
  const as = async (role) => { s.profile = { ...(s.profile || {}), id: s.user?.id, role, allowed_subjects: ["s"] }; s.viewingStudentId = null; await s.loadCatalog(true); };
  const sub = () => s.catalog.bySubjectId.get("s");
  const chs = () => s.visibleChapters(sub()).map((c) => c.id).join(" ");
  const papers = () => s.getVisibleMockExams().map((e) => e.id).join(" ");

  reset(); await as("teacher");
  line("老師：看得到還沒打開、有題目的章節；空的和備用的不列", chs() === "old new", chs());
  line("老師：看得到還沒打開的考卷", papers() === "p1 p2 p3 open", papers());
  line("老師：篩選和統計不含備用題", !s.catalog.activeQuestions.some((r) => r.id === "x") && !s.catalog.allActiveQuestions.some((r) => r.id === "x") && s.catalog.byQuestionId.has("x"));
  s.viewingStudentId = "stu"; s.students = [{ id: "stu", allowed_subjects: ["s"] }];
  line("老師看學員時：跟學生看到的一樣", chs() === "old" && papers() === "open", `${chs()} | ${papers()}`);
  await as("student");
  line("學生：只有打開的章節和考卷", chs() === "old" && papers() === "open", `${chs()} | ${papers()}`);

  // 發行一組 → 章節和那組一起打開；考卷不會被帶出去
  reset(); await as("teacher");
  await s.setQuestionReview(["c"], "published");
  line("發行一組：章節和那組一起打開，別組和考卷不動", on("chapters") === "old new" && on("concept_rows") === "o1 n1" && on("mock_exams") === "open", `${on("chapters")} | ${on("concept_rows")} | ${on("mock_exams")}`);
  line("提示有寫清楚", s.openedPlacesNote() === "；「章 new」這章、「組 n1」這組也打開給學生了", s.openedPlacesNote());
  await s.publishUndoAction(["c"], null)();
  line("復原：全部收回", on("chapters") === "old" && on("concept_rows") === "o1" && live() === "a", `${on("chapters")} | ${on("concept_rows")} | ${live()}`);

  // 整章發行 → 題目到齊的考卷一起打開
  reset(); await as("teacher");
  await s.setQuestionReview(s.chapterTrialQuestions("new").map((r) => r.id), "published", "", { openExams: true });
  line("整章發行：章節、各組、題目到齊的考卷都打開，別章的考卷不動", on("chapters") === "old new" && on("concept_rows") === "o1 n1 n2" && on("mock_exams") === "p1 p2 open", `${on("chapters")} | ${on("concept_rows")} | ${on("mock_exams")}`);
  await s.publishUndoAction(["c", "d", "e"], null)();
  line("整章復原：考卷、章節、各組都收回", on("chapters") === "old" && on("concept_rows") === "o1" && on("mock_exams") === "open" && live() === "a");

  // 整份考卷
  reset(); await as("teacher");
  let r = await s.publishExam("p2");
  line("整份發行（考卷專用題）：只打開考卷，不打開章節", on("mock_exams") === "p2 open" && on("chapters") === "old" && live() === "a e" && r.published === 1, `${on("mock_exams")} | ${on("chapters")}`);
  await s.publishUndoAction(["e"], null)();
  line("整份復原", on("mock_exams") === "open" && live() === "a");
  r = await s.publishExam("p3");
  line("題目本來就發行的考卷：直接打開，題目不動", on("mock_exams") === "p3 open" && r.published === 0 && live() === "a", s.examPublishToast(r));
  await s.publishUndoAction([], null)();
  line("直接打開的考卷也能復原", on("mock_exams") === "open" && live() === "a");
  cloud.tables.questions.find((x) => x.id === "e").review_status = "returned"; await as("teacher");
  r = await s.publishExam("p1");
  line("有退回的題目：考卷不打開", !on("mock_exams").includes("p1") && r.returned === 1, s.examPublishToast(r));

  reset(); cloud.tables.mock_exams.push({ ...paper("gap", ["c", "nope"]) }); await as("teacher");
  r = await s.publishExam("gap");
  line("有題目找不到：考卷不打開，也不說學生看得到", !on("mock_exams").includes("gap") && !/就看得到$/.test(s.examPublishToast(r)), s.examPublishToast(r));

  // 已打開章節裡的組，跟以前一樣
  reset(); await as("teacher");
  await s.setQuestionReview(["b"], "published");
  line("已打開的章節：只打開那一組", on("chapters") === "old" && on("concept_rows") === "o1 o2", s.openedPlacesNote());
  await s.setQuestionReview(["x"], "published");
  line("備用題就算發行，也不會打開備用章節", !on("chapters").includes("spare") && !on("concept_rows").includes("sp"));
  await as("student");
  let refused = false;
  try { await s.setPlacesOpen("chapters", ["new"], true); } catch (_) { refused = true; }
  line("學生不能開關章節", refused);

  console.log(bad ? `有 ${bad} 項不對` : "全部 OK");
  process.exit(bad ? 1 : 0);
})();
