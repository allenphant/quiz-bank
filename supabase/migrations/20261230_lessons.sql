-- 教學區, run on live Dec 30 (Allen: 「第三章教學區放進網站」). Any subject and chapter.
-- lessons: one lesson per unit (concept_rows). content is data only (text, SVG figures, steps); js/lesson.js draws it.
-- lesson_ink: one row per person and lesson, what js/lesson_ink.js collects:
--   { format, width, areas: { "<part id>": { strokes, pad_height? } } }
begin;

create table public.lessons (
  id text primary key,
  subject_id text not null references public.subjects(id) on delete cascade,
  chapter_id text not null references public.chapters(id) on delete cascade,
  row_id text not null unique references public.concept_rows(id) on delete cascade,
  title text not null,
  content jsonb not null check (jsonb_typeof(content -> 'sections') = 'array'),
  review_status text not null default 'draft' check (review_status in ('draft', 'published')),
  updated_at timestamptz not null default now()
);
alter table public.lessons enable row level security;
revoke all on public.lessons from anon, authenticated;
grant select, insert, update, delete on public.lessons to authenticated;
-- Same rule as questions: a draft is never sent to a student's device. The unit must be open too.
create policy "Authorized users read lessons" on public.lessons for select to authenticated
  using (public.can_edit_content() or (
    review_status = 'published'
    and public.can_access_subject(subject_id)
    and exists (select 1 from public.concept_rows r where r.id = row_id and r.is_active)
  ));
create policy "Teachers manage lessons" on public.lessons for all to authenticated
  using (public.can_edit_content()) with check (public.can_edit_content());
create trigger trg_lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

create table public.lesson_ink (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  ink jsonb not null default '{}'::jsonb check (jsonb_typeof(ink) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.lesson_ink enable row level security;
revoke all on public.lesson_ink from anon, authenticated;
grant select, insert, update, delete on public.lesson_ink to authenticated;
create policy "People keep their own lesson ink" on public.lesson_ink for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger trg_lesson_ink_updated_at before update on public.lesson_ink
  for each row execute function public.set_updated_at();

commit;

-- Undo (also deletes every lesson and everyone's writing on lessons):
--   drop table public.lesson_ink; drop table public.lessons;
