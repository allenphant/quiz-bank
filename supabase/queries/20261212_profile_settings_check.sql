-- 設定頁 SQL 跑完後的檢查（只讀，每一段可以單獨跑）

-- 1) 三個新欄位都在：應該回 3 列
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
  and column_name in ('nickname', 'avatar_data', 'settings')
order by column_name;

-- 2) 三個檢查規則都在：應該回 3 列
select conname
from pg_constraint
where conrelid = 'public.profiles'::regclass
  and conname in ('profiles_nickname_len', 'profiles_avatar_data_ok', 'profiles_settings_ok')
order by conname;

-- 3) 現有帳號都還在、新欄位是預設值：nickname 空字串、沒有頭貼、settings 是 {}
select count(*) as accounts,
       count(*) filter (where nickname = '') as no_nickname,
       count(*) filter (where avatar_data is null) as no_avatar,
       count(*) filter (where settings = '{}'::jsonb) as empty_settings
from public.profiles;
