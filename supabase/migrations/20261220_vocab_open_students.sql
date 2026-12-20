-- 每日單字開放給學生（Allen 12-20：「單字功能可以開給學生了」）。
-- 只改一個開關：vocab_lists.open_to_students。前端、出題、推播都照這個開關。
-- 還原：/mnt/project-files/quiz-bank/vocab_open/undo.sql
update public.vocab_lists set open_to_students = true where id = 'ceec7000';

-- 檢查（唯讀）：
-- select id, open_to_students from public.vocab_lists;
