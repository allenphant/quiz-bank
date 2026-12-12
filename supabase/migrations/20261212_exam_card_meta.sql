-- 考卷卡片：難度星等與「可能用到的數據」（v2026.12.08.79）
--
-- Allen 的要求（12/12）：考卷卡片只放學生要看的：難度 ★1–5、範圍單元、題型組成、自己的紀錄。
-- 長說明拿掉；原子量、R 這些常數改成考試開始後在考卷上方顯示。
--
-- mock_exams.difficulty  1–5，先由老師依題目程度標；沒標的話卡片不顯示難度（老師看得到「還沒標」）。
--                        之後有學生作答，可以再加一欄用實際得分率校正的難度，App 會優先顯示那一欄。
-- mock_exams.constants   考試開始後顯示在考卷上方的數據；空白就不顯示。
--
-- 範圍和題型不用存，App 從考卷裡的題目算（單元 = 題目的 concept_rows.cat_short，題型 = question_type）。
--
-- 這個檔案可以重複執行。

alter table public.mock_exams add column if not exists difficulty smallint;
alter table public.mock_exams add column if not exists constants text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'mock_exams_difficulty_check') then
    alter table public.mock_exams
      add constraint mock_exams_difficulty_check
      check (difficulty is null or difficulty between 1 and 5);
  end if;
end $$;

-- 目前四份考卷的難度（Allen 可以直接改數字再執行）
update public.mock_exams set difficulty = 3, updated_at = now() where id in ('ch3_mock_a', 'ch3_mock_b');
update public.mock_exams set difficulty = 4, updated_at = now() where id in ('ast115_chem_full', 'ast115_phys_full');

-- 模擬卷 B 的常數原本寫在說明裡，搬到 constants，說明只留前半段
update public.mock_exams
set constants = '原子量：H = 1、C = 12、N = 14、O = 16、Cl = 35.5、Ca = 40；R = 0.082 atm·L/(mol·K)；27°C 時 RT = 24.6 L·atm/mol；1 atm = 760 mmHg。',
    description = regexp_replace(description, '\s*參考原子量[\s\S]*$', ''),
    updated_at = now()
where id = 'ch3_mock_b' and constants = '';

-- 檢查（唯讀，可以單獨執行）：
-- select id, difficulty, constants, description from public.mock_exams order by sort_order, id;
