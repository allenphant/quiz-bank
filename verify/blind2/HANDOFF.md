# 交給 Codex 的步驟（盲解第二批）

1. 在 quiz-bank 的本機副本 `git pull`，這個資料夾是 `verify/blind2/`（含 `images/` 35 張圖）。
2. 把整個資料夾複製到一個新資料夾，例如 `~/quiz-blind2-check/blind2/`，讓 Codex 只在那裡工作，不碰 repo 其他檔案。
3. 在新的 pane 開 Codex，工作目錄設在那個新資料夾，交給它這段話：

   > 請讀這個資料夾裡的 INSTRUCTIONS.md，照裡面的規則獨立解完 questions.json 的 133 題，答案寫到同一個資料夾的 results.tsv。不要上網找答案，也不要打開這個資料夾以外的檔案。

4. 寫完後檢查 results.tsv 有 133 行，把整個檔案內容傳回 quiz-bank 頻道。

這份題目包不含答案和詳解。資料來源：Supabase questions 表 review_status = draft 的 133 題，2026-12-14 唯讀讀取，逐題和資料庫核對過。
