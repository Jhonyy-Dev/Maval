-- Visit log for the owner's WhatsApp notices: one row per visit (browser tab session).
-- Only the `visits` Edge Function (service role) reads or writes it: RLS on, no policies for anon.
create table if not exists public.visits (
  id uuid primary key,
  started_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  ended_at timestamptz,
  country text,
  region text,
  city text,
  tz text,
  local_time text,
  lang text,
  site_lang text,
  device text,
  screen text,
  referrer text,
  utm text,
  actions jsonb not null default '[]'::jsonb,
  active_s integer not null default 0,
  start_sent boolean not null default false,
  end_sent boolean not null default false
);

create index if not exists visits_pending_start on public.visits (started_at) where not start_sent;
create index if not exists visits_pending_end on public.visits (last_seen) where not end_sent;

alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
