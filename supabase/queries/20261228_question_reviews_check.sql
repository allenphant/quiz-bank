-- 只讀：審題記錄的權限和進度
-- 1. 權限：RLS 要開著、只有一條讀取規則、anon 和 authenticated 都不能寫
select c.relrowsecurity as rls_on,
       (select string_agg(policyname || '：' || cmd || ' ' || qual, '；') from pg_policies where tablename = 'question_reviews') as policies,
       has_table_privilege('anon', 'public.question_reviews', 'select') as anon_read,
       has_table_privilege('authenticated', 'public.question_reviews', 'insert,update,delete') as app_write
from pg_class c where c.oid = 'public.question_reviews'::regclass;

-- 2. 進度：每個檢查點最新一次的結果
select checkpoint, result, count(*)
from (select distinct on (question_id, checkpoint) checkpoint, result
        from public.question_reviews order by question_id, checkpoint, id desc) t
group by 1, 2 order by 1, 2;
