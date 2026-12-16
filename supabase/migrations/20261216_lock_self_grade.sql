-- 非選題自評後，同一次作答不能把「答錯」改成「答對」（v.89 起 App 的按鈕也會鎖住）。
-- 只擋學生自己送來的更新；老師批註、模擬考把題目標成答錯、開新空白重練（作答次數變了）都不受影響。
-- 還原：drop trigger trg_question_attempts_keep_self_grade on public.question_attempts; drop function public.keep_self_grade_on_attempts();

create or replace function public.keep_self_grade_on_attempts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() <> new.user_id or pg_trigger_depth() > 1 then
    return new;
  end if;
  if old.is_revealed is true
     and old.is_correct = false
     and new.is_correct = true
     and old.attempt_count is not distinct from new.attempt_count
     and not exists (select 1 from public.questions q
                      where q.id = new.question_id
                        and q.question_type in ('single_choice', 'multi_choice')) then
    new.is_correct := old.is_correct;
  end if;
  return new;
end;
$$;

revoke all on function public.keep_self_grade_on_attempts() from public, anon, authenticated;

drop trigger if exists trg_question_attempts_keep_self_grade on public.question_attempts;
create trigger trg_question_attempts_keep_self_grade
  before update on public.question_attempts
  for each row execute function public.keep_self_grade_on_attempts();
