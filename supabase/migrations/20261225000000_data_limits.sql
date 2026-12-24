-- Limits on how much one account can store, so a single member (or a script using a member's
-- token) cannot fill the database. All of them are far above what real training produces.
-- "not valid" means existing rows are left alone; every new or changed row is checked.

alter table public.profiles
  drop constraint if exists profiles_size,
  add constraint profiles_size check (
    char_length(coalesce(member_id, '')) <= 64
    and char_length(plan) <= 32
    and char_length(rank) <= 32
    and octet_length(settings::text) <= 4096
    and octet_length(zone_strength::text) <= 2048
  ) not valid;

alter table public.station_progress
  drop constraint if exists station_progress_size,
  add constraint station_progress_size check (
    char_length(station_id) <= 64 and char_length(coalesce(zone, '')) <= 32
  ) not valid;

alter table public.sessions
  drop constraint if exists sessions_size,
  add constraint sessions_size check (
    char_length(id) <= 100
    and char_length(coalesce(title, '')) <= 200
    and octet_length(sets::text) <= 131072
    and octet_length(prs::text) <= 32768
  ) not valid;

alter table public.weekly_splits
  drop constraint if exists weekly_splits_size,
  add constraint weekly_splits_size check (octet_length(days_done::text) <= 200) not valid;

-- Rows per member. Runs once per insert statement, with the member's own rights.
create or replace function public.limit_rows()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max bigint := tg_argv[0]::bigint;
  v_over boolean;
begin
  execute format(
    'select exists (select 1 from (select distinct user_id from new_rows) n
       where (select count(*) from public.%I t where t.user_id = n.user_id) > $1)', tg_table_name)
    into v_over using v_max;
  if v_over then
    raise exception 'Too many rows for one account' using errcode = '54000';
  end if;
  return null;
end;
$$;
revoke all on function public.limit_rows() from public, anon, authenticated;

drop trigger if exists sessions_limit on public.sessions;
create trigger sessions_limit after insert on public.sessions
  referencing new table as new_rows for each statement execute function public.limit_rows('10000');
drop trigger if exists station_progress_limit on public.station_progress;
create trigger station_progress_limit after insert on public.station_progress
  referencing new table as new_rows for each statement execute function public.limit_rows('200');
drop trigger if exists weekly_splits_limit on public.weekly_splits;
create trigger weekly_splits_limit after insert on public.weekly_splits
  referencing new table as new_rows for each statement execute function public.limit_rows('2000');
