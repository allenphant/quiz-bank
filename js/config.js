/**
 * Supabase 前端連線設定（可安全公開於 GitHub Pages）
 * 說明：
 * 1. 僅包含 Project URL 與 Publishable (anon) Key，所有題庫與作答資料均受 PostgreSQL RLS 嚴格保護。
 * 2. 登入時輸入不含 "@" 的簡短代號（例如 "chen-yu"），系統會自動補上 DEFAULT_EMAIL_DOMAIN。
 * 3. 網站名稱：改 SITE_NAME / SITE_SHORT_NAME 即可（App 內標題、分頁標題、載入畫面都讀這裡）。
 *    「加入主畫面」後顯示的名稱另外寫在 manifest.webmanifest 的 name / short_name，改名時一起改。
 */
window.CHEM_CONFIG = {
  SUPABASE_URL: "https://zvlwuyymdxxnnklnxzsj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_0yXqFIXFlwo0vRwZCB6DlA_xfZCLWed",
  DEFAULT_EMAIL_DOMAIN: "tutor.com",
  SITE_NAME: "互動練習題庫",
  SITE_SHORT_NAME: "練習題庫",
  APP_VERSION: "2026.12.08.100",
  IDLE_PAUSE_MS: 90000,
  MIN_RECORD_SECONDS: 3
};
