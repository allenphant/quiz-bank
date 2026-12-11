-- ============================================================================
-- 已交卷的模考不能被改回「作答中」
-- 原因：模考每 15 秒把整份考卷（含 status）覆寫上雲端。學生在 A 平板交卷後，
--       B 平板或沒關的舊分頁醒來時，會用舊的「作答中」版本把成績清掉、狀態改回去。
-- 做法：BEFORE UPDATE 觸發器。雲端已是 submitted、新資料卻是 in_progress 時，
--       整筆維持原樣（不報錯，所以前端離線佇列不會卡住）。前端讀回 status 後
--       會自動切換成交卷後的畫面。
--       伺服器端操作（SQL Editor，auth.uid() 為空）不受限制，需要時老師仍可手動改。
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create or replace function public.keep_submitted_exam_sessions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and old.status = 'submitted'
     and new.status is distinct from 'submitted' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_mock_exam_sessions_keep_submitted on public.mock_exam_sessions;
create trigger trg_mock_exam_sessions_keep_submitted
  before update on public.mock_exam_sessions
  for each row execute function public.keep_submitted_exam_sessions();

commit;
