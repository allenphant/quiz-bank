-- 只讀檢查：訂正成功規則是 1 枚、沒有上限、函式不再要求「今天以前」
select code, tokens, daily_limit, weekly_limit, description
  from public.token_rules where code = 'fix_mistake';

select position('answered_on < v_today' in pg_get_functiondef('public.token_on_correct_answer'::regproc)) = 0
       as no_next_day_condition;

select count(*) as fix_mistake_grants, coalesce(sum(amount), 0) as fix_mistake_total
  from public.token_ledger where rule_code = 'fix_mistake';
