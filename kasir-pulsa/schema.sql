create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  modal numeric not null check (modal >= 0),
  jual numeric not null check (jual >= 0),
  created_at timestamptz not null default now()
);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  date timestamptz not null default now(),
  member_id uuid references members(id) on delete set null,
  product text not null,
  phone text,
  modal numeric not null check (modal >= 0),
  jual numeric not null check (jual >= 0)
);

create table if not exists deposits (
  id uuid primary key default gen_random_uuid(),
  date timestamptz not null default now(),
  amount numeric not null check (amount > 0),
  note text
);

-- Keamanan: hanya user yang login bisa akses; anon tidak bisa.
alter table products enable row level security;
alter table members enable row level security;
alter table transactions enable row level security;
alter table deposits enable row level security;

drop policy if exists "auth_all_products" on products;
drop policy if exists "auth_all_members" on members;
drop policy if exists "auth_all_transactions" on transactions;
drop policy if exists "auth_all_deposits" on deposits;

create policy "auth_all_products" on products
  for all to authenticated using (true) with check (true);
create policy "auth_all_members" on members
  for all to authenticated using (true) with check (true);
create policy "auth_all_transactions" on transactions
  for all to authenticated using (true) with check (true);
create policy "auth_all_deposits" on deposits
  for all to authenticated using (true) with check (true);

create index if not exists idx_trx_date on transactions (date desc);
create index if not exists idx_dep_date on deposits (date desc);
