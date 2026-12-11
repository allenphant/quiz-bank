-- ============================================================================
-- 含老師帳號的版本：和 20261211_tokens_backfill.sql 只差在也算老師帳號。
-- 已經跑過只含學員的版本也可以再跑這份：學員已發過的不會重發，只會補上老師帳號的部分。
-- 代幣補發：依所有學員與老師帳號過往的作答、封存紀錄、模考補發代幣
--
-- 前提：已執行 20261211_tokens.sql。建議先跑 supabase/queries/20261211_tokens_backfill_with_teacher_preview.sql 預覽。
-- 寫入的只有代幣相關的表：token_ledger（補發的代幣）、answer_events（過去的作答紀錄，
-- 讓之後的「訂正成功」看得到以前答錯的題）、exam_results（過去的模考成績，避免把重考當成第一次）。
-- 不改作答、封存、模考或其他任何資料。
-- 可以安全重複執行：每個成就只會發一次，第二次執行不會多發。
-- ============================================================================
-- 共用：這份檔案 A～C 段與另一份含老師版（預覽／補發）完全相同，改其中一份時請一起改。
--
-- 哪些看得出來、哪些看不出來（看不出來的一律不發）：
--   訂正成功：舊資料只記得「按重練」的時間，不記得每次看詳解的時間。
--             只有在「答錯那次最晚可能的日期」早於「答對那次最早可能的日期」時才補發；
--             同一天按重練又答對、看不出答錯是不是前一天的，略過。
--   停用中的成就（目前是「看懂紅筆」）一律不補發。
--   看懂紅筆：封存紅筆的功能 12/11 才上線；在那之前重練的題目，紅筆沒有跟著舊作答封存，
--             看不出紅筆是改哪一次，略過。12/11 之後封存的照規則補發。
--   穩定練習：舊資料沒有每題看詳解的日期，改用學員自己留下的時間點（按重練、最後一次作答更新、
--             模考交卷），每題只算最後一次，所以只會少算。老師批改或留言過的題目不算（更新時間可能是老師的）。
--             本週還沒結束，不補發（之後練習時會照常判斷）。
--   模考達標：每份考卷第一次交卷，資料庫重算分數後依目前級距給。
--   每日 3 次、每週 10 次上限照算（包含已經發過的）；補發的代幣日期記在當時的日期。
-- 補發給學員和老師帳號（不含題庫專帳）。每筆補發的 detail 會有 "backfill": true。

begin;

-- ----------------------------------------------------------------------------
-- A. 準備：只建立暫存表（連線結束就消失），這一段不改任何正式資料
-- ----------------------------------------------------------------------------
drop table if exists pg_temp.bf_answers, pg_temp.bf_exams, pg_temp.bf_days, pg_temp.bf_ledger,
  pg_temp.bf_candidates, pg_temp.bf_new, pg_temp.bf_skipped;

-- 補發給學員和老師帳號（不含題庫專帳）
-- 每一次作答：lo ~ hi 是這次作答「一定落在其中」的時間範圍
--   練習封存紀錄：上一次封存之後 ~ 這次封存（按「重練」）的時間
--   目前的作答：最後一次封存之後 ~ 最後更新時間
--   模考：交卷時間（lo = hi）
create temp table bf_answers (
  user_id uuid not null,
  question_id text not null,
  subject_id text,
  source text not null,          -- practice / exam
  source_ref text not null,      -- 練習：第幾次作答；模考：考卷作答紀錄 id
  attempt_no integer,            -- 練習才有
  is_correct boolean not null,
  verified boolean not null,
  lo timestamptz,                -- null = 不知道多早
  hi timestamptz not null
);

-- 1. 練習：封存的舊作答
insert into bf_answers (user_id, question_id, subject_id, source, source_ref, attempt_no, is_correct, verified, lo, hi)
select x.user_id, x.question_id, x.subject_id, 'practice', x.revision_no::text, x.revision_no,
       x.correct, x.verified, x.lo, x.created_at
  from (
    select r.user_id, r.question_id, q.subject_id, r.revision_no, r.created_at,
           lag(r.created_at) over (partition by r.user_id, r.question_id order by r.revision_no) as lo,
           case
             when q.question_type in ('single_choice', 'multi_choice')
                  and cardinality(public.token_norm_choices(q.answer_keys)) > 0
               then case when cardinality(public.token_norm_choices(r.selected_options)) = 0 then null
                         else public.token_choice_correct(r.selected_options, q.answer_keys) end
             else r.is_correct
           end as correct,
           (q.question_type in ('single_choice', 'multi_choice')
             and cardinality(public.token_norm_choices(q.answer_keys)) > 0) as verified
      from public.attempt_revisions r
      join public.questions q on q.id = r.question_id
      join public.profiles p on p.id = r.user_id and p.role in ('student', 'teacher')
  ) x
 where x.correct is not null;

-- 2. 練習：目前的作答（已看詳解）
insert into bf_answers (user_id, question_id, subject_id, source, source_ref, attempt_no, is_correct, verified, lo, hi)
select x.user_id, x.question_id, x.subject_id, 'practice', x.n::text, x.n, x.correct, x.verified,
       (select max(r.created_at) from public.attempt_revisions r
         where r.user_id = x.user_id and r.question_id = x.question_id and r.revision_no < x.n),
       x.updated_at
  from (
    select a.user_id, a.question_id, q.subject_id, greatest(coalesce(a.attempt_count, 1), 1) as n, a.updated_at,
           case
             when q.question_type in ('single_choice', 'multi_choice')
                  and cardinality(public.token_norm_choices(q.answer_keys)) > 0
               then case when cardinality(public.token_norm_choices(a.selected_options)) = 0 then null
                         else public.token_choice_correct(a.selected_options, q.answer_keys) end
             else a.is_correct
           end as correct,
           (q.question_type in ('single_choice', 'multi_choice')
             and cardinality(public.token_norm_choices(q.answer_keys)) > 0) as verified
      from public.question_attempts a
      join public.questions q on q.id = a.question_id
      join public.profiles p on p.id = a.user_id and p.role in ('student', 'teacher')
     where a.is_revealed = true
  ) x
 where x.correct is not null
   and not exists (select 1 from bf_answers b
                    where b.user_id = x.user_id and b.question_id = x.question_id
                      and b.source = 'practice' and b.source_ref = x.n::text);

-- 3. 模考：已交卷的每一份，資料庫自己重算分數（和交卷時的計分方式相同）
create temp table bf_exams (
  session_id bigint primary key,
  user_id uuid not null,
  exam_id text not null,
  subject_id text,
  score numeric not null,
  max numeric not null,
  submitted_at timestamptz not null,
  is_first boolean not null default false
);

do $bf$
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
  v_sub_max numeric;
  v_n integer;
  v_diff integer;
  v_picked text[];
  v_keys text[];
  v_correct boolean;
  v_score numeric;
  v_max numeric;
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
    v_score := 0;
    v_max := 0;
    for v_sec in select * from jsonb_array_elements(coalesce(v_exam.sections, '[]'::jsonb)) loop
      for v_item in select * from jsonb_array_elements(coalesce(v_sec->'items', '[]'::jsonb)) loop
        select id, subject_id, question_type, answer_keys, options into v_q
          from public.questions where id = v_item->>'question_id';
        if not found then
          continue;
        end if;
        v_pts := coalesce(nullif(v_item->>'points', '')::numeric, 0);
        v_res := coalesce(v_s.item_results->(v_q.id), '{}'::jsonb);
        v_correct := null;

        if v_q.question_type in ('single_choice', 'multi_choice') then
          v_picked := public.token_norm_choices(v_res->'selected');
          v_keys := public.token_norm_choices(v_q.answer_keys);
          if cardinality(v_keys) = 0 then
            continue;
          end if;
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
        else
          continue;
        end if;

        v_score := v_score + v_got;
        v_max := v_max + v_pts;
        insert into bf_answers (user_id, question_id, subject_id, source, source_ref, attempt_no, is_correct, verified, lo, hi)
        values (v_s.user_id, v_q.id, v_q.subject_id, 'exam', v_s.id::text, null, v_correct, true,
                coalesce(v_s.submitted_at, v_s.updated_at), coalesce(v_s.submitted_at, v_s.updated_at));
      end loop;
    end loop;

    insert into bf_exams (session_id, user_id, exam_id, subject_id, score, max, submitted_at)
    values (v_s.id, v_s.user_id, v_s.exam_id, v_exam.subject_id, v_score, v_max, coalesce(v_s.submitted_at, v_s.updated_at));
  end loop;
end
$bf$;

-- 每份考卷第一次交卷（包含資料庫裡已經有的成績）
update bf_exams e set is_first = true
 where not exists (select 1 from bf_exams o
                    where o.user_id = e.user_id and o.exam_id = e.exam_id
                      and (o.submitted_at, o.session_id) < (e.submitted_at, e.session_id));

-- ----------------------------------------------------------------------------
-- B. 找出可以補發的成就（日期一律用台灣時間）
-- ----------------------------------------------------------------------------
create temp table bf_candidates (
  user_id uuid not null,
  rule_code text not null,
  ref_key text not null,
  subject_id text,
  question_id text,
  amount integer,                 -- null = 用規則的代幣數
  award_on date not null,
  sort_at timestamptz not null,
  detail jsonb not null
);

-- 訂正成功：之前答錯，而且「確定」是隔天以後才答對
-- （答錯那次最晚的可能日期，早於答對那次最早的可能日期）
insert into bf_candidates (user_id, rule_code, ref_key, subject_id, question_id, award_on, sort_at, detail)
select c.user_id, 'fix_mistake', 'q:' || c.question_id, c.subject_id, c.question_id,
       (c.hi at time zone 'Asia/Taipei')::date, c.hi,
       jsonb_build_object('source', c.source, 'backfill', true)
  from bf_answers c
 where c.is_correct = true
   and c.lo is not null
   and exists (select 1 from bf_answers w
                where w.user_id = c.user_id and w.question_id = c.question_id
                  and w.is_correct = false
                  and w.hi <= c.lo
                  and (w.hi at time zone 'Asia/Taipei')::date < (c.lo at time zone 'Asia/Taipei')::date);

-- 看懂紅筆：封存的作答上有老師紅筆，之後的練習作答答對
insert into bf_candidates (user_id, rule_code, ref_key, subject_id, question_id, award_on, sort_at, detail)
select c.user_id, 'teacher_redo', 'rev:' || r.id, c.subject_id, c.question_id,
       (c.hi at time zone 'Asia/Taipei')::date, c.hi,
       jsonb_build_object('revision_no', r.revision_no, 'backfill', true)
  from bf_answers c
  cross join lateral (
    select rr.id, rr.revision_no
      from public.attempt_revisions rr
     where rr.user_id = c.user_id and rr.question_id = c.question_id
       and rr.teacher_strokes is not null and rr.teacher_strokes <> '[]'::jsonb
       and rr.revision_no < c.attempt_no
     order by rr.revision_no desc
     limit 1
  ) r
 where c.source = 'practice' and c.is_correct = true
   and exists (select 1 from public.token_rules where code = 'teacher_redo' and is_active = true);

-- 模考達標：每份考卷第一次交卷的得分率，取達到的最高級距
insert into bf_candidates (user_id, rule_code, ref_key, subject_id, question_id, amount, award_on, sort_at, detail)
select e.user_id, 'exam_score', 'exam:' || e.exam_id, e.subject_id, null, (t->>'tokens')::integer,
       (e.submitted_at at time zone 'Asia/Taipei')::date, e.submitted_at,
       jsonb_build_object('exam_id', e.exam_id, 'pct', round(100 * e.score / e.max, 1),
                          'tier_pct', (t->>'min_pct')::numeric, 'backfill', true)
  from bf_exams e
  cross join lateral (
    select t
      from public.token_rules r,
           jsonb_array_elements(case when jsonb_typeof(r.params->'tiers') = 'array'
                                     then r.params->'tiers' else '[]'::jsonb end) t
     where r.code = 'exam_score'
       and (t->>'min_pct') ~ '^[0-9]+(\.[0-9]+)?$'
       and (t->>'tokens') ~ '^[0-9]+$'
       and round(100 * e.score / e.max, 1) >= (t->>'min_pct')::numeric
     order by (t->>'min_pct')::numeric desc
     limit 1
  ) tier
 where e.is_first and e.max > 0;

-- 穩定練習：舊資料沒有每題「看詳解」的時間，改用學員自己留下的時間點，
-- 每題只算最後一次（所以只會少算、不會多算）：
--   按「重練」封存的時間、最後一次作答更新時間（老師批改或留言過的題目不算，因為更新時間可能是老師的）、模考交卷。
-- 某天碰過 3 題以上（題數看規則設定），或交了一份模考，就算練習一天。
create temp table bf_days as
select ev.user_id, ev.d, count(distinct ev.question_id) filter (where ev.question_id is not null) as n_questions,
       bool_or(ev.is_exam) as has_exam
  from (
    select r.user_id, r.question_id, (r.created_at at time zone 'Asia/Taipei')::date as d, false as is_exam
      from public.attempt_revisions r
      join public.profiles p on p.id = r.user_id and p.role in ('student', 'teacher')
    union all
    select a.user_id, a.question_id, (a.updated_at at time zone 'Asia/Taipei')::date, false
      from public.question_attempts a
      join public.profiles p on p.id = a.user_id and p.role in ('student', 'teacher')
     where a.is_revealed = true
       and a.teacher_strokes = '[]'::jsonb
       and coalesce(a.teacher_note, '') = ''
    union all
    select e.user_id, null, (e.submitted_at at time zone 'Asia/Taipei')::date, true
      from bf_exams e
  ) ev
 group by ev.user_id, ev.d;

do $bf$
declare
  v_rule public.token_rules%rowtype;
  v_need integer;
  v_min integer;
  v_grace integer;
  v_this_week date := date_trunc('week', (now() at time zone 'Asia/Taipei')::date)::date;
  v_w record;
  v_used integer;
begin
  select * into v_rule from public.token_rules where code = 'steady_week' and is_active = true;
  if not found then
    return;
  end if;
  v_need := greatest(coalesce((v_rule.params->>'days_per_week')::integer, 4), 1);
  v_min := coalesce((v_rule.params->>'min_answers_per_day')::integer, 3);
  v_grace := coalesce((v_rule.params->>'grace_per_month')::integer, 1);

  for v_w in
    select user_id, date_trunc('week', d)::date as wk, count(*)::integer as days
      from bf_days
     where has_exam or n_questions >= greatest(v_min, 1)
     group by user_id, date_trunc('week', d)::date
    having date_trunc('week', d)::date < v_this_week
     order by user_id, wk
  loop
    if v_w.days >= v_need then
      insert into bf_candidates (user_id, rule_code, ref_key, award_on, sort_at, detail)
      values (v_w.user_id, 'steady_week', 'week:' || v_w.wk, v_w.wk + 6,
              ((v_w.wk + 6)::timestamp at time zone 'Asia/Taipei'),
              jsonb_build_object('week', v_w.wk, 'days', v_w.days, 'backfill', true));
    elsif v_grace > 0 and v_w.days = v_need - 1 and v_w.days > 0 then
      -- 每月補簽次數：已發的（包含這次補發中排在前面的）
      select count(*) into v_used
        from (
          select 1 from public.token_ledger
           where user_id = v_w.user_id and rule_code = 'steady_week'
             and detail->>'grace' = 'true' and detail->>'month' = to_char(v_w.wk, 'YYYY-MM')
             and ref_key <> 'week:' || v_w.wk
          union all
          select 1 from bf_candidates
           where user_id = v_w.user_id and rule_code = 'steady_week'
             and detail->>'grace' = 'true' and detail->>'month' = to_char(v_w.wk, 'YYYY-MM')
        ) u;
      if v_used < v_grace then
        insert into bf_candidates (user_id, rule_code, ref_key, award_on, sort_at, detail)
        values (v_w.user_id, 'steady_week', 'week:' || v_w.wk, v_w.wk + 6,
                ((v_w.wk + 6)::timestamp at time zone 'Asia/Taipei'),
                jsonb_build_object('week', v_w.wk, 'days', v_w.days, 'grace', true,
                                   'month', to_char(v_w.wk, 'YYYY-MM'), 'backfill', true));
      end if;
    end if;
  end loop;
end
$bf$;

-- ----------------------------------------------------------------------------
-- C. 依時間先後套用規則（每個成就只發一次；每日／每週上限照規則算，包含已經發過的）
-- ----------------------------------------------------------------------------
create temp table bf_ledger as
select user_id, rule_code, ref_key, created_on from public.token_ledger where rule_code is not null;

create temp table bf_new (
  seq bigint generated always as identity,
  user_id uuid not null,
  amount integer not null,
  rule_code text not null,
  ref_key text not null,
  subject_id text,
  question_id text,
  detail jsonb not null,
  created_on date not null
);

create temp table bf_skipped (user_id uuid not null, rule_code text not null, ref_key text not null, reason text not null);

do $bf$
declare
  v_c record;
  v_rule public.token_rules%rowtype;
  v_amount integer;
  v_n integer;
  v_week date;
begin
  for v_c in select * from bf_candidates order by sort_at, rule_code, user_id, ref_key loop
    if exists (select 1 from bf_ledger l
                where l.user_id = v_c.user_id and l.rule_code = v_c.rule_code and l.ref_key = v_c.ref_key) then
      continue;
    end if;

    select * into v_rule from public.token_rules where code = v_c.rule_code and is_active = true;
    if not found then
      continue;
    end if;
    v_amount := coalesce(v_c.amount, v_rule.tokens);
    if v_amount is null or v_amount <= 0 then
      continue;
    end if;

    if v_rule.daily_limit is not null then
      select count(*) into v_n from bf_ledger
       where user_id = v_c.user_id and rule_code = v_c.rule_code and created_on = v_c.award_on;
      if v_n >= v_rule.daily_limit then
        insert into bf_skipped values (v_c.user_id, v_c.rule_code, v_c.ref_key, 'daily_limit');
        continue;
      end if;
    end if;

    if v_rule.weekly_limit is not null then
      v_week := date_trunc('week', v_c.award_on)::date;
      select count(*) into v_n from bf_ledger
       where user_id = v_c.user_id and rule_code = v_c.rule_code
         and created_on >= v_week and created_on < v_week + 7;
      if v_n >= v_rule.weekly_limit then
        insert into bf_skipped values (v_c.user_id, v_c.rule_code, v_c.ref_key, 'weekly_limit');
        continue;
      end if;
    end if;

    insert into bf_ledger (user_id, rule_code, ref_key, created_on)
    values (v_c.user_id, v_c.rule_code, v_c.ref_key, v_c.award_on);
    insert into bf_new (user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on)
    values (v_c.user_id, v_amount, v_c.rule_code, v_c.ref_key, v_c.subject_id, v_c.question_id, v_c.detail, v_c.award_on);
  end loop;
end
$bf$;

-- 超過上限、但同一題之後又有另一次符合條件且有發到的，不算「沒發到」
delete from bf_skipped s
 where exists (select 1 from bf_new n where n.user_id = s.user_id and n.rule_code = s.rule_code and n.ref_key = s.ref_key)
    or exists (select 1 from bf_ledger l where l.user_id = s.user_id and l.rule_code = s.rule_code and l.ref_key = s.ref_key);

-- ----------------------------------------------------------------------------
-- D. 寫入（只寫代幣相關的表；已經有的一律不動）
-- ----------------------------------------------------------------------------
insert into public.answer_events
  (user_id, question_id, subject_id, source, source_ref, is_correct, was_wrong, verified, answered_on, answered_at)
select user_id, question_id, subject_id, source, source_ref, is_correct, (is_correct = false), verified,
       (hi at time zone 'Asia/Taipei')::date, hi
  from bf_answers
on conflict (user_id, question_id, source, source_ref) do nothing;

insert into public.exam_results
  (session_id, user_id, exam_id, subject_id, verified_score, verified_max, is_first_for_exam, submitted_on, submitted_at)
select session_id, user_id, exam_id, subject_id, score, max, is_first,
       (submitted_at at time zone 'Asia/Taipei')::date, submitted_at
  from bf_exams
on conflict (session_id) do nothing;

-- 12/11 之後才交的卷，如果其實以前交過同一份，就不是「第一次交卷」
update public.exam_results r
   set is_first_for_exam = false
  from bf_exams e
 where e.session_id = r.session_id and e.is_first = false and r.is_first_for_exam = true;

insert into public.token_ledger (user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on)
select user_id, amount, rule_code, ref_key, subject_id, question_id, detail, created_on
  from bf_new
 order by seq
on conflict do nothing;

commit;

-- 每個帳號：這次補發（或將會補發）多少，以及舊資料看不出來而略過的
select coalesce(nullif(p.display_name, ''), p.email) as "帳號",
       coalesce(sum(n.amount) filter (where n.rule_code = 'fix_mistake'), 0)  as "訂正成功",
       coalesce(sum(n.amount) filter (where n.rule_code = 'steady_week'), 0)  as "穩定練習",
       coalesce(sum(n.amount) filter (where n.rule_code = 'exam_score'), 0)   as "模考達標",
       coalesce(sum(n.amount), 0) as "補發合計",
       concat_ws('；',
         nullif(format('訂正無法確認是隔天以後 %s 題',
           (select count(distinct (c.question_id)) from bf_answers c
             where c.user_id = p.id and c.is_correct = true
               and exists (select 1 from bf_answers w
                            where w.user_id = c.user_id and w.question_id = c.question_id
                              and w.is_correct = false and w.hi <= c.hi
                              and not (w.source = c.source and w.source_ref = c.source_ref))
               and not exists (select 1 from bf_ledger l
                                where l.user_id = c.user_id and l.rule_code = 'fix_mistake' and l.ref_key = 'q:' || c.question_id)
               and not exists (select 1 from bf_skipped s
                                where s.user_id = c.user_id and s.rule_code = 'fix_mistake' and s.ref_key = 'q:' || c.question_id))),
           '訂正無法確認是隔天以後 0 題'),
         nullif(format('紅筆無法判斷是改哪一次 %s 題',
           (select count(*) from public.question_attempts a
             join public.token_rules tr on tr.code = 'teacher_redo' and tr.is_active = true
             where a.user_id = p.id and a.teacher_strokes <> '[]'::jsonb and a.attempt_count > 1 and a.is_correct = true)),
           '紅筆無法判斷是改哪一次 0 題'),
         nullif(format('超過每日／每週上限 %s 次', (select count(*) from bf_skipped s where s.user_id = p.id)),
           '超過每日／每週上限 0 次')
       ) as "略過（舊資料看不出來或超過上限）"
  from public.profiles p
  left join bf_new n on n.user_id = p.id
 where p.role in ('student', 'teacher')
 group by p.id, p.display_name, p.email
 order by "補發合計" desc, "帳號";
