-- DRAFT, not run. 教學區 handwriting: one row per person and lesson. Run after the lessons draft.
-- ink is what js/lesson_ink.js collects: { format, width, areas: { "<part id>": { strokes, pad_height? } } }
begin;

create table if not exists public.lesson_ink (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id text not null references public.lessons(id) on delete cascade,
  ink jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

alter table public.lesson_ink enable row level security;
revoke all on public.lesson_ink from anon;
grant select, insert, update, delete on public.lesson_ink to authenticated;

create policy "People keep their own lesson ink" on public.lesson_ink for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

commit;

-- Undo: drop table public.lesson_ink;
