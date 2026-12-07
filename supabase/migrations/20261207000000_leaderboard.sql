-- Weekly leaderboard and public player identity.
--
-- players        the public face of a member: a unique @username and a display name.
--                The private "name on card" in profiles is never shown to anyone else.
-- weekly_scores  points per member per week, computed here from the sessions table so a
--                client can never write its own score. Members can read only their own row;
--                everyone else's comes through leaderboard(), which exposes safe columns only.
--
-- Weekly points, per set:  quality (0..1) x (60 + 4 x load)        load 1 -> 64, load 20 -> 140
--   - only the first 18 sets of a day count (the heaviest programmed day at Intense)
--   - the same station on the same day: sets 1-4 full, 5-6 half, then a quarter
--   - one completion bonus per day: 100 for a finished programmed session (30 if it had no sets)
--   - plausibility: sessions must be uploaded within 8 days of being played and never
--     future-dated, a set needs at least 10 s of session time, load and quality are clamped,
--     unknown stations and generated sample history (ids starting "demo-") are ignored.

-- ---------------------------------------------------------------- players

create table if not exists public.players (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  username            text not null,
  display_name        text not null,
  hidden              boolean not null default false,   -- the member opted out of the leaderboard
  blocked             boolean not null default false,   -- moderation; only the service role can set it
  username_changed_at timestamptz,                      -- null until the generated username is replaced
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  -- lowercase only, so a plain unique index is already case-insensitive
  constraint players_username_format check (username ~ '^[a-z][a-z0-9_]{2,19}$'),
  constraint players_display_name_length check (char_length(display_name) between 1 and 24)
);
create unique index if not exists players_username_key on public.players (username);

drop trigger if exists players_touch on public.players;
create trigger players_touch before update on public.players for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- weekly_scores

create table if not exists public.weekly_scores (
  user_id      uuid not null references auth.users (id) on delete cascade,
  week_start   date not null,                          -- Monday
  points       integer not null default 0,
  sets_counted integer not null default 0,
  days_trained smallint not null default 0,
  reached_at   timestamptz not null default now(),     -- when this points total was reached (ties: earlier wins)
  updated_at   timestamptz not null default now(),
  primary key (user_id, week_start)
);
create index if not exists weekly_scores_board_idx on public.weekly_scores (week_start, points desc, reached_at);

-- ---------------------------------------------------------------- access

alter table public.players enable row level security;
alter table public.players force row level security;
alter table public.weekly_scores enable row level security;
alter table public.weekly_scores force row level security;

-- Read your own row; every write goes through the functions below.
revoke all on public.players, public.weekly_scores from anon, authenticated;
grant select on public.players, public.weekly_scores to authenticated;

drop policy if exists "own rows: select" on public.players;
create policy "own rows: select" on public.players for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own rows: select" on public.weekly_scores;
create policy "own rows: select" on public.weekly_scores for select to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------- usernames

/** Why a username cannot be used by p_self, or null if it can. */
create or replace function public.username_problem(p_username text, p_self uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_username is null or p_username !~ '^[a-z][a-z0-9_]{2,19}$' then 'invalid'
    when p_username = any (array[
        'admin', 'administrator', 'root', 'system', 'support', 'help', 'staff', 'team', 'official',
        'moderator', 'mod', 'mods', 'security', 'privacy', 'legal', 'billing', 'api', 'www', 'app',
        'null', 'undefined', 'guest', 'anonymous', 'everyone', 'here', 'you', 'leaderboard', 'settings'])
      or p_username ~ '^(admin|moderator|support|official|staff|virtualbraingym|virtual_brain_gym|braingym|brain_gym|vbg_)'
      then 'reserved'
    when exists (select 1 from public.players p where p.username = p_username and p.user_id is distinct from p_self) then 'taken'
    else null
  end
$$;

/** The signed-in member's player row, created with a generated username on first call. */
create or replace function public.ensure_player()
returns public.players
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r public.players;
  n integer;
  i integer := 0;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  select * into r from public.players where user_id = me;
  if found then return r; end if;
  loop
    i := i + 1;
    n := case when i <= 25 then 1000 + floor(random() * 9000)::int else 100000 + floor(random() * 900000)::int end;
    begin
      insert into public.players (user_id, username, display_name)
      values (me, 'athlete_' || n, 'Athlete #' || n)
      returning * into r;
      return r;
    exception when unique_violation then
      select * into r from public.players where user_id = me;   -- a parallel call got there first
      if found then return r; end if;
      if i >= 60 then raise; end if;
    end;
  end loop;
end;
$$;

/** Live feedback while typing: ok | yours | invalid | reserved | taken. */
create or replace function public.check_username(p_username text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  u text := lower(btrim(coalesce(p_username, '')));
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.players where user_id = me and username = u) then return 'yours'; end if;
  return coalesce(public.username_problem(u, me), 'ok');
end;
$$;

/**
 * Claim a new username. Replacing the generated one is free; after that a username can be
 * changed once every 7 days, with 15 minutes to fix a typo after each change.
 * Returns { ok, username, error: invalid | reserved | taken | cooldown, next_change_at }.
 */
create or replace function public.set_username(p_username text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  u text := lower(btrim(coalesce(p_username, '')));
  cur public.players;
  problem text;
  typo_fix boolean;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  perform public.ensure_player();
  select * into cur from public.players where user_id = me for update;

  if cur.username = u then
    return jsonb_build_object('ok', true, 'username', u);
  end if;
  problem := public.username_problem(u, me);
  if problem is not null then
    return jsonb_build_object('ok', false, 'error', problem);
  end if;

  typo_fix := cur.username_changed_at is not null and cur.username_changed_at > now() - interval '15 minutes';
  if cur.username_changed_at is not null and not typo_fix and cur.username_changed_at > now() - interval '7 days' then
    return jsonb_build_object('ok', false, 'error', 'cooldown', 'next_change_at', cur.username_changed_at + interval '7 days');
  end if;

  begin
    update public.players
       set username = u,
           username_changed_at = case when typo_fix then username_changed_at else now() end
     where user_id = me
    returning * into cur;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'taken');
  end;
  return jsonb_build_object('ok', true, 'username', u, 'next_change_at', cur.username_changed_at + interval '7 days');
end;
$$;

/**
 * Display name and leaderboard visibility. Pass null to leave either unchanged.
 * Display names are trimmed, single-spaced and stripped of control and invisible characters.
 * Returns { ok, display_name, hidden } or { ok: false, error: invalid }.
 */
create or replace function public.set_public_profile(p_display_name text default null, p_hidden boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  d text;
  r public.players;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  perform public.ensure_player();
  if p_display_name is not null then
    d := regexp_replace(p_display_name, '\s+', ' ', 'g');                 -- tabs, newlines -> spaces
    d := regexp_replace(d, '[[:cntrl:]\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]', '', 'g');   -- control and invisible characters
    d := btrim(regexp_replace(d, ' {2,}', ' ', 'g'));
    if char_length(d) < 1 or char_length(d) > 24 then
      return jsonb_build_object('ok', false, 'error', 'invalid');
    end if;
  end if;
  update public.players
     set display_name = coalesce(d, display_name),
         hidden = coalesce(p_hidden, hidden)
   where user_id = me
  returning * into r;
  return jsonb_build_object('ok', true, 'display_name', r.display_name, 'hidden', r.hidden);
end;
$$;

-- ---------------------------------------------------------------- weekly points

/** Recompute one member's points for the week starting p_week (a Monday) from their sessions. */
create or replace function public.compute_week(p_user uuid, p_week date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_points integer;
  v_sets integer;
  v_days integer;
begin
  with s as (
    select ss.date as day, ss.started_at, ss.type, ss.completed, ss.duration_sec,
           case when jsonb_typeof(ss.sets) = 'array' then ss.sets else '[]'::jsonb end as sets
      from public.sessions ss
     where ss.user_id = p_user
       and ss.date >= p_week and ss.date < p_week + 7
       and ss.id not like 'demo-%'
       and ss.started_at <= ss.created_at + interval '1 day'      -- not future-dated
       and ss.started_at >= ss.created_at - interval '8 days'     -- uploaded within about a week
       and ss.date between (ss.started_at - interval '1 day')::date and (ss.started_at + interval '1 day')::date
  ),
  raw as (
    select s.day, s.started_at, e.ord,
           e.v ->> 'ex' as ex,
           case when jsonb_typeof(e.v -> 'load') = 'number'
                then least(greatest((e.v ->> 'load')::numeric, 1), 20) else 1 end as load,
           case when jsonb_typeof(e.v -> 'quality') = 'number'
                then least(greatest((e.v ->> 'quality')::numeric, 0), 1) else 0 end as quality,
           floor(greatest(s.duration_sec, 0) / 10.0) as max_sets
      from s
     cross join lateral jsonb_array_elements(s.sets) with ordinality as e(v, ord)
     where jsonb_typeof(e.v) = 'object'
  ),
  ranked as (
    select r.*,
           row_number() over (partition by r.day order by r.started_at, r.ord) as day_n,
           row_number() over (partition by r.day, r.ex order by r.started_at, r.ord) as station_n
      from raw r
     where r.ord <= r.max_sets
       and r.ex = any (array['flash-grid', 'echo', 'tracker', 'color-clash', 'quick-draw', 'target-rush',
                             'beat-keeper', 'split-hands', 'mirror-spin', 'path-trace', 'matrix', 'rule-switch'])
  ),
  day_sets as (
    select day,
           sum(round(quality * (60 + 4 * load)
                     * case when station_n <= 4 then 1 when station_n <= 6 then 0.5 else 0.25 end)) as pts,
           count(*) as n
      from ranked
     where day_n <= 18
     group by day
  ),
  day_bonus as (
    select day, max(case when jsonb_array_length(sets) > 0 then 100 else 30 end) as pts
      from s
     where completed and type <> 'open'
     group by day
  )
  select coalesce(sum(coalesce(a.pts, 0) + coalesce(b.pts, 0)), 0)::int,
         coalesce(sum(coalesce(a.n, 0)), 0)::int,
         count(*)::int
    into v_points, v_sets, v_days
    from day_sets a
    full join day_bonus b using (day);

  if v_points = 0 then
    delete from public.weekly_scores where user_id = p_user and week_start = p_week;
  else
    insert into public.weekly_scores as w (user_id, week_start, points, sets_counted, days_trained, reached_at, updated_at)
    values (p_user, p_week, v_points, v_sets, v_days, now(), now())
    on conflict (user_id, week_start) do update
       set points = excluded.points,
           sets_counted = excluded.sets_counted,
           days_trained = excluded.days_trained,
           reached_at = case when w.points is distinct from excluded.points then now() else w.reached_at end,
           updated_at = now();
  end if;
end;
$$;

-- The server, not the client, decides when a session row arrived.
create or replace function public.sessions_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists sessions_stamp on public.sessions;
create trigger sessions_stamp before insert or update on public.sessions
  for each row execute function public.sessions_stamp();

-- Keep weekly_scores current. A scoring problem must never block a sync, so it only warns.
create or replace function public.sessions_score()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if tg_op in ('UPDATE', 'DELETE') then
      perform public.compute_week(old.user_id, date_trunc('week', old.date)::date);
    end if;
    if tg_op = 'INSERT'
       or (tg_op = 'UPDATE' and (date_trunc('week', new.date) <> date_trunc('week', old.date) or new.user_id <> old.user_id)) then
      perform public.compute_week(new.user_id, date_trunc('week', new.date)::date);
    end if;
  exception when others then
    raise warning 'weekly score not updated: %', sqlerrm;
  end;
  return null;
end;
$$;

drop trigger if exists sessions_score on public.sessions;
create trigger sessions_score after insert or update or delete on public.sessions
  for each row execute function public.sessions_score();

-- ---------------------------------------------------------------- the board

/**
 * Top p_limit members for the week starting p_week (a Monday), plus the caller's own row when
 * they are outside it. Hidden and blocked players are left out. Only public columns are returned.
 */
create or replace function public.leaderboard(p_week date, p_limit integer default 50)
returns table (
  pos          integer,
  username     text,
  display_name text,
  points       integer,
  bsi          integer,
  rank_name    text,
  days         integer,
  is_me        boolean,
  total        integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with board as (
    select w.user_id, w.points, w.days_trained, w.reached_at, p.username, p.display_name,
           least(greatest(coalesce(pr.bsi, 0), 0), 1000) as bsi,
           case when pr.rank in ('Rookie', 'Regular', 'Athlete', 'Elite', 'Legend') then pr.rank else 'Rookie' end as rank_name
      from public.weekly_scores w
      join public.players p on p.user_id = w.user_id and not p.hidden and not p.blocked
      left join public.profiles pr on pr.user_id = w.user_id
     where w.week_start = p_week
       and w.points > 0
       and extract(isodow from p_week) = 1
  ),
  ordered as (
    select b.*,
           (row_number() over (order by b.points desc, b.reached_at, b.username))::int as pos,
           (count(*) over ())::int as total
      from board b
  )
  select o.pos, o.username, o.display_name, o.points, o.bsi::int, o.rank_name, o.days_trained::int,
         o.user_id = auth.uid(), o.total
    from ordered o
   where auth.uid() is not null
     and (o.pos <= least(greatest(coalesce(p_limit, 50), 1), 100) or o.user_id = auth.uid())
   order by o.pos
$$;

-- ---------------------------------------------------------------- grants

revoke all on function public.username_problem(text, uuid) from public, anon, authenticated;
revoke all on function public.compute_week(uuid, date) from public, anon, authenticated;
revoke all on function public.sessions_stamp() from public, anon, authenticated;
revoke all on function public.sessions_score() from public, anon, authenticated;

revoke all on function public.ensure_player() from public, anon;
revoke all on function public.check_username(text) from public, anon;
revoke all on function public.set_username(text) from public, anon;
revoke all on function public.set_public_profile(text, boolean) from public, anon;
revoke all on function public.leaderboard(date, integer) from public, anon;
grant execute on function public.ensure_player() to authenticated;
grant execute on function public.check_username(text) to authenticated;
grant execute on function public.set_username(text) to authenticated;
grant execute on function public.set_public_profile(text, boolean) to authenticated;
grant execute on function public.leaderboard(date, integer) to authenticated;

-- ---------------------------------------------------------------- account deletion

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  delete from public.sessions         where user_id = me;   -- also clears weekly_scores via trigger
  delete from public.weekly_scores    where user_id = me;
  delete from public.station_progress where user_id = me;
  delete from public.weekly_splits    where user_id = me;
  delete from public.players          where user_id = me;   -- frees the username
  delete from public.profiles         where user_id = me;
  delete from auth.users              where id = me;
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- ---------------------------------------------------------------- backfill

-- Every existing member gets a player row with a generated username and display name.
do $$
declare
  u record;
  n integer;
begin
  for u in select a.id from auth.users a where not exists (select 1 from public.players p where p.user_id = a.id) loop
    loop
      n := 1000 + floor(random() * 9000)::int;
      begin
        insert into public.players (user_id, username, display_name) values (u.id, 'athlete_' || n, 'Athlete #' || n);
        exit;
      exception when unique_violation then
        null;   -- try another number
      end;
    end loop;
  end loop;
end $$;

-- Score every week that already has sessions.
select public.compute_week(t.user_id, t.week_start)
  from (select distinct user_id, date_trunc('week', date)::date as week_start from public.sessions) t;
