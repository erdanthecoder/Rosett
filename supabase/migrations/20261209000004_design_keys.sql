-- Professional visual design: quiz icons and player avatars are design keys, not emoji.
-- Quiz icon: one of a fixed set of icon names. Player avatar: a colour code c0..c11.

alter table public.quizzes alter column emoji set default 'bolt';
alter table public.game_live alter column emoji set default 'bolt';
alter table public.game_players alter column avatar set default 'c0';

create or replace function public.quizzes_guard() returns trigger
language plpgsql set search_path = '' as $$
declare cnt int; from_client boolean := current_user in ('anon', 'authenticated');
begin
  if from_client then
    if exists (select 1 from public.standing s where s.id = auth.uid() and s.suspended) then
      raise exception 'This account is suspended.';
    end if;
  end if;
  if tg_op = 'INSERT' then
    if from_client then new.owner_id := auth.uid(); new.plays := 0; end if;
    select count(*) into cnt from public.quizzes where owner_id = new.owner_id;
    if cnt >= 300 then raise exception 'You can keep up to 300 quizzes. Delete some old ones first.'; end if;
  elsif from_client then
    new.owner_id := old.owner_id; new.plays := old.plays; new.created_at := old.created_at;
  end if;
  new.title := coalesce(nullif(public.clip(new.title, 100), ''), 'Untitled quiz');
  new.description := public.clip(new.description, 500);
  if new.theme not in ('grape', 'ocean', 'sunset', 'forest', 'candy', 'midnight') then new.theme := 'grape'; end if;
  if new.emoji is null or new.emoji not in ('bolt','brain','atom','globe','book','flask','palette','music','trophy','rocket','leaf','sigma','landmark','code','dna','language') then new.emoji := 'bolt'; end if;
  if tg_op = 'INSERT' or new.questions is distinct from old.questions then
    new.questions := public.clean_quiz_questions(new.questions);
  end if;
  return new;
end $$;

create or replace function public.join_game(p_pin text, p_nickname text, p_avatar text default 'c0') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; l public.game_live; nick text; tok text; pid uuid; cnt int; tm int; av text;
begin
  select * into g from public.games where pin = btrim(coalesce(p_pin, '')) and ended_at is null;
  if not found then raise exception 'No game with that PIN. Check the number on the big screen.'; end if;
  select * into l from public.game_live where id = g.id;
  if l.locked then raise exception 'The host has locked this game.'; end if;
  if l.phase = 'ended' then raise exception 'This game has finished.'; end if;
  if l.mode = 'survival' and l.phase <> 'lobby' then raise exception 'This Survival game has already started. Join the next one.'; end if;

  nick := regexp_replace(btrim(coalesce(p_nickname, '')), '[[:cntrl:]<>]', '', 'g');
  nick := regexp_replace(nick, '\s+', ' ', 'g');
  nick := left(nick, 20);
  if char_length(nick) < 2 then raise exception 'Pick a nickname with at least 2 characters.'; end if;
  if public.norm_answer(nick) ~ '(fuck|shit|bitch|cunt|nigg|fag|rape|porn|penis|vagina|dick|cock|whore|slut|hitler|nazi)' then
    raise exception 'Please choose a different nickname.';
  end if;
  av := case when p_avatar ~ '^c([0-9]|1[01])$' then p_avatar else 'c0' end;

  select count(*) into cnt from public.game_players where game_id = g.id;
  if cnt >= 300 then raise exception 'This game is full (300 players).'; end if;
  if exists (select 1 from public.game_players where game_id = g.id and lower(nickname) = lower(nick)) then
    raise exception 'That nickname is already taken in this game.';
  end if;
  if l.mode = 'teams' then
    select t into tm from generate_series(0, (l.settings->>'teams')::int - 1) t
      left join public.game_players p on p.game_id = g.id and p.team = t
      group by t order by count(p.id), t limit 1;
  else tm := 0; end if;

  tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.game_players (game_id, nickname, avatar, team, lives, answered_q, last_q)
    values (g.id, nick, av, tm, case when l.mode = 'survival' then (l.settings->>'lives')::int else 0 end, l.q_index, l.q_index)
    returning id into pid;
  insert into public.game_player_keys (player_id, game_id, token_hash, user_id)
    values (pid, g.id, extensions.digest(tok, 'sha256'), auth.uid());
  return jsonb_build_object('game_id', g.id, 'player_id', pid, 'token', tok);
end $$;

update public.quizzes set emoji = 'bolt' where emoji not in ('bolt','brain','atom','globe','book','flask','palette','music','trophy','rocket','leaf','sigma','landmark','code','dna','language');
update public.game_live set emoji = 'bolt' where emoji not in ('bolt','brain','atom','globe','book','flask','palette','music','trophy','rocket','leaf','sigma','landmark','code','dna','language');
update public.game_players set avatar = 'c0' where avatar !~ '^c([0-9]|1[01])$';

revoke execute on function public.join_game(text, text, text) from public;
grant execute on function public.join_game(text, text, text) to anon, authenticated;
