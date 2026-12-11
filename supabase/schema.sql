-- ============================================================================
-- 互動練習題庫 v4 — Supabase PostgreSQL Schema & RLS Policies
-- 使用方式：複製整份內容貼到 Supabase Dashboard -> SQL Editor -> Run
-- 特點：
--   1. 完全冪等（可重複執行），不會清除既有學員作答資料
--   2. 7 張正規化資料表（科目 / 章節 / 觀念列 / 題目 / 學員 / 最新作答 / 歷次筆跡）
--   3. 嚴格 Row Level Security (RLS)：未登入者無法存取任何題目與紀錄；
--      學員僅能存取已授權科目之題目與自身作答；管理員可管理題庫、學員權限與批註
--   4. 內建 public.migrate_legacy_attempts() 函式，題庫匯入後可無痛遷移舊表資料
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. 使用者檔案與多科目權限表 (profiles)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role text not null default 'student' check (role in ('student', 'teacher', 'editor')),
  allowed_subjects text[] not null default '{}'::text[],
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists allowed_subjects text[] not null default '{}'::text[];

-- 確保既有專案的 profiles.role 檢查條件亦支援最小權限 editor 角色
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('student', 'teacher', 'editor'));

-- 補齊任何在 trigger 建立前就已存在於 auth.users 的帳號
insert into public.profiles (id, email, display_name, role, allowed_subjects)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(u.raw_user_meta_data->>'display_name', split_part(coalesce(u.email, ''), '@', 1)),
  'student',
  '{}'::text[]
from auth.users u
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- 2. 題庫內容層（subjects / chapters / concept_rows / questions）
-- ----------------------------------------------------------------------------
create table if not exists public.subjects (
  id text primary key,
  title text not null,
  subtitle text not null default '',
  publisher text not null default '',
  description text not null default '',
  sort_order integer not null default 1,
  is_active boolean not null default true,
  -- true：新建立的學員帳號自動開放這科（見 handle_new_user）
  grant_new_students boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.subjects
  add column if not exists grant_new_students boolean not null default false;

create table if not exists public.chapters (
  id text primary key,
  subject_id text not null references public.subjects (id) on update cascade,
  code text not null default '',
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  checks jsonb not null default '[]'::jsonb,
  overview jsonb not null default '[]'::jsonb,
  sort_order integer not null default 1,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_chapters_subject
  on public.chapters (subject_id, sort_order);

create table if not exists public.concept_rows (
  id text primary key,
  subject_id text not null references public.subjects (id) on update cascade,
  chapter_id text not null references public.chapters (id) on update cascade,
  cat_id integer not null default 1,
  cat_short text not null default '',
  title text not null,
  summary text not null default '',
  sort_order integer not null default 1,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_concept_rows_chapter
  on public.concept_rows (chapter_id, sort_order);

create table if not exists public.questions (
  id text primary key,
  subject_id text not null references public.subjects (id) on update cascade,
  chapter_id text not null references public.chapters (id) on update cascade,
  row_id text not null references public.concept_rows (id) on update cascade,
  legacy_chapter_id text,
  legacy_question_no integer,
  variant_label text not null default '經典母題',
  label text not null default '',
  sort_order integer not null default 1,
  question_type text not null default 'single_choice'
    check (question_type in ('single_choice', 'multi_choice', 'free_response')),
  has_visual boolean not null default false,
  tags text[] not null default '{}'::text[],
  stem_html text not null default '',
  given_text text not null default '',
  svg_markup text not null default '',
  options jsonb not null default '[]'::jsonb,
  answer_text text not null default '',
  answer_keys jsonb not null default '[]'::jsonb,
  solution jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_questions_chapter_row
  on public.questions (chapter_id, row_id, sort_order);
create index if not exists idx_questions_subject
  on public.questions (subject_id, is_active);
create index if not exists idx_questions_tags_gin
  on public.questions using gin (tags);
create unique index if not exists idx_questions_legacy
  on public.questions (legacy_chapter_id, legacy_question_no)
  where legacy_chapter_id is not null and legacy_question_no is not null;

-- ----------------------------------------------------------------------------
-- 3. 學員作答主表（最新狀態快照 + 靜默計時 + 錯題狀態）
--    * 列表與儀表板僅查輕量欄位，不撈取 strokes JSON，避免流量與卡頓
-- ----------------------------------------------------------------------------
create table if not exists public.question_attempts (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_id text not null references public.subjects (id) on update cascade,
  chapter_id text not null references public.chapters (id) on update cascade,
  question_id text not null references public.questions (id) on update cascade,
  selected_options jsonb not null default '[]'::jsonb,
  self_checks jsonb not null default '[false,false,false,false]'::jsonb,
  is_revealed boolean not null default false,
  is_correct boolean,
  bookmarked boolean not null default false,
  review_status text not null default 'none'
    check (review_status in ('none', 'needs_review', 'mastered', 'dismissed')),
  attempt_count integer not null default 1,
  solve_seconds integer not null default 0,
  review_seconds integer not null default 0,
  opened_concept boolean not null default false,
  opened_hint boolean not null default false,
  has_strokes boolean not null default false,
  stroke_count integer not null default 0,
  strokes jsonb not null default '[]'::jsonb,
  pad_height integer not null default 260,
  teacher_note text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, question_id)
);

create index if not exists idx_question_attempts_user_subject
  on public.question_attempts (user_id, subject_id);
create index if not exists idx_question_attempts_user_chapter
  on public.question_attempts (user_id, chapter_id);
create index if not exists idx_question_attempts_review
  on public.question_attempts (user_id, review_status, bookmarked);

-- ----------------------------------------------------------------------------
-- 4. 歷次作答與手寫筆跡永久紀錄表 (attempt_revisions)
--    * 每次點擊「開新空白重練」即封存前一次作答快照，便於對照與追蹤進步
-- ----------------------------------------------------------------------------
create table if not exists public.attempt_revisions (
  id bigint generated by default as identity primary key,
  attempt_id bigint references public.question_attempts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references public.questions (id) on update cascade,
  revision_no integer not null default 1,
  mode text not null default 'practice' check (mode in ('practice', 'review')),
  selected_options jsonb not null default '[]'::jsonb,
  is_correct boolean,
  duration_seconds integer not null default 0,
  opened_concept boolean not null default false,
  opened_hint boolean not null default false,
  strokes jsonb not null default '[]'::jsonb,
  pad_height integer not null default 260,
  -- 封存當時的老師紅筆（由 migrations/20261211_archive_teacher_ink.sql 的觸發器寫入）
  teacher_strokes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, question_id, revision_no)
);

create index if not exists idx_attempt_revisions_user_question
  on public.attempt_revisions (user_id, question_id, revision_no);

-- ----------------------------------------------------------------------------
-- 5. 共用觸發器與輔助函式
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_subjects_updated_at on public.subjects;
create trigger trg_subjects_updated_at
  before update on public.subjects
  for each row execute function public.set_updated_at();

drop trigger if exists trg_chapters_updated_at on public.chapters;
create trigger trg_chapters_updated_at
  before update on public.chapters
  for each row execute function public.set_updated_at();

drop trigger if exists trg_concept_rows_updated_at on public.concept_rows;
create trigger trg_concept_rows_updated_at
  before update on public.concept_rows
  for each row execute function public.set_updated_at();

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_question_attempts_updated_at on public.question_attempts;
create trigger trg_question_attempts_updated_at
  before update on public.question_attempts
  for each row execute function public.set_updated_at();

-- 新帳號預設開放的科目：subjects.grant_new_students = true 的啟用中科目
create or replace function public.default_subjects_for_new_user()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(s.id order by s.sort_order, s.id), '{}'::text[])
    from public.subjects s
   where s.grant_new_students = true
     and s.is_active = true;
$$;

revoke all on function public.default_subjects_for_new_user() from public, anon;

-- 新建立 Auth 使用者時自動建立預設 student profile
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, role, allowed_subjects)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1)),
    'student',
    public.default_subjects_for_new_user()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 判斷是否為管理員（避免 RLS 遞迴查詢）
create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'teacher'
  );
$$;

-- 判斷是否具備題庫維護權限（teacher 或最小權限 editor；editor 不可讀取任何學員資料）
create or replace function public.can_edit_content()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('teacher', 'editor')
  );
$$;

-- 判斷目前登入者是否有權限存取指定科目
create or replace function public.can_access_subject(p_subject_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and (
        role in ('teacher', 'editor')
        or p_subject_id = any(allowed_subjects)
      )
  );
$$;

-- 單一欄位更新管理員批註（避免覆蓋學員同時書寫的手寫筆跡）
create or replace function public.save_teacher_note(
  p_user_id uuid,
  p_question_id text,
  p_note text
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
    raise exception '僅管理員帳號可撰寫批註';
  end if;

  select subject_id, chapter_id into v_subject_id, v_chapter_id
  from public.questions
  where id = p_question_id;

  if v_subject_id is null then
    raise exception '找不到指定題目';
  end if;

  insert into public.question_attempts (user_id, subject_id, chapter_id, question_id, teacher_note)
  values (p_user_id, v_subject_id, v_chapter_id, p_question_id, coalesce(p_note, ''))
  on conflict (user_id, question_id)
  do update set
    teacher_note = excluded.teacher_note,
    updated_at = now();
end;
$$;

-- 無痛遷移舊版 chem_attempts 資料到 question_attempts（若舊表存在）
create or replace function public.migrate_legacy_attempts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
begin
  if to_regclass('public.chem_attempts') is null then
    return 0;
  end if;

  insert into public.question_attempts (
    user_id, subject_id, chapter_id, question_id,
    selected_options, self_checks, is_revealed, is_correct,
    bookmarked, review_status, attempt_count,
    has_strokes, stroke_count, strokes, pad_height,
    teacher_note, updated_at
  )
  select
    ca.user_id,
    q.subject_id,
    q.chapter_id,
    q.id,
    ca.selected_options,
    ca.self_checks,
    ca.is_revealed,
    ca.is_correct,
    (ca.is_revealed and ca.is_correct = false),
    case
      when ca.is_revealed and ca.is_correct = false then 'needs_review'
      else 'none'
    end,
    1,
    (jsonb_typeof(ca.strokes) = 'array' and jsonb_array_length(ca.strokes) > 0),
    case when jsonb_typeof(ca.strokes) = 'array' then jsonb_array_length(ca.strokes) else 0 end,
    ca.strokes,
    ca.pad_height,
    ca.teacher_note,
    ca.updated_at
  from public.chem_attempts ca
  join public.questions q
    on q.legacy_chapter_id = ca.chapter_id
   and q.legacy_question_no = ca.question_no
  on conflict (user_id, question_id) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. 嚴格啟用 Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.chapters enable row level security;
alter table public.concept_rows enable row level security;
alter table public.questions enable row level security;
alter table public.question_attempts enable row level security;
alter table public.attempt_revisions enable row level security;

-- profiles 權限（editor 不可讀取任何其他學員資料）
drop policy if exists "Users read own profile or teacher reads all" on public.profiles;
create policy "Users read own profile or teacher reads all"
  on public.profiles for select
  using (auth.uid() = id or public.is_teacher());

drop policy if exists "Users update own display_name" on public.profiles;
drop policy if exists "Profiles controlled update" on public.profiles;
create policy "Profiles controlled update"
  on public.profiles for update
  using (auth.uid() = id or public.is_teacher())
  with check (
    (
      auth.uid() = id
      and role = (select p.role from public.profiles p where p.id = auth.uid())
      and allowed_subjects = (select p.allowed_subjects from public.profiles p where p.id = auth.uid())
    )
    or (
      public.is_teacher()
      and role = (select p.role from public.profiles p where p.id = profiles.id)
    )
  );

-- subjects 權限
drop policy if exists "Authorized users read subjects" on public.subjects;
create policy "Authorized users read subjects"
  on public.subjects for select
  using (
    public.can_edit_content()
    or (is_active = true and public.can_access_subject(id))
  );

drop policy if exists "Teachers manage subjects" on public.subjects;
create policy "Teachers manage subjects"
  on public.subjects for all
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- chapters 權限
drop policy if exists "Authorized users read chapters" on public.chapters;
create policy "Authorized users read chapters"
  on public.chapters for select
  using (
    public.can_edit_content()
    or (is_active = true and public.can_access_subject(subject_id))
  );

drop policy if exists "Teachers manage chapters" on public.chapters;
create policy "Teachers manage chapters"
  on public.chapters for all
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- concept_rows 權限
drop policy if exists "Authorized users read concept_rows" on public.concept_rows;
create policy "Authorized users read concept_rows"
  on public.concept_rows for select
  using (
    public.can_edit_content()
    or (is_active = true and public.can_access_subject(subject_id))
  );

drop policy if exists "Teachers manage concept_rows" on public.concept_rows;
create policy "Teachers manage concept_rows"
  on public.concept_rows for all
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- questions 權限
drop policy if exists "Authorized users read questions" on public.questions;
create policy "Authorized users read questions"
  on public.questions for select
  using (
    public.can_edit_content()
    or (is_active = true and public.can_access_subject(subject_id))
  );

drop policy if exists "Teachers manage questions" on public.questions;
create policy "Teachers manage questions"
  on public.questions for all
  using (public.can_edit_content())
  with check (public.can_edit_content());

-- question_attempts 權限
drop policy if exists "Students read own attempts or teacher reads all" on public.question_attempts;
create policy "Students read own attempts or teacher reads all"
  on public.question_attempts for select
  using (auth.uid() = user_id or public.is_teacher());

drop policy if exists "Students insert own attempts" on public.question_attempts;
create policy "Students insert own attempts"
  on public.question_attempts for insert
  with check (auth.uid() = user_id and public.can_access_subject(subject_id));

drop policy if exists "Students update own attempts or teacher updates" on public.question_attempts;
create policy "Students update own attempts or teacher updates"
  on public.question_attempts for update
  using (auth.uid() = user_id or public.is_teacher())
  with check (auth.uid() = user_id or public.is_teacher());

drop policy if exists "Students delete own attempts" on public.question_attempts;
create policy "Students delete own attempts"
  on public.question_attempts for delete
  using (auth.uid() = user_id);

-- attempt_revisions 權限
drop policy if exists "Students read own revisions or teacher reads all" on public.attempt_revisions;
create policy "Students read own revisions or teacher reads all"
  on public.attempt_revisions for select
  using (auth.uid() = user_id or public.is_teacher());

drop policy if exists "Students insert own revisions" on public.attempt_revisions;
create policy "Students insert own revisions"
  on public.attempt_revisions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Students delete own revisions" on public.attempt_revisions;
create policy "Students delete own revisions"
  on public.attempt_revisions for delete
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6b. 模擬考卷系統（is_exam_only、mock_exams、mock_exam_sessions 與 RLS）
-- ----------------------------------------------------------------------------
alter table public.questions
  add column if not exists is_exam_only boolean not null default false;

create index if not exists idx_questions_exam_only
  on public.questions (subject_id, is_exam_only, is_active);

create table if not exists public.mock_exams (
  id text primary key,
  subject_id text not null references public.subjects (id) on update cascade,
  chapter_id text references public.chapters (id) on update cascade,
  title text not null,
  subtitle text not null default '',
  description text not null default '',
  time_limit_minutes integer not null default 40,
  total_points integer not null default 100,
  sections jsonb not null default '[]'::jsonb,
  sort_order integer not null default 1,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_mock_exams_subject
  on public.mock_exams (subject_id, sort_order);

drop trigger if exists trg_mock_exams_updated_at on public.mock_exams;
create trigger trg_mock_exams_updated_at
  before update on public.mock_exams
  for each row execute function public.set_updated_at();

create table if not exists public.mock_exam_sessions (
  id bigint generated by default as identity primary key,
  client_session_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_id text not null references public.mock_exams (id) on delete cascade,
  attempt_no integer not null default 1,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  duration_seconds integer not null default 0,
  overtime_seconds integer not null default 0,
  objective_score numeric(6,2) not null default 0,
  subjective_score numeric(6,2) not null default 0,
  total_score numeric(6,2) not null default 0,
  max_score numeric(6,2) not null default 100,
  item_results jsonb not null default '{}'::jsonb,
  strokes_by_question jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, client_session_id)
);

create index if not exists idx_mock_exam_sessions_user_exam
  on public.mock_exam_sessions (user_id, exam_id, updated_at desc);

drop trigger if exists trg_mock_exam_sessions_updated_at on public.mock_exam_sessions;
create trigger trg_mock_exam_sessions_updated_at
  before update on public.mock_exam_sessions
  for each row execute function public.set_updated_at();

alter table public.mock_exams enable row level security;
alter table public.mock_exam_sessions enable row level security;

drop policy if exists "mock_exams_select_authorized" on public.mock_exams;
create policy "mock_exams_select_authorized"
  on public.mock_exams for select to authenticated
  using (
    public.can_edit_content()
    or (is_active = true and public.can_access_subject(subject_id))
  );

drop policy if exists "mock_exams_write_editor" on public.mock_exams;
create policy "mock_exams_write_editor"
  on public.mock_exams for all to authenticated
  using (public.can_edit_content())
  with check (public.can_edit_content());

drop policy if exists "mock_exam_sessions_select_own_or_teacher" on public.mock_exam_sessions;
create policy "mock_exam_sessions_select_own_or_teacher"
  on public.mock_exam_sessions for select to authenticated
  using (auth.uid() = user_id or public.is_teacher());

drop policy if exists "mock_exam_sessions_insert_own" on public.mock_exam_sessions;
create policy "mock_exam_sessions_insert_own"
  on public.mock_exam_sessions for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "mock_exam_sessions_update_own" on public.mock_exam_sessions;
create policy "mock_exam_sessions_update_own"
  on public.mock_exam_sessions for update to authenticated
  using (auth.uid() = user_id or public.is_teacher())
  with check (auth.uid() = user_id or public.is_teacher());

-- ============================================================================
-- 7. 將管理員帳號設為 teacher（若尚未設定，可單獨執行以下兩行）：
--    update public.profiles set role = 'teacher', display_name = '管理員'
--    where email = 'your-admin-email@example.com';
-- ============================================================================


-- ============================================================================
-- 6c. 老師紅筆手寫批改獨立圖層 (Teacher Ink Overlay)
-- ============================================================================
alter table public.question_attempts
  add column if not exists teacher_strokes jsonb not null default '[]'::jsonb;

alter table public.mock_exam_sessions
  add column if not exists teacher_strokes_by_question jsonb not null default '{}'::jsonb;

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
