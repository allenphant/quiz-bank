-- 每日單字測驗（英文 7000 單）
-- 每天 5 題：我的單字本 2 題（有的話）+ 新單字 3 題；題型 英選中 / 中選英 / 例句填空 混著出。
-- 答對一題 +1 代幣（vocab_daily，一天最多 5 個）。新單字答錯 → 進「我的單字本」；
-- 單字本裡的字連續答對 3 次 → 離開單字本。
-- 題目和正確答案只在伺服器上產生和檢查（vocab_daily 學生讀不到），學生只能透過
-- vocab_daily_start / vocab_answer 兩個函式拿題目、交答案。
-- vocab_lists.open_to_students = false 時只有老師（管理員）能用，開放給學生時再改成 true。
-- 單字資料（vocab_words）由管理員帳號從網站上的 data/vocab/ceec7000.json 匯入（vocab_import）。
-- 還原：/mnt/project-files/quiz-bank/vocab_daily/undo.sql

begin;

create table if not exists public.vocab_lists (
  id text primary key,
  title text not null,
  source_note text not null default '',
  open_to_students boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.vocab_lists (id, title, source_note, open_to_students, settings, sort_order)
values ('ceec7000', '大考 7000 單',
        '單字表：大學入學考試中心「高中英文參考詞彙表」（111 學年度起適用），僅供非商業教學使用。中文解釋與例句為本站自編。',
        false, '{"start_level": 3, "per_day_notebook": 2, "per_day_total": 5, "leave_after_streak": 3}'::jsonb, 1)
on conflict (id) do nothing;

alter table public.vocab_lists enable row level security;
drop policy if exists vocab_lists_select on public.vocab_lists;
create policy vocab_lists_select on public.vocab_lists
  for select to authenticated using (true);
revoke all on public.vocab_lists from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_lists from authenticated;
grant select on public.vocab_lists to authenticated;

create table if not exists public.vocab_words (
  id text primary key,                       -- 例：L3-0101（第 3 級第 101 個）
  list_id text not null references public.vocab_lists (id) on update cascade,
  w text not null,                           -- 顯示用，例：congratulation(s)
  h text not null,                           -- 原形，例句填空的答案
  pos text not null default '',
  level smallint not null check (level between 1 and 6),
  zh text not null,                          -- 簡短中文（選項用）
  zh_full text not null default '',
  ex_en text not null default '',
  ex_zh text not null default '',
  fill_ok boolean not null default false,    -- 能不能出例句填空
  blank_start integer,                       -- 例句中挖空的位置（字元位置，從 0 開始）
  blank_end integer,
  fill_d text[] not null default '{}',       -- 例句填空的 3 個錯誤選項（英文單字）
  mean_d text[] not null default '{}',       -- 英選中 / 中選英的 3 個錯誤選項（單字 id）
  is_active boolean not null default true,   -- false = 不出題（敏感字等）
  updated_at timestamptz not null default now(),
  check (not fill_ok or (blank_start is not null and blank_end > blank_start and cardinality(fill_d) = 3))
);
create index if not exists vocab_words_list_level on public.vocab_words (list_id, level);

alter table public.vocab_words enable row level security;
drop policy if exists vocab_words_select on public.vocab_words;
create policy vocab_words_select on public.vocab_words
  for select to authenticated using (true);
revoke all on public.vocab_words from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_words from authenticated;
grant select on public.vocab_words to authenticated;

-- 每個學生每個字的狀態。in_notebook = 在「我的單字本」裡。
create table if not exists public.vocab_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  word_id text not null references public.vocab_words (id) on update cascade on delete cascade,
  in_notebook boolean not null default false,
  streak smallint not null default 0,        -- 在單字本裡連續答對幾次
  right_n integer not null default 0,
  wrong_n integer not null default 0,
  first_seen date not null,
  last_seen date not null,
  added_at timestamptz,                      -- 最近一次進單字本
  left_at timestamptz,                       -- 最近一次離開單字本
  primary key (user_id, word_id)
);
create index if not exists vocab_progress_notebook on public.vocab_progress (user_id) where in_notebook;

alter table public.vocab_progress enable row level security;
drop policy if exists vocab_progress_select on public.vocab_progress;
create policy vocab_progress_select on public.vocab_progress
  for select to authenticated using (auth.uid() = user_id or public.is_teacher());
revoke all on public.vocab_progress from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_progress from authenticated;
grant select on public.vocab_progress to authenticated;

-- 每天的 5 題。answer 是正確選項的位置（0~3），學生讀不到這張表，只有老師可以看。
create table if not exists public.vocab_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  slot smallint not null check (slot between 1 and 5),
  list_id text not null references public.vocab_lists (id) on update cascade,
  word_id text not null references public.vocab_words (id) on update cascade on delete cascade,
  qtype text not null check (qtype in ('en_zh', 'zh_en', 'fill')),
  options text[] not null check (cardinality(options) = 4),  -- en_zh / zh_en：單字 id；fill：英文單字
  answer smallint not null check (answer between 0 and 3),
  from_notebook boolean not null default false,
  chosen smallint check (chosen between 0 and 3),
  is_correct boolean,
  tokens integer not null default 0,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, day, slot)
);

alter table public.vocab_daily enable row level security;
drop policy if exists vocab_daily_select on public.vocab_daily;
create policy vocab_daily_select on public.vocab_daily
  for select to authenticated using (public.is_teacher());
revoke all on public.vocab_daily from anon;
revoke insert, update, delete, truncate, references, trigger on public.vocab_daily from authenticated;
grant select on public.vocab_daily to authenticated;

insert into public.token_rules (code, title, description, tokens, daily_limit, params, is_active, sort_order)
values ('vocab_daily', '每日單字', '每日單字測驗答對一題 +1 代幣，一天最多 5 個。', 1, 5, '{}'::jsonb, true, 20)
on conflict (code) do nothing;

-- 誰能用：已登入、沒停用，而且這個單字表已開放或是老師。
create or replace function public.vocab_check_access(p_list text)
returns public.vocab_lists
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_list public.vocab_lists%rowtype;
begin
  if auth.uid() is null then
    raise exception '請先登入';
  end if;
  if exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_archived) then
    raise exception '這個帳號已停用';
  end if;
  select * into v_list from public.vocab_lists where id = p_list;
  if not found then
    raise exception '找不到這個單字表';
  end if;
  if not v_list.open_to_students and not public.is_teacher() then
    raise exception '每日單字還沒開放';
  end if;
  return v_list;
end;
$$;
revoke all on function public.vocab_check_access(text) from public, anon, authenticated;

-- 一題給學生看的樣子。答完才附上正確答案、中文解釋和例句。
create or replace function public.vocab_item_json(d public.vocab_daily)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'day', d.day, 'slot', d.slot, 'qtype', d.qtype, 'from_notebook', d.from_notebook,
    'word_id', d.word_id,
    'prompt', case d.qtype
      when 'en_zh' then jsonb_build_object('w', w.w, 'pos', w.pos)
      when 'zh_en' then jsonb_build_object('zh', w.zh, 'pos', w.pos)
      else jsonb_build_object('before', substr(w.ex_en, 1, w.blank_start),
                              'after', substr(w.ex_en, w.blank_end + 1))
    end,
    'options', case d.qtype
      when 'fill' then to_jsonb(d.options)
      else (select jsonb_agg(case when d.qtype = 'en_zh' then o.zh else o.w end order by x.n)
              from unnest(d.options) with ordinality as x(oid, n)
              join public.vocab_words o on o.id = x.oid)
    end,
    'chosen', d.chosen,
    'is_correct', d.is_correct,
    'tokens', d.tokens,
    'answer', case when d.chosen is null then null else d.answer end,
    'word', case when d.chosen is null then null else jsonb_build_object(
      'w', w.w, 'h', w.h, 'pos', w.pos, 'level', w.level, 'zh', w.zh, 'zh_full', w.zh_full,
      'ex_en', w.ex_en, 'ex_zh', w.ex_zh) end
  )
  from public.vocab_words w
  where w.id = d.word_id;
$$;
revoke all on function public.vocab_item_json(public.vocab_daily) from public, anon, authenticated;

-- 打開每日單字：今天還沒出題就出 5 題，回傳今天的題目（答過的附答案）。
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
    v_start := coalesce((v_list.settings ->> 'start_level')::int, 1);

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
    'word_count', (select count(*) from public.vocab_words w where w.list_id = p_list and w.is_active)
  );
end;
$$;
revoke all on function public.vocab_daily_start(text) from public, anon;
grant execute on function public.vocab_daily_start(text) to authenticated;

-- 交答案：只能答今天的題，每題只能答一次。答對發代幣，並更新單字本。
create or replace function public.vocab_answer(p_slot integer, p_choice integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_day date := public.token_today();
  d public.vocab_daily%rowtype;
  p public.vocab_progress%rowtype;
  v_ok boolean;
  v_tokens integer := 0;
  v_left boolean := false;
  v_added boolean := false;
  v_need integer;
begin
  if p_choice is null or p_choice < 0 or p_choice > 3 then
    raise exception '選項不對';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('vocab_daily:' || v_uid::text, 0));
  select * into d from public.vocab_daily where user_id = v_uid and day = v_day and slot = p_slot for update;
  if not found then
    raise exception '找不到這一題，可能已經過了一天，請重新打開每日單字';
  end if;
  perform public.vocab_check_access(d.list_id);
  if d.chosen is not null then
    return jsonb_build_object('item', public.vocab_item_json(d), 'already', true);
  end if;

  v_ok := (p_choice = d.answer);
  select coalesce((settings ->> 'leave_after_streak')::int, 3) into v_need from public.vocab_lists where id = d.list_id;

  select * into p from public.vocab_progress where user_id = v_uid and word_id = d.word_id for update;
  if not found then
    insert into public.vocab_progress (user_id, word_id, in_notebook, streak, right_n, wrong_n, first_seen, last_seen, added_at)
    values (v_uid, d.word_id, not v_ok, 0, case when v_ok then 1 else 0 end, case when v_ok then 0 else 1 end,
            v_day, v_day, case when v_ok then null else now() end);
    v_added := not v_ok;
  elsif v_ok then
    update public.vocab_progress
       set right_n = right_n + 1,
           last_seen = v_day,
           streak = case when in_notebook then streak + 1 else streak end,
           in_notebook = in_notebook and streak + 1 < v_need,
           left_at = case when in_notebook and streak + 1 >= v_need then now() else left_at end
     where user_id = v_uid and word_id = d.word_id
     returning (p.in_notebook and not in_notebook) into v_left;
  else
    update public.vocab_progress
       set wrong_n = wrong_n + 1, last_seen = v_day, streak = 0,
           in_notebook = true, added_at = case when in_notebook then added_at else now() end
     where user_id = v_uid and word_id = d.word_id;
    v_added := not p.in_notebook;
  end if;

  if v_ok then
    v_tokens := public.token_award(v_uid, 'vocab_daily', 'vocab:' || v_day::text || ':' || d.slot::text, null, null,
                                   jsonb_build_object('word', d.word_id, 'qtype', d.qtype), null);
  end if;

  update public.vocab_daily
     set chosen = p_choice, is_correct = v_ok, tokens = v_tokens, answered_at = now()
   where user_id = v_uid and day = v_day and slot = p_slot
  returning * into d;

  return jsonb_build_object(
    'item', public.vocab_item_json(d),
    'added_to_notebook', v_added,
    'left_notebook', coalesce(v_left, false),
    'streak', (select streak from public.vocab_progress where user_id = v_uid and word_id = d.word_id),
    'in_notebook', (select in_notebook from public.vocab_progress where user_id = v_uid and word_id = d.word_id),
    'need', v_need
  );
end;
$$;
revoke all on function public.vocab_answer(integer, integer) from public, anon;
grant execute on function public.vocab_answer(integer, integer) to authenticated;

-- 匯入 / 更新單字（只有老師）。p_rows 是 data/vocab/ceec7000.json 的 words 陣列的一段。
create or replace function public.vocab_import(p_list text, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  if not public.is_teacher() then
    raise exception '只有老師可以匯入單字';
  end if;
  if not exists (select 1 from public.vocab_lists where id = p_list) then
    raise exception '找不到這個單字表';
  end if;
  insert into public.vocab_words (id, list_id, w, h, pos, level, zh, zh_full, ex_en, ex_zh, fill_ok,
                                  blank_start, blank_end, fill_d, mean_d, is_active, updated_at)
  select r ->> 'id', p_list, r ->> 'w', r ->> 'h', coalesce(r ->> 'pos', ''), (r ->> 'level')::smallint,
         r ->> 'zh', coalesce(r ->> 'zh_full', ''), coalesce(r ->> 'ex_en', ''), coalesce(r ->> 'ex_zh', ''),
         coalesce((r ->> 'fill_ok')::boolean, false),
         (r -> 'blank' ->> 0)::int, (r -> 'blank' ->> 1)::int,
         coalesce(array(select jsonb_array_elements_text(r -> 'fill_d')), '{}'),
         coalesce(array(select jsonb_array_elements_text(r -> 'mean_d')), '{}'),
         coalesce((r ->> 'active')::boolean, true), now()
    from jsonb_array_elements(p_rows) as r
  on conflict (id) do update set
    w = excluded.w, h = excluded.h, pos = excluded.pos, level = excluded.level, zh = excluded.zh,
    zh_full = excluded.zh_full, ex_en = excluded.ex_en, ex_zh = excluded.ex_zh, fill_ok = excluded.fill_ok,
    blank_start = excluded.blank_start, blank_end = excluded.blank_end, fill_d = excluded.fill_d,
    mean_d = excluded.mean_d, is_active = excluded.is_active, updated_at = now()
  where vocab_words.list_id = p_list;
  get diagnostics v_n = row_count;
  update public.vocab_lists set updated_at = now() where id = p_list;
  return v_n;
end;
$$;
revoke all on function public.vocab_import(text, jsonb) from public, anon;
grant execute on function public.vocab_import(text, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 檢查（每段可以單獨執行，只讀）
-- 1) 表和函式都在：
--    select to_regclass('public.vocab_words') as words, to_regclass('public.vocab_daily') as daily,
--           to_regprocedure('public.vocab_daily_start(text)') as start_fn,
--           to_regprocedure('public.vocab_answer(integer,integer)') as answer_fn;
-- 2) 匯入了多少字、各級幾個、有幾個不出題：
--    select level, count(*) filter (where is_active) as active, count(*) filter (where not is_active) as off
--      from public.vocab_words group by 1 order by 1;
-- 3) 今天誰做了幾題、對幾題：
--    select user_id, count(chosen) as answered, count(*) filter (where is_correct) as correct
--      from public.vocab_daily where day = public.token_today() group by 1;
-- 4) 每個人單字本裡有幾個字：
--    select user_id, count(*) from public.vocab_progress where in_notebook group by 1;
-- 開放給學生（要 Allen 同意再做）：
--    update public.vocab_lists set open_to_students = true where id = 'ceec7000';
-- ---------------------------------------------------------------------------
