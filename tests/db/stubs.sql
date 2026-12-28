-- Socle minimal imitant Supabase pour tester les migrations de l'app
-- (wesafe-app/supabase/migrations) sur un Postgres jetable : rôles, auth.uid(),
-- et seulement les colonnes des tables dont les migrations testées ont besoin.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
	select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

create extension if not exists pgcrypto;

create table public.admins (id uuid primary key, role text not null default 'admin', permissions jsonb not null default '{}'::jsonb);
create table public.wesafe_admins (user_id uuid primary key);

create function public.is_wesafe_admin() returns boolean language sql stable security definer set search_path = public as $$
	select exists (select 1 from public.admins where id = auth.uid());
$$;

-- Copie de la migration 20270113090000_admin_permissions
create function public.admin_restricted() returns boolean language sql stable security definer set search_path = public as $$
	select exists (select 1 from public.admins where id = auth.uid() and role = 'admin')
		and not exists (select 1 from public.wesafe_admins where user_id = auth.uid());
$$;
create function public.admin_can(p_module text, p_action text) returns boolean language sql stable security definer set search_path = public as $$
	select case
		when public.admin_restricted() then coalesce(
			(select permissions -> p_module ? p_action from public.admins where id = auth.uid()), false)
		else public.is_wesafe_admin()
	end;
$$;

create function public.training_is_privileged() returns boolean language sql stable set search_path = public as $$
	select current_user not in ('anon', 'authenticated') or public.is_wesafe_admin();
$$;

create function public.is_demo_id(p_id uuid) returns boolean language sql immutable as $$
	select p_id::text like 'de300000-%';
$$;

create table public.companies (
	id uuid primary key,
	name text,
	email text,
	company_status text default 'active',
	subscription_status text default 'standard',
	last_minute_credits integer not null default 0,
	stripe_customer_id text,
	created_at timestamptz not null default now()
);

create table public.jobs (
	id uuid primary key default gen_random_uuid(),
	company_id uuid references public.companies (id) on delete cascade,
	title text,
	status text not null default 'draft',
	"isLastMinute" boolean not null default false,
	start_date date,
	sponsorship_date date,
	created_at timestamptz not null default now(),
	updated_at timestamptz
);

create table public.training_centers (
	id uuid primary key,
	name text,
	status text default 'verified',
	subscription_status text default 'center_standard'
);

create table public.transactions (
	id uuid primary key default gen_random_uuid(),
	company_id uuid,
	amount numeric,
	currency text,
	transaction_type text,
	credits_added integer default 0,
	credits_deducted integer default 0,
	description text,
	event_type text,
	stripe_customer_id text,
	created_at timestamptz not null default now()
);

create table public.notifications (
	id uuid primary key default gen_random_uuid(),
	recipient_id uuid,
	actor_id uuid,
	entity_type text,
	entity_id uuid,
	is_read boolean not null default false,
	type text,
	title text,
	body text,
	metadata jsonb,
	created_at timestamptz not null default now()
);

alter table public.companies enable row level security;
create policy companies_all on public.companies for all using (true) with check (true);
alter table public.jobs enable row level security;
create policy jobs_owner on public.jobs for all to authenticated
	using (company_id = auth.uid() or public.is_wesafe_admin())
	with check (company_id = auth.uid() or public.is_wesafe_admin());
