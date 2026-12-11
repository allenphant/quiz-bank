-- ============================================================================
-- 不限科目：新帳號預設開放哪些科目，改由科目資料決定
-- 原本：新建立的學員帳號一律開放 elective_chem_1（寫死在 handle_new_user 與欄位預設值）。
-- 現在：subjects 多一個欄位 grant_new_students。勾成 true 的科目，新帳號會自動開放；
--       其他科目由老師在「學員管理」勾選。
--       這份 SQL 會把 elective_chem_1 設成 true，所以新帳號的行為和以前一樣。
-- 不會改動：任何既有學員的 allowed_subjects、科目 id、作答紀錄。
-- 新增科目時：在題庫 JSON 的 subjects 那筆加上 "grant_new_students": true 即可（可省略，預設 false）。
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

alter table public.subjects
  add column if not exists grant_new_students boolean not null default false;

-- 保留目前行為：原本寫死的科目維持「新帳號自動開放」
update public.subjects
   set grant_new_students = true
 where id = 'elective_chem_1'
   and grant_new_students = false;

-- 欄位預設值不再寫死科目（handle_new_user 會明確填入）
alter table public.profiles
  alter column allowed_subjects set default '{}'::text[];

create or replace function public.default_subjects_for_new_user()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(s.id order by s.sort_order, s.id), '{}'::text[])
    from public.subjects s
   where s.grant_new_students = true
     and s.is_active = true;
$$;

revoke all on function public.default_subjects_for_new_user() from public, anon;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role, allowed_subjects)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1)),
    'student',
    public.default_subjects_for_new_user()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

commit;

notify pgrst, 'reload schema';
