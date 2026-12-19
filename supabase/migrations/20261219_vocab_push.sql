-- 每日單字提醒（推播通知）
-- 每個學生自己設一個每天的提醒時間（台灣時間）；每台裝置各自決定要不要收通知。
-- 到了時間、今天的每日單字還沒做完，就寄一則通知到那個學生登記過的裝置。
-- 寄通知的是 Edge Function vocab-reminder（supabase/functions/vocab-reminder），
-- 由 pg_cron 每 15 分鐘叫一次（排程另外在 20261219_vocab_push_cron.sql）。
-- 金鑰和排程密碼放在 Supabase Vault，由 vocab_push_config() 給伺服器讀。
-- 這裡只有資料表和函式：學生只能透過函式改自己的設定；列出要寄給誰、記下寄過了，只有伺服器（service_role）能用。
-- 還原：/mnt/project-files/quiz-bank/vocab_push/undo.sql

begin;

-- 每個人一列：提醒時間和開關
create table if not exists public.vocab_reminders (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default true,
  remind_at time not null default '20:00',
  last_sent_on date,                           -- 最近一次寄提醒的日期（台灣時間）
  updated_at timestamptz not null default now()
);

alter table public.vocab_reminders enable row level security;
drop policy if exists vocab_reminders_select on public.vocab_reminders;
create policy vocab_reminders_select on public.vocab_reminders
  for select to authenticated using (auth.uid() = user_id or public.is_teacher());
revoke all on public.vocab_reminders from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_reminders from authenticated;
grant select on public.vocab_reminders to authenticated;

-- 每台裝置一列（瀏覽器給的推播位址和金鑰）
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index if not exists push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_select on public.push_subscriptions;
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.push_subscriptions from anon;
revoke insert, update, delete, truncate, references, trigger on public.push_subscriptions from authenticated;
grant select on public.push_subscriptions to authenticated;

-- 學生：存自己的提醒時間和開關
create or replace function public.vocab_reminder_save(p_enabled boolean, p_remind_at time)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.vocab_reminders%rowtype;
begin
  perform public.vocab_check_access('ceec7000');
  if p_remind_at is null then
    raise exception '請選一個時間';
  end if;
  insert into public.vocab_reminders (user_id, enabled, remind_at, updated_at)
  values (auth.uid(), coalesce(p_enabled, true), date_trunc('minute', p_remind_at)::time, now())
  on conflict (user_id) do update set
    enabled = excluded.enabled,
    remind_at = excluded.remind_at,
    -- 改成今天稍晚的時間，今天還是會提醒
    last_sent_on = case when excluded.remind_at <> vocab_reminders.remind_at then null else vocab_reminders.last_sent_on end,
    updated_at = now()
  returning * into r;
  return jsonb_build_object('enabled', r.enabled, 'remind_at', to_char(r.remind_at, 'HH24:MI'));
end;
$$;
revoke all on function public.vocab_reminder_save(boolean, time) from public, anon;
grant execute on function public.vocab_reminder_save(boolean, time) to authenticated;

-- 學生：登記這台裝置（同一台裝置換帳號登入，就改成現在這個帳號）
create or replace function public.push_subscription_save(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default '')
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.vocab_check_access('ceec7000');
  if coalesce(p_endpoint, '') !~ '^https://' or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception '這台裝置的通知資料不完整';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update set
    user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, created_at = now();
  insert into public.vocab_reminders (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.push_subscription_save(text, text, text, text) from public, anon;
grant execute on function public.push_subscription_save(text, text, text, text) to authenticated;

-- 學生：這台裝置不收了
create or replace function public.push_subscription_delete(p_endpoint text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '請先登入';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
  return found;
end;
$$;
revoke all on function public.push_subscription_delete(text) from public, anon;
grant execute on function public.push_subscription_delete(text) to authenticated;

-- 伺服器：現在該提醒誰（時間到了一小時內、今天還沒寄、今天的題目還沒做完、帳號沒停用、能用每日單字）
create or replace function public.vocab_reminder_due()
returns table (user_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = public
as $$
  with now_tw as (
    select (now() at time zone 'Asia/Taipei') as ts
  ), due as (
    select r.user_id
      from public.vocab_reminders r, now_tw
     where r.enabled
       and (r.last_sent_on is null or r.last_sent_on < now_tw.ts::date)
       and now_tw.ts >= now_tw.ts::date + r.remind_at
       and now_tw.ts < now_tw.ts::date + r.remind_at + interval '60 minutes'
       and not exists (select 1 from public.profiles p where p.id = r.user_id and p.is_archived)
       and (exists (select 1 from public.vocab_lists l where l.id = 'ceec7000' and l.open_to_students)
            or exists (select 1 from public.profiles p where p.id = r.user_id and p.role = 'teacher'))
       and (select count(*) from public.vocab_daily d
             where d.user_id = r.user_id and d.day = now_tw.ts::date and d.chosen is not null) < 5
  )
  select s.user_id, s.endpoint, s.p256dh, s.auth
    from due join public.push_subscriptions s on s.user_id = due.user_id;
$$;
revoke all on function public.vocab_reminder_due() from public, anon, authenticated;
grant execute on function public.vocab_reminder_due() to service_role;

-- 伺服器：記下今天寄過了
create or replace function public.vocab_reminder_mark(p_user_ids uuid[])
returns integer
language sql
security definer
set search_path = public
as $$
  with u as (
    update public.vocab_reminders
       set last_sent_on = (now() at time zone 'Asia/Taipei')::date
     where user_id = any (p_user_ids)
    returning 1
  ), s as (
    update public.push_subscriptions set last_sent_at = now() where user_id = any (p_user_ids) returning 1
  )
  select count(*)::int from u;
$$;
revoke all on function public.vocab_reminder_mark(uuid[]) from public, anon, authenticated;
grant execute on function public.vocab_reminder_mark(uuid[]) to service_role;

-- 伺服器：裝置已經失效（推播服務回 404 / 410），拿掉
create or replace function public.push_subscription_gone(p_endpoint text)
returns boolean
language sql
security definer
set search_path = public
as $$
  with d as (delete from public.push_subscriptions where endpoint = p_endpoint returning 1)
  select exists (select 1 from d);
$$;
revoke all on function public.push_subscription_gone(text) from public, anon, authenticated;
grant execute on function public.push_subscription_gone(text) to service_role;

-- 伺服器：寄通知用的金鑰和排程密碼都放在 Supabase Vault（不放在程式碼裡），只有伺服器讀得到。
-- 名稱：vocab_vapid_public、vocab_vapid_private（vocab-reminder 第一次跑時自己產生）、vocab_cron_secret（在資料庫裡隨機產生）
create or replace function public.vocab_push_config()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'vapid_public', (select decrypted_secret from vault.decrypted_secrets where name = 'vocab_vapid_public'),
    'vapid_private', (select decrypted_secret from vault.decrypted_secrets where name = 'vocab_vapid_private'),
    'cron_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'vocab_cron_secret')
  );
$$;
revoke all on function public.vocab_push_config() from public, anon, authenticated;
grant execute on function public.vocab_push_config() to service_role;

-- 伺服器：第一次跑的時候由 vocab-reminder 產生 VAPID 金鑰放進 Vault（已經有就不動）
create or replace function public.vocab_push_store_keys(p_public text, p_private text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from vault.secrets where name = 'vocab_vapid_private') then
    return false;
  end if;
  perform vault.create_secret(p_public, 'vocab_vapid_public', '每日單字推播 VAPID 公開金鑰');
  perform vault.create_secret(p_private, 'vocab_vapid_private', '每日單字推播 VAPID 私密金鑰');
  return true;
end;
$$;
revoke all on function public.vocab_push_store_keys(text, text) from public, anon, authenticated;
grant execute on function public.vocab_push_store_keys(text, text) to service_role;

-- App：拿公開金鑰（只有公開的那把，學生登記裝置時要用）
create or replace function public.vocab_push_public_key()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'vocab_vapid_public';
$$;
revoke all on function public.vocab_push_public_key() from public, anon;
grant execute on function public.vocab_push_public_key() to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 檢查（只讀）
-- 1) select to_regclass('public.vocab_reminders'), to_regclass('public.push_subscriptions');
-- 2) 誰設了幾點、幾台裝置：
--    select r.user_id, r.enabled, r.remind_at, r.last_sent_on,
--           (select count(*) from public.push_subscriptions s where s.user_id = r.user_id) as devices
--      from public.vocab_reminders r order by r.remind_at;
-- ---------------------------------------------------------------------------
