-- SXS CREW — Rider Accounts & Profiles (Supabase Auth)
-- Paste into Supabase Dashboard → SQL Editor → New query → Run (Free Tier compatible)
-- After running, users can Sign Up / Sign In inside SXS CREW → Rider Profile.

create table if not exists public.rider_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  name text not null default 'Rider',
  city text default 'Medford',
  state text default 'OR',
  state_full text default 'Oregon',
  home_area text default 'Oregon Dunes',
  role text default 'Driver' check (role in ('Driver', 'Passenger')),
  machine text default 'Polaris RZR',
  sand boolean default true,
  dirt boolean default false,
  looking_buddy boolean default true,
  share_location boolean default false,
  song_id text default 'throttle',
  updated_at timestamptz not null default now()
);

alter table public.rider_profiles enable row level security;

create policy "Crew can view rider profiles"
  on public.rider_profiles for select
  using (true);

create policy "Users insert own profile"
  on public.rider_profiles for insert
  with check (auth.uid() = id);

create policy "Users update own profile"
  on public.rider_profiles for update
  using (auth.uid() = id);

create policy "Users delete own profile"
  on public.rider_profiles for delete
  using (auth.uid() = id);

-- Allows a signed-in rider to permanently delete their own auth account (required by Apple & Google).
-- Safe: deletes ONLY auth.uid() and cascades to public.rider_profiles.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
