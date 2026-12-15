-- 寫新題拿代幣：沒選任何選項就看詳解、之後按「開新空白重練」再作答，也算第一次作答。
--
-- 原因：選擇題沒選選項就看詳解，本來就不算一次作答（token_after_attempt_write 會略過），
-- 但封存重練後，那次空白的紀錄會留在 attempt_revisions，token_award_answer 看到「之前有封存紀錄」
-- 就不發代幣。改成只把真的有作答的封存紀錄算進去：
--   選擇題：封存時有選選項；其他題型：封存時已自評對或錯（is_correct 不是 null）。
-- 只改判斷，不動任何資料。

create or replace function public.token_revision_was_answered(p_question_id text, p_selected jsonb, p_is_correct boolean)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select case
    when q.question_type in ('single_choice', 'multi_choice')
      then cardinality(public.token_norm_choices(p_selected)) > 0
    else p_is_correct is not null or cardinality(public.token_norm_choices(p_selected)) > 0
  end
  from public.questions q where q.id = p_question_id
$$;

CREATE OR REPLACE FUNCTION public.token_award_answer(p_user_id uuid, p_question_id text, p_subject_id text, p_source text, p_source_ref text, p_is_correct boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rule public.token_rules%rowtype;
  v_amount integer;
  v_no integer;
begin
  if p_is_correct is null then
    return 0;
  end if;
  -- 試寫或退回的題目：不給代幣
  if exists (select 1 from public.questions
              where id = p_question_id and review_status <> 'published') then
    return 0;
  end if;
  select * into v_rule from public.token_rules where code = 'answer_question' and is_active = true;
  if not found then
    return 0;
  end if;
  if exists (select 1 from public.token_ledger
              where user_id = p_user_id and rule_code = 'answer_question' and ref_key = 'q:' || p_question_id) then
    return 0;
  end if;
  if exists (select 1 from public.answer_events
              where user_id = p_user_id and question_id = p_question_id
                and not (source = p_source and source_ref = p_source_ref)) then
    return 0;
  end if;
  -- 之前的封存紀錄：只算真的有作答的（沒選選項就看詳解不算）
  if p_source = 'practice' then
    v_no := case when p_source_ref ~ '^[0-9]+$' then p_source_ref::integer else null end;
    if exists (select 1 from public.attempt_revisions r
                where r.user_id = p_user_id and r.question_id = p_question_id
                  and (v_no is null or r.revision_no < v_no)
                  and coalesce(public.token_revision_was_answered(r.question_id, r.selected_options, r.is_correct), true)) then
      return 0;
    end if;
  else
    if exists (select 1 from public.attempt_revisions r
                where r.user_id = p_user_id and r.question_id = p_question_id
                  and coalesce(public.token_revision_was_answered(r.question_id, r.selected_options, r.is_correct), true))
       or exists (select 1 from public.question_attempts
                   where user_id = p_user_id and question_id = p_question_id and is_revealed = true) then
      return 0;
    end if;
  end if;
  if exists (select 1 from public.mock_exam_sessions s
              where s.user_id = p_user_id and s.status = 'submitted'
                and jsonb_typeof(s.item_results) = 'object' and s.item_results ? p_question_id
                and not (p_source = 'exam' and s.id::text = p_source_ref)) then
    return 0;
  end if;

  if p_is_correct then
    v_amount := v_rule.tokens;
  else
    v_amount := case when (v_rule.params->>'wrong_tokens') ~ '^[0-9]+$'
                     then (v_rule.params->>'wrong_tokens')::integer else 1 end;
  end if;
  return public.token_award(p_user_id, 'answer_question', 'q:' || p_question_id, p_subject_id, p_question_id,
    jsonb_build_object('source', p_source, 'correct', p_is_correct), v_amount);
end;
$function$;

revoke all on function public.token_revision_was_answered(text, jsonb, boolean) from public, anon, authenticated;
