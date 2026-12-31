// 編出來的題庫和教學區（不是真的題目）：第 1 章有 3 個單元，單元 1 已發行、單元 2 是草稿、單元 3 沒有教學區。
const q = (id, row, n, extra) => ({
  id, subject_id: "s1", chapter_id: "c1", row_id: row, variant_label: "", label: `測試 ${id}`, sort_order: n, question_type: "free_response",
  has_visual: false, tags: [], stem_html: `編的題目 ${id}`, given_text: "", svg_markup: "", options: [], answer_text: "1", answer_keys: [],
  is_active: true, version: 1, is_exam_only: false, review_status: "published", updated_at: "2026-01-01T00:00:00+00:00",
  solution: { final_answer: "1", prerequisite_concepts: ["測試"], thinking_strategy: ["測試"], core_formulas: [], steps: [{ title: "一", body: "測試" }] }, ...extra
});
const row = (id, title, n) => ({ id, subject_id: "s1", chapter_id: "c1", cat_id: n, cat_short: `觀念 ${n}`, title, summary: "", sort_order: n, is_active: true });
const content = (name) => ({
  format: 1, title: name, lead: "編的說明",
  sections: [
    { id: "s1", title: "第一段", blocks: [
      { id: "b1", type: "text", body: ["編的文字 $1+1=2$", "第二句"] },
      { id: "b2", type: "example", question: "編的例題", steps: [{ title: "一", body: "算" }], answer: "1" },
      { id: "b3", type: "practice", question_ids: ["q2", "q3", "q9"] }] },
    { id: "s2", title: "第二段", blocks: [
      { id: "b1", type: "frames", title: "步驟", frames: [{ title: "甲", body: "1" }, { title: "乙", body: "2" }] }] }
  ],
  recap: ["編的重點"]
});
const lesson = (id, rowId, title, status) => ({ id, subject_id: "s1", chapter_id: "c1", row_id: rowId, title, content: content(title), review_status: status, updated_at: "2026-01-01T00:00:00+00:00" });
module.exports = () => ({
  subjects: [{ id: "s1", title: "編的科目", name: "編的科目", subtitle: "", sort_order: 1, is_active: true }],
  chapters: [{ id: "c1", subject_id: "s1", code: "第 1 章", title: "編的章", subtitle: "", description: "", checks: [], overview: [], sort_order: 1, is_active: true }],
  concept_rows: [row("r1", "單元一", 1), row("r2", "單元二", 2), row("r3", "單元三", 3)],
  questions: [q("q1", "r1", 1), q("q2", "r1", 2), q("q3", "r1", 3), q("q9", "r1", 4, { review_status: "draft" }), q("q4", "r2", 5), q("q5", "r3", 6)],
  mock_exams: [], lessons: [lesson("L1", "r1", "編的教學一", "published"), lesson("L2", "r2", "草稿標題不能給學生看到", "draft")], lesson_ink: []
});
