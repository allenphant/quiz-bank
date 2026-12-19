// ============================================================================
// vocab-reminder：每日單字的推播提醒
//
// pg_cron 每 15 分鐘叫一次（supabase/migrations/20261219_vocab_push_cron.sql），
// 帶著 x-cron-secret 標頭，跟 Supabase Vault 裡的 vocab_cron_secret 一樣才會做事。
// 寄通知用的 VAPID 金鑰也在 Vault（vocab_vapid_public / vocab_vapid_private），透過 vocab_push_config() 讀；
// 第一次跑時還沒有，就自己產生一組存進去（vocab_push_store_keys）。
// 1. 問資料庫 vocab_reminder_due()：提醒時間到了一小時內、今天還沒寄、今天 5 題還沒做完的人和他們的裝置
// 2. 寄推播到每台裝置
// 3. 推播服務說裝置已失效（404 / 410）就拿掉那台；寄完記下今天寄過了（vocab_reminder_mark）
// 部署時把 "Verify JWT" 關掉（這個函式自己檢查 x-cron-secret）。
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SITE = "https://allenphant.github.io/quiz-bank/";

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: cfg, error: cfgErr } = await sb.rpc("vocab_push_config");
  if (cfgErr || !cfg) return reply(500, { error: "config" });
  const secret = String(cfg.cron_secret || "");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return reply(401, { error: "unauthorized" });
  let vapidPublic = String(cfg.vapid_public || "");
  let vapidPrivate = String(cfg.vapid_private || "");
  if (!vapidPublic || !vapidPrivate) {
    // 第一次：產生一組金鑰存進 Vault（金鑰不經過任何人手上）
    const keys = webpush.generateVAPIDKeys();
    const { error: keyErr } = await sb.rpc("vocab_push_store_keys", { p_public: keys.publicKey, p_private: keys.privateKey });
    if (keyErr) return reply(500, { error: "store keys" });
    const again = await sb.rpc("vocab_push_config");
    vapidPublic = String(again.data?.vapid_public || "");
    vapidPrivate = String(again.data?.vapid_private || "");
    if (!vapidPublic || !vapidPrivate) return reply(500, { error: "missing VAPID keys" });
  }
  webpush.setVapidDetails(SITE, vapidPublic, vapidPrivate);

  const { data: rows, error } = await sb.rpc("vocab_reminder_due");
  if (error) return reply(500, { error: error.message });

  const payload = JSON.stringify({
    title: "每日單字",
    body: "今天的 5 題還沒做完，答對一題 1 代幣。",
    url: "./?open=vocab",
    tag: "vocab-daily",
  });
  const users = new Set<string>();
  let sent = 0;
  let gone = 0;
  let failed = 0;
  for (const r of rows || []) {
    users.add(r.user_id);
    try {
      await webpush.sendNotification(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        payload,
        { TTL: 3600, urgency: "normal" },
      );
      sent += 1;
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) {
        await sb.rpc("push_subscription_gone", { p_endpoint: r.endpoint });
        gone += 1;
      } else {
        failed += 1;
        console.warn("push failed", code, (err as Error)?.message);
      }
    }
  }
  // 寄過（或試過）的人今天不再寄，避免每 15 分鐘一直跳
  if (users.size) await sb.rpc("vocab_reminder_mark", { p_user_ids: [...users] });
  return reply(200, { users: users.size, sent, gone, failed });
});
