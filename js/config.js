/**
 * Supabase 前端連線設定（可安全公開於 GitHub Pages）
 * 說明：
 * 1. 僅包含 Project URL 與 Publishable (anon) Key，所有題庫與作答資料均受 PostgreSQL RLS 嚴格保護。
 * 2. 登入時輸入不含 "@" 的簡短代號（例如 "chen-yu"），系統會自動補上 DEFAULT_EMAIL_DOMAIN。
 */
window.CHEM_CONFIG = {
  SUPABASE_URL: "https://zvlwuyymdxxnnklnxzsj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_0yXqFIXFlwo0vRwZCB6DlA_xfZCLWed",
  DEFAULT_EMAIL_DOMAIN: "tutor.com",
  APP_TITLE: "高中選修化學｜平板互動練習題庫",
  APP_VERSION: "2026.12.08.28",
  IDLE_PAUSE_MS: 90000,
  MIN_RECORD_SECONDS: 3
};
