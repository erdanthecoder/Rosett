-- Server clock for live games: clients sync timers to this, never to their own clock.
create or replace function public.server_now() returns timestamptz language sql volatile set search_path = '' as $$ select clock_timestamp() $$;
revoke all on function public.server_now() from public;
grant execute on function public.server_now() to anon, authenticated;
