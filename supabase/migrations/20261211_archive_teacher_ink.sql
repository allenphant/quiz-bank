-- ============================================================================
-- 重練時把老師紅筆一起封存
-- 問題：學生從錯題本重練或按「新的空白作答」時，舊作答封存到 attempt_revisions，
--       但只存了學生筆跡；老師紅筆留在 question_attempts，結果浮在新的空白畫布上，
--       歷次紀錄裡也看不到老師改了什麼。
-- 做法（全部在資料庫端，學生無法偽造紅筆）：
--   1. attempt_revisions 加 teacher_strokes 欄位。
--   2. 新增封存紀錄時，從目前的作答把老師紅筆複製進這筆封存紀錄。
--   3. 封存成功後，把目前作答上的老師紅筆清空（只清空剛剛封存的那一份，
--      老師在這之後新畫的不會被清掉）。
--   4. keep_teacher_fields_on_attempts 放行第 3 步這種「由觸發器發出」的更新；
--      學生直接送來的更新照舊不能改老師欄位。
-- 重複的封存（同一個 revision_no 再送一次）不會新增資料列，所以也不會清空紅筆。
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

alter table public.attempt_revisions
  add column if not exists teacher_strokes jsonb not null default '[]'::jsonb;

-- 2. 封存時複製老師紅筆
create or replace function public.copy_teacher_ink_into_revision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 伺服器端操作（SQL Editor 等）照原本送來的值
  if auth.uid() is null then
    return new;
  end if;

  select qa.teacher_strokes
    into new.teacher_strokes
    from public.question_attempts qa
   where qa.user_id = new.user_id
     and qa.question_id = new.question_id;

  new.teacher_strokes := coalesce(new.teacher_strokes, '[]'::jsonb);
  return new;
end;
$$;

drop trigger if exists trg_attempt_revisions_copy_teacher_ink on public.attempt_revisions;
create trigger trg_attempt_revisions_copy_teacher_ink
  before insert on public.attempt_revisions
  for each row execute function public.copy_teacher_ink_into_revision();

-- 3. 封存後清空目前作答上的同一份紅筆
create or replace function public.clear_teacher_ink_after_archive()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or new.teacher_strokes = '[]'::jsonb then
    return null;
  end if;

  update public.question_attempts qa
     set teacher_strokes = '[]'::jsonb
   where qa.user_id = new.user_id
     and qa.question_id = new.question_id
     and qa.teacher_strokes = new.teacher_strokes;
  return null;
end;
$$;

drop trigger if exists trg_attempt_revisions_clear_teacher_ink on public.attempt_revisions;
create trigger trg_attempt_revisions_clear_teacher_ink
  after insert on public.attempt_revisions
  for each row execute function public.clear_teacher_ink_after_archive();

-- 4. 保護老師欄位：放行上面第 3 步由觸發器發出的更新（pg_trigger_depth() > 1）。
--    與 20261211_protect_teacher_fields.sql 裡的同名函式內容一致，兩份不論先後執行結果都相同。
create or replace function public.keep_teacher_fields_on_attempts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 伺服器端操作（auth.uid() 為空）、老師帳號、以及本專案觸發器內發出的更新不受限制
  if auth.uid() is null or public.is_teacher() or pg_trigger_depth() > 1 then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.teacher_note := '';
    new.teacher_strokes := '[]'::jsonb;
  else
    new.teacher_note := old.teacher_note;
    new.teacher_strokes := old.teacher_strokes;
  end if;
  return new;
end;
$$;

commit;
