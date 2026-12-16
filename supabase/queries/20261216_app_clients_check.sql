-- 只讀：每位學生每台裝置目前的版本和最近回報時間（還沒回報過的學生不會出現）
select p.display_name, p.email, c.device_label, c.app_version, c.last_seen_at
from public.app_clients c
join public.profiles p on p.id = c.user_id
order by p.display_name, c.last_seen_at desc;
