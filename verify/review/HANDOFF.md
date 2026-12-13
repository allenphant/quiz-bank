# 交給 Codex 的步驟

1. 在 quiz-bank 的本機副本 `git pull`，這個資料夾是 `verify/review/`。
2. 把整個資料夾複製到一個新資料夾，例如 `~/quiz-review-check/review/`，讓 Codex 只在那裡工作，不碰 repo 其他檔案。
3. 在新的 pane 開 Codex，工作目錄設在那個新資料夾，交給它這段話：

   > 請讀這個資料夾裡的 INSTRUCTIONS.md，照裡面的規則逐題審查 questions.json 的 108 題詳解，結果寫到同一個資料夾的 findings.tsv。不要上網，也不要打開這個資料夾以外的檔案，不要改動其他檔案。

4. 寫完後，把 findings.tsv 的整個內容傳回 quiz-bank 頻道。這份只是審查結果，資料庫裡的詳解在 Allen 同意前不會改。

資料來源：Supabase questions 表，subject_id = elective_chem_1、review_status = published 的 108 題，2026-12-13 唯讀讀取，逐題和資料庫核對過。
