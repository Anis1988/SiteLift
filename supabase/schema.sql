-- Optional Supabase table for saving scanned leads and preventing duplicate emails
create table if not exists public.sitelift_leads (
  place_id text primary key,
  name text not null,
  category text,
  address text,
  lat double precision not null,
  lng double precision not null,
  phone text,
  website text,
  google_maps_url text,
  rating double precision,
  review_count integer,
  bad_score integer not null default 0,
  severity text not null default 'healthy',
  issues jsonb not null default '[]'::jsonb,
  scraped_emails jsonb not null default '[]'::jsonb,
  social_links jsonb not null default '[]'::jsonb,
  mobile_speed_score integer,
  emailed_at timestamptz,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sitelift_leads_bad_score on public.sitelift_leads (bad_score desc);
create index if not exists idx_sitelift_leads_emailed_at on public.sitelift_leads (emailed_at);
