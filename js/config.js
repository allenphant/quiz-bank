/**
 * Supabase 前端連線設定（可安心放在 GitHub 公開 Repo）
 * 注意：
 * 1. 這裡僅放置 Project URL 與 Publishable (anon) key，所有資料讀寫均由 PostgreSQL RLS 嚴格保護。
 * 2. 若使用者登入時輸入不含 "@" 的簡短代號（例如 "chen-yu"），系統會自動補上 DEFAULT_EMAIL_DOMAIN。
 */
window.CHEM_CONFIG = {
  SUPABASE_URL: "https://zvlwuyymdxxnnklnxzsj.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_0yXqFIXFlwo0vRwZCB6DlA_xfZCLWed",
  DEFAULT_EMAIL_DOMAIN: "tutor.com",
  APP_TITLE: "選修化學 I｜平板互動筆記與精選題庫"
};
