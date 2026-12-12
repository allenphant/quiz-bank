-- 試寫區：新題目先給管理員試寫，通過才發行給學生（v2026.12.08.65）
--
-- Allen 的要求（12/12）：要有一個管理員才看得到的試寫區，人工通過了才發行給學生。
--
-- questions.review_status 三種狀態：
--   'draft'     試寫：只有管理員（can_edit_content）看得到，練習頁題目上有「試寫」標記
--   'published' 已發行：學生看得到（跟現在一樣，還要 is_active = true、學生有這個科目）
--   'returned'  退回：管理員看得到、學生看不到，review_note 寫退回原因，等修好再發行
--
-- 現有題目全部是 'published'，學生看到的跟現在完全一樣。
-- 之後新增的題目（不管是 App 裡新增、匯入 JSON 或 SQL insert）沒寫 review_status 的話，預設是 'draft'。
-- 已經存在的題目用 upsert 更新時，review_status 不會被改動。
--
-- 代幣：試寫或退回的題目作答不記作答紀錄、不給代幣（試寫是審題，不算練習）。
-- 發行之後才開始算。管理員試寫過的題目，之後重做通常也不會再拿「寫新題」（那條規則只給第一次）。
--
-- 這個檔案可以重複執行。

alter table public.questions add column if not exists review_status text not null default 'published';
alter table public.questions add column if not exists review_note text not null default '';
alter table public.questions add column if not exists reviewed_at timestamptz;
alter table public.questions add column if not exists reviewed_by uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'questions_review_status_check') then
    alter table public.questions
      add constraint questions_review_status_check
      check (review_status in ('draft', 'published', 'returned'));
  end if;
end $$;

-- 加欄位時已有的題目都填成 'published'；從現在起新題目預設是試寫
alter table public.questions alter column review_status set default 'draft';

create index if not exists questions_review_pending_idx
  on public.questions (review_status) where review_status <> 'published';

-- 狀態改變時記下是誰、什麼時候改的
create or replace function public.questions_track_review()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.review_status is distinct from old.review_status then
    new.reviewed_at := now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_questions_track_review on public.questions;
create trigger trg_questions_track_review
  before update on public.questions
  for each row execute function public.questions_track_review();

-- 學生只讀得到已發行的題目；管理員照舊讀得到全部
drop policy if exists "Authorized users read questions" on public.questions;
create policy "Authorized users read questions" on public.questions
  for select
  using (
    can_edit_content()
    or (is_active = true and review_status = 'published' and can_access_subject(subject_id))
  );

-- 代幣：試寫／退回的題目不記作答、不給代幣（以下兩個函式只在開頭多一個檢查，其他跟現在一樣）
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
  -- 試寫或退回的題目：不算作答
  if exists (select 1 from public.questions
              where id = p_question_id and review_status <> 'published') then
    return;
  end if;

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
    return;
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

  if p_source = 'practice' then
    perform public.token_award_answer(p_user_id, p_question_id, p_subject_id, p_source, p_source_ref, p_is_correct);
  end if;

  if p_is_correct = true then
    perform public.token_on_correct_answer(p_user_id, p_question_id, p_subject_id, p_source, p_source_ref);
  end if;
end;
$$;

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

notify pgrst, 'reload schema';
