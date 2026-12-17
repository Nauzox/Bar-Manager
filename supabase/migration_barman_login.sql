-- BAR MANAGER : migration vers connexion barman Nom + Prénom + Matricule
-- À exécuter UNE SEULE FOIS dans Supabase > SQL Editor.
-- Ne supprime aucune vente ni aucun produit.

alter table public.profiles
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists matricule_hash text;

-- Les nouveaux profils barman sont créés par la fonction Edge (service role),
-- sans compte e-mail Supabase. L'ID reste un UUID de profil.
alter table public.profiles drop constraint if exists profiles_id_fkey;

create unique index if not exists profiles_matricule_hash_unique
  on public.profiles(matricule_hash) where matricule_hash is not null;

create table if not exists public.barman_login_attempts (
  ip_hash text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.barman_login_attempts enable row level security;
-- Table réservée à la fonction Edge via service role.

create table if not exists public.bartender_sessions (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.bartender_sessions enable row level security;
-- Aucune policy client : seul le backend Edge (service role) gère cette table.

create or replace function public.current_profile_id()
returns uuid language sql stable security definer set search_path=public as $$
  select coalesce(
    (select p.id from public.profiles p where p.id=auth.uid() and p.approved=true limit 1),
    (select bs.profile_id from public.bartender_sessions bs
      join public.profiles p on p.id=bs.profile_id
      where bs.auth_user_id=auth.uid() and p.approved=true limit 1)
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.profiles
    where id=auth.uid() and role='admin' and approved=true);
$$;

create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path=public as $$
  select public.current_profile_id() is not null;
$$;

-- Remplace les règles d'accès liées à auth.uid() par l'identité de profil résolue.
drop policy if exists "profiles read self or admin" on public.profiles;
drop policy if exists "admins update profiles" on public.profiles;
drop policy if exists "approved read products" on public.products;
drop policy if exists "admins insert products" on public.products;
drop policy if exists "admins update products" on public.products;
drop policy if exists "read own sales or all admin" on public.sales;
drop policy if exists "insert own sales" on public.sales;
drop policy if exists "read sale items via sale permission" on public.sale_items;
drop policy if exists "insert sale items own sale" on public.sale_items;
drop policy if exists "approved read slate" on public.slate_entries;
drop policy if exists "approved add slate entries" on public.slate_entries;

create policy "profiles read self or admin" on public.profiles for select to authenticated
using(id=public.current_profile_id() or public.is_admin());
create policy "admins update profiles" on public.profiles for update to authenticated
using(public.is_admin()) with check(public.is_admin());

create policy "approved read products" on public.products for select to authenticated
using((public.is_approved() and active=true) or public.is_admin());
create policy "admins insert products" on public.products for insert to authenticated
with check(public.is_admin());
create policy "admins update products" on public.products for update to authenticated
using(public.is_admin()) with check(public.is_admin());

create policy "read own sales or all admin" on public.sales for select to authenticated
using(public.is_admin() or (public.is_approved() and bartender_id=public.current_profile_id()));
create policy "insert own sales" on public.sales for insert to authenticated
with check(public.is_approved() and bartender_id=public.current_profile_id());

create policy "read sale items via sale permission" on public.sale_items for select to authenticated
using(exists(select 1 from public.sales s where s.id=sale_id and
  (public.is_admin() or s.bartender_id=public.current_profile_id())));
create policy "insert sale items own sale" on public.sale_items for insert to authenticated
with check(exists(select 1 from public.sales s where s.id=sale_id
  and s.bartender_id=public.current_profile_id() and public.is_approved()));

create policy "approved read slate" on public.slate_entries for select to authenticated
using(public.is_approved());
create policy "approved add slate entries" on public.slate_entries for insert to authenticated
with check(public.is_approved() and created_by=public.current_profile_id());

-- Pour les anciens comptes barman existants, les champs de connexion sont à renseigner
-- par l'administrateur depuis la table profiles (ou à recréer via l'interface).
