-- ============================================================================
-- 檢查 20261211_feedback_and_activity.sql 有沒有跑好（只讀，不改資料）
-- 下面三段各自獨立，可以分開貼上執行。
-- ============================================================================

-- 1. 三個新欄位都在：應該列出 3 列
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'question_attempts'
   and column_name in ('teacher_feedback_at', 'feedback_seen_at', 'student_updated_at')
 order by column_name;

-- 2. 觸發器和函式都在：應該列出 2 列
select 'trigger' as kind, tgname as name from pg_trigger
 where tgname = 'trg_question_attempts_teacher_feedback'
union all
select 'function', proname from pg_proc
 where proname = 'mark_feedback_seen' and pronamespace = 'public'::regnamespace;

-- 3. 每位學員有幾題批改、還沒看幾題
select p.display_name,
       count(*) filter (where qa.teacher_feedback_at is not null) as 有批改的題數,
       count(*) filter (where qa.teacher_feedback_at is not null
                          and (qa.feedback_seen_at is null or qa.feedback_seen_at < qa.teacher_feedback_at)) as 還沒看的題數
  from public.question_attempts qa
  join public.profiles p on p.id = qa.user_id
 where p.role = 'student'
 group by p.display_name
 order by 還沒看的題數 desc;
