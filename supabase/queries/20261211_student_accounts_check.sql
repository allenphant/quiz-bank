-- 檢查 1：profiles 有沒有新欄位（應該看到 2 列：archived_at、is_archived）
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name in ('is_archived', 'archived_at')
order by column_name;

-- 檢查 2：更新規則有沒有換成新版（應該看到 1 列，has_archive_rule = true）
select policyname, position('is_archived' in with_check) > 0 as has_archive_rule
from pg_policies
where schemaname = 'public' and tablename = 'profiles' and policyname = 'Profiles controlled update';

-- 檢查 3：目前已停用的學員（剛跑完應該是 0 列）
select display_name, email, archived_at
from public.profiles
where is_archived
order by archived_at desc;
