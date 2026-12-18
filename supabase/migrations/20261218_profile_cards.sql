-- ============================================================================
-- 學員名片（代幣獎品）：別的學員只看得到名片，管理員照舊看得到全部資料
--
-- 新增一張表 profile_cards，一個帳號一列，記「現在戴著／放著哪些獎品」：
--   frame / banner / art / music   商品代號，例如 banner:fujiCut（沒放就是 null）
--   badges                         徽章代號，最多 60 個（名片上只秀最近放的 3 枚）
--   cards                          單元小卡代號，最多 3 張
-- 商品代號只是文字，對應的圖在 js/prizes.js。這張表不記「買了什麼」，
-- 兌換（扣代幣、誰擁有什麼）之後另外做。
--
-- 讀寫只能走兩個函式：
--   save_profile_card(p_card jsonb)  只會寫到自己的帳號
--   classmate_cards()                回傳每個沒封存帳號的名片：名字（暱稱優先）、頭貼、
--                                    頭像框、橫幅、徽章。不回傳信箱、答對率、代幣、作答紀錄，
--                                    小卡、名畫、音樂也不回傳（那些留在自己的個人頁）。
-- 現有的 profiles 權限不變：學生還是只讀得到自己的 profiles，老師讀得到全部。
--
-- 還原：/mnt/project-files/quiz-bank/profile_cards/undo.sql
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create table if not exists public.profile_cards (
  user_id uuid primary key references auth.users (id) on delete cascade,
  frame  text check (frame  is null or frame  ~ '^frame:[A-Za-z0-9_]{1,40}$'),
  banner text check (banner is null or banner ~ '^banner:[A-Za-z0-9_]{1,40}$'),
  art    text check (art    is null or art    ~ '^art:[A-Za-z0-9_]{1,40}$'),
  music  text check (music  is null or music  ~ '^music:[A-Za-z0-9_]{1,40}$'),
  badges text[] not null default '{}' check (cardinality(badges) <= 60),
  cards  text[] not null default '{}' check (cardinality(cards) <= 3),
  updated_at timestamptz not null default now()
);

alter table public.profile_cards enable row level security;

-- 自己讀得到自己的列，老師讀得到全部；別人的名片只能透過 classmate_cards()
drop policy if exists profile_cards_select on public.profile_cards;
create policy profile_cards_select on public.profile_cards
  for select to authenticated
  using (auth.uid() = user_id or public.is_teacher());

revoke all on public.profile_cards from anon;
revoke insert, update, delete, truncate, references, trigger on public.profile_cards from authenticated;
grant select on public.profile_cards to authenticated;

create or replace function public.save_profile_card(p_card jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_badges text[];
  v_cards text[];
  v_item text;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.is_archived) then
    raise exception 'account archived';
  end if;
  v_badges := coalesce(array(select jsonb_array_elements_text(coalesce(p_card->'badges', '[]'::jsonb))), '{}');
  v_cards  := coalesce(array(select jsonb_array_elements_text(coalesce(p_card->'cards',  '[]'::jsonb))), '{}');
  foreach v_item in array v_badges loop
    if v_item !~ '^badge:[A-Za-z0-9_]{1,40}$' then raise exception 'bad badge id'; end if;
  end loop;
  foreach v_item in array v_cards loop
    if v_item !~ '^card:[A-Za-z0-9_]{1,40}$' then raise exception 'bad card id'; end if;
  end loop;
  insert into public.profile_cards as pc (user_id, frame, banner, art, music, badges, cards, updated_at)
  values (v_uid,
          nullif(p_card->>'frame', ''), nullif(p_card->>'banner', ''),
          nullif(p_card->>'art', ''), nullif(p_card->>'music', ''),
          v_badges, v_cards, now())
  on conflict (user_id) do update set
    frame = excluded.frame, banner = excluded.banner, art = excluded.art, music = excluded.music,
    badges = excluded.badges, cards = excluded.cards, updated_at = now();
end;
$$;

create or replace function public.classmate_cards()
returns table (
  user_id uuid,
  name text,
  avatar_data text,
  is_teacher boolean,
  frame text,
  banner text,
  badges text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id,
         coalesce(nullif(btrim(p.nickname), ''), nullif(btrim(p.display_name), ''), '同學'),
         p.avatar_data,
         p.role = 'teacher',
         pc.frame, pc.banner,
         coalesce(pc.badges, '{}')
  from public.profiles p
  left join public.profile_cards pc on pc.user_id = p.id
  where auth.uid() is not null
    and not coalesce(p.is_archived, false)
    -- 叫用的人自己也要是沒封存的帳號
    and exists (select 1 from public.profiles me where me.id = auth.uid() and not coalesce(me.is_archived, false))
  order by (p.role = 'teacher'), coalesce(nullif(btrim(p.nickname), ''), p.display_name);
$$;

revoke all on function public.save_profile_card(jsonb) from public, anon;
revoke all on function public.classmate_cards() from public, anon;
grant execute on function public.save_profile_card(jsonb) to authenticated;
grant execute on function public.classmate_cards() to authenticated;

commit;

-- ---------------------------------------------------------------------------
-- 檢查（每段可以單獨執行，只讀）
-- 1) 表和函式都在：
--    select to_regclass('public.profile_cards') as tbl,
--           to_regprocedure('public.save_profile_card(jsonb)') as save_fn,
--           to_regprocedure('public.classmate_cards()') as list_fn;
-- 2) 目前有幾張名片：
--    select count(*) from public.profile_cards;
-- ---------------------------------------------------------------------------
