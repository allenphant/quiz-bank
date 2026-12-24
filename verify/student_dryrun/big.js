// ?big=5000: a bank of that size, made of copies of the real questions in made-up subjects (all 試寫).
window.__DRY_BIG__ = async (db, big) => {
  if ((await db.query("select 1 from subjects where id = 'big_1'")).rows.length) return 0;
  const t0 = Date.now(), chapters = Math.ceil(big / 60), subjects = Math.ceil(chapters / 6);
  await db.exec(`
    insert into subjects select (jsonb_populate_record(null::subjects, to_jsonb(s) || jsonb_build_object('id', 'big_' || g, 'title', '模擬科目 ' || g, 'sort_order', 100 + g))).*
      from subjects s, generate_series(1, ${subjects}) g where s.id = 'elective_chem_1';
    insert into chapters select (jsonb_populate_record(null::chapters, to_jsonb(c) || jsonb_build_object('id', 'bigc_' || g, 'subject_id', 'big_' || (1 + (g - 1) / 6), 'code', '第 ' || (1 + (g - 1) % 6) || ' 章', 'title', '模擬章 ' || g, 'sort_order', g))).*
      from chapters c, generate_series(1, ${chapters}) g where c.id = 'ch2_gas';
    insert into concept_rows select (jsonb_populate_record(null::concept_rows, to_jsonb(r) || jsonb_build_object('id', 'bigr_' || g || '_' || k, 'chapter_id', 'bigc_' || g, 'title', '模擬組 ' || g || '-' || k, 'cat_short', '主題 ' || g || '-' || k, 'sort_order', k, 'is_active', true))).*
      from (select * from concept_rows where chapter_id = 'ch2_gas' order by id limit 1) r, generate_series(1, ${chapters}) g, generate_series(1, 6) k;`);
  for (let from = 0; from < big; from += 500) {
    const to = Math.min(big, from + 500) - 1;
    await db.exec(`with src as (select to_jsonb(q) j, row_number() over (order by id) n, count(*) over () c from questions q where id not like 'bigq%')
      insert into questions select (jsonb_populate_record(null::questions, j || jsonb_build_object(
          'id', 'bigq_' || lpad(g::text, 5, '0'), 'subject_id', 'big_' || (1 + (g / 60) / 6), 'chapter_id', 'bigc_' || (1 + g / 60), 'row_id', 'bigr_' || (1 + g / 60) || '_' || (1 + (g % 60) / 10),
          'legacy_chapter_id', null, 'legacy_question_no', null, 'review_status', 'draft', 'is_active', true, 'is_exam_only', false, 'sort_order', g,
          'tags', jsonb_build_array('標籤 ' || (g % 200), '常用標籤 ' || (g % 5))))).*
      from generate_series(${from}, ${to}) g join src on src.n = 1 + g % src.c`);
  }
  return Date.now() - t0;
};

// ?drafts=1: a new chapter that is not open yet (2 closed groups, 6 試寫, 2 exam-only) with a closed paper,
// and one closed paper made of questions that are all released already.
window.__DRY_DRAFTS__ = async (db) => {
  if ((await db.query("select 1 from chapters where id = 'dr_ch'")).rows.length) return;
  await db.exec(`
    insert into chapters select (jsonb_populate_record(null::chapters, to_jsonb(c) || jsonb_build_object('id', 'dr_ch', 'code', '第 4 章', 'title', '新的章節', 'description', '還沒打開的章節。', 'sort_order', 3, 'is_active', false))).* from chapters c where c.id = 'ch2_gas';
    insert into concept_rows select (jsonb_populate_record(null::concept_rows, to_jsonb(r) || jsonb_build_object('id', 'dr_ch:r' || k, 'chapter_id', 'dr_ch', 'title', '新的觀念 ' || k, 'sort_order', k, 'is_active', false))).*
      from (select * from concept_rows where chapter_id = 'ch2_gas' order by id limit 1) r, generate_series(1, 2) k;
    with src as (select to_jsonb(q) j, row_number() over (order by id) n from questions q where chapter_id = 'ch2_gas' and question_type = 'single_choice' and review_status = 'published')
      insert into questions select (jsonb_populate_record(null::questions, j || jsonb_build_object('id', 'dr_q' || n, 'chapter_id', 'dr_ch', 'row_id', 'dr_ch:r' || (1 + n % 2), 'legacy_chapter_id', null, 'legacy_question_no', null,
        'review_status', 'draft', 'is_active', true, 'is_exam_only', n > 6, 'sort_order', n))).* from src where n <= 8;
    insert into mock_exams select (jsonb_populate_record(null::mock_exams, to_jsonb(m) || jsonb_build_object('id', 'dr_exam', 'chapter_id', 'dr_ch', 'title', '新章節 模擬卷', 'is_active', false, 'sort_order', 9,
      'sections', '[{"title":"單選題","items":[{"question_id":"dr_q7","points":50},{"question_id":"dr_q8","points":50}]}]'::jsonb))).* from mock_exams m where m.id = 'ch3_mock_a';
    insert into mock_exams select (jsonb_populate_record(null::mock_exams, to_jsonb(m) || jsonb_build_object('id', 'dr_exam2', 'title', '現成題目 模擬卷', 'is_active', false, 'sort_order', 10,
      'sections', jsonb_build_array(jsonb_build_object('title', '單選題', 'items', (select jsonb_agg(jsonb_build_object('question_id', id, 'points', 50)) from (select id from questions where chapter_id = 'ch2_gas' and review_status = 'published' and question_type = 'single_choice' order by id limit 2) x)))))).* from mock_exams m where m.id = 'ch3_mock_a';`);
};
