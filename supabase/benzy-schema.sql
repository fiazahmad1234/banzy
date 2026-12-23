-- BENZY LOGISTICS: schema additions for the current React pages
-- Run in Supabase SQL Editor. This does not create Auth users; deploy the Edge Function below.

alter table public.profiles
  add column if not exists is_active boolean not null default true,
  add column if not exists commission_pct numeric(8,2) not null default 0;

alter table public.carriers
  add column if not exists carrier_name text,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists equipment text,
  add column if not exists length text,
  add column if not exists weight_capacity text,
  add column if not exists dispatch_fee_pct numeric(8,2) not null default 10,
  add column if not exists sold_by_id text,
  add column if not exists notes text,
  add column if not exists documents jsonb not null default '[]'::jsonb,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

alter table public.loads
  add column if not exists load_number text,
  add column if not exists load_date date,
  add column if not exists pickup text,
  add column if not exists delivery text,
  add column if not exists carrier_id text,
  add column if not exists carrier_name text,
  add column if not exists equipment text,
  add column if not exists salesperson_id text,
  add column if not exists dispatcher_id text,
  add column if not exists rate numeric(12,2) not null default 0,
  add column if not exists dispatch_fee numeric(12,2) not null default 0,
  add column if not exists payment_method text,
  add column if not exists account_details text,
  add column if not exists payment_status text not null default 'Pending',
  add column if not exists status text not null default 'Booked',
  add column if not exists payments jsonb not null default '[]'::jsonb,
  add column if not exists documents jsonb not null default '[]'::jsonb,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.role_permissions (
  role text primary key,
  permissions jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(role, '')) from public.profiles where id = auth.uid() limit 1;
$$;

grant execute on function public.current_app_role() to authenticated;

alter table public.profiles enable row level security;
alter table public.carriers enable row level security;
alter table public.loads enable row level security;
alter table public.role_permissions enable row level security;

-- Remove older permissive policies first; PostgreSQL combines permissive policies with OR.
do $$
declare p record;
begin
  for p in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'carriers', 'loads', 'role_permissions')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
for select to authenticated
using (id = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "carriers_select_owner_or_admin" on public.carriers;
create policy "carriers_select_owner_or_admin" on public.carriers
for select to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "carriers_insert_owner" on public.carriers;
create policy "carriers_insert_owner" on public.carriers
for insert to authenticated
with check (created_by = auth.uid());

drop policy if exists "carriers_update_owner_or_admin" on public.carriers;
create policy "carriers_update_owner_or_admin" on public.carriers
for update to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'))
with check (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "carriers_delete_owner_or_admin" on public.carriers;
create policy "carriers_delete_owner_or_admin" on public.carriers
for delete to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "loads_select_owner_or_admin" on public.loads;
create policy "loads_select_owner_or_admin" on public.loads
for select to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "loads_insert_owner" on public.loads;
create policy "loads_insert_owner" on public.loads
for insert to authenticated
with check (created_by = auth.uid());

drop policy if exists "loads_update_owner_or_admin" on public.loads;
create policy "loads_update_owner_or_admin" on public.loads
for update to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'))
with check (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "loads_delete_owner_or_admin" on public.loads;
create policy "loads_delete_owner_or_admin" on public.loads
for delete to authenticated
using (created_by = auth.uid() or public.current_app_role() in ('admin','super admin'));

drop policy if exists "role_permissions_read_authenticated" on public.role_permissions;
create policy "role_permissions_read_authenticated" on public.role_permissions
for select to authenticated using (true);

drop policy if exists "role_permissions_admin_write" on public.role_permissions;
create policy "role_permissions_admin_write" on public.role_permissions
for all to authenticated
using (public.current_app_role() in ('admin','super admin'))
with check (public.current_app_role() in ('admin','super admin'));
