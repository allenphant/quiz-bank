/**
 * Supabase 前端連線設定（可安全公開於 GitHub Pages）
 * 說明：
 * 1. 僅包含 Project URL 與 Publishable (anon) Key，所有題庫與作答資料均受 PostgreSQL RLS 嚴格保護。
 * 2. 登入時輸入不含 "@" 的簡短代號（例如 "student01"），系統會自動補上 DEFAULT_EMAIL_DOMAIN。
 * 3. 網站名稱：改 SITE_NAME / SITE_SHORT_NAME 即可（App 內標題、分頁標題、載入畫面都讀這裡）。
 *    「加入主畫面」後顯示的名稱另外寫在 manifest.webmanifest 的 name / short_name，改名時一起改。
 */
window.CHEM_CONFIG = {
  SUPABASE_URL: "https://zvlwuyymdxxnnklnxzsj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_0yXqFIXFlwo0vRwZCB6DlA_xfZCLWed",
  DEFAULT_EMAIL_DOMAIN: "tutor.com",
  SITE_NAME: "互動練習題庫",
  SITE_SHORT_NAME: "練習題庫",
  APP_VERSION: "2026.12.08.144",
  // 必要更新（Allen 選的第 2 種，Dec 18）：比這版舊的 App 存在平板裡、還沒上傳的作答和筆跡，
  // 這一版不會上傳（留在那台平板）。改到筆跡座標或資料格式、舊版的存檔不能直接用時，
  // 把這裡和 version.json 的 min_version 一起改成新版號；舊版 App 連上網就會鎖筆、存好、自動更新。
  // 改這裡時要決定平板裡舊版存檔怎麼處理（轉換後上傳，或留著），見 supabase_sync.js isHeldQueueItem。
  MIN_COMPAT_VERSION: "2026.12.08.43",
  IDLE_PAUSE_MS: 90000,
  MIN_RECORD_SECONDS: 3
};
