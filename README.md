# 選修化學 I｜平板互動筆記與練習題庫

線上練習網址：**https://allenphant.github.io/quiz-bank/**

本專案為支援平板與手寫筆（iPad + Apple Pencil）的高中選修化學 I 互動練習題庫，採用 **GitHub Pages 靜態前端 ＋ Supabase PostgreSQL（RLS 權限控管）** 架構，方便進行分題型練習、全區手寫計算與雲端作答紀錄同步。

---

## 收錄章節（108 課綱）
- **第 2 章・氣體**：6 大題型、23 題（含 9 張向量圖）
- **第 3 章・液態與溶液**：6 大題型、24 題（含 11 張向量圖）

## 功能特色
- **手寫筆與觸控分離**：預設「僅筆繪」模式下，Apple Pencil 可於題幹、圖表、選項與下方點陣區全區書寫；手指滑動專責捲動頁面，點擊選項、自我核對與詳解按鈕不誤留筆跡。
- **單排浮動手寫工具列**：整合鋼筆、螢光筆、筆劃橡皮擦、復原（支援復原加大空白）、加大空白、清除筆跡、四色筆色與筆觸粗細切換。
- **點擊揭曉詳解與四步自我核對**：支援單選／多選自動核對與非選計算題逐題詳解展開。
- **向量筆跡雲端同步**：手寫筆跡以輕量向量 JSON 儲存在 Supabase，跨裝置重開仍可繼續擦除與復原；支援檢視作答紀錄與留存批註。

---

## 環境設定參考（Supabase + GitHub Pages）

1. 在 Supabase SQL Editor 執行 `supabase/schema.sql` 建立資料表與 RLS 權限規則。
2. 至 **Authentication → Providers → Email** 關閉公開註冊，並於 **Authentication → Users** 建立所需帳號。
3. 於 `js/config.js` 填入專案的 `SUPABASE_URL` 與公開用的 `SUPABASE_ANON_KEY`（Publishable Key）。
4. 啟用 GitHub Pages（`main` 分支根目錄），於 iPad Safari 開啟網站後點「分享 → 加入主畫面」即可全螢幕使用。
