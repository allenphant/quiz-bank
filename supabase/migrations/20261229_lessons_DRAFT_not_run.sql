-- DRAFT, not run. 教學區: one lesson per unit (concept_rows), any subject and chapter.
-- content is data only (text, SVG figures, steps); js/lesson.js draws it.
begin;

create table if not exists public.lessons (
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
revoke all on public.lessons from anon;
grant select, insert, update, delete on public.lessons to authenticated;

-- Same rule as questions: a draft is never sent to a student's device.
create policy "Authorized users read lessons" on public.lessons for select to authenticated
  using (public.can_edit_content() or (review_status = 'published' and public.can_access_subject(subject_id)));
create policy "Teachers manage lessons" on public.lessons for all to authenticated
  using (public.can_edit_content()) with check (public.can_edit_content());

commit;

-- Undo: drop table public.lessons;
