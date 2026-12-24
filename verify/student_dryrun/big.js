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
