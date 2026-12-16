-- ============================================================================
-- 每台裝置回報自己正在跑的 App 版本（學員管理看得到誰還在用舊版）
--
-- 新增一張表 app_clients，一台裝置一列：
--   user_id       哪個帳號
--   device_id     裝置代號（App 第一次打開時隨機產生，存在那台裝置上；
--                 iPad 主畫面 App 和 Safari 分開算兩台）
--   device_label  「iPad・主畫面 App」這類簡短描述，由 App 自己判斷
--   app_version   那台裝置目前跑的版本，例如 2026.12.08.94
--   first_seen_at / last_seen_at  第一次和最近一次回報的時間
--
-- 只能透過 report_app_client() 寫入，而且只會寫到自己的帳號；
-- 學生只看得到自己的列，老師看得到全部。不動任何現有資料表。
--
-- 還原：/mnt/project-files/quiz-bank/app_version_report/undo.sql
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create table if not exists public.app_clients (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text not null check (char_length(device_id) between 8 and 64),
  device_label text not null default '' check (char_length(device_label) <= 60),
  app_version text not null default '' check (char_length(app_version) <= 40),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, device_id)
);

alter table public.app_clients enable row level security;

drop policy if exists app_clients_select on public.app_clients;
create policy app_clients_select on public.app_clients
  for select to authenticated
  using (auth.uid() = user_id or public.is_teacher());

-- 沒有 insert / update / delete 政策：直接寫表一律被擋，只能走下面的函式。
revoke insert, update, delete on public.app_clients from anon, authenticated;
grant select on public.app_clients to authenticated;

create or replace function public.report_app_client(p_device_id text, p_app_version text, p_device_label text default '')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  if p_device_id is null or char_length(p_device_id) not between 8 and 64 then
    return;
  end if;
  insert into public.app_clients as c (user_id, device_id, device_label, app_version, first_seen_at, last_seen_at)
  values (auth.uid(), p_device_id, left(coalesce(p_device_label, ''), 60), left(coalesce(p_app_version, ''), 40), now(), now())
  on conflict (user_id, device_id) do update
    set device_label = excluded.device_label,
        app_version = excluded.app_version,
        last_seen_at = now();
end;
$$;

revoke all on function public.report_app_client(text, text, text) from public, anon;
grant execute on function public.report_app_client(text, text, text) to authenticated;

commit;
