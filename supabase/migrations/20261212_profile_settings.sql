-- 設定頁（v2026.12.08.5x）：暱稱、頭貼、跟著帳號走的設定
--
-- 加三個欄位到 profiles，不動任何現有資料：
--   nickname     暱稱（最多 20 字，空字串 = 沒設定，畫面上就用原本的顯示名稱）
--   avatar_data  頭貼：App 先在裝置上縮成 128×128 的 JPEG，再存成 data URL（上限約 40 KB）
--   settings     跟著帳號走的設定（預設畫筆、快捷顏色、通知），JSON 物件，上限 8 KB
--
-- 權限：沿用現有的 "Profiles controlled update" 規則。學生只能改自己這一列，
-- 而且那條規則本來就擋住 role / allowed_subjects / is_archived / archived_at 不讓學生改；
-- 新的三個欄位不在擋的範圍內，所以學生可以改自己的暱稱、頭貼和設定。
-- 老師可以讀所有人的（學員表會顯示頭貼和暱稱），也可以幫學生清掉頭貼。
--
-- 可以重複執行（if not exists / drop constraint if exists）。

alter table public.profiles add column if not exists nickname text not null default '';
alter table public.profiles add column if not exists avatar_data text;
alter table public.profiles add column if not exists settings jsonb not null default '{}'::jsonb;

alter table public.profiles drop constraint if exists profiles_nickname_len;
alter table public.profiles add constraint profiles_nickname_len
  check (char_length(nickname) <= 20);

alter table public.profiles drop constraint if exists profiles_avatar_data_ok;
alter table public.profiles add constraint profiles_avatar_data_ok
  check (
    avatar_data is null
    or (char_length(avatar_data) <= 40000
        and (avatar_data like 'data:image/jpeg;base64,%' or avatar_data like 'data:image/png;base64,%'))
  );

alter table public.profiles drop constraint if exists profiles_settings_ok;
alter table public.profiles add constraint profiles_settings_ok
  check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) <= 8192);
