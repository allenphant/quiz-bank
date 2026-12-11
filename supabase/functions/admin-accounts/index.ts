// ============================================================================
// admin-accounts：老師在 App 裡新增學員、重設密碼、停用／恢復學員
//
// 為什麼要伺服器端：建立帳號、改別人的密碼要用 service role 金鑰，
// 這把金鑰絕對不能放在網頁裡，所以放在 Supabase Edge Function（只在伺服器上）。
// 這個函式會先確認呼叫的人是老師（profiles.role = 'teacher'），不是就拒絕。
//
// 停用不是刪除：刪除帳號會連帶刪掉作答、筆跡、模考（資料表設了 on delete cascade）。
// 停用 = 封鎖登入（ban）+ profiles.is_archived = true（名單上藏起來），資料全部保留，
// 之後可以「恢復」。
//
// 部署方式見 README 或 thread 說明：Supabase Dashboard → Edge Functions →
// Deploy a new function → Via Editor，名稱 admin-accounts，貼上這整份，
// 並把 "Verify JWT" 關掉（這個函式自己檢查登入與老師身分）。
// ============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// 停用時封鎖登入的時間（約 100 年）
const BAN_FOREVER = "876000h";
const MIN_PASSWORD = 6;

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function serviceKey(): string {
  const direct = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SERVICE_ROLE_KEY");
  if (direct) return direct;
  // 新版 API 金鑰：SUPABASE_SECRET_KEYS 是 JSON，例如 {"default":"sb_secret_..."}
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    return keys.default || Object.values(keys)[0] || "";
  } catch (_) {
    return "";
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return reply(405, { error: "只接受 POST" });

  const url = Deno.env.get("SUPABASE_URL") || "";
  const key = serviceKey();
  if (!url || !key) return reply(500, { error: "伺服器沒有設定 service role 金鑰" });
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. 確認呼叫的人已登入而且是老師
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "請先登入" });
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return reply(401, { error: "登入已過期，請重新登入" });
  const { data: me } = await admin.from("profiles").select("role").eq("id", who.user.id).maybeSingle();
  if (me?.role !== "teacher") return reply(403, { error: "只有老師帳號可以管理學員帳號" });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (_) {
    return reply(400, { error: "資料格式不對" });
  }
  const action = String(body.action || "");

  // 只能動學生帳號（避免把老師或題庫帳號停用、改密碼）
  async function loadStudent(userId: unknown) {
    const id = String(userId || "");
    if (!id) return { error: "缺少學員 id" };
    const { data, error } = await admin.from("profiles").select("id, role, email").eq("id", id).maybeSingle();
    if (error || !data) return { error: "找不到這位學員" };
    if (data.role !== "student") return { error: "只能管理學員帳號，老師與題庫帳號請到 Supabase 後台處理" };
    return { student: data };
  }

  if (action === "create") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const displayName = String(body.display_name || "").trim();
    const subjects = Array.isArray(body.allowed_subjects) ? body.allowed_subjects.map(String) : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(400, { error: "帳號要是 email 格式，例如 s01@example.com" });
    if (password.length < MIN_PASSWORD) return reply(400, { error: `密碼至少 ${MIN_PASSWORD} 個字` });

    const { data: created, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName || email.split("@")[0] },
    });
    if (error || !created?.user) {
      const msg = /already|registered|exists/i.test(error?.message || "") ? "這個帳號已經有人用了" : (error?.message || "建立失敗");
      return reply(400, { error: msg });
    }
    // handle_new_user 觸發器已建立 profile；這裡補上名稱與科目
    const patch: Record<string, unknown> = {};
    if (displayName) patch.display_name = displayName;
    if (subjects) patch.allowed_subjects = subjects;
    if (Object.keys(patch).length) {
      await admin.from("profiles").update(patch).eq("id", created.user.id);
    }
    return reply(200, { ok: true, user_id: created.user.id, email });
  }

  if (action === "reset_password") {
    const { student, error } = await loadStudent(body.user_id);
    if (error) return reply(400, { error });
    const password = String(body.password || "");
    if (password.length < MIN_PASSWORD) return reply(400, { error: `密碼至少 ${MIN_PASSWORD} 個字` });
    const { error: upErr } = await admin.auth.admin.updateUserById(student!.id, { password });
    if (upErr) return reply(400, { error: upErr.message });
    return reply(200, { ok: true });
  }

  if (action === "disable" || action === "enable") {
    const { student, error } = await loadStudent(body.user_id);
    if (error) return reply(400, { error });
    const disabling = action === "disable";
    const { error: banErr } = await admin.auth.admin.updateUserById(student!.id, {
      ban_duration: disabling ? BAN_FOREVER : "none",
    });
    if (banErr) return reply(400, { error: banErr.message });
    const { error: profErr } = await admin
      .from("profiles")
      .update({ is_archived: disabling, archived_at: disabling ? new Date().toISOString() : null })
      .eq("id", student!.id);
    if (profErr) {
      return reply(500, { error: "已改登入狀態，但名單標記失敗，請確認已執行 20261211_student_accounts.sql" });
    }
    return reply(200, { ok: true });
  }

  return reply(400, { error: "不認得的動作" });
});
