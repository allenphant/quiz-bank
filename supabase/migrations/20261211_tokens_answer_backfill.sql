-- ============================================================================
-- 代幣補發：「寫新題」，依過去紀錄找每一題第一次作答
--
-- 前提：已執行 20261211_tokens_answer_question.sql。建議先跑
-- supabase/queries/20261211_tokens_answer_backfill_preview.sql 預覽。
-- 只寫入 token_ledger，不改作答、封存、模考或其他任何資料。
-- 這份和預覽的計算段完全相同，改一份請一起改。
-- 規則：每個帳號（學員和老師帳號）每一題只算第一次作答，答對得 2、答錯得 1（數字照 token_rules 的「寫新題」）。
--   練習：封存的舊作答和目前的作答（已看詳解）；單選、多選用選項比對答案，非選題用學生自評（沒自評的不算）。
--   模考：已交卷、有作答的題（空白不算；沒有小題選項的非選題無法比對，不算）。
--   先後用每次作答「最晚可能」的時間排（封存時間、最後更新時間、交卷時間）。
--   已經發過「寫新題」的題目一律略過，所以可以安全重複執行。
--   代幣日期記在當時那一天。每筆補發的 detail 會有 "backfill": true。
-- ============================================================================

begin;

drop table if exists pg_temp.qa_answers, pg_temp.qa_first;

-- 每一次作答（只算看得出對錯的）：練習封存紀錄、目前的作答、模考有作答的題
-- at 是這次作答「最晚可能」的時間，用來排先後
create temp table qa_answers (
  user_id uuid not null,
  question_id text not null,
  subject_id text,
  source text not null,          -- practice / exam
  attempt_no integer,            -- 練習才有
  is_correct boolean not null,
  at timestamptz not null
);

-- 1. 練習：封存的舊作答
insert into qa_answers (user_id, question_id, subject_id, source, attempt_no, is_correct, at)
select x.user_id, x.question_id, x.subject_id, 'practice', x.revision_no, x.correct, x.created_at
  from (
    select r.user_id, r.question_id, q.subject_id, r.revision_no, r.created_at,
           case
             when q.question_type in ('single_choice', 'multi_choice')
                  and cardinality(public.token_norm_choices(q.answer_keys)) > 0
               then case when cardinality(public.token_norm_choices(r.selected_options)) = 0 then null
                         else public.token_choice_correct(r.selected_options, q.answer_keys) end
             else r.is_correct
           end as correct
      from public.attempt_revisions r
      join public.questions q on q.id = r.question_id
      join public.profiles p on p.id = r.user_id and p.role in ('student', 'teacher')
  ) x
 where x.correct is not null;

-- 2. 練習：目前的作答（已看詳解）
insert into qa_answers (user_id, question_id, subject_id, source, attempt_no, is_correct, at)
select x.user_id, x.question_id, x.subject_id, 'practice', x.n, x.correct, x.updated_at
  from (
    select a.user_id, a.question_id, q.subject_id, greatest(coalesce(a.attempt_count, 1), 1) as n, a.updated_at,
           case
             when q.question_type in ('single_choice', 'multi_choice')
                  and cardinality(public.token_norm_choices(q.answer_keys)) > 0
               then case when cardinality(public.token_norm_choices(a.selected_options)) = 0 then null
                         else public.token_choice_correct(a.selected_options, q.answer_keys) end
             else a.is_correct
           end as correct
      from public.question_attempts a
      join public.questions q on q.id = a.question_id
      join public.profiles p on p.id = a.user_id and p.role in ('student', 'teacher')
     where a.is_revealed = true
  ) x
 where x.correct is not null
   and not exists (select 1 from qa_answers b
                    where b.user_id = x.user_id and b.question_id = x.question_id
                      and b.source = 'practice' and b.attempt_no = x.n);

-- 3. 模考：已交卷的每一份，有作答的題（和交卷時的判定方式相同；空白不算）
do $qa$
declare
  v_s record;
  v_exam record;
  v_sec jsonb;
  v_item jsonb;
  v_sq jsonb;
  v_q record;
  v_res jsonb;
  v_pts numeric;
  v_got numeric;
  v_picked text[];
  v_keys text[];
  v_correct boolean;
  v_answered boolean;
begin
  for v_s in
    select s.* from public.mock_exam_sessions s
      join public.profiles p on p.id = s.user_id and p.role in ('student', 'teacher')
     where s.status = 'submitted'
  loop
    select id, subject_id, sections into v_exam from public.mock_exams where id = v_s.exam_id;
    if not found then
      continue;
    end if;
    for v_sec in select * from jsonb_array_elements(coalesce(v_exam.sections, '[]'::jsonb)) loop
      for v_item in select * from jsonb_array_elements(coalesce(v_sec->'items', '[]'::jsonb)) loop
        select id, subject_id, question_type, answer_keys into v_q
          from public.questions where id = v_item->>'question_id';
        if not found then
          continue;
        end if;
        v_pts := coalesce(nullif(v_item->>'points', '')::numeric, 0);
        v_res := coalesce(v_s.item_results->(v_q.id), '{}'::jsonb);
        if v_q.question_type in ('single_choice', 'multi_choice') then
          v_picked := public.token_norm_choices(v_res->'selected');
          v_keys := public.token_norm_choices(v_q.answer_keys);
          if cardinality(v_keys) = 0 then
            continue;
          end if;
          v_answered := cardinality(v_picked) > 0;
          if v_q.question_type = 'single_choice' then
            v_correct := cardinality(v_picked) = 1 and v_picked = v_keys;
          else
            v_correct := cardinality(v_picked) > 0
              and not exists ((select unnest(v_picked) except select unnest(v_keys))
                              union all
                              (select unnest(v_keys) except select unnest(v_picked)));
          end if;
        elsif jsonb_typeof(v_item->'sub_questions') = 'array' and jsonb_array_length(v_item->'sub_questions') > 0 then
          v_got := 0;
          for v_sq in select * from jsonb_array_elements(v_item->'sub_questions') loop
            if coalesce(btrim(v_sq->>'answer_key'), '') <> ''
               and upper(btrim(coalesce(v_res->'sub_selected'->>(v_sq->>'id'), ''))) = upper(btrim(v_sq->>'answer_key')) then
              v_got := v_got + coalesce(nullif(v_sq->>'points', '')::numeric, 0);
            end if;
          end loop;
          v_correct := least(v_got, v_pts) >= v_pts and v_pts > 0;
          v_answered := jsonb_typeof(v_res->'sub_selected') = 'object'
            and exists (select 1 from jsonb_each_text(v_res->'sub_selected') e where btrim(coalesce(e.value, '')) <> '');
        else
          continue;
        end if;
        if v_answered then
          insert into qa_answers (user_id, question_id, subject_id, source, attempt_no, is_correct, at)
          values (v_s.user_id, v_q.id, v_q.subject_id, 'exam', null, v_correct,
                  coalesce(v_s.submitted_at, v_s.updated_at));
        end if;
      end loop;
    end loop;
  end loop;
end
$qa$;

-- 每個帳號、每一題的第一次作答（時間最早；同一題練習以作答次數排）
create temp table qa_first as
select distinct on (a.user_id, a.question_id)
       a.user_id, a.question_id, a.subject_id, a.source, a.is_correct, a.at,
       (a.at at time zone 'Asia/Taipei')::date as award_on,
       case when a.is_correct then coalesce(r.tokens, 2)
            else coalesce(case when (r.params->>'wrong_tokens') ~ '^[0-9]+$' then (r.params->>'wrong_tokens')::integer end, 1)
       end as amount,
       exists (select 1 from public.token_ledger l
                where l.user_id = a.user_id and l.rule_code = 'answer_question'
                  and l.ref_key = 'q:' || a.question_id) as already
  from qa_answers a
  left join public.token_rules r on r.code = 'answer_question'
 order by a.user_id, a.question_id, a.at, a.attempt_no nulls last;

-- 「寫新題」還沒建立或已停用時，不補發
delete from qa_first
 where not exists (select 1 from public.token_rules where code = 'answer_question' and is_active = true);

insert into public.token_ledger (user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on)
select f.user_id, f.amount, 'answer_question', 'q:' || f.question_id, f.subject_id, f.question_id,
       jsonb_build_object('source', f.source, 'correct', f.is_correct, 'backfill', true), f.award_on
  from qa_first f
 where not f.already and f.amount > 0
on conflict do nothing;

commit;

-- 每個帳號：這次補發（或將會補發）多少
select coalesce(nullif(p.display_name, ''), p.email) as "帳號",
       count(*) filter (where not f.already and f.is_correct)     as "答對題數",
       count(*) filter (where not f.already and not f.is_correct) as "答錯題數",
       coalesce(sum(f.amount) filter (where not f.already), 0)    as "補發代幣",
       count(*) filter (where f.already)                          as "已經發過（略過）"
  from qa_first f
  join public.profiles p on p.id = f.user_id
 group by p.id, p.display_name, p.email
 order by "補發代幣" desc, "帳號";
