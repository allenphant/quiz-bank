# 交給 Codex 的步驟（改寫後詳解複審，第三批）

1. 在 quiz-bank 的本機副本 `git pull`，這個資料夾是 `verify/review3/`（含 `images/` 30 張圖）。
2. 把整個資料夾複製到一個新資料夾，例如 `~/quiz-review3-check/review3/`，讓 Codex 只在那裡工作，不碰 repo 其他檔案。
3. 在新的 pane 開 Codex，工作目錄設在那個新資料夾，交給它這段話：

   > 請讀這個資料夾裡的 INSTRUCTIONS.md，照裡面的規則逐題審查 questions.json 的 87 題改寫後的詳解，結果寫到同一個資料夾的 findings.tsv。不要上網，也不要打開這個資料夾以外的檔案，不要改動其他檔案。

4. 寫完後，把 findings.tsv 放回 repo 的 `verify/review3/findings.tsv`，commit 並推上 main，再回報 quiz-bank 頻道。這份只是審查結果，資料庫裡的題目和詳解在 Allen 同意前不會改。

資料來源：Supabase questions 表 review_status = draft 中，2026-12-14 改寫過的 87 題（含分科化學 20、25 題新加的參考答案圖、物理牛頓 9、11 題補的題幹條件）。2026-12-15 和資料庫核對過，133 題試寫題的總雜湊 c236828908a44e1d0acbb35deb73568b。
