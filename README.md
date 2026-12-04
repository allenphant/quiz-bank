# 選修化學 I｜平板互動筆記與精選題庫（GitHub Pages + Supabase）

本專案專為 iPad + Apple Pencil 1 對 1 高中化學家教上課與課後複習設計，採用 **GitHub Pages 公開靜態網站 ＋ Supabase PostgreSQL（含嚴格 RLS）** 架構。

## 目前收錄章節（108 課綱）
- **第 2 章・氣體**：6 大題型、23 題（含 9 張向量圖）
- **第 3 章・液態與溶液**：6 大題型、24 題（含 11 張向量圖）

## 核心功能
- **Apple Pencil 與手指訊號分離**：預設「僅筆繪」模式下，Apple Pencil 可直接在題幹、圖表、選項與下方點陣區全區書寫；手指滑動專責捲動頁面，輕點選項／自我核對／詳解按鈕絕不誤留筆跡。
- **與橡皮擦同排的完整工具列**：鋼筆、螢光筆、筆劃橡皮擦、**復原（含可復原的加大空白）**、**加大空白**、**清除筆跡**、四色筆觸與粗細切換。
- **向量筆跡雲端同步**：筆跡以輕量向量 JSON 存於 Supabase PostgreSQL，跨裝置重開後仍可繼續復原與擦除。
- **老師檢視模式**：老師登入後可切換檢視學生每題的選項與筆跡，並在每題下方留存課後批註。

---

## 5 分鐘上線設定清單（Supabase + GitHub Pages）

### 步驟 1｜建立 Supabase 專案與資料表
1. 登入 [Supabase](https://supabase.com/) 建立免費專案（Region 建議選 `Northeast Asia (Tokyo)` 或 `Singapore`）。
2. 打開左側 **SQL Editor**，將本專案 `supabase/schema.sql` 完整貼上並點擊 **Run**。

### 步驟 2｜關閉公開註冊並手動建立帳號（公開 Repo 資安必做）
1. 左側 **Authentication → Providers → Email**，關閉 **Allow new users to sign up**（禁止路人自行註冊）。
2. 左側 **Authentication → Users → Add user → Create new user**（勾選 **Auto Confirm User**）：
   - 建立 1 組**老師帳號**（例如 `teacher@yourmail.com`）
   - 建立 1 組**學生帳號**（例如 `student@yourmail.com`）
3. 回到 **SQL Editor** 執行以下兩行，將你的帳號設為老師權限並設定顯示名稱：
   ```sql
   update public.profiles set role = 'teacher', display_name = '老師'
   where email = '你的老師帳號@example.com';

   update public.profiles set display_name = '學生姓名'
   where email = '你的學生帳號@example.com';
   ```

### 步驟 3｜填入公開連線資訊
1. 到 Supabase 左側 **Project Settings → API** 複製：
   - **Project URL**
   - **anon / public key**（**注意：絕對不要使用 `service_role` key**）
2. 貼入 `js/config.js` 的 `SUPABASE_URL` 與 `SUPABASE_ANON_KEY`。

### 步驟 4｜推送至 GitHub 公開 Repo 並啟用 GitHub Pages
1. 在 GitHub 建立一個 Public Repository（例如 `chem-tutor-notes`）。
2. 將本資料夾內容推送到 `main` 分支。
3. 進入 Repo **Settings → Pages → Build and deployment**：
   - Source 選 **Deploy from a branch**
   - Branch 選 `main`、資料夾選 `/ (root)`，點擊 **Save**。
4. 等待約 1 分鐘即可於 `https://<你的GitHub帳號>.github.io/<repo名稱>/` 開啟；在 iPad Safari 點「分享 → 加入主畫面」即可當作全螢幕筆記 App 使用。
