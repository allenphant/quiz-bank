-- ============================================================================
-- 代幣新成就「寫新題」：每一題第一次作答，答對 +2、答錯 +1
--
-- 前提：已執行 20261211_tokens.sql（這份只加新成就，20261211_tokens.sql 也已經包含同樣內容）。
-- 規則：同一題一個帳號只發一次，多寫不多給；第一次答錯，之後答對也不補差額。不設每日上限。
--   練習：按下看詳解那一刻判定（單選、多選比對答案；非選題用學生自評，自評之後才發）。
--   模考：交卷時有作答的題（空白不算；沒有小題選項的非選題無法比對，不算）。
-- 數字在 token_rules：答對 = tokens，答錯 = params.wrong_tokens，可直接改。
-- 執行這份之前就作答過的題，由 20261211_tokens_answer_backfill.sql 依過去紀錄補發（找第一次作答）；
-- 這份的自動發放只發「從來沒作答過」的題，所以兩份先跑哪個都不會重複。
-- 可以安全重複執行。
-- ============================================================================

begin;

insert into public.token_rules (code, title, description, tokens, daily_limit, weekly_limit, params, sort_order) values
  ('answer_question', '寫新題', '每一題第一次作答：答對得 2、答錯得 1。同一題只算一次，多寫不多給。', 2, null, null,
     '{"wrong_tokens": 1}'::jsonb, 0)
on conflict (code) do nothing;

-- 寫新題：這一題第一次作答就發（答對用規則的 tokens，答錯用 params.wrong_tokens）。
-- 之前已經作答過這題（任何一次練習、封存紀錄、模考）就不發，過去的由補發 SQL 處理。
create or replace function public.token_award_answer(
  p_user_id uuid,
  p_question_id text,
  p_subject_id text,
  p_source text,
  p_source_ref text,
  p_is_correct boolean
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rule public.token_rules%rowtype;
  v_amount integer;
  v_no integer;
begin
  if p_is_correct is null then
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

  -- 不是第一次作答就不發
  if exists (select 1 from public.answer_events
              where user_id = p_user_id and question_id = p_question_id
                and not (source = p_source and source_ref = p_source_ref)) then
    return 0;
  end if;
  if p_source = 'practice' then
    v_no := case when p_source_ref ~ '^[0-9]+$' then p_source_ref::integer else null end;
    if exists (select 1 from public.attempt_revisions
                where user_id = p_user_id and question_id = p_question_id
                  and (v_no is null or revision_no < v_no)) then
      return 0;
    end if;
  else
    if exists (select 1 from public.attempt_revisions
                where user_id = p_user_id and question_id = p_question_id)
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
$$;

-- 記一筆作答事件；第一次判定後，選擇題的對錯就固定（之後改選項不算）
create or replace function public.token_record_answer(
  p_user_id uuid,
  p_question_id text,
  p_subject_id text,
  p_source text,
  p_source_ref text,
  p_is_correct boolean,
  p_verified boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prev boolean;
  v_found boolean;
begin
  select is_correct, true into v_prev, v_found
    from public.answer_events
   where user_id = p_user_id and question_id = p_question_id
     and source = p_source and source_ref = p_source_ref;

  if v_found is null then
    insert into public.answer_events
      (user_id, question_id, subject_id, source, source_ref, is_correct, was_wrong, verified, answered_on)
    values
      (p_user_id, p_question_id, p_subject_id, p_source, p_source_ref, p_is_correct,
       coalesce(p_is_correct = false, false), p_verified, public.token_today())
    on conflict (user_id, question_id, source, source_ref) do nothing;
  elsif p_verified then
    return; -- 已用答案比對過的作答不再改
  elsif p_is_correct is not distinct from v_prev then
    return;
  else
    update public.answer_events
       set is_correct = p_is_correct,
           was_wrong = was_wrong or coalesce(p_is_correct = false, false)
     where user_id = p_user_id and question_id = p_question_id
       and source = p_source and source_ref = p_source_ref
       and verified = false;
  end if;

  -- 寫新題（模考的在交卷觸發器裡，只算有作答的題）
  if p_source = 'practice' then
    perform public.token_award_answer(p_user_id, p_question_id, p_subject_id, p_source, p_source_ref, p_is_correct);
  end if;

  if p_is_correct = true then
    perform public.token_on_correct_answer(p_user_id, p_question_id, p_subject_id, p_source, p_source_ref);
  end if;
end;
$$;

create or replace function public.token_after_exam_submit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_exam record;
  v_sec jsonb;
  v_item jsonb;
  v_sq jsonb;
  v_q record;
  v_res jsonb;
  v_pts numeric;
  v_got numeric;
  v_sub_max numeric;
  v_n integer;
  v_diff integer;
  v_picked text[];
  v_keys text[];
  v_correct boolean;
  v_answered boolean;
  v_score numeric := 0;
  v_max numeric := 0;
  v_first boolean;
  v_pct numeric;
  v_tier jsonb;
begin
  if auth.uid() is null or auth.uid() <> new.user_id or new.status <> 'submitted' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' then
    return null;
  end if;

  begin
    if exists (select 1 from public.exam_results where session_id = new.id) then
      return null;
    end if;

    select id, subject_id, sections into v_exam from public.mock_exams where id = new.exam_id;
    if not found then
      return null;
    end if;

    for v_sec in select * from jsonb_array_elements(coalesce(v_exam.sections, '[]'::jsonb)) loop
      for v_item in select * from jsonb_array_elements(coalesce(v_sec->'items', '[]'::jsonb)) loop
        select id, subject_id, question_type, answer_keys, options into v_q
          from public.questions where id = v_item->>'question_id';
        if not found then
          continue;
        end if;
        v_pts := coalesce(nullif(v_item->>'points', '')::numeric, 0);
        v_res := coalesce(new.item_results->(v_q.id), '{}'::jsonb);
        v_correct := null;
        v_answered := false;

        if v_q.question_type in ('single_choice', 'multi_choice') then
          v_picked := public.token_norm_choices(v_res->'selected');
          v_keys := public.token_norm_choices(v_q.answer_keys);
          if cardinality(v_keys) = 0 then
            continue;
          end if;
          v_answered := cardinality(v_picked) > 0;
          if v_q.question_type = 'single_choice' then
            v_correct := cardinality(v_picked) = 1 and v_picked = v_keys;
            v_got := case when v_correct then v_pts else 0 end;
          else
            select count(*) into v_diff from (
              (select unnest(v_picked) except select unnest(v_keys))
              union all
              (select unnest(v_keys) except select unnest(v_picked))
            ) d;
            v_n := case when jsonb_typeof(v_q.options) = 'array' and jsonb_array_length(v_q.options) >= 2
                        then jsonb_array_length(v_q.options) else 5 end;
            v_correct := cardinality(v_picked) > 0 and v_diff = 0;
            v_got := case when cardinality(v_picked) = 0 then 0
                          else greatest(0, v_pts * (v_n - 2 * v_diff) / v_n) end;
          end if;
        elsif jsonb_typeof(v_item->'sub_questions') = 'array' and jsonb_array_length(v_item->'sub_questions') > 0 then
          v_got := 0;
          v_sub_max := 0;
          for v_sq in select * from jsonb_array_elements(v_item->'sub_questions') loop
            v_sub_max := v_sub_max + coalesce(nullif(v_sq->>'points', '')::numeric, 0);
            if coalesce(btrim(v_sq->>'answer_key'), '') <> ''
               and upper(btrim(coalesce(v_res->'sub_selected'->>(v_sq->>'id'), ''))) = upper(btrim(v_sq->>'answer_key')) then
              v_got := v_got + coalesce(nullif(v_sq->>'points', '')::numeric, 0);
            end if;
          end loop;
          v_got := least(v_got, v_pts);
          v_correct := v_got >= v_pts and v_pts > 0;
          v_answered := jsonb_typeof(v_res->'sub_selected') = 'object'
            and exists (select 1 from jsonb_each_text(v_res->'sub_selected') e where btrim(coalesce(e.value, '')) <> '');
        else
          continue; -- 沒有小題選項的非選題：無法比對，不計入
        end if;

        v_score := v_score + v_got;
        v_max := v_max + v_pts;
        perform public.token_record_answer(new.user_id, v_q.id, v_q.subject_id, 'exam', new.id::text, v_correct, true);
        -- 寫新題：只算有作答的題（空白不算）
        if v_answered then
          perform public.token_award_answer(new.user_id, v_q.id, v_q.subject_id, 'exam', new.id::text, v_correct);
        end if;
      end loop;
    end loop;

    v_first := not exists (select 1 from public.exam_results
                            where user_id = new.user_id and exam_id = new.exam_id);

    insert into public.exam_results
      (session_id, user_id, exam_id, subject_id, verified_score, verified_max, is_first_for_exam, submitted_on)
    values
      (new.id, new.user_id, new.exam_id, v_exam.subject_id, v_score, v_max, v_first, public.token_today())
    on conflict (session_id) do nothing;

    -- 模考達標：這份考卷第一次交卷，得分率達到的最高級距（級距在 token_rules.params.tiers）
    if v_first and v_max > 0 then
      v_pct := round(100 * v_score / v_max, 1);
      select t into v_tier
        from public.token_rules r,
             jsonb_array_elements(case when jsonb_typeof(r.params->'tiers') = 'array'
                                       then r.params->'tiers' else '[]'::jsonb end) t
       where r.code = 'exam_score'
         and (t->>'min_pct') ~ '^[0-9]+(\.[0-9]+)?$'
         and (t->>'tokens') ~ '^[0-9]+$'
         and v_pct >= (t->>'min_pct')::numeric
       order by (t->>'min_pct')::numeric desc
       limit 1;
      if v_tier is not null then
        perform public.token_award(new.user_id, 'exam_score', 'exam:' || new.exam_id, v_exam.subject_id, null,
          jsonb_build_object('exam_id', new.exam_id, 'pct', v_pct, 'tier_pct', (v_tier->>'min_pct')::numeric),
          (v_tier->>'tokens')::integer);
      end if;
    end if;

    perform public.token_check_steady_week(new.user_id);
  exception when others then
    raise warning 'token_after_exam_submit skipped: %', sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function public.token_award_answer(uuid, text, text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.token_record_answer(uuid, text, text, text, text, boolean, boolean) from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
