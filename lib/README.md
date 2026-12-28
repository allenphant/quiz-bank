# lib

App 用到的兩個程式，原封不動放在自己的網站（以前從 cdn.jsdelivr.net 下載，那邊連不上就不能登入、公式也排不出來）。

- `katex@0.16.11/`：公式。npm 的 katex 0.16.11，只留 min 檔和 woff2 字型。
- `supabase-js@2.120.0/`：登入和雲端存檔。npm 的 @supabase/supabase-js 2.120.0 的 `dist/umd/supabase.js`。

換版本：開一個新的資料夾（名字帶版號，內容永遠不改），再改 `index.html` 和 `sw.js` 的 `KATEX_BASE`、`SUPABASE_SDK_URL`。
