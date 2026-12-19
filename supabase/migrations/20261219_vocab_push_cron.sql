-- 每日單字提醒的排程：每 15 分鐘叫一次 Edge Function vocab-reminder。
-- 要先有：20261219_vocab_push.sql、部署好的 vocab-reminder。VAPID 金鑰由 vocab-reminder 第一次跑時自己產生。
-- 還原：/mnt/project-files/quiz-bank/vocab_push/undo.sql

-- 排程密碼：在資料庫裡隨機產生，放進 Vault，不經過任何人手上
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'vocab_cron_secret', '每日單字排程呼叫 vocab-reminder 的密碼')
 where not exists (select 1 from vault.secrets where name = 'vocab_cron_secret');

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
