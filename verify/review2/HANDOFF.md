# 交給 Codex 的步驟（詳解審查第二批）

1. 在 quiz-bank 的本機副本 `git pull`，這個資料夾是 `verify/review2/`（含 `images/` 35 張圖）。
2. 把整個資料夾複製到一個新資料夾，例如 `~/quiz-review2-check/review2/`，讓 Codex 只在那裡工作，不碰 repo 其他檔案。
3. 在新的 pane 開 Codex，工作目錄設在那個新資料夾，交給它這段話：

   > 請讀這個資料夾裡的 INSTRUCTIONS.md，照裡面的規則逐題審查 questions.json 的 133 題，結果寫到同一個資料夾的 findings.tsv。不要上網，也不要打開這個資料夾以外的檔案，不要改動其他檔案。

4. 寫完後，把 findings.tsv 的整個內容傳回 quiz-bank 頻道。這份只是審查結果，資料庫裡的題目和詳解在 Allen 同意前不會改。

注意：盲解（verify/blind2）要用另一個 Codex，而且不要讓盲解的那個 Codex 看到這個資料夾，因為這裡有答案。

資料來源：Supabase questions 表 review_status = draft 的 133 題，2026-12-14 唯讀讀取，逐題和資料庫核對過。
