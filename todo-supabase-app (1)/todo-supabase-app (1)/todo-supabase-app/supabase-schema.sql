-- Run this entire script in Supabase Dashboard -> SQL Editor.
-- It creates private user profiles, tasks, and row-level security policies.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  completed boolean not null default false,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date date,
  created_at timestamptz not null default now()
);

create index if not exists tasks_user_id_created_at_idx
  on public.tasks(user_id, created_at desc);

-- Create a profile automatically for every newly registered account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Security helper: avoids recursive policies on profiles.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;

-- A user can read and update only their own profile.
drop policy if exists "Read own profile or admin reads all" on public.profiles;
create policy "Read own profile or admin reads all"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()) and role = 'user');

-- Users can only access their own tasks; admins can read all tasks.
drop policy if exists "Read own tasks or admin reads all" on public.tasks;
create policy "Read own tasks or admin reads all"
on public.tasks for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Insert own tasks" on public.tasks;
create policy "Insert own tasks"
on public.tasks for insert to authenticated
with check (user_id = (select auth.uid()));

drop policy if exists "Update own tasks" on public.tasks;
create policy "Update own tasks"
on public.tasks for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "Delete own tasks" on public.tasks;
create policy "Delete own tasks"
on public.tasks for delete to authenticated
using (user_id = (select auth.uid()));

-- IMPORTANT: promote your own account to admin only AFTER signing up.
-- Replace the email below with the exact email you registered with, then run separately:
-- update public.profiles
-- set role = 'admin'
-- where id = (select id from auth.users where email = 'YOUR-ADMIN-EMAIL@example.com');
--
-- Never allow users to set their own role to admin. Do not add role to signup metadata.
