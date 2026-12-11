-- ============================================================================
-- 批改通知與學生活動時間
--
-- 加三個欄位到 question_attempts：
--   teacher_feedback_at  老師最近一次批改（紅筆或文字批註有變動）的時間；
--                        紅筆和批註都清空時變回 null。只有資料庫觸發器能寫，學生改不了。
--   feedback_seen_at     學生打開這題、看到批改的時間。由 mark_feedback_seen() 寫入。
--   student_updated_at   學生自己最後一次存這題的時間。老師批改不會動到它，
--                        所以老師端的「最後上線」「最近活動」不會把老師的批改當成學生活動。
--
-- 學生大廳的「老師新批改 N 題」= teacher_feedback_at 比 feedback_seen_at 新（或還沒看過）的題目。
--
-- 舊資料：
--   已經有紅筆或批註的題目，teacher_feedback_at 設成那一列目前的 updated_at，
--   feedback_seen_at 留空，所以學生下次登入會看到這些舊批改也算「新批改」，打開後就消失。
--   student_updated_at 先用目前的 updated_at 當作近似值。
--   這次補資料不會改動 updated_at，也不會發代幣。
--
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

alter table public.question_attempts
  add column if not exists teacher_feedback_at timestamptz,
  add column if not exists feedback_seen_at timestamptz,
  add column if not exists student_updated_at timestamptz;

-- 1. 補舊資料（暫停 updated_at 觸發器，避免所有作答的時間被改成現在）
alter table public.question_attempts disable trigger trg_question_attempts_updated_at;

update public.question_attempts
   set teacher_feedback_at = updated_at
 where teacher_feedback_at is null
   and (coalesce(teacher_strokes, '[]'::jsonb) <> '[]'::jsonb or btrim(coalesce(teacher_note, '')) <> '');

update public.question_attempts
   set student_updated_at = updated_at
 where student_updated_at is null;

alter table public.question_attempts enable trigger trg_question_attempts_updated_at;

-- 2. 觸發器：維護 teacher_feedback_at 和 student_updated_at
--    觸發器依名稱順序執行，這個名稱排在 trg_question_attempts_keep_teacher_fields 之後，
--    所以學生送來的老師欄位已經被還原，這裡看到的是真正的值。
create or replace function public.track_teacher_feedback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_feedback boolean;
  v_changed boolean;
begin
  v_has_feedback := coalesce(new.teacher_strokes, '[]'::jsonb) <> '[]'::jsonb
                    or btrim(coalesce(new.teacher_note, '')) <> '';

  -- 學生自己送來的存檔：不能改 teacher_feedback_at，記下學生活動時間
  if auth.uid() is not null and auth.uid() = new.user_id
     and not public.is_teacher() and pg_trigger_depth() <= 1 then
    if tg_op = 'INSERT' then
      new.teacher_feedback_at := null;
      new.feedback_seen_at := null;
    else
      new.teacher_feedback_at := old.teacher_feedback_at;
      -- feedback_seen_at 只能經由 mark_feedback_seen() 改
      if coalesce(current_setting('quiz.mark_feedback_seen', true), '') <> 'on' then
        new.feedback_seen_at := old.feedback_seen_at;
      end if;
    end if;
    new.student_updated_at := now();
    return new;
  end if;

  -- 其他帳號（非老師）不能動這三個欄位
  if auth.uid() is not null and not public.is_teacher() and pg_trigger_depth() <= 1 then
    if tg_op = 'INSERT' then
      new.teacher_feedback_at := null;
      new.feedback_seen_at := null;
      new.student_updated_at := null;
    else
      new.teacher_feedback_at := old.teacher_feedback_at;
      new.feedback_seen_at := old.feedback_seen_at;
      new.student_updated_at := old.student_updated_at;
    end if;
    return new;
  end if;

  -- 老師、伺服器端、其他觸發器（例如重練時封存紅筆）
  if not v_has_feedback then
    new.teacher_feedback_at := null;
    return new;
  end if;

  if tg_op = 'INSERT' then
    v_changed := true;
  else
    v_changed := new.teacher_strokes is distinct from old.teacher_strokes
                 or new.teacher_note is distinct from old.teacher_note;
    -- 老師以外的觸發器（重練封存紅筆）不算新批改
    if pg_trigger_depth() > 1 then
      v_changed := false;
    end if;
  end if;

  if v_changed and auth.uid() is not null then
    new.teacher_feedback_at := now();
  elsif tg_op = 'UPDATE' and new.teacher_feedback_at is null then
    new.teacher_feedback_at := old.teacher_feedback_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_question_attempts_teacher_feedback on public.question_attempts;
create trigger trg_question_attempts_teacher_feedback
  before insert or update on public.question_attempts
  for each row execute function public.track_teacher_feedback();

-- 3. 學生看過批改：只改自己、只改真的有批改的題目
create or replace function public.mark_feedback_seen(p_question_ids text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  if auth.uid() is null or p_question_ids is null or cardinality(p_question_ids) = 0 then
    return 0;
  end if;

  perform set_config('quiz.mark_feedback_seen', 'on', true);
  update public.question_attempts qa
     set feedback_seen_at = now()
   where qa.user_id = auth.uid()
     and qa.question_id = any(p_question_ids)
     and qa.teacher_feedback_at is not null
     and (qa.feedback_seen_at is null or qa.feedback_seen_at < qa.teacher_feedback_at);

  get diagnostics v_count = row_count;
  perform set_config('quiz.mark_feedback_seen', 'off', true);
  return v_count;
end;
$$;

revoke all on function public.mark_feedback_seen(text[]) from public, anon;
grant execute on function public.mark_feedback_seen(text[]) to authenticated;

commit;
