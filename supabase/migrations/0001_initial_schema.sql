-- ONS Business Hub: initial multi-tenant schema.
-- Apply only after creating the Supabase project and configuring Auth.
create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','operator','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id,user_id)
);

create table if not exists public.marketplaces (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  code text not null,
  display_name text not null,
  created_at timestamptz not null default now(),
  unique(workspace_id,code)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  brand text,
  category text,
  hsn_code text,
  gst_rate numeric(5,2),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skus (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  sku_code text not null,
  title text not null,
  unit_cost_paise bigint not null default 0 check (unit_cost_paise >= 0),
  opening_stock integer not null default 0,
  reorder_level integer not null default 0,
  created_at timestamptz not null default now(),
  unique(workspace_id,sku_code)
);

create table if not exists public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  file_name text not null,
  file_sha256 text not null,
  report_type text not null,
  status text not null default 'uploaded' check (status in ('uploaded','validating','ready','importing','completed','failed')),
  row_count integer not null default 0,
  imported_count integer not null default 0,
  error_count integer not null default 0,
  error_summary jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique(workspace_id,file_sha256,report_type)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  import_job_id uuid references public.import_jobs(id) on delete set null,
  external_order_id text not null,
  order_date timestamptz,
  status text not null default 'unknown',
  currency text not null default 'INR',
  gross_amount_paise bigint not null default 0,
  fees_amount_paise bigint not null default 0,
  tax_amount_paise bigint not null default 0,
  net_amount_paise bigint not null default 0,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(workspace_id,marketplace_id,external_order_id)
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  sku_id uuid references public.skus(id) on delete set null,
  external_sku text,
  quantity integer not null default 1,
  unit_price_paise bigint not null default 0,
  total_price_paise bigint not null default 0
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  import_job_id uuid references public.import_jobs(id) on delete set null,
  external_settlement_id text,
  period_start date,
  period_end date,
  gross_amount_paise bigint not null default 0,
  deductions_paise bigint not null default 0,
  net_amount_paise bigint not null default 0,
  payout_date date,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  external_return_id text not null,
  reason text,
  status text not null default 'unknown',
  refund_amount_paise bigint not null default 0,
  return_date timestamptz,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(workspace_id,marketplace_id,external_return_id)
);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sku_id uuid not null references public.skus(id) on delete cascade,
  movement_type text not null check (movement_type in ('opening','purchase','sale','return','adjustment','damage')),
  quantity_delta integer not null,
  reference text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category text not null,
  description text not null,
  amount_paise bigint not null check (amount_paise >= 0),
  expense_date date not null,
  gst_amount_paise bigint not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  marketplace_id uuid references public.marketplaces(id) on delete set null,
  campaign_name text not null,
  spend_paise bigint not null default 0,
  attributed_sales_paise bigint not null default 0,
  clicks integer not null default 0,
  impressions integer not null default 0,
  report_date date not null,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists orders_workspace_date_idx on public.orders(workspace_id,order_date desc);
create index if not exists returns_workspace_date_idx on public.returns(workspace_id,return_date desc);
create index if not exists expenses_workspace_date_idx on public.expenses(workspace_id,expense_date desc);
create index if not exists inventory_sku_created_idx on public.inventory_movements(sku_id,created_at desc);
create index if not exists imports_workspace_created_idx on public.import_jobs(workspace_id,created_at desc);

-- Enable RLS on every tenant-owned table. Policies are membership-based.
do $$
declare t text;
begin
  foreach t in array array['workspaces','workspace_members','marketplaces','products','skus','import_jobs','orders','order_items','settlements','returns','inventory_movements','expenses','ad_campaigns']
  loop execute format('alter table public.%I enable row level security',t); end loop;
end $$;

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.workspace_members wm where wm.workspace_id=target_workspace and wm.user_id=auth.uid()) $$;

create policy "workspace members can read workspace" on public.workspaces for select using (public.is_workspace_member(id));
create policy "workspace owners can create workspace" on public.workspaces for insert with check (owner_id=auth.uid());
create policy "workspace members read memberships" on public.workspace_members for select using (public.is_workspace_member(workspace_id));
create policy "owners manage memberships" on public.workspace_members for all using (exists(select 1 from public.workspaces w where w.id=workspace_id and w.owner_id=auth.uid())) with check (exists(select 1 from public.workspaces w where w.id=workspace_id and w.owner_id=auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['marketplaces','products','skus','import_jobs','orders','order_items','settlements','returns','inventory_movements','expenses','ad_campaigns']
  loop
    execute format('create policy "workspace members manage %I" on public.%I for all using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id))',t,t);
  end loop;
end $$;
