-- ============================================================================
-- 用代幣兌換獎品（頭像框、橫幅、單元徽章、單元小卡、名畫、音樂）
--
-- 新增兩張表，不改任何現有的表：
--   prize_items   商品清單和價格（價格以這張表為準，前端只是顯示）
--                 price：0 = 一開始就有，不用兌換；null = 只能達成成就拿到，不能買
--   prize_owned   誰擁有什麼。how = 'bought'（用代幣買）或 'earned'（寫完單元拿到，之後做）
--                 用買的沒有金色「寫完」小章，畫面上看 how 決定。
-- 另外在 token_rules 加一條停用的規則 prize_buy（兌換獎品），只是讓代幣紀錄有標題；
-- 它停用、0 代幣，不會發代幣，也不會出現在成就列表。
--
-- 兌換只能走 buy_prize(p_item_id)：
--   檢查商品能買、還沒擁有、代幣夠 → 在 token_ledger 記一筆負的（扣代幣）＋ prize_owned 記一筆。
--   同一個人同時按兩次會排隊，第二次會看到「已經有了」。
-- 學生只讀得到自己擁有的；老師讀得到全部。學生不能直接寫這兩張表。
--
-- 還原：/mnt/project-files/quiz-bank/prize_shop/undo.sql
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create table if not exists public.prize_items (
  id text primary key check (id ~ '^(frame|banner|badge|card|art|music):[A-Za-z0-9_]{1,40}$'),
  kind text not null check (kind in ('frame', 'banner', 'badge', 'card', 'art', 'music')),
  name text not null,
  price integer check (price is null or price >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.prize_items (id, kind, name, price, sort_order) values
  ('frame:hair', 'frame', '細線', 0, 0),
  ('frame:dial', 'frame', '刻度環', 80, 1),
  ('frame:label', 'frame', '打字標籤', 80, 2),
  ('frame:misreg', 'frame', '套印錯位', 80, 3),
  ('frame:pencil', 'frame', '鉛筆線', 80, 4),
  ('frame:orbit', 'frame', '軌道點', 200, 5),
  ('frame:symbol', 'frame', '幾何符號', 200, 6),
  ('frame:helix', 'frame', '波動點', 200, 7),
  ('frame:doodle', 'frame', '塗鴉星星', 200, 8),
  ('frame:orbs', 'frame', '光暈球', 450, 9),
  ('frame:quantum', 'frame', '電子雲', 450, 10),
  ('frame:fixstamp', 'frame', '訂正章', null, 11),
  ('frame:steady', 'frame', '穩定之環', null, 12),
  ('banner:fujiCut', 'banner', '富士山・立體剪紙', 200, 13),
  ('banner:fujiGeo', 'banner', '富士山・幾何平塗', 80, 14),
  ('banner:fujiStamp', 'banner', '富士山・橡皮章', 200, 15),
  ('banner:paper', 'banner', '方格筆記', 0, 16),
  ('banner:swiss', 'banner', '幾何構圖', 80, 17),
  ('banner:field', 'banner', '橡皮章筆記', 80, 18),
  ('banner:ascii', 'banner', '字元苯環', 80, 19),
  ('banner:notebook', 'banner', '筆記本塗鴉', 80, 20),
  ('banner:rub', 'banner', '拓印包浩斯', 200, 21),
  ('banner:cutMtn', 'banner', '剪紙・山海', 200, 22),
  ('banner:cutAtom', 'banner', '剪紙・原子', 200, 23),
  ('banner:collage', 'banner', '撕紙拼貼', 200, 24),
  ('banner:star', 'banner', '星圖・分子', 450, 25),
  ('banner:cutLab', 'banner', '剪紙・實驗室', 450, 26),
  ('banner:chapter', 'banner', '章節印章', null, 27),
  ('badge:boyle', 'badge', '波以耳定律', 80, 28),
  ('badge:charles', 'badge', '查理定律', 80, 29),
  ('badge:ideal', 'badge', '理想氣體方程式', 80, 30),
  ('badge:dalton', 'badge', '道耳頓分壓', 80, 31),
  ('badge:raoult', 'badge', '拉午耳定律', 80, 32),
  ('badge:henry', 'badge', '亨利定律', 80, 33),
  ('badge:newton', 'badge', '牛頓三大定律', 80, 34),
  ('badge:proj', 'badge', '斜向拋射', 80, 35),
  ('card:boyle', 'card', '波以耳定律', 200, 36),
  ('card:henry', 'card', '亨利定律', 200, 37),
  ('card:newton', 'card', '牛頓第二定律', 200, 38),
  ('art:0', 'art', '氣泵裡的鳥實驗', 80, 39),
  ('art:1', 'art', '煉金術士發現磷', 80, 40),
  ('art:2', 'art', '講解太陽系儀的哲學家', 80, 41),
  ('art:3', 'art', '神奈川沖浪裏', 80, 42),
  ('art:4', 'art', '萬神殿', 80, 43),
  ('music:0', 'music', '蕭邦：第二號敘事曲，作品 38', 200, 44),
  ('music:1', 'music', '貝多芬：第一號鋼琴協奏曲 第一樂章', 200, 45),
  ('music:2', 'music', '德弗札克：狂歡節序曲，作品 92', 200, 46),
  ('music:3', 'music', '拉赫曼尼諾夫：第二號鋼琴協奏曲 第二樂章', 200, 47)
on conflict (id) do nothing;

alter table public.prize_items enable row level security;
drop policy if exists prize_items_select on public.prize_items;
create policy prize_items_select on public.prize_items
  for select to authenticated
  using (true);
revoke all on public.prize_items from anon;
revoke insert, update, delete, truncate, references, trigger on public.prize_items from authenticated;
grant select on public.prize_items to authenticated;

create table if not exists public.prize_owned (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_id text not null references public.prize_items (id) on update cascade,
  how text not null check (how in ('bought', 'earned')),
  ledger_id bigint references public.token_ledger (id) on delete set null,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.prize_owned enable row level security;
drop policy if exists prize_owned_select on public.prize_owned;
create policy prize_owned_select on public.prize_owned
  for select to authenticated
  using (auth.uid() = user_id or public.is_teacher());
revoke all on public.prize_owned from anon;
revoke insert, update, delete, truncate, references, trigger on public.prize_owned from authenticated;
grant select on public.prize_owned to authenticated;

-- 代幣紀錄的標題用（停用、0 代幣：不會發代幣，也不會出現在成就列表）
insert into public.token_rules (code, title, description, tokens, params, is_active, sort_order)
values ('prize_buy', '兌換獎品', '在商店用代幣兌換獎品，扣掉的代幣記在這裡。', 0, '{}'::jsonb, false, 99)
on conflict (code) do nothing;

create or replace function public.buy_prize(p_item_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.prize_items%rowtype;
  v_balance integer;
  v_ledger bigint;
begin
  if v_uid is null then
    raise exception '請先登入';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid and p.is_archived) then
    raise exception '這個帳號已停用';
  end if;
  -- 同一個人同時按兩次：排隊，一次只處理一筆
  perform pg_advisory_xact_lock(hashtextextended('buy_prize:' || v_uid::text, 0));

  select * into v_item from public.prize_items where id = p_item_id and is_active;
  if not found then
    raise exception '找不到這個獎品';
  end if;
  if v_item.price is null then
    raise exception '「%」要達成成就才拿得到，不能兌換', v_item.name;
  end if;
  if v_item.price = 0 then
    raise exception '「%」一開始就有，不用兌換', v_item.name;
  end if;
  if exists (select 1 from public.prize_owned where user_id = v_uid and item_id = v_item.id) then
    raise exception '你已經有「%」了', v_item.name;
  end if;

  select coalesce(sum(amount), 0) into v_balance from public.token_ledger where user_id = v_uid;
  if v_balance < v_item.price then
    raise exception '代幣不夠：「%」要 % 代幣，你有 %', v_item.name, v_item.price, v_balance;
  end if;

  insert into public.token_ledger (user_id, amount, rule_code, ref_key, detail, created_on, created_by)
  values (v_uid, -v_item.price, 'prize_buy',
          v_item.id || '@' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS'),
          jsonb_build_object('item', v_item.id, 'name', v_item.name, 'kind', v_item.kind, 'price', v_item.price),
          public.token_today(), v_uid)
  returning id into v_ledger;

  insert into public.prize_owned (user_id, item_id, how, ledger_id)
  values (v_uid, v_item.id, 'bought', v_ledger);

  return jsonb_build_object('item', v_item.id, 'price', v_item.price, 'balance', v_balance - v_item.price);
end;
$$;

revoke all on function public.buy_prize(text) from public, anon;
grant execute on function public.buy_prize(text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 檢查（每段可以單獨執行，只讀）
-- 1) 表和函式都在：
--    select to_regclass('public.prize_items') as items, to_regclass('public.prize_owned') as owned,
--           to_regprocedure('public.buy_prize(text)') as buy_fn;
-- 2) 商品數和價格：
--    select kind, price, count(*) from public.prize_items group by 1, 2 order by 1, 2;
-- 3) 誰兌換了什麼：
--    select o.user_id, o.item_id, o.how, o.acquired_at from public.prize_owned o order by o.acquired_at desc;
-- ---------------------------------------------------------------------------
