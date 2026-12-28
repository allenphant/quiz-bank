# 互動練習題庫

線上入口：**https://allenphant.github.io/quiz-bank/**

專為 iPad（支援 Apple Pencil）與桌面瀏覽器打造的互動練習題庫平台，採用極簡 Monochrome Zinc 介面並支援亮／暗色主題切換。所有題庫內容、學員分科權限、歷次手寫筆跡與學習診斷均透過 Supabase PostgreSQL 與嚴格 Row Level Security (RLS) 進行雲端同步與保護。

## 主要功能

- **四層式學習動線**：登入 → 科目大廳 → 章節大廳 → 2D 觀念類題手寫工作區。科目、章節全部來自匯入的題庫 JSON，不限定科目。
- **錯題本與多維度標籤篩選**：依章節、觀念主題、題型格式（單選／多選／非選／附圖表）、能力標籤與個人狀態自由組題連續練習，並可依需求開啟練習計時器。
- **結構化自學詳解**：每題獨立配置可點擊展開的「基礎觀念」與「解題思路」，核對詳解後呈現完整不跳步推導、逐選項診斷、常見分岔點與核心通則。
- **Apple Pencil 向量手寫與歷次筆跡保存**：高解析度 Retina 畫布、筆指分離、作答區縮放（80%–220%），支援開新空白畫布重練並永久保留歷次筆跡對照。
- **管理員儀表板**：提供總覽 KPI 與觀念掌握度圖表、學員多科目權限管理、錯題與批註追蹤、線上題目與詳解編輯器，以及 JSON 題庫匯入／備份與 CSV 報表匯出。

## 部署與資料庫初始化

1. 於 Supabase Dashboard 的 **SQL Editor** 貼入並執行 [`supabase/schema.sql`](./supabase/schema.sql)（建立 7 張正規化資料表與嚴格 RLS 權限）。
2. 於 Supabase **Authentication → Users** 建立管理員與學員帳號，並將管理員帳號於 `public.profiles` 設為 `role = 'teacher'`。
3. 以管理員帳號登入線上網站後，進入 **題庫與詳解管理 → 匯入題庫 JSON** 上傳題庫檔案即可啟用。

## 新增一個科目

1. 在題庫 JSON 的 `subjects` 加一筆科目（`id` 自訂，之後不要改），`chapters`、`concept_rows`、`questions`、`mock_exams` 用這個 `subject_id`。
2. 想讓之後新建的學員帳號自動開放這科，把該科目的 `grant_new_students` 設為 `true`（需先執行 `supabase/migrations/20261211_subjects_any_subject.sql`）。
3. 匯入後到 **學員管理** 勾選要開放這科的學員。

網站名稱在 `js/config.js` 的 `SITE_NAME`／`SITE_SHORT_NAME`，加入主畫面的名稱在 `manifest.webmanifest`。

## 公式顯示檢查（寫題、匯入前必跑）

`verify/render_check/check.js` 用 App 自己的 `js/formatter.js` 和同版本 KaTeX 把每個公式排一次，有排不出來（學生會看到紅字），或公式寫法留在 `$` 外面沒被排版（`T_f`、`\frac{1}{2}`、落單的 `$`、`x^2`），就列出來並失敗。只用在題目的 JSON 或 SQL，SQL 函式本體不檢查：

```
cd verify/render_check && npm install
node verify/render_check/check.js 題目.json 匯入.sql
```

也會抓打成一般文字、沒有排版的數學：斜線分數（`11/7`）、`×`/`÷`/`≈` 算式、`√`、希臘字母、`CO₂` 或 `<sub>`/`<sup>` 寫的上下標、`Kb`、`PA` 這種帶下標的變數。化學題（科目或題號含 chem、ch2_、ch3_）另外要求化學式（`NaCl`、`H2O`）和數字加單位（`88.0 mmHg`、`27℃`）也要排版，生物、地科只要求化學式。不算錯：鍵結（`C=C`、`C–H`）、`pH = 7`、沒有數字的單位標示（`（atm·L/(mol·K)）`、`g/cm³`）、`1/s`，以及物理、數學的數字加單位（`2 m/s²`）。寫法範例：`$\text{MgCl}_2\text{(aq)}$`、`$88.0\ \text{mmHg}$`、`$27^\circ\text{C}$`。

App 裡管理員帳號看到排不出來的公式會有紅色虛線框和「公式排版失敗」標籤（學生看不到）；「題庫與詳解管理」的「檢查公式顯示」會掃目前科目的全部題目，用 App 匯入 JSON 前也會先檢查。
