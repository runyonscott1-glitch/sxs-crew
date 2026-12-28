-- SXS CREW — Shared Community Tables (Group Rides, Seat Requests, Parts Wanted, Feed)
-- Run this in Supabase Dashboard → SQL Editor → New query → Run (Free Tier compatible)
-- Safe to run alongside supabase-mayday.sql.

create table if not exists public.group_rides (
  id uuid primary key default gen_random_uuid(),
  area text not null,
  title text not null,
  host text not null,
  host_machine text,
  when_label text not null,
  meet_spot text not null,
  style text default 'Crew Cruise',
  terrain text not null default 'Sand' check (terrain in ('Sand', 'Dirt')),
  open_seats int not null default 0,
  rigs_going int not null default 1,
  forecast text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.ride_requests (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.group_rides(id) on delete cascade,
  rider_name text not null,
  rider_machine text default '',
  kind text not null default 'seat' check (kind in ('seat', 'rig')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.parts_wanted (
  id uuid primary key default gen_random_uuid(),
  area text not null,
  cat text not null default 'Drivetrain',
  title text not null,
  posted_by text not null,
  urgency text not null default 'This Weekend',
  note text default '',
  leads_count int not null default 0,
  latest_lead text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  handle text default '',
  area text not null,
  img_key text not null default 'hero',
  caption text not null,
  likes_count int not null default 0,
  created_at timestamptz not null default now()
);

-- Enable Realtime broadcasts
alter publication supabase_realtime add table public.group_rides;
alter publication supabase_realtime add table public.ride_requests;
alter publication supabase_realtime add table public.parts_wanted;
alter publication supabase_realtime add table public.community_posts;

-- Row Level Security (open pilot policies; tighten with auth.uid() before public store launch)
alter table public.group_rides enable row level security;
alter table public.ride_requests enable row level security;
alter table public.parts_wanted enable row level security;
alter table public.community_posts enable row level security;

create policy "Pilot read rides" on public.group_rides for select using (true);
create policy "Pilot insert rides" on public.group_rides for insert with check (true);
create policy "Pilot update rides" on public.group_rides for update using (true);

create policy "Pilot read ride_requests" on public.ride_requests for select using (true);
create policy "Pilot insert ride_requests" on public.ride_requests for insert with check (true);
create policy "Pilot update ride_requests" on public.ride_requests for update using (true);

create policy "Pilot read parts" on public.parts_wanted for select using (true);
create policy "Pilot insert parts" on public.parts_wanted for insert with check (true);
create policy "Pilot update parts" on public.parts_wanted for update using (true);

create policy "Pilot read posts" on public.community_posts for select using (true);
create policy "Pilot insert posts" on public.community_posts for insert with check (true);
create policy "Pilot update posts" on public.community_posts for update using (true);
