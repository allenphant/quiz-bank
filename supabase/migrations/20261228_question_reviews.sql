-- ============================================================================
-- 審題記錄：每題照 7 個檢查點審過的結果（只有管理員看得到）
--
-- Allen 的要求（12/28）：每題照固定的 7 個檢查點審，記下結果和日期，題目改過才重審；
-- 管理員後台要看得到。
--
--   1 公式顯示   2 答案   3 題目條件   4 圖   5 範圍和難度   6 基礎觀念和解題思路   7 詳解
--
-- 新增一張表 question_reviews，每審一次加一列（舊的留著當歷史，畫面只看最新一次）：
--   result       'pass' 通過 / 'issue' 有問題 / 'na' 不適用（例如沒有圖的題目）
--   note         看到什麼；suggestion 建議怎麼改（有問題才寫）
--   fingerprint  審的當下，這個檢查點會看的內容的指紋。現在的內容算出來不一樣 → 顯示「改過，要重審」。
--                只改排版（CO₂ 改成 $\text{CO}_2$、11/7 改成 \frac{11}{7}）指紋不變，不用重審。
--                每個檢查點只看自己相關的部分：只改詳解，不會讓「答案」「題目條件」要重審。
--   raw_md5      審的當下整題原文的指紋，一樣就代表整題沒動過（省得逐點重算）
--
-- 權限：管理員（is_teacher）只能讀；學生讀不到；App 裡誰都不能寫，由管理端（SQL）寫入。
-- 不動任何現有資料表。
--
-- 還原：/mnt/project-files/quiz-bank/question_reviews/undo.sql
-- 使用方式：貼入 Supabase SQL Editor 執行一次即可（可安全重複執行）
-- ============================================================================

begin;

create table if not exists public.question_reviews (
  id bigint generated always as identity primary key,
  question_id text not null references public.questions (id) on delete cascade,
  checkpoint smallint not null check (checkpoint between 1 and 7),
  result text not null check (result in ('pass', 'issue', 'na')),
  note text not null default '' check (char_length(note) <= 2000),
  suggestion text not null default '' check (char_length(suggestion) <= 4000),
  fingerprint text not null,
  raw_md5 text not null,
  reviewed_at timestamptz not null default now()
);

create index if not exists question_reviews_latest_idx
  on public.question_reviews (question_id, checkpoint, id desc);

alter table public.question_reviews enable row level security;

drop policy if exists question_reviews_select on public.question_reviews;
create policy question_reviews_select on public.question_reviews
  for select to authenticated
  using (public.is_teacher());

revoke all on public.question_reviews from anon, authenticated;
grant select on public.question_reviews to authenticated;

-- 把一段文字去掉排版，只留下字、數字和符號，用來比對「內容有沒有變」。
-- 上標留著 ^（10² 和 102 是不同的內容），下標不留（CO₂、CO<sub>2</sub>、\text{CO}_2 都算同一個）。
create or replace function public.review_plain(p text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v text := coalesce(p, '');
  m text[];
begin
  v := replace(replace(replace(replace(v, '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&amp;', '&');
  v := regexp_replace(v, '<sup>', '^', 'gi');
  v := regexp_replace(v, '</?[a-z][^<>]*>', '', 'gi');
  v := regexp_replace(v, '([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)', '^\1', 'g');
  v := replace(replace(replace(v, '^\circ', '°'), '^{\circ}', '°'), '\%', '%');
  -- 兩輪：先拆最裡面的 \text{…}、_{…}、^{…}，剩下的 }{ 才是分數的中線
  for i in 1..2 loop
    v := regexp_replace(v, '\\(text|mathrm|mathbf|boldsymbol|mathit|textbf|operatorname)\s*\{([^{}]*)\}', '\2', 'g');
    v := regexp_replace(v, '_\s*\{([^{}]*)\}', '\1', 'g');
    v := regexp_replace(v, '\^\s*\{([^{}]*)\}', '^\1', 'g');
  end loop;
  v := regexp_replace(v, '\\(text|mathrm|mathbf|boldsymbol|left|right|displaystyle|dfrac|tfrac|frac|qquad|quad|limits)(?![a-zA-Z])', '', 'g');
  v := regexp_replace(v, '\}\s*\{', '/', 'g');
  foreach m slice 1 in array array[
    ['times','×'],['div','÷'],['approx','≈'],['cdot','·'],['Delta','Δ'],['pi','π'],['alpha','α'],['beta','β'],
    ['rightarrow','→'],['to','→'],['sqrt','√'],['circ','°'],['Rightarrow','⇒'],['rho','ρ'],['mu','μ'],['sum','Σ'],
    ['neq','≠'],['ne','≠'],['leq','≤'],['le','≤'],['geq','≥'],['ge','≥'],['propto','∝'],['rightleftharpoons','⇌']
  ] loop
    v := regexp_replace(v, '\\' || m[1] || '(?![a-zA-Z])', m[2], 'g');
  end loop;
  v := regexp_replace(v, '\\[,;:! ]', '', 'g');
  v := translate(normalize(v, nfkc), '−–{}$_\', '--');
  v := replace(v, '^*', '*');
  return regexp_replace(v, '\s+', '', 'g');
end;
$$;

-- 整題原文的指紋（排版改了也會變）。檢查點 1 用它；其他檢查點用它先快速判斷「完全沒動過」。
create or replace function public.question_review_raw(q public.questions)
returns text
language sql
immutable
set search_path = public
as $$
  select md5(concat_ws('|', q.question_type, q.stem_html, q.given_text, q.svg_markup, q.options::text,
    q.answer_text, q.answer_keys::text, q.solution::text))
$$;

-- 一題現在的指紋，每個檢查點一個。
--   hq = 題目、條件、選項、答案；hg = 題目的圖；hs = 詳解文字；hp = 基礎觀念／解題思路／核心公式；hf = 詳解的圖
create or replace function public.question_review_fingerprints(q public.questions)
returns text[]
language sql
stable
set search_path = public
as $$
  select array[
    public.question_review_raw(q),
    md5(h.hq || h.hg),
    md5(h.hq || h.hg),
    md5(h.hq || h.hg || h.hf),
    md5(h.hq || h.hg),
    md5(h.hq || h.hp),
    md5(h.hq || h.hg || h.hs || h.hf)
  ]
  from (
    select
      md5(public.review_plain(concat_ws('|', q.question_type, q.stem_html, q.given_text,
        (select string_agg(coalesce(o #>> '{}', ''), '|' order by i) from jsonb_array_elements(q.options) with ordinality t(o, i)),
        q.answer_text, q.solution ->> 'final_answer', q.answer_keys::text))) as hq,
      md5(q.svg_markup) as hg,
      md5(public.review_plain(replace((q.solution - 'figures' - 'cues' - 'quality_tier')::text, '\\', '\'))) as hs,
      md5(public.review_plain(replace(concat_ws('|', q.solution ->> 'prerequisite_concepts', q.solution ->> 'thinking_strategy', q.solution ->> 'core_formulas'), '\\', '\'))) as hp,
      md5(coalesce((select string_agg((x ->> 'svg') || public.review_plain(replace((x - 'svg')::text, '\\', '\')), '|' order by i)
             from jsonb_array_elements(case when jsonb_typeof(q.solution -> 'figures') = 'array' then q.solution -> 'figures' else '[]'::jsonb end)
                  with ordinality t(x, i)), '')) as hf
  ) h
$$;

-- 後台畫面一次拿完：每題每個檢查點最新的一次。非管理員因為 RLS 會拿到空的。
create or replace function public.question_review_board()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with latest as (
    select distinct on (question_id, checkpoint) *
      from public.question_reviews
     order by question_id, checkpoint, id desc
  ), raw as (
    select q.id, public.question_review_raw(q) as md5
      from public.questions q
     where q.id in (select question_id from latest)
  ), fp as (  -- 只有原文變過的題目才需要逐點重算
    select q.id, public.question_review_fingerprints(q) as f
      from public.questions q
     where exists (select 1 from latest l join raw r on r.id = l.question_id
                    where l.question_id = q.id and l.raw_md5 <> r.md5)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'q', l.question_id, 'c', l.checkpoint, 'r', l.result, 'n', l.note, 's', l.suggestion,
      'at', l.reviewed_at, 'changed', l.raw_md5 <> raw.md5 and l.fingerprint is distinct from fp.f[l.checkpoint]
    ) order by l.question_id, l.checkpoint), '[]'::jsonb)
    from latest l join raw on raw.id = l.question_id left join fp on fp.id = l.question_id
$$;

revoke all on function public.review_plain(text) from public, anon;
revoke all on function public.question_review_raw(public.questions) from public, anon;
revoke all on function public.question_review_fingerprints(public.questions) from public, anon;
revoke all on function public.question_review_board() from public, anon;
grant execute on function public.review_plain(text) to authenticated, service_role;
grant execute on function public.question_review_raw(public.questions) to authenticated, service_role;
grant execute on function public.question_review_fingerprints(public.questions) to authenticated, service_role;
grant execute on function public.question_review_board() to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
