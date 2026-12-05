-- Lets a signed-in member permanently delete their account (app store requirement).
-- Runs as the function owner so it can remove the auth.users row; it only ever
-- touches the caller's own id (auth.uid()), so nobody can delete anyone else.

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

  delete from public.sessions         where user_id = me;
  delete from public.station_progress where user_id = me;
  delete from public.weekly_splits    where user_id = me;
  delete from public.profiles         where user_id = me;
  delete from auth.users              where id = me;   -- also removes identities and sessions
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
