/*
 * 新增學員入口的假資料：App 自己的 __QUIZ_MOCK__ 模式，不登入、不連雲端、不會建立真的帳號。
 * run.js（jsdom）和 preview.html（真的瀏覽器）共用。call newStudentMock(role) before the app's scripts run.
 */
function newStudentMock(role) {
  const subject = (n, title, extra) => ({ id: "s" + n, name: title, title, subtitle: "108 課綱", sort_order: n, is_active: true, ...extra });
  const q = { id: "t1", subject_id: "s1", chapter_id: "c1", row_id: "r1", variant_label: "", label: "測試 1", sort_order: 1, question_type: "free_response", has_visual: false, tags: [], stem_html: "測試", given_text: "", svg_markup: "", options: [], answer_text: "1", answer_keys: [], is_active: true, version: 1, is_exam_only: false, review_status: "published", solution: { final_answer: "1", prerequisite_concepts: ["測試"], thinking_strategy: ["測試"], core_formulas: [], steps: [{ title: "Step 1", body: "測試" }] } };
  const student = (n, name, extra) => ({ id: "x" + n, email: `s0${n}@example.com`, display_name: name, role: "student", allowed_subjects: ["s1"], ...extra });
  window.__QUIZ_MOCK__ = {
    user: { id: "u1", email: "test@example.com" },
    profile: { id: "u1", email: "test@example.com", display_name: "測試", role, allowed_subjects: ["s1"] },
    get remoteVersion() { return window.CHEM_CONFIG?.APP_VERSION; },
    students: role === "teacher" ? [student(1, "測試學員一"), student(2, "測試學員二"), student(3, "停用的學員", { is_archived: true })] : [],
    attempts: [], revisions: [], examSessions: [],
    bundle: {
      subjects: [
        subject(1, "選修化學 I（物質與能量）", { grant_new_students: true }), subject(2, "必修化學", { grant_new_students: true }),
        subject(3, "高二數學（數 A、數 B）"), subject(4, "選修物理 I（力學一）")
      ],
      chapters: [{ id: "c1", subject_id: "s1", code: "第 1 章", title: "測試章", subtitle: "", description: "", checks: [], overview: [], sort_order: 1, is_active: true }],
      concept_rows: [{ id: "r1", chapter_id: "c1", cat_id: 1, cat_short: "", title: "測試觀念", summary: "", sort_order: 1, is_active: true }],
      questions: [q],
      mock_exams: []
    }
  };
}
// The server function, faked: remembers what it was asked and adds the student to the made-up list.
function fakeAccounts(w) {
  const calls = [];
  w.__SYNC__.manageAccount = async (action, payload) => {
    calls.push({ action, ...payload });
    if (/taken/.test(payload.email || "")) throw new Error("這個帳號已經有人用了");
    if (action === "create") w.__QUIZ_MOCK__.students.push({ id: "n" + calls.length, email: payload.email, display_name: payload.display_name, role: "student", allowed_subjects: payload.allowed_subjects });
    return { ok: true };
  };
  return calls;
}
if (typeof module !== "undefined") module.exports = { newStudentMock, fakeAccounts };
