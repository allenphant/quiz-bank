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
//
// 測試模式（12-22 加）：App 裡按「從伺服器寄測試通知」，帶登入者自己的 JWT、body {"test": true}，
// 只寄一則測試通知到這個人自己登記過的裝置；同一個人 60 秒內只能寄一次。沒登記裝置就回 no_device。
// 還原：/mnt/project-files/quiz-bank/vocab_push_test/index_v1_before.ts
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SITE = "https://allenphant.github.io/quiz-bank/";

const CORS = {
  "Access-Control-Allow-Origin": "https://allenphant.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

type Sub = { endpoint: string; p256dh: string; auth: string };
type SendResult = { sent: number; gone: number; failed: number; codes: number[] };

// deno-lint-ignore no-explicit-any
async function sendAll(sb: any, subs: Sub[], payload: string): Promise<SendResult> {
  const out: SendResult = { sent: 0, gone: 0, failed: 0, codes: [] };
  for (const r of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        payload,
        { TTL: 3600, urgency: "normal" },
      );
      out.sent += 1;
    } catch (err) {
      const code = (err as { statusCode?: number })?.statusCode;
      if (code === 404 || code === 410) {
        await sb.rpc("push_subscription_gone", { p_endpoint: r.endpoint });
        out.gone += 1;
      } else {
        out.failed += 1;
        if (code) out.codes.push(code);
        console.warn("push failed", code, (err as Error)?.message);
      }
    }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const { data: cfg, error: cfgErr } = await sb.rpc("vocab_push_config");
  if (cfgErr || !cfg) return reply(500, { error: "config" });
  const secret = String(cfg.cron_secret || "");
  const cronHeader = req.headers.get("x-cron-secret");
  let testUser = "";
  if (cronHeader !== null) {
    if (!secret || cronHeader !== secret) return reply(401, { error: "unauthorized" });
  } else {
    // 測試模式：只接受登入的人，寄給自己
    let body: { test?: boolean } = {};
    try { body = await req.json(); } catch (_) { body = {}; }
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!body.test || !jwt) return reply(401, { error: "unauthorized" });
    const { data: who, error: whoErr } = await sb.auth.getUser(jwt);
    if (whoErr || !who?.user?.id) return reply(401, { error: "not signed in" });
    testUser = who.user.id;
  }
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

  if (testUser) {
    const { data: subs, error: subErr } = await sb
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth, last_sent_at")
      .eq("user_id", testUser);
    if (subErr) return reply(500, { ok: false, reason: "db", error: subErr.message });
    if (!subs?.length) return reply(200, { ok: false, reason: "no_device" });
    const last = Math.max(0, ...subs.map((r: { last_sent_at: string | null }) => (r.last_sent_at ? Date.parse(r.last_sent_at) : 0)));
    const waitSec = Math.ceil((last + 60_000 - Date.now()) / 1000);
    if (waitSec > 0) return reply(200, { ok: false, reason: "too_soon", wait: waitSec });
    await sb.from("push_subscriptions").update({ last_sent_at: new Date().toISOString() }).eq("user_id", testUser);
    const res = await sendAll(sb, subs as Sub[], JSON.stringify({
      title: "每日單字（伺服器測試）",
      body: "這則是從伺服器寄的，跟每天的提醒走同一條路。看得到就代表提醒會到。",
      url: "./?open=vocab",
      tag: "vocab-test",
    }));
    return reply(200, { ok: res.sent > 0, devices: subs.length, ...res });
  }

  const { data: rows, error } = await sb.rpc("vocab_reminder_due");
  if (error) return reply(500, { error: error.message });

  const payload = JSON.stringify({
    title: "每日單字",
    body: "今天的 5 題還沒做完，答對一題 1 代幣。",
    url: "./?open=vocab",
    tag: "vocab-daily",
  });
  const users = new Set<string>();
  for (const r of rows || []) users.add(r.user_id);
  const res = await sendAll(sb, (rows || []) as Sub[], payload);
  // 寄過（或試過）的人今天不再寄，避免每 15 分鐘一直跳
  if (users.size) await sb.rpc("vocab_reminder_mark", { p_user_ids: [...users] });
  return reply(200, { users: users.size, sent: res.sent, gone: res.gone, failed: res.failed });
});
