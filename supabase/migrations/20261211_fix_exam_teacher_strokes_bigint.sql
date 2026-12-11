-- ============================================================================
-- 修正：模擬考卷紅筆批改存不進資料庫
-- 原因：save_exam_teacher_strokes 的參數 p_session_id 宣告成 uuid，
--       但 mock_exam_sessions.id 是 bigint，前端傳數字進來時型別不符，每次儲存都失敗。
-- 做法：移除舊的 uuid 版本，改建 bigint 版本；找不到考卷時明確回報錯誤。
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

drop function if exists public.save_exam_teacher_strokes(uuid, jsonb);

create or replace function public.save_exam_teacher_strokes(
  p_session_id bigint,
  p_teacher_strokes jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_teacher() then
    raise exception '僅管理員帳號可批改模擬考卷';
  end if;

  update public.mock_exam_sessions
  set
    teacher_strokes_by_question = coalesce(p_teacher_strokes, '{}'::jsonb),
    updated_at = now()
  where id = p_session_id;

  if not found then
    raise exception '找不到指定的模擬考卷（id=%）', p_session_id;
  end if;
end;
$$;

revoke all on function public.save_exam_teacher_strokes(bigint, jsonb) from public;
grant execute on function public.save_exam_teacher_strokes(bigint, jsonb) to authenticated;

commit;

-- PostgREST 需要重新載入函式清單，前端才會看到新的參數型別
notify pgrst, 'reload schema';
