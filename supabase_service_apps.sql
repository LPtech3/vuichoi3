-- Bảng dữ liệu cho 2 ứng dụng Quản lý xe (app = 'qlxe') và Quản lý vòng tay (app = 'qlvt').
-- Chạy 1 lần trong Supabase > SQL Editor.

-- Cài đặt + trạng thái của từng app: danh sách xe, giá, đồ uống, mật khẩu, số đếm hóa đơn...
create table if not exists public.service_kv (
  app text not null,
  key text not null,
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (app, key)
);

-- Hóa đơn (thay cho Google Sheet)
create table if not exists public.service_invoices (
  app text not null,
  id text not null,
  inv_date timestamptz not null,
  final_amount numeric not null default 0,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (app, id)
);
create index if not exists service_invoices_app_date on public.service_invoices (app, inv_date);

alter table public.service_kv enable row level security;
alter table public.service_invoices enable row level security;
drop policy if exists "service_kv all" on public.service_kv;
create policy "service_kv all" on public.service_kv for all using (true) with check (true);
drop policy if exists "service_invoices all" on public.service_invoices;
create policy "service_invoices all" on public.service_invoices for all using (true) with check (true);

-- Cập nhật trực tiếp giữa các máy (admin xem xe đang chạy)
do $$ begin
  alter publication supabase_realtime add table public.service_kv;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.service_invoices;
exception when duplicate_object then null; end $$;

-- Nhật ký thao tác: ai (nhân viên nào) làm gì trong 2 app.
-- Chỉ cho thêm và xem, không cho sửa / xóa từ web.
create table if not exists public.service_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  app text not null,
  user_id text,
  user_name text,
  action text not null,
  detail jsonb
);
create index if not exists service_logs_at on public.service_logs (at desc);
alter table public.service_logs enable row level security;
drop policy if exists "service_logs insert" on public.service_logs;
create policy "service_logs insert" on public.service_logs for insert with check (true);
drop policy if exists "service_logs select" on public.service_logs;
create policy "service_logs select" on public.service_logs for select using (true);
do $$ begin
  alter publication supabase_realtime add table public.service_logs;
exception when duplicate_object then null; end $$;
