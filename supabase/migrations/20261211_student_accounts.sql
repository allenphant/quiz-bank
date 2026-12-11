-- ============================================================================
-- 學員帳號管理：停用（封存）學員
--
-- profiles 加兩個欄位：
--   is_archived  true = 這位學員已停用，老師端名單預設藏起來（資料全部保留）
--   archived_at  停用的時間
-- 停用與恢復由 Edge Function admin-accounts 處理（它同時封鎖／解除登入）。
-- 學員不能改自己的這兩個欄位；老師可以。
--
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

alter table public.profiles
  add column if not exists is_archived boolean not null default false,
  add column if not exists archived_at timestamptz;

-- 原本的更新規則加上：學員自己更新時，is_archived 不能改
drop policy if exists "Profiles controlled update" on public.profiles;
create policy "Profiles controlled update"
  on public.profiles for update
  using (auth.uid() = id or public.is_teacher())
  with check (
    (
      auth.uid() = id
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and allowed_subjects = (select p.allowed_subjects from public.profiles p where p.id = auth.uid())
      and is_archived = (select p.is_archived from public.profiles p where p.id = auth.uid())
      and archived_at is not distinct from (select p.archived_at from public.profiles p where p.id = auth.uid())
    )
    or (
      public.is_teacher()
      and role = (select p.role from public.profiles p where p.id = profiles.id)
    )
  );

commit;
