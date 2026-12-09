-- Lịch sử admin sửa chấm công (thêm / sửa / xóa giờ vào, giờ ra) kèm ghi chú.
-- Chỉ cho thêm và xem, không cho sửa / xóa từ web.
create table if not exists public.time_log_edits (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  staff_id text not null,
  report_date date not null,
  log_id text,
  kind text not null,              -- 'check_in' | 'check_out'
  action text not null,            -- 'add' | 'edit' | 'delete'
  old_time timestamptz,
  new_time timestamptz,
  note text not null,
  admin_id text,
  admin_name text
);
create index if not exists time_log_edits_day on public.time_log_edits (report_date, staff_id);
alter table public.time_log_edits enable row level security;
drop policy if exists "time_log_edits insert" on public.time_log_edits;
create policy "time_log_edits insert" on public.time_log_edits for insert with check (true);
drop policy if exists "time_log_edits select" on public.time_log_edits;
create policy "time_log_edits select" on public.time_log_edits for select using (true);

select policyname, cmd from pg_policies where tablename = 'time_logs';
