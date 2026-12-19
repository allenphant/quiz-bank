-- 每日單字提醒的排程：每 15 分鐘叫一次 Edge Function vocab-reminder。
-- 要先有：20261219_vocab_push.sql、部署好的 vocab-reminder、Edge Function 密碼
-- VOCAB_CRON_SECRET / VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY。
-- 叫函式用的密碼放在 Supabase Vault（名稱 vocab_cron_secret），跟 VOCAB_CRON_SECRET 一樣。
-- 這份不含密碼本身：密碼用 vault.create_secret 另外放進去。
-- 還原：/mnt/project-files/quiz-bank/vocab_push/undo.sql

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('vocab-reminder') where exists (select 1 from cron.job where jobname = 'vocab-reminder');

select cron.schedule(
  'vocab-reminder',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://zvlwuyymdxxnnklnxzsj.supabase.co/functions/v1/vocab-reminder',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'vocab_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- 檢查（只讀）
-- select jobid, schedule, active from cron.job where jobname = 'vocab-reminder';
-- select status_code, created from net._http_response order by created desc limit 5;
