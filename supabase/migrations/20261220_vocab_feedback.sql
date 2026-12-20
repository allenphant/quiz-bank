-- 每日單字：每天做完 5 題後選「太難 / 剛剛好 / 太簡單」（Allen 12/20「照這樣做」）
-- 每個學生有自己的新字級數（一開始照單字表設定，目前第 3 級）：
--   太簡單 → 隔天新字升一級（最高 6）；太難 → 降一級（最低 1）；剛剛好 → 不變。
-- 同一天可以改選，改選時從當天選之前的級數重新算，不會連升兩級。
-- 單字本的題目不受影響；選這個不給代幣。老師看得到每個人選了什麼、現在第幾級。
-- 還原：/mnt/project-files/quiz-bank/vocab_feedback/undo.sql

begin;

create table if not exists public.vocab_learners (
  user_id uuid not null references auth.users (id) on delete cascade,
  list_id text not null references public.vocab_lists (id) on update cascade,
  level smallint not null check (level between 1 and 6),
  updated_at timestamptz not null default now(),
  primary key (user_id, list_id)
);
alter table public.vocab_learners enable row level security;
drop policy if exists vocab_learners_select on public.vocab_learners;
create policy vocab_learners_select on public.vocab_learners
  for select to authenticated using (auth.uid() = user_id or public.is_teacher());
revoke all on public.vocab_learners from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_learners from authenticated;
grant select on public.vocab_learners to authenticated;

create table if not exists public.vocab_feedback (
  user_id uuid not null references auth.users (id) on delete cascade,
  list_id text not null references public.vocab_lists (id) on update cascade,
  day date not null,
  rating text not null check (rating in ('hard', 'ok', 'easy')),
  level_before smallint not null,
  level_after smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, list_id, day)
);
alter table public.vocab_feedback enable row level security;
drop policy if exists vocab_feedback_select on public.vocab_feedback;
create policy vocab_feedback_select on public.vocab_feedback
  for select to authenticated using (auth.uid() = user_id or public.is_teacher());
revoke all on public.vocab_feedback from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_feedback from authenticated;
grant select on public.vocab_feedback to authenticated;

-- 學生：做完今天 5 題後選一次（同一天可以改）
create or replace function public.vocab_feedback_save(p_rating text, p_list text default 'ceec7000')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_list public.vocab_lists%rowtype;
  v_day date := public.token_today();
  v_before integer;
  v_after integer;
begin
  v_list := public.vocab_check_access(p_list);
  if p_rating not in ('hard', 'ok', 'easy') then
    raise exception '選項不對';
  end if;
  if not exists (select 1 from public.vocab_daily d where d.user_id = v_uid and d.list_id = p_list and d.day = v_day)
     or exists (select 1 from public.vocab_daily d where d.user_id = v_uid and d.list_id = p_list and d.day = v_day and d.chosen is null) then
    raise exception '今天的 5 題做完再選';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vocab_daily:' || v_uid::text, 0));
  select f.level_before into v_before from public.vocab_feedback f
   where f.user_id = v_uid and f.list_id = p_list and f.day = v_day;
  if v_before is null then
    v_before := coalesce((select l.level from public.vocab_learners l where l.user_id = v_uid and l.list_id = p_list),
                         (v_list.settings ->> 'start_level')::int, 1);
  end if;
  v_after := least(6, greatest(1, v_before + case p_rating when 'easy' then 1 when 'hard' then -1 else 0 end));
  insert into public.vocab_feedback (user_id, list_id, day, rating, level_before, level_after)
  values (v_uid, p_list, v_day, p_rating, v_before, v_after)
  on conflict (user_id, list_id, day) do update set
    rating = excluded.rating, level_after = excluded.level_after, updated_at = now();
  insert into public.vocab_learners (user_id, list_id, level, updated_at)
  values (v_uid, p_list, v_after, now())
  on conflict (user_id, list_id) do update set level = excluded.level, updated_at = now();
  return jsonb_build_object('rating', p_rating, 'level', v_after, 'level_before', v_before);
end;
$$;
revoke all on function public.vocab_feedback_save(text, text) from public, anon;
grant execute on function public.vocab_feedback_save(text, text) to authenticated;

-- 出題：新字從自己的級數開始（沒有就照單字表設定）；回傳多了 level 和今天選的 feedback
create or replace function public.vocab_daily_start(p_list text default 'ceec7000')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_list public.vocab_lists%rowtype;
  v_day date := public.token_today();
  v_total integer;
  v_nb integer;
  v_start integer;
  v_slot integer := 0;
  v_ids text[] := '{}';
  v_from_nb boolean[] := '{}';
  v_word public.vocab_words%rowtype;
  v_types text[];
  v_type text;
  v_opts text[];
  v_answer integer;
  i integer;
begin
  v_list := public.vocab_check_access(p_list);
  perform pg_advisory_xact_lock(hashtextextended('vocab_daily:' || v_uid::text, 0));

  if not exists (select 1 from public.vocab_daily where user_id = v_uid and day = v_day) then
    v_total := least(5, greatest(1, coalesce((v_list.settings ->> 'per_day_total')::int, 5)));
    v_nb := least(v_total, greatest(0, coalesce((v_list.settings ->> 'per_day_notebook')::int, 2)));
    v_start := coalesce((select l.level from public.vocab_learners l where l.user_id = v_uid and l.list_id = p_list),
                        (v_list.settings ->> 'start_level')::int, 1);

    -- 單字本：今天以前看過、最久沒看到的先出
    select coalesce(array_agg(word_id), '{}') into v_ids from (
      select p.word_id
        from public.vocab_progress p
        join public.vocab_words w on w.id = p.word_id
       where p.user_id = v_uid and p.in_notebook and w.list_id = p_list and w.is_active
         and p.last_seen < v_day
       order by p.last_seen, random()
       limit v_nb
    ) t;
    v_from_nb := array_fill(true, array[cardinality(v_ids)]);

    -- 新單字：從 start_level 開始一級一級往上，同一級裡每個人的順序不同（固定的亂序）
    v_ids := v_ids || coalesce((select array_agg(id) from (
      select w.id
        from public.vocab_words w
       where w.list_id = p_list and w.is_active
         and not exists (select 1 from public.vocab_progress p where p.user_id = v_uid and p.word_id = w.id)
       order by (w.level < v_start), w.level, md5(v_uid::text || w.id)
       limit v_total - cardinality(v_ids)
    ) t), '{}');
    v_from_nb := v_from_nb || array_fill(false, array[cardinality(v_ids) - cardinality(v_from_nb)]);

    -- 新單字用完了：用單字本裡的字補滿
    if cardinality(v_ids) < v_total then
      v_ids := v_ids || coalesce((select array_agg(word_id) from (
        select p.word_id
          from public.vocab_progress p
          join public.vocab_words w on w.id = p.word_id
         where p.user_id = v_uid and p.in_notebook and w.list_id = p_list and w.is_active
           and p.last_seen < v_day and not (p.word_id = any (v_ids))
         order by p.last_seen, random()
         limit v_total - cardinality(v_ids)
      ) t), '{}');
      v_from_nb := v_from_nb || array_fill(true, array[cardinality(v_ids) - cardinality(v_from_nb)]);
    end if;

    for i in 1 .. cardinality(v_ids) loop
      select * into v_word from public.vocab_words where id = v_ids[i];
      v_types := array['en_zh', 'zh_en'];
      if v_word.fill_ok then v_types := v_types || 'fill'::text; end if;
      v_type := v_types[1 + floor(random() * cardinality(v_types))::int];
      if v_type = 'fill' then
        v_opts := array[v_word.h] || v_word.fill_d;
      else
        v_opts := array[v_word.id] || v_word.mean_d;
      end if;
      -- 打亂選項，記下正確答案的位置
      select array_agg(o order by r) into v_opts
        from (select o, random() as r from unnest(v_opts) as o) s;
      v_answer := array_position(v_opts, case when v_type = 'fill' then v_word.h else v_word.id end) - 1;
      v_slot := v_slot + 1;
      insert into public.vocab_daily (user_id, day, slot, list_id, word_id, qtype, options, answer, from_notebook)
      values (v_uid, v_day, v_slot, p_list, v_word.id, v_type, v_opts, v_answer, v_from_nb[i]);
    end loop;
  end if;

  return jsonb_build_object(
    'day', v_day,
    'list', jsonb_build_object('id', v_list.id, 'title', v_list.title, 'source_note', v_list.source_note,
                               'open_to_students', v_list.open_to_students,
                               'leave_after_streak', coalesce((v_list.settings ->> 'leave_after_streak')::int, 3)),
    'items', coalesce((select jsonb_agg(public.vocab_item_json(d) order by d.slot)
                         from public.vocab_daily d where d.user_id = v_uid and d.day = v_day), '[]'::jsonb),
    'notebook_count', (select count(*) from public.vocab_progress p join public.vocab_words w on w.id = p.word_id
                        where p.user_id = v_uid and p.in_notebook and w.list_id = p_list),
    'seen_count', (select count(*) from public.vocab_progress p join public.vocab_words w on w.id = p.word_id
                    where p.user_id = v_uid and w.list_id = p_list),
    'word_count', (select count(*) from public.vocab_words w where w.list_id = p_list and w.is_active),
    'level', coalesce((select l.level from public.vocab_learners l where l.user_id = v_uid and l.list_id = p_list),
                      (v_list.settings ->> 'start_level')::int, 1),
    'feedback', (select f.rating from public.vocab_feedback f where f.user_id = v_uid and f.list_id = p_list and f.day = v_day)
  );
end;
$$;
revoke all on function public.vocab_daily_start(text) from public, anon;
grant execute on function public.vocab_daily_start(text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- 檢查（只讀）
-- select l.user_id, l.level, l.updated_at from public.vocab_learners l order by l.updated_at desc;
-- select f.user_id, f.day, f.rating, f.level_before, f.level_after from public.vocab_feedback f order by f.day desc;
