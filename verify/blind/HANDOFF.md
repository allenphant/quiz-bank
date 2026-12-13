# 交給 Allen 電腦上 Claude Code 的步驟

那個 session 讀不到這個雲端資料夾，所以整包題目壓成一個 39 KB 的文字檔 `packet.tar.gz.b64`，可以整段放進一則訊息。

1. 把 `packet.tar.gz.b64` 的內容存成新資料夾裡的檔案，例如 `~/quiz-blind-check/packet.b64`。只動這個新資料夾。
2. 解開：`cd ~/quiz-blind-check && base64 -d packet.b64 | tar xz`，會得到 `quiz-blind/` 底下的 INSTRUCTIONS.md、questions.json、figures.json。
3. 確認解開正確：壓縮檔的 sha256 是 17f9e2a994aa86cbc61dd938967973411bc6869e2d7e175202a3f321aa531129（`base64 -d packet.b64 | sha256sum`）。
4. 在一個新的 pane 開 Codex 或 agy，工作目錄設在 `~/quiz-blind-check/quiz-blind/`，交給它這段話：

   > 請讀這個資料夾裡的 INSTRUCTIONS.md，照裡面的規則獨立解完 questions.json 的 108 題，答案寫到同一個資料夾的 results.tsv。不要上網找答案，也不要打開這個資料夾以外的檔案。

5. 它寫完後，檢查 results.tsv 有 108 行，把整個檔案內容傳回 quiz-bank 頻道（約 15 KB，一則訊息放得下）。回來後存成 `/mnt/project-files/quiz-bank/verify/blind/results.tsv`，再跑 `python3 -I compare_blind.py` 比對。
