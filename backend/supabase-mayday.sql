-- SXS CREW — Live Mayday GPS Ping Schema (Supabase / PostgreSQL)
-- Paste into Supabase Dashboard → SQL Editor → Run (Free Tier compatible)

create table if not exists public.mayday_alerts (
  id uuid primary key default gen_random_uuid(),
  rider_name text not null,
  machine text,
  riding_area text not null,
  issue text not null,
  riders_count int not null default 1,
  note text,
  vhf_channel text,
  status text not null default 'submitted' check (status in ('submitted', 'acknowledged', 'resolved')),
  last_lat double precision not null,
  last_lng double precision not null,
  last_accuracy_m int default 12,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mayday_pings (
  id bigserial primary key,
  alert_id uuid references public.mayday_alerts(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m int default 12,
  source text default 'live',
  recorded_at timestamptz not null default now()
);

create table if not exists public.mayday_acks (
  id bigserial primary key,
  alert_id uuid references public.mayday_alerts(id) on delete cascade,
  responder_name text not null,
  responder_machine text,
  eta_minutes int,
  message text,
  created_at timestamptz not null default now()
);

-- Enable Realtime broadcasts so nearby riders see new Maydays & live GPS pings immediately
alter publication supabase_realtime add table public.mayday_alerts;
alter publication supabase_realtime add table public.mayday_pings;
alter publication supabase_realtime add table public.mayday_acks;

-- Enable Row Level Security (replace open pilot policies with auth.uid() checks before public launch)
alter table public.mayday_alerts enable row level security;
alter table public.mayday_pings enable row level security;
alter table public.mayday_acks enable row level security;

create policy "Pilot read alerts" on public.mayday_alerts for select using (true);
create policy "Pilot create alerts" on public.mayday_alerts for insert with check (true);
create policy "Pilot update alerts" on public.mayday_alerts for update using (true);

create policy "Pilot read pings" on public.mayday_pings for select using (true);
create policy "Pilot insert pings" on public.mayday_pings for insert with check (true);

create policy "Pilot read acks" on public.mayday_acks for select using (true);
create policy "Pilot insert acks" on public.mayday_acks for insert with check (true);
