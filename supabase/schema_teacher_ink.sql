-- ============================================================================
-- 老師紅筆手寫批改獨立圖層（Teacher Ink Overlay）資料庫升級腳本
-- 特性：
--   1. 完全冪等（可安全重複執行），不影響任何既有學員作答紀錄與筆跡
--   2. 學員筆跡 (strokes) 與老師批改筆跡 (teacher_strokes) 嚴格分離，互不覆蓋
--   3. 僅管理員 (public.is_teacher()) 可呼叫寫入 RPC；學員可讀取自己題目上的老師批改
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可
-- ============================================================================

begin;

-- 1. 一般題庫作答表新增獨立老師批改筆跡欄位
alter table public.question_attempts
  add column if not exists teacher_strokes jsonb not null default '[]'::jsonb;

-- 2. 模擬考卷作答表新增獨立老師批改筆跡欄位（key 為 question_id，value 為筆跡陣列）
alter table public.mock_exam_sessions
  add column if not exists teacher_strokes_by_question jsonb not null default '{}'::jsonb;

-- 3. 專用 RPC：管理員儲存一般題庫紅筆手寫批改（僅更新 teacher_strokes，絕不動到學員 strokes）
create or replace function public.save_teacher_strokes(
  p_user_id uuid,
  p_question_id text,
  p_strokes jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject_id text;
  v_chapter_id text;
begin
  if not public.is_teacher() then
    raise exception '僅管理員帳號可進行紅筆批改';
  end if;

  select subject_id, chapter_id into v_subject_id, v_chapter_id
  from public.questions
  where id = p_question_id;

  if v_subject_id is null then
    raise exception '找不到指定題目';
  end if;

  insert into public.question_attempts (user_id, subject_id, chapter_id, question_id, teacher_strokes)
  values (p_user_id, v_subject_id, v_chapter_id, p_question_id, coalesce(p_strokes, '[]'::jsonb))
  on conflict (user_id, question_id)
  do update set
    teacher_strokes = excluded.teacher_strokes,
    updated_at = now();
end;
$$;

-- 4. 專用 RPC：管理員儲存模擬考卷紅筆手寫批改（僅更新 teacher_strokes_by_question）
-- mock_exam_sessions.id 是 bigint；舊版誤宣告為 uuid，先移除舊版本
drop function if exists public.save_exam_teacher_strokes(uuid, jsonb);

create or replace function public.save_exam_teacher_strokes(
  p_session_id bigint,
  p_teacher_strokes jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_teacher() then
    raise exception '僅管理員帳號可批改模擬考卷';
  end if;

  update public.mock_exam_sessions
  set
    teacher_strokes_by_question = coalesce(p_teacher_strokes, '{}'::jsonb),
    updated_at = now()
  where id = p_session_id;

  if not found then
    raise exception '找不到指定的模擬考卷（id=%）', p_session_id;
  end if;
end;
$$;

grant execute on function public.save_teacher_strokes(uuid, text, jsonb) to authenticated;
grant execute on function public.save_exam_teacher_strokes(bigint, jsonb) to authenticated;

commit;
