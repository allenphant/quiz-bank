-- 只讀檢查：試寫區（20261212_question_review.sql）有沒有套用好。每一段都可以單獨跑。

-- 1. 每個科目各狀態有幾題（套用後現有題目應該全部是 published）
select subject_id, review_status, is_active, count(*) as questions
  from public.questions
 group by 1, 2, 3
 order by 1, 2, 3;

-- 2. 新題目的預設狀態應該是 'draft'
select column_name, column_default
  from information_schema.columns
 where table_schema = 'public' and table_name = 'questions'
   and column_name in ('review_status', 'review_note', 'reviewed_at', 'reviewed_by');

-- 3. 學生讀題的規則裡要有 review_status = 'published'
select policyname, qual
  from pg_policies
 where schemaname = 'public' and tablename = 'questions' and cmd = 'SELECT';

-- 4. 兩個代幣函式都有「試寫不算」的檢查（兩欄都應該是 true）
select position('review_status' in pg_get_functiondef('public.token_record_answer(uuid,text,text,text,text,boolean,boolean)'::regprocedure)) > 0 as record_answer_skips_trial,
       position('review_status' in pg_get_functiondef('public.token_award_answer(uuid,text,text,text,text,boolean)'::regprocedure)) > 0 as award_answer_skips_trial;

-- 5. 目前在試寫區或被退回的題目
select id, subject_id, chapter_id, label, review_status, review_note, reviewed_at
  from public.questions
 where review_status <> 'published'
 order by review_status, subject_id, chapter_id, sort_order;
