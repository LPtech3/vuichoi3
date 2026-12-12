-- Ảnh chụp toa tàu trước mỗi lượt chạy (app Quản lý trò chơi > Tàu Lửa).
-- Ảnh đã nén nhẹ (khoảng 50-100KB), lưu dạng chữ. Chỉ giữ 4 ngày:
--  - web chỉ được xóa ảnh cũ hơn 4 ngày (ảnh mới không ai xóa được)
--  - máy chủ tự xóa mỗi đêm lúc 3h (pg_cron), web cũng tự dọn khi mở tab Tàu Lửa
create table if not exists public.train_photos (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  run_id text,
  staff_id text,
  staff_name text,
  seats int,
  summary text,
  image text not null
);
create index if not exists train_photos_at on public.train_photos (at desc);
alter table public.train_photos enable row level security;
drop policy if exists "train_photos insert" on public.train_photos;
create policy "train_photos insert" on public.train_photos for insert with check (true);
drop policy if exists "train_photos select" on public.train_photos;
create policy "train_photos select" on public.train_photos for select using (true);
drop policy if exists "train_photos delete old" on public.train_photos;
create policy "train_photos delete old" on public.train_photos for delete using (at < now() - interval '4 days');
do $$ begin
  alter publication supabase_realtime add table public.train_photos;
exception when duplicate_object then null; end $$;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('xoa-anh-tau-cu', '0 20 * * *', 'delete from public.train_photos where at < now() - interval ''4 days''');
exception when others then raise notice 'pg_cron không bật được: %', sqlerrm;
end $$;
