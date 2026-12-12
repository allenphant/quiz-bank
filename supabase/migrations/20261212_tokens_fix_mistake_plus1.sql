-- 訂正成功改成 +1，當下訂正也算（v2026.12.08.54）
--
-- Allen 的要求（12/12）：訂正給太多，改成 +1，跟答對一樣高，免得有人故意答錯再訂正；
-- 不要限定隔天以後，當下訂正也算。
--
-- 結果：第一次答錯（寫新題 +1）＋ 訂正答對（訂正成功 +1）＝ 2，跟第一次就答對（寫新題 +2）一樣。
-- 故意答錯再訂正拿不到更多，所以拿掉每天 3 次、每週 10 次的上限，
-- 不然一天訂正超過 3 題反而比直接答對少。
-- 每題仍然只算一次（ref_key = 'q:' || 題號，token_award 會擋重複）。
-- 過去的紀錄不動（套用時資料庫裡還沒有任何訂正成功的代幣）。

update public.token_rules
   set tokens = 1,
       daily_limit = null,
       weekly_limit = null,
       description = '之前答錯的題目，重做答對（當下改對也算）。每題算一次。'
 where code = 'fix_mistake';

create or replace function public.token_on_correct_answer(
  p_user_id uuid,
  p_question_id text,
  p_subject_id text,
  p_source text,
  p_source_ref text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rev record;
  v_attempt_no integer;
begin
  -- 訂正成功：之前在練習或模考答錯過這題（不分哪一天，當下改對也算）
  if exists (select 1 from public.answer_events
              where user_id = p_user_id and question_id = p_question_id
                and was_wrong = true) then
    perform public.token_award(p_user_id, 'fix_mistake', 'q:' || p_question_id, p_subject_id, p_question_id,
      jsonb_build_object('source', p_source));
  end if;

  -- 看懂紅筆：這次作答之前封存的作答上有老師紅筆（紅筆由資料庫觸發器複製，學生無法偽造）
  if p_source = 'practice' then
    v_attempt_no := nullif(p_source_ref, '')::integer;
    select id, revision_no into v_rev
      from public.attempt_revisions
     where user_id = p_user_id and question_id = p_question_id
       and teacher_strokes is not null and teacher_strokes <> '[]'::jsonb
       and (v_attempt_no is null or revision_no < v_attempt_no)
     order by revision_no desc
     limit 1;
    if found then
      perform public.token_award(p_user_id, 'teacher_redo', 'rev:' || v_rev.id::text, p_subject_id, p_question_id,
        jsonb_build_object('revision_no', v_rev.revision_no));
    end if;
  end if;
end;
$$;
