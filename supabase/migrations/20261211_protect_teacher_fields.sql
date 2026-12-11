-- ============================================================================
-- 保護老師批改欄位：學員不能改自己作答上的老師批註和紅筆
-- 原因：RLS 允許學員更新自己的整列 question_attempts / mock_exam_sessions，
--       所以學員可以直接改 teacher_note、teacher_strokes、teacher_strokes_by_question，
--       甚至在 teacher_note 裡塞 HTML，等老師開來看時執行。
-- 做法：BEFORE INSERT/UPDATE 觸發器。不是老師（也不是 SQL Editor 等伺服器端操作）時，
--       這三個欄位一律維持原值（新增時用預設值），其他欄位照常寫入。
--       不會擋下或報錯，所以前端的離線同步佇列不受影響。
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create or replace function public.keep_teacher_fields_on_attempts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 伺服器端操作（auth.uid() 為空）、老師帳號、以及本專案觸發器內發出的更新不受限制
  -- （例如 20261211_archive_teacher_ink.sql 在學生重練時清空已封存的紅筆）
  if auth.uid() is null or public.is_teacher() or pg_trigger_depth() > 1 then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.teacher_note := '';
    new.teacher_strokes := '[]'::jsonb;
  else
    new.teacher_note := old.teacher_note;
    new.teacher_strokes := old.teacher_strokes;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_question_attempts_keep_teacher_fields on public.question_attempts;
create trigger trg_question_attempts_keep_teacher_fields
  before insert or update on public.question_attempts
  for each row execute function public.keep_teacher_fields_on_attempts();

create or replace function public.keep_teacher_fields_on_exam_sessions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_teacher() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.teacher_strokes_by_question := '{}'::jsonb;
  else
    new.teacher_strokes_by_question := old.teacher_strokes_by_question;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_mock_exam_sessions_keep_teacher_fields on public.mock_exam_sessions;
create trigger trg_mock_exam_sessions_keep_teacher_fields
  before insert or update on public.mock_exam_sessions
  for each row execute function public.keep_teacher_fields_on_exam_sessions();

commit;
