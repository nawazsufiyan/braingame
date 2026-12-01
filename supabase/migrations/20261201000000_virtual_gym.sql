-- Virtual Gym: per-member training data with strict row level security.
-- Every row carries user_id; every policy restricts it to the signed-in user (auth.uid()).

-- Member profile: card details, preferences and headline scores.
create table if not exists public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Athlete' check (char_length(display_name) <= 40),
  member_id    text,
  plan         text not null default 'monthly',
  base_load    smallint not null default 1 check (base_load between 1 and 20),
  intensity    smallint not null default 1 check (intensity between 0 and 2),
  settings     jsonb not null default '{"sound": true, "haptics": true}'::jsonb,
  xp           integer not null default 0 check (xp >= 0),
  bsi          integer not null default 0,              -- Brain Strength Index
  rank         text not null default 'Rookie',
  streak       integer not null default 0,              -- current training-day streak
  best_streak  integer not null default 0,
  zone_strength jsonb not null default '{}'::jsonb,     -- { memory: 0..1000, focus: ... }
  joined_at    timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Working load, rating and records for each of the twelve stations.
create table if not exists public.station_progress (
  user_id     uuid not null references auth.users (id) on delete cascade,
  station_id  text not null,
  zone        text,
  load        smallint not null default 1 check (load between 1 and 20),
  rating      integer not null default 0,
  best_load   smallint not null default 0,
  best_points integer not null default 0,
  best_ms     integer,
  sets        integer not null default 0,
  last_trained date,
  updated_at  timestamptz not null default now(),
  primary key (user_id, station_id)
);

-- Completed (and partial) training sessions with their set-by-set log.
create table if not exists public.sessions (
  user_id      uuid not null references auth.users (id) on delete cascade,
  id           text not null,                -- client-generated id
  date         date not null,
  started_at   timestamptz not null,
  type         text not null check (type in ('scheduled', 'makeup', 'open', 'recovery')),
  day_key      text check (day_key in ('mon','tue','wed','thu','fri','sat','sun')),
  title        text,
  completed    boolean not null default false,
  duration_sec integer not null default 0,
  volume       integer not null default 0,   -- reps
  xp           integer not null default 0,
  bsi          integer not null default 0,   -- Brain Strength Index after the session
  sets         jsonb not null default '[]'::jsonb,
  prs          jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists sessions_user_date_idx on public.sessions (user_id, date desc);

-- One row per member per week of the split: which days were trained and the week's totals.
create table if not exists public.weekly_splits (
  user_id     uuid not null references auth.users (id) on delete cascade,
  week_start  date not null,                 -- Monday
  days_done   text[] not null default '{}',  -- e.g. {mon,tue,fri}
  sessions    integer not null default 0,
  volume      integer not null default 0,
  xp          integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, week_start)
);

-- updated_at bookkeeping
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists station_progress_touch on public.station_progress;
create trigger station_progress_touch before update on public.station_progress for each row execute function public.touch_updated_at();
drop trigger if exists weekly_splits_touch on public.weekly_splits;
create trigger weekly_splits_touch before update on public.weekly_splits for each row execute function public.touch_updated_at();

-- Row level security: members can only see and change their own rows.
do $$
declare t text;
begin
  foreach t in array array['profiles', 'station_progress', 'sessions', 'weekly_splits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows: select" on public.%I', t);
    execute format('drop policy if exists "own rows: insert" on public.%I', t);
    execute format('drop policy if exists "own rows: update" on public.%I', t);
    execute format('drop policy if exists "own rows: delete" on public.%I', t);
    execute format('create policy "own rows: select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own rows: delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
