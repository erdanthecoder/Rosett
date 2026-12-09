-- =====================================================================
-- Rosett Quizzing — quizzes, live games, realtime and anti-cheat scoring
--
-- Security model
--  * quizzes: only the author can read a quiz (it contains the answers).
--    Public quizzes are listed through quiz_library(), which never returns answers.
--  * games: the host's private row (PIN + full answer key) — host only.
--  * game_live: the screen everyone sees (current question WITHOUT answers until
--    reveal). Public read, nobody writes except server functions. Realtime.
--  * game_players: nickname + score per player. Public read, server writes. Realtime.
--  * game_player_keys: hashed secret token per player. Nobody can read it.
--  * game_answers: answers + timing. Host only.
--  Players do not need an account: join_game() hands out a random token, and every
--  later call must present it. Scores are computed on the server from server time.
-- =====================================================================

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled quiz',
  description text not null default '',
  theme text not null default 'grape',
  emoji text not null default '⚡',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  questions jsonb not null default '[]',
  plays int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quizzes_owner on public.quizzes (owner_id, updated_at desc);
create index quizzes_public on public.quizzes (visibility, plays desc, updated_at desc);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  pin text not null,
  host_id uuid not null references auth.users(id) on delete cascade,
  quiz_id uuid references public.quizzes(id) on delete set null,
  mode text not null,
  settings jsonb not null default '{}',
  questions jsonb not null,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index games_active_pin on public.games (pin) where ended_at is null;
create index games_host on public.games (host_id, created_at desc);

create table public.game_live (
  id uuid primary key references public.games(id) on delete cascade,
  mode text not null,
  title text not null,
  theme text not null default 'grape',
  emoji text not null default '⚡',
  phase text not null default 'lobby' check (phase in ('lobby', 'question', 'reveal', 'leaderboard', 'ended')),
  q_index int not null default -1,
  q_count int not null,
  question jsonb,
  q_starts_at timestamptz,
  q_ends_at timestamptz,
  reveal jsonb,
  locked boolean not null default false,
  settings jsonb not null default '{}',
  winner text,
  updated_at timestamptz not null default now()
);

create table public.game_players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  nickname text not null,
  avatar text not null default '🦊',
  team int not null default 0,
  score int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  correct int not null default 0,
  lives int not null default 0,
  progress int not null default 0,
  eliminated boolean not null default false,
  answered_q int not null default -1,
  last_q int not null default -1,
  last_correct boolean,
  last_points int not null default 0,
  chest_q int not null default -1,
  last_event jsonb,
  joined_at timestamptz not null default now()
);
create unique index game_players_nick on public.game_players (game_id, lower(nickname));
create index game_players_game on public.game_players (game_id, score desc);

create table public.game_player_keys (
  player_id uuid primary key references public.game_players(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  token_hash bytea not null,
  user_id uuid
);

create table public.game_answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  player_id uuid not null references public.game_players(id) on delete cascade,
  q_index int not null,
  choice int,
  text_answer text,
  correct boolean not null,
  points int not null default 0,
  ms int not null default 0,
  created_at timestamptz not null default now(),
  unique (player_id, q_index)
);
create index game_answers_game on public.game_answers (game_id, q_index);

create trigger touch before update on public.quizzes for each row execute function public.touch_updated_at();
create trigger touch before update on public.game_live for each row execute function public.touch_updated_at();

-- ---------- RLS & grants ----------
alter table public.quizzes enable row level security;
alter table public.games enable row level security;
alter table public.game_live enable row level security;
alter table public.game_players enable row level security;
alter table public.game_player_keys enable row level security;
alter table public.game_answers enable row level security;

revoke all on public.quizzes, public.games, public.game_live, public.game_players, public.game_player_keys, public.game_answers from anon, authenticated;
grant select, insert, update, delete on public.quizzes to authenticated;
grant select on public.games, public.game_answers to authenticated;
grant select on public.game_live, public.game_players to anon, authenticated;

create policy "own quizzes" on public.quizzes for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "host reads own games" on public.games for select to authenticated using (host_id = (select auth.uid()));
create policy "host reads answers" on public.game_answers for select to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.host_id = (select auth.uid())));
create policy "live screens are public" on public.game_live for select to anon, authenticated using (true);
create policy "scoreboards are public" on public.game_players for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.game_live, public.game_players;

-- ---------- quiz validation (runs on every insert/update, whatever the client sends) ----------
create or replace function public.norm_answer(s text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(lower(btrim(coalesce(s, ''))), '\s+', ' ', 'g'), '^[[:punct:][:space:]]+|[[:punct:][:space:]]+$', '', 'g')
$$;

create or replace function public.clean_quiz_questions(v jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare q jsonb; acc jsonb := '[]'; typ text; item jsonb; opts jsonb; o jsonb; cor jsonb; c jsonb; n int := 0; t int; pts text; acc2 jsonb;
begin
  if v is null or jsonb_typeof(v) <> 'array' then return '[]'; end if;
  for q in select * from jsonb_array_elements(v) loop
    n := n + 1;
    if n > 100 then raise exception 'A quiz can have at most 100 questions.'; end if;
    typ := coalesce(q->>'type', 'mcq');
    if typ not in ('mcq', 'tf', 'type') then typ := 'mcq'; end if;
    t := public.clamp_int(q->'time', 5, 240, 20);
    pts := coalesce(q->>'points', 'standard');
    if pts not in ('standard', 'double', 'none') then pts := 'standard'; end if;
    item := jsonb_build_object('type', typ, 'q', public.clip(q->>'q', 300), 'time', t, 'points', pts);
    if item->>'q' = '' then raise exception 'Question % is empty.', n; end if;
    if typ = 'mcq' then
      opts := '[]';
      if jsonb_typeof(q->'options') = 'array' then
        for o in select * from jsonb_array_elements(q->'options') limit 4 loop
          opts := opts || to_jsonb(public.clip(o #>> '{}', 120));
        end loop;
      end if;
      -- drop empty trailing options, keep at least 2
      while jsonb_array_length(opts) > 2 and opts->>(jsonb_array_length(opts) - 1) = '' loop
        opts := opts - (jsonb_array_length(opts) - 1);
      end loop;
      if jsonb_array_length(opts) < 2 or exists (select 1 from jsonb_array_elements_text(opts) x where x = '') then
        raise exception 'Question %: fill in at least 2 answers (and no empty ones).', n;
      end if;
      cor := '[]';
      if jsonb_typeof(q->'correct') = 'array' then
        for c in select * from jsonb_array_elements(q->'correct') loop
          if public.clamp_int(c, -1, 99, -1) between 0 and jsonb_array_length(opts) - 1
             and not cor @> to_jsonb(public.clamp_int(c, -1, 99, -1)) then
            cor := cor || to_jsonb(public.clamp_int(c, -1, 99, -1));
          end if;
        end loop;
      end if;
      if jsonb_array_length(cor) = 0 then raise exception 'Question %: mark at least one correct answer.', n; end if;
      item := item || jsonb_build_object('options', opts, 'correct', cor);
    elsif typ = 'tf' then
      item := item || jsonb_build_object('options', '["True","False"]'::jsonb,
        'correct', jsonb_build_array(case when public.clamp_int(q->'correct'->0, 0, 1, 0) = 1 then 1 else 0 end));
    else
      acc2 := '[]';
      if jsonb_typeof(q->'accept') = 'array' then
        for o in select * from jsonb_array_elements(q->'accept') limit 6 loop
          if public.norm_answer(o #>> '{}') <> '' then acc2 := acc2 || to_jsonb(public.clip(o #>> '{}', 60)); end if;
        end loop;
      end if;
      if jsonb_array_length(acc2) = 0 then raise exception 'Question %: add at least one accepted answer.', n; end if;
      item := item || jsonb_build_object('accept', acc2);
    end if;
    acc := acc || jsonb_build_array(item);
  end loop;
  return acc;
end $$;

-- Not SECURITY DEFINER on purpose: current_user tells us whether the browser
-- (anon/authenticated) or a trusted server function is writing.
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
  new.emoji := coalesce(nullif(left(public.clip(new.emoji, 8), 8), ''), '⚡');
  if tg_op = 'INSERT' or new.questions is distinct from old.questions then
    new.questions := public.clean_quiz_questions(new.questions);
  end if;
  return new;
end $$;
create trigger guard before insert or update on public.quizzes for each row execute function public.quizzes_guard();

-- ---------- public quiz library (never returns answers) ----------
create or replace function public.quiz_library(search text default '', lim int default 48) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.plays desc, x.updated_at desc), '[]') from (
    select q.id, q.title, q.description, q.theme, q.emoji, q.plays, q.updated_at,
           jsonb_array_length(q.questions) as count, p.name as author, p.username,
           coalesce(s.verified, false) as verified
    from public.quizzes q left join public.profiles p on p.id = q.owner_id left join public.standing s on s.id = q.owner_id
    where q.visibility = 'public' and jsonb_array_length(q.questions) > 0
      and (coalesce(search, '') = '' or q.title ilike '%' || replace(replace(left(search, 60), '%', ''), '_', '') || '%')
      and not coalesce(s.suspended, false)
    order by q.plays desc, q.updated_at desc
    limit greatest(1, least(coalesce(lim, 48), 100))) x
$$;

-- copy a public quiz into your own library so you can edit it
create or replace function public.quiz_copy(quiz uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); src public.quizzes; nid uuid;
begin
  select * into src from public.quizzes where id = quiz and (visibility = 'public' or owner_id = u);
  if not found then raise exception 'Quiz not found.'; end if;
  insert into public.quizzes (owner_id, title, description, theme, emoji, visibility, questions)
    values (u, left('Copy of ' || src.title, 100), src.description, src.theme, src.emoji, 'private', src.questions) returning id into nid;
  return nid;
end $$;

-- ---------- helpers ----------
create or replace function public.public_question(q jsonb, idx int, total int) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('type', q->>'type', 'q', q->>'q', 'time', (q->>'time')::int, 'points', q->>'points', 'n', idx, 'total', total)
    || case when q->>'type' in ('mcq', 'tf') then jsonb_build_object('options', q->'options') else '{}'::jsonb end
$$;

create or replace function public.player_auth(p_player uuid, p_token text) returns public.game_players
language plpgsql security definer set search_path = '' as $$
declare pl public.game_players;
begin
  select gp.* into pl from public.game_players gp join public.game_player_keys k on k.player_id = gp.id
  where gp.id = p_player and k.token_hash = extensions.digest(coalesce(p_token, ''), 'sha256');
  if not found then raise exception 'You are not in this game.' using errcode = '42501'; end if;
  return pl;
end $$;

create or replace function public.host_auth(p_game uuid) returns public.games
language plpgsql security definer set search_path = '' as $$
declare g public.games;
begin
  perform public.require_user();
  select * into g from public.games where id = p_game and host_id = auth.uid();
  if not found then raise exception 'Only the host can do this.' using errcode = '42501'; end if;
  return g;
end $$;

-- ---------- hosting ----------
create or replace function public.host_game(p_quiz uuid, p_mode text, p_settings jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); qz public.quizzes; gid uuid; pin text; tries int := 0; s jsonb; active int; n int;
begin
  select * into qz from public.quizzes where id = p_quiz and (owner_id = u or visibility = 'public');
  if not found then raise exception 'Quiz not found.'; end if;
  n := jsonb_array_length(qz.questions);
  if n = 0 then raise exception 'Add some questions first.'; end if;
  if p_mode not in ('classic', 'gold', 'rocket', 'survival', 'teams') then raise exception 'Pick a game mode.'; end if;

  -- housekeeping: close this host's stale games, purge old games
  update public.games set ended_at = now() where host_id = u and ended_at is null and created_at < now() - interval '12 hours';
  update public.game_live l set phase = 'ended' from public.games g where g.id = l.id and g.ended_at is not null and l.phase <> 'ended';
  delete from public.games where created_at < now() - interval '3 days';
  select count(*) into active from public.games where host_id = u and ended_at is null;
  if active >= 5 then raise exception 'You already have 5 live games open. End one first.'; end if;

  s := jsonb_build_object(
    'teams', public.clamp_int(p_settings->'teams', 2, 4, 2),
    'lives', public.clamp_int(p_settings->'lives', 1, 5, 3),
    'goal', greatest(3, public.clamp_int(p_settings->'goal', 3, 300, ceil(n * 1.5)::int)),
    'shuffle', coalesce((p_settings->>'shuffle')::boolean, false));

  loop
    tries := tries + 1;
    pin := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    begin
      insert into public.games (pin, host_id, quiz_id, mode, settings, questions)
        values (pin, u, qz.id, p_mode, s,
          case when (s->>'shuffle')::boolean then (select jsonb_agg(x order by random()) from jsonb_array_elements(qz.questions) x) else qz.questions end)
        returning id into gid;
      exit;
    exception when unique_violation then
      if tries > 20 then raise exception 'Could not create a game PIN, try again.'; end if;
    end;
  end loop;
  insert into public.game_live (id, mode, title, theme, emoji, q_count, settings)
    values (gid, p_mode, qz.title, qz.theme, qz.emoji, n, s);
  return jsonb_build_object('id', gid, 'pin', pin);
end $$;

create or replace function public.host_lock(p_game uuid, p_locked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin perform public.host_auth(p_game); update public.game_live set locked = coalesce(p_locked, false) where id = p_game; end $$;

create or replace function public.host_kick(p_game uuid, p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform public.host_auth(p_game); delete from public.game_players where id = p_player and game_id = p_game; end $$;

create or replace function public.host_next(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games := public.host_auth(p_game); l public.game_live; nxt int; q jsonb; alive int; total int; done boolean := false; w text;
begin
  select * into l from public.game_live where id = p_game for update;
  if l.phase = 'ended' then return to_jsonb(l); end if;
  if l.phase = 'question' then raise exception 'Reveal the answer first.'; end if;
  nxt := l.q_index + 1;
  if nxt >= l.q_count then done := true; end if;
  if l.mode = 'rocket' and exists (select 1 from public.game_players where game_id = p_game and progress >= (l.settings->>'goal')::int) then done := true; end if;
  if l.mode = 'survival' and l.q_index >= 0 then
    select count(*) filter (where not eliminated), count(*) into alive, total from public.game_players where game_id = p_game;
    if alive <= 1 and total > 1 or alive = 0 then done := true; end if;
  end if;
  if l.phase = 'lobby' and not exists (select 1 from public.game_players where game_id = p_game) then
    raise exception 'Wait for at least one player to join.';
  end if;
  if done then
    perform public.finish_game(p_game);
    select * into l from public.game_live where id = p_game;
    return to_jsonb(l);
  end if;
  q := g.questions->nxt;
  update public.game_live set phase = 'question', q_index = nxt, reveal = null,
    question = public.public_question(q, nxt, l.q_count),
    q_starts_at = now() + interval '3 seconds',
    q_ends_at = now() + interval '3 seconds' + make_interval(secs => (q->>'time')::int)
  where id = p_game returning * into l;
  return to_jsonb(l);
end $$;

create or replace function public.finish_game(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l public.game_live; w text; g public.games;
begin
  select * into l from public.game_live where id = p_game;
  select * into g from public.games where id = p_game;
  if l.mode = 'rocket' then
    select nickname into w from public.game_players where game_id = p_game order by progress desc, score desc limit 1;
  elsif l.mode = 'survival' then
    select nickname into w from public.game_players where game_id = p_game order by eliminated, lives desc, score desc limit 1;
  elsif l.mode = 'teams' then
    select 'Team ' || (team + 1) into w from public.game_players where game_id = p_game
      group by team order by avg(score) desc limit 1;
  else
    select nickname into w from public.game_players where game_id = p_game order by score desc, correct desc limit 1;
  end if;
  update public.game_live set phase = 'ended', winner = w, question = null where id = p_game and phase <> 'ended';
  if g.ended_at is null then
    update public.games set ended_at = now() where id = p_game;
    update public.quizzes set plays = plays + 1 where id = g.quiz_id;
  end if;
end $$;

create or replace function public.host_end(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin perform public.host_auth(p_game); perform public.finish_game(p_game); end $$;

create or replace function public.host_leaderboard(p_game uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.host_auth(p_game);
  update public.game_live set phase = 'leaderboard' where id = p_game and phase = 'reveal';
end $$;

-- Reveal: close the question, score everyone (server-side), publish the answer.
create or replace function public.host_reveal(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games := public.host_auth(p_game); l public.game_live; q jsonb; qi int; counts jsonb; pl record;
  gain int; boost int; mult int; tlimit int; lives_default int; correct_n int; answered_n int;
begin
  select * into l from public.game_live where id = p_game for update;
  if l.phase <> 'question' then return to_jsonb(l); end if;
  qi := l.q_index; q := g.questions->qi; tlimit := (q->>'time')::int;
  mult := case q->>'points' when 'double' then 2 when 'none' then 0 else 1 end;
  lives_default := (l.settings->>'lives')::int;

  for pl in
    select p.*, a.correct as a_correct, a.points as a_points, a.ms as a_ms, (a.id is not null) as did
    from public.game_players p left join public.game_answers a on a.player_id = p.id and a.q_index = qi
    where p.game_id = p_game and not p.eliminated
  loop
    gain := 0; boost := 0;
    if pl.did and pl.a_correct then
      if l.mode = 'rocket' then
        boost := 1 + case when pl.a_ms <= tlimit * 400 then 1 else 0 end;
        gain := pl.a_points;
      elsif l.mode = 'gold' then
        gain := 0;
      else
        gain := pl.a_points + case when mult > 0 then least(pl.streak, 5) * 100 else 0 end;
      end if;
      update public.game_players set score = score + gain, progress = progress + boost,
        streak = streak + 1, best_streak = greatest(best_streak, streak + 1), correct = correct + 1,
        last_q = qi, last_correct = true, last_points = gain,
        chest_q = case when l.mode = 'gold' then qi else -1 end, last_event = null
      where id = pl.id;
    else
      update public.game_players set streak = 0, last_q = qi, last_correct = false, last_points = 0, chest_q = -1, last_event = null,
        lives = case when l.mode = 'survival' then greatest(0, lives - 1) else lives end,
        eliminated = case when l.mode = 'survival' then lives - 1 <= 0 else false end
      where id = pl.id;
    end if;
  end loop;

  if q->>'type' = 'type' then
    counts := '[]';
  else
    select jsonb_agg((select count(*) from public.game_answers a where a.game_id = p_game and a.q_index = qi and a.choice = i - 1) order by i)
      into counts from generate_series(1, jsonb_array_length(q->'options')) i;
  end if;
  select count(*) filter (where correct), count(*) into correct_n, answered_n from public.game_answers where game_id = p_game and q_index = qi;

  update public.game_live set phase = 'reveal', reveal = jsonb_build_object(
      'correct', q->'correct', 'accept', q->'accept', 'counts', counts, 'right', correct_n, 'answered', answered_n,
      'top_typed', case when q->>'type' = 'type' then (
        select coalesce(jsonb_agg(jsonb_build_object('t', t, 'n', n, 'ok', ok)), '[]') from (
          select public.norm_answer(text_answer) t, count(*) n, bool_or(correct) ok from public.game_answers
          where game_id = p_game and q_index = qi group by 1 order by 2 desc limit 6) z) else null end)
  where id = p_game returning * into l;
  return to_jsonb(l);
end $$;

-- ---------- players (no account needed) ----------
create or replace function public.join_game(p_pin text, p_nickname text, p_avatar text default '🦊') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; l public.game_live; nick text; tok text; pid uuid; cnt int; tm int; av text;
begin
  select * into g from public.games where pin = btrim(coalesce(p_pin, '')) and ended_at is null;
  if not found then raise exception 'No game with that PIN. Check the number on the big screen.'; end if;
  select * into l from public.game_live where id = g.id;
  if l.locked then raise exception 'The host has locked this game.'; end if;
  if l.phase = 'ended' then raise exception 'This game has finished.'; end if;
  if l.mode = 'survival' and l.phase <> 'lobby' then raise exception 'Survival has already started — catch the next round!'; end if;

  nick := regexp_replace(btrim(coalesce(p_nickname, '')), '[[:cntrl:]<>]', '', 'g');
  nick := regexp_replace(nick, '\s+', ' ', 'g');
  nick := left(nick, 20);
  if char_length(nick) < 2 then raise exception 'Pick a nickname with at least 2 characters.'; end if;
  if public.norm_answer(nick) ~ '(fuck|shit|bitch|cunt|nigg|fag|rape|porn|penis|vagina|dick|cock|whore|slut|hitler|nazi)' then
    raise exception 'Pick a friendlier nickname.';
  end if;
  av := coalesce(nullif(left(btrim(coalesce(p_avatar, '')), 8), ''), '🦊');

  select count(*) into cnt from public.game_players where game_id = g.id;
  if cnt >= 300 then raise exception 'This game is full (300 players).'; end if;
  if exists (select 1 from public.game_players where game_id = g.id and lower(nickname) = lower(nick)) then
    raise exception 'That nickname is taken in this game. Try another!';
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

create or replace function public.submit_answer(p_player uuid, p_token text, p_q int, p_choice int default null, p_text text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.game_players := public.player_auth(p_player, p_token); g public.games; l public.game_live; q jsonb;
  ok boolean := false; ms int; pts int := 0; tlimit int; mult int; a text;
begin
  select * into l from public.game_live where id = pl.game_id;
  select * into g from public.games where id = pl.game_id;
  if l.phase <> 'question' or l.q_index <> p_q then raise exception 'Too late — this question is closed.'; end if;
  if now() < l.q_starts_at then raise exception 'Not yet — wait for the answers to appear.'; end if;
  if now() > l.q_ends_at + interval '1 second' then raise exception 'Time is up!'; end if;
  if pl.eliminated then raise exception 'You are out — cheer on the survivors!'; end if;
  q := g.questions->p_q; tlimit := (q->>'time')::int;
  mult := case q->>'points' when 'double' then 2 when 'none' then 0 else 1 end;
  ms := greatest(0, least(tlimit * 1000, (extract(epoch from (now() - l.q_starts_at)) * 1000)::int));
  if q->>'type' = 'type' then
    a := left(coalesce(p_text, ''), 80);
    if public.norm_answer(a) = '' then raise exception 'Type an answer first.'; end if;
    ok := exists (select 1 from jsonb_array_elements_text(q->'accept') x where public.norm_answer(x) = public.norm_answer(a));
  else
    if p_choice is null or p_choice < 0 or p_choice >= jsonb_array_length(q->'options') then raise exception 'Pick an answer.'; end if;
    ok := (q->'correct') @> to_jsonb(p_choice);
  end if;
  if ok then pts := round(1000 * (1 - (ms::numeric / (tlimit * 1000)) / 2))::int * mult; end if;
  begin
    insert into public.game_answers (game_id, player_id, q_index, choice, text_answer, correct, points, ms)
      values (pl.game_id, pl.id, p_q, case when q->>'type' = 'type' then null else p_choice end, a, ok, pts, ms);
  exception when unique_violation then raise exception 'You already answered this one.';
  end;
  update public.game_players set answered_q = p_q where id = pl.id;
  return jsonb_build_object('ok', true, 'ms', ms);
end $$;

-- Gold Rush: a correct answer earns one treasure chest. The outcome is rolled on the server.
create or replace function public.open_chest(p_player uuid, p_token text, p_pick int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.game_players := public.player_auth(p_player, p_token); l public.game_live; r int; kind text; amt int := 0;
  victim public.game_players; ev jsonb;
begin
  select * into l from public.game_live where id = pl.game_id;
  if l.mode <> 'gold' or pl.chest_q <> l.q_index or l.phase not in ('reveal', 'leaderboard') then
    raise exception 'No chest to open right now.';
  end if;
  -- lock this player's row so a chest can only be opened once
  update public.game_players set chest_q = -1 where id = pl.id and chest_q = l.q_index;
  if not found then raise exception 'Already opened!'; end if;
  r := floor(random() * 100)::int;
  if r < 38 then kind := 'gold'; amt := (2 + floor(random() * 9)::int) * 50;
  elsif r < 50 then kind := 'double'; amt := least(greatest(pl.score, 100), 3000);
  elsif r < 54 then kind := 'triple'; amt := least(greatest(pl.score * 2, 200), 6000);
  elsif r < 70 then kind := 'steal';
  elsif r < 82 then kind := 'lose'; amt := -(pl.score / 4);
  elsif r < 86 then kind := 'swap';
  elsif r < 91 then kind := 'gift'; amt := -(pl.score / 10);
  else kind := 'nothing'; end if;
  -- nothing to lose or give yet: be kind to players at the bottom
  if kind in ('lose', 'gift') and pl.score < 100 then kind := 'gold'; amt := 100 + floor(random() * 3)::int * 50; end if;

  if kind in ('steal', 'gift', 'swap') then
    select * into victim from public.game_players
      where game_id = pl.game_id and id <> pl.id and (kind <> 'swap' or score > pl.score) and (kind <> 'steal' or score > 0)
      order by random() limit 1 for update;
    if not found then kind := 'gold'; amt := 150; end if;
  end if;

  if kind = 'steal' then
    amt := greatest(1, victim.score / 4);
    update public.game_players set score = score - amt, last_event = jsonb_build_object('kind', 'robbed', 'amount', amt, 'by', pl.nickname) where id = victim.id;
    ev := jsonb_build_object('kind', kind, 'amount', amt, 'other', victim.nickname);
  elsif kind = 'swap' then
    update public.game_players set score = pl.score, last_event = jsonb_build_object('kind', 'swapped', 'by', pl.nickname, 'amount', victim.score - pl.score) where id = victim.id;
    amt := victim.score - pl.score;
    ev := jsonb_build_object('kind', kind, 'amount', amt, 'other', victim.nickname);
  elsif kind = 'gift' then
    update public.game_players set score = score - amt, last_event = jsonb_build_object('kind', 'gifted', 'amount', -amt, 'by', pl.nickname) where id = victim.id;
    ev := jsonb_build_object('kind', kind, 'amount', amt, 'other', victim.nickname);
  else
    ev := jsonb_build_object('kind', kind, 'amount', amt);
  end if;
  update public.game_players set score = greatest(0, score + amt), last_points = amt, last_event = ev || jsonb_build_object('pick', p_pick)
    where id = pl.id;
  return ev;
end $$;

create or replace function public.player_state(p_player uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pl public.game_players := public.player_auth(p_player, p_token); my_answer jsonb; l public.game_live;
begin
  select * into l from public.game_live where id = pl.game_id;
  select jsonb_build_object('choice', choice, 'text', text_answer) into my_answer
    from public.game_answers where player_id = pl.id and q_index = l.q_index;
  return jsonb_build_object('player', to_jsonb(pl), 'answer', my_answer);
end $$;

create or replace function public.leave_game(p_player uuid, p_token text) returns void
language plpgsql security definer set search_path = '' as $$
declare pl public.game_players := public.player_auth(p_player, p_token);
begin delete from public.game_players where id = pl.id; end $$;

-- ---------- permissions ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.rs_me(jsonb), public.rs_saveResource(jsonb), public.rs_deleteResource(jsonb),
  public.rs_deleteBook(jsonb), public.rs_saveBook(jsonb), public.rs_review(jsonb), public.rs_setBadge(jsonb),
  public.rs_suspend(jsonb), public.rs_rate(jsonb), public.rs_submitAnswer(jsonb), public.rs_assess(jsonb),
  public.rs_ticket(jsonb), public.rs_replyTicket(jsonb), public.is_owner(),
  public.quiz_copy(uuid), public.host_game(uuid, text, jsonb), public.host_lock(uuid, boolean),
  public.host_kick(uuid, uuid), public.host_next(uuid), public.host_reveal(uuid), public.host_leaderboard(uuid),
  public.host_end(uuid)
  to authenticated;
grant execute on function public.quiz_library(text, int), public.join_game(text, text, text),
  public.submit_answer(uuid, text, int, int, text), public.open_chest(uuid, text, int),
  public.player_state(uuid, text), public.leave_game(uuid, text)
  to anon, authenticated;
-- used inside the quizzes trigger, which runs as the browser's role
grant execute on function public.clean_quiz_questions(jsonb), public.clip(text, int),
  public.clamp_int(jsonb, int, int, int), public.norm_answer(text) to authenticated;
