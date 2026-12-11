-- ============================================================================
-- 即時課堂同步（筆跡、雷射筆）的頻道權限
-- 原因：前端原本使用公開的 Realtime 頻道 classroom:student:<學員 id>，
--       任何拿到網站公開金鑰和學員 id 的人都能收看該學員的即時筆跡，或送假的紅筆過去。
-- 做法：前端改用 private 頻道，由下列 RLS 規則決定誰能進：
--       學員本人，以及老師帳號（public.is_teacher()）。
-- 使用方式：先在 Supabase SQL Editor 執行本檔，再上線改用 private 頻道的前端。
--           可安全重複執行。
-- ============================================================================

begin;

drop policy if exists "classroom_realtime_read" on realtime.messages;
drop policy if exists "classroom_realtime_write" on realtime.messages;

-- 收訊息、看誰在線上
create policy "classroom_realtime_read"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and (select realtime.topic()) like 'classroom:student:%'
  and (
    (select realtime.topic()) = 'classroom:student:' || (select auth.uid())::text
    or (select public.is_teacher())
  )
);

-- 送訊息、宣告自己在線上
create policy "classroom_realtime_write"
on realtime.messages
for insert
to authenticated
with check (
  realtime.messages.extension in ('broadcast', 'presence')
  and (select realtime.topic()) like 'classroom:student:%'
  and (
    (select realtime.topic()) = 'classroom:student:' || (select auth.uid())::text
    or (select public.is_teacher())
  )
);

commit;
