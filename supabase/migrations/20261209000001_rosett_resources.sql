-- =====================================================================
-- Rosett Resources — schema, row level security and secure server actions
-- Everything that publishes, approves, grants badges or touches other
-- people's data runs in SECURITY DEFINER functions that check auth.uid().
-- The browser can only read what RLS allows, and write its own private rows.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- helpers ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.clip(s text, n int) returns text
language sql immutable set search_path = '' as $$ select left(btrim(coalesce(s, '')), n) $$;

create or replace function public.clamp_int(v jsonb, lo int, hi int, dflt int default 0) returns int
language plpgsql immutable set search_path = '' as $$
declare x numeric;
begin
  begin x := (v #>> '{}')::numeric; exception when others then x := dflt; end;
  if x is null then x := dflt; end if;
  return greatest(lo, least(hi, round(x)::int));
end $$;

-- ---------- tables ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'Student' check (char_length(name) between 1 and 80),
  username text not null unique check (username ~ '^[a-z0-9_]{3,24}$'),
  bio text not null default '' check (char_length(bio) <= 1200),
  school text not null default '' check (char_length(school) <= 120),
  subjects text not null default '' check (char_length(subjects) <= 300),
  avatar_id text not null default '' check (char_length(avatar_id) <= 200),
  banner_id text not null default '' check (char_length(banner_id) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_name_idx on public.profiles (lower(name));

create table public.standing (
  id uuid primary key references auth.users(id) on delete cascade,
  owner boolean not null default false,
  verified boolean not null default false,
  goplus boolean not null default false,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Only one owner can ever exist.
create unique index standing_single_owner on public.standing (owner) where owner;

create table public.config (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);

create table public.books (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  subject text not null default 'Other',
  level text not null default '',
  cover_id text not null default '',
  units text not null default '[]',
  book_file text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_due timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index books_status_created on public.books (status, created_at desc);
create index books_author on public.books (author_id);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  summary text not null default '',
  subject text not null default 'Other',
  level text not null default '',
  kind text not null default 'notes',
  body text not null default '',
  formulas text not null default '[]',
  files text not null default '[]',
  questions text not null default '[]',
  cards text not null default '[]',
  book_id uuid references public.books(id) on delete set null,
  unit int not null default 0,
  unit_title text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_due timestamptz,
  priority int not null default 0,
  review_note text not null default '',
  price int not null default 0,
  rating real not null default 0,
  ratings int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index resources_status_created on public.resources (status, created_at desc);
create index resources_author on public.resources (author_id);
create index resources_subject on public.resources (subject, status);
create index resources_kind on public.resources (kind, status);
create index resources_book_unit on public.resources (book_id, unit);
create index resources_rating on public.resources (rating desc);
create index resources_queue on public.resources (status, priority desc, review_due);

create table public.sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  subject text not null default '' check (char_length(subject) <= 60),
  exam_date timestamptz,
  cards text not null default '[]' check (octet_length(cards) <= 600000),
  questions text not null default '[]' check (octet_length(questions) <= 400000),
  source_id text not null default '' check (char_length(source_id) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sets_user on public.sets (user_id, updated_at desc);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ref_id text not null default '' check (char_length(ref_id) <= 64),
  ref_type text not null default '' check (char_length(ref_type) <= 12),
  ref_title text not null default '' check (char_length(ref_title) <= 160),
  score int not null default 0 check (score between 0 and 10000),
  total int not null default 0 check (total between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index attempts_user on public.attempts (user_id, created_at desc);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  resource_title text not null default '',
  author_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default '',
  q_index int not null default 0,
  question text not null default '',
  answer text not null default '',
  max_score int not null default 5,
  score int not null default 0,
  feedback text not null default '',
  status text not null default 'submitted',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index answers_author on public.answers (author_id, created_at desc);
create index answers_student on public.answers (student_id, created_at desc);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (resource_id, user_id)
);

create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_name text not null default '',
  email text not null default '',
  kind text not null default 'help',
  subject text not null default '',
  message text not null default '',
  status text not null default 'open',
  reply text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tickets_user on public.tickets (user_id, created_at desc);
create index tickets_status on public.tickets (status, created_at desc);

do $$ declare t text; begin
  foreach t in array array['profiles','standing','books','resources','sets','attempts','answers','ratings','tickets'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- identity helpers ----------
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.owner from public.standing s where s.id = auth.uid()), false)
$$;

create or replace function public.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Please sign in.' using errcode = '28000'; end if;
  if exists (select 1 from public.standing s where s.id = u and s.suspended) then
    raise exception 'This account is suspended.' using errcode = '42501';
  end if;
  return u;
end $$;

create or replace function public.require_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public.require_user();
begin
  if not public.is_owner() then raise exception 'Only the owner can do this.' using errcode = '42501'; end if;
  return u;
end $$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.standing enable row level security;
alter table public.config enable row level security;
alter table public.books enable row level security;
alter table public.resources enable row level security;
alter table public.sets enable row level security;
alter table public.attempts enable row level security;
alter table public.answers enable row level security;
alter table public.ratings enable row level security;
alter table public.tickets enable row level security;

-- Lock everything down, then open only what the browser needs.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.standing, public.ratings to anon, authenticated;
grant select on public.books, public.resources, public.answers, public.tickets to authenticated;
grant select, insert, update, delete on public.sets, public.attempts to authenticated;
grant update (name, username, bio, school, subjects, avatar_id, banner_id) on public.profiles to authenticated;
-- config: no grants at all (server only)

create policy "profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "badges are public" on public.standing for select to anon, authenticated using (true);

create policy "read approved, own or as owner" on public.resources for select to authenticated
  using (status = 'approved' or author_id = (select auth.uid()) or (select public.is_owner()));
create policy "read approved, own or as owner" on public.books for select to authenticated
  using (status = 'approved' or author_id = (select auth.uid()) or (select public.is_owner()));

create policy "own sets" on public.sets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own attempts" on public.attempts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "student, author or owner" on public.answers for select to authenticated
  using (student_id = (select auth.uid()) or author_id = (select auth.uid()) or (select public.is_owner()));
create policy "ratings are public" on public.ratings for select to anon, authenticated using (true);
create policy "own tickets or owner" on public.tickets for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()));

-- ---------- new account: profile + badges row ----------
create or replace function public.handle_new_user_row(r auth.users) returns void
language plpgsql security definer set search_path = '' as $$
declare base text; uname text; i int := 0; nm text;
begin
  nm := public.clip(coalesce(r.raw_user_meta_data->>'name', r.raw_user_meta_data->>'full_name', split_part(r.email, '@', 1), 'Student'), 80);
  if nm = '' then nm := 'Student'; end if;
  base := left(regexp_replace(lower(nm), '[^a-z0-9_]', '', 'g'), 20);
  if char_length(base) < 3 then base := 'student'; end if;
  uname := base;
  while exists (select 1 from public.profiles p where p.username = uname) and i < 20 loop
    uname := base || (100 + floor(random() * 9900))::int; i := i + 1;
  end loop;
  if exists (select 1 from public.profiles p where p.username = uname) then
    uname := left(base, 12) || substr(replace(r.id::text, '-', ''), 1, 10);
  end if;
  insert into public.profiles (id, name, username) values (r.id, nm, uname) on conflict (id) do nothing;
  insert into public.standing (id) values (r.id) on conflict (id) do nothing;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.handle_new_user_row(new); return new; end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- bootstrap: called after every sign-in ----------
-- Owner claim: the very first account with a confirmed email takes the single
-- "owner" slot. The config primary key makes the claim atomic, and the partial
-- unique index on standing.owner guarantees there can never be two owners.
-- Optional: insert into public.config (key, value) values ('owner_email', 'you@example.com')
-- before anyone signs up to lock the seat to one address.
create or replace function public.rs_me(p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); usr record; lock_email text; claimed int;
begin
  select id, email, email_confirmed_at, raw_user_meta_data into usr from auth.users where id = u;
  if not exists (select 1 from public.profiles where id = u) then
    perform public.handle_new_user_row(x) from auth.users x where x.id = u;
  end if;

  select value into lock_email from public.config where key = 'owner_email';
  if usr.email_confirmed_at is not null
     and (lock_email is null or lower(usr.email) = lower(lock_email))
     and not exists (select 1 from public.config where key = 'owner') then
    insert into public.config (key, value) values ('owner', u::text) on conflict (key) do nothing;
    get diagnostics claimed = row_count;
    if claimed = 1 then
      update public.standing set owner = true, verified = true, goplus = true where id = u;
    end if;
  end if;

  return jsonb_build_object(
    'profile', (select to_jsonb(x) from public.profiles x where x.id = u),
    'standing', (select to_jsonb(x) from public.standing x where x.id = u));
end $$;

-- ---------- content cleaners (same rules as the old server code) ----------
create or replace function public.clean_questions(v jsonb) returns text
language plpgsql set search_path = '' as $$
declare q jsonb; acc jsonb := '[]'; item jsonb; opts jsonb; o jsonb; n int := 0; typ text;
begin
  if v is null or jsonb_typeof(v) <> 'array' then return '[]'; end if;
  for q in select * from jsonb_array_elements(v) loop
    exit when n >= 60; n := n + 1;
    typ := case when q->>'type' = 'written' then 'written' else 'mcq' end;
    item := jsonb_build_object('type', typ, 'q', public.clip(q->>'q', 1000), 'explain', public.clip(q->>'explain', 2000));
    if item->>'q' = '' then raise exception 'A question is empty.'; end if;
    if typ = 'mcq' then
      opts := '[]';
      if jsonb_typeof(q->'options') = 'array' then
        for o in select * from jsonb_array_elements(q->'options') limit 6 loop
          if public.clip(o #>> '{}', 300) <> '' then opts := opts || to_jsonb(public.clip(o #>> '{}', 300)); end if;
        end loop;
      end if;
      if jsonb_array_length(opts) < 2 then raise exception 'Each multiple-choice question needs at least 2 options.'; end if;
      item := item || jsonb_build_object('options', opts, 'answer', public.clamp_int(q->'answer', 0, jsonb_array_length(opts) - 1));
    else
      item := item || jsonb_build_object('model', public.clip(q->>'model', 3000), 'marks', public.clamp_int(coalesce(q->'marks', '5'), 1, 50, 5));
    end if;
    acc := acc || jsonb_build_array(item);
  end loop;
  return acc::text;
end $$;

create or replace function public.clean_cards(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('f', f, 'b', b)), '[]')::text from (
    select public.clip(c->>'f', 600) f, public.clip(c->>'b', 1500) b
    from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]' end) with ordinality as t(c, i)
    where i <= 300) x where f <> '' and b <> ''
$$;

create or replace function public.clean_formulas(v jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', n, 'expr', e, 'words', w)), '[]')::text from (
    select public.clip(c->>'name', 120) n, public.clip(c->>'expr', 300) e, public.clip(c->>'words', 400) w
    from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]' end) with ordinality as t(c, i)
    where i <= 80) x where n <> '' or e <> ''
$$;

-- Files must live in the uploader's own storage folder: "<user id>/<random>.<ext>"
create or replace function public.clean_files(v jsonb, owner_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', nm, 'size', sz, 'mime', mm)), '[]') from (
    select public.clip(c->>'id', 200) id, public.clip(c->>'name', 200) nm,
           public.clamp_int(c->'size', 0, 1000000000) sz, public.clip(c->>'mime', 100) mm
    from jsonb_array_elements(case when jsonb_typeof(v) = 'array' then v else '[]' end) with ordinality as t(c, i)
    where i <= 20) x
  where id ~ ('^' || owner_id::text || '/[A-Za-z0-9._-]{1,80}$')
$$;

-- ---------- resources ----------
create or replace function public.rs_saveResource(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); d jsonb := coalesce(p->'data', '{}'); ex public.resources; rid uuid;
  st public.standing; gp boolean; own boolean; waiting int; cap int; r public.resources; bid uuid;
  subj text; knd text;
begin
  select * into st from public.standing where id = u;
  gp := coalesce(st.goplus, false); own := coalesce(st.owner, false);
  if nullif(d->>'id', '') is not null then
    begin rid := (d->>'id')::uuid; exception when others then raise exception 'Resource not found.'; end;
    select * into ex from public.resources where id = rid for update;
    if not found then raise exception 'Resource not found.'; end if;
    if ex.author_id <> u then raise exception 'Not allowed' using errcode = '42501'; end if;
  end if;
  if public.clip(d->>'title', 160) is null or char_length(public.clip(d->>'title', 160)) < 3 then
    raise exception 'Give your resource a title (3+ characters).';
  end if;
  subj := d->>'subject';
  if subj is null or subj not in ('Mathematics','Physics','Chemistry','Biology','English','History','Geography','Computer Science','Economics','Business','Languages','Arts','Other') then subj := 'Other'; end if;
  knd := d->>'kind';
  if knd is null or knd not in ('notes','formulas','presentation','document','quiz','book-unit') then knd := 'notes'; end if;
  if nullif(d->>'bookId', '') is not null then
    begin bid := (d->>'bookId')::uuid; exception when others then bid := null; end;
    if bid is null or not exists (select 1 from public.books b where b.id = bid and b.author_id = u) then
      raise exception 'You can only add units to your own books.';
    end if;
  end if;
  if ex.id is null and not own then
    select count(*) into waiting from public.resources where author_id = u and status = 'pending';
    cap := case when gp then 60 else 5 end;
    if waiting >= cap then
      raise exception '%', format('You already have %s resources waiting for review.%s', cap, case when gp then '' else ' Go+ members can queue up to 60.' end);
    end if;
  end if;

  if ex.id is null then
    insert into public.resources (author_id, title) values (u, public.clip(d->>'title', 160)) returning id into rid;
  end if;
  update public.resources set
    title = public.clip(d->>'title', 160), summary = public.clip(d->>'summary', 500), subject = subj,
    level = public.clip(d->>'level', 40), kind = knd, body = public.clip(d->>'body', 200000),
    formulas = public.clean_formulas(d->'formulas'), files = public.clean_files(d->'files', u)::text,
    questions = public.clean_questions(d->'questions'), cards = public.clean_cards(d->'cards'),
    book_id = bid, unit = public.clamp_int(d->'unit', 0, 200), unit_title = public.clip(d->>'unitTitle', 120),
    price = 0,
    status = case when own then 'approved' else 'pending' end,
    review_due = now() + make_interval(days => case when gp then 3 else 7 end),
    priority = case when gp then 1 else 0 end, review_note = ''
  where id = rid returning * into r;
  return jsonb_build_object('row', to_jsonb(r));
end $$;

create or replace function public.rs_deleteResource(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); r public.resources;
begin
  begin select * into r from public.resources where id = (p->>'id')::uuid; exception when others then r := null; end;
  if r.id is null then raise exception 'Not found.'; end if;
  if r.author_id <> u and not public.is_owner() then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.resources where id = r.id;
  return jsonb_build_object('ok', true, 'files', r.files::jsonb);
end $$;

create or replace function public.rs_deleteBook(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); b public.books;
begin
  begin select * into b from public.books where id = (p->>'id')::uuid; exception when others then b := null; end;
  if b.id is null then raise exception 'Not found.'; end if;
  if b.author_id <> u and not public.is_owner() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.resources set book_id = null where book_id = b.id;
  delete from public.books where id = b.id;
  return jsonb_build_object('ok', true, 'cover', b.cover_id);
end $$;

-- ---------- books ----------
create or replace function public.rs_saveBook(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); d jsonb := coalesce(p->'data', '{}'); ex public.books; bid uuid; r public.books;
  own boolean := public.is_owner(); gp boolean; units jsonb; bf jsonb; subj text; cover text;
begin
  select goplus into gp from public.standing where id = u;
  if nullif(d->>'id', '') is not null then
    begin bid := (d->>'id')::uuid; exception when others then raise exception 'Not found.'; end;
    select * into ex from public.books where id = bid for update;
    if not found then raise exception 'Not found.'; end if;
    if ex.author_id <> u then raise exception 'Not allowed' using errcode = '42501'; end if;
  end if;
  if char_length(public.clip(d->>'title', 160)) < 2 then raise exception 'Give the book a title.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('n', rn, 'title', t)), '[]') into units from (
    select row_number() over (order by i) rn, t from (
      select i, public.clip(x->>'title', 120) t
      from jsonb_array_elements(case when jsonb_typeof(d->'units') = 'array' then d->'units' else '[]' end) with ordinality as a(x, i)
      where i <= 60) y where t <> '') z;
  bf := public.clean_files(case when jsonb_typeof(d->'bookFile') = 'object' then jsonb_build_array(d->'bookFile') else '[]' end, u)->0;
  cover := public.clip(d->>'coverId', 200);
  if cover <> '' and cover !~ ('^' || u::text || '/[A-Za-z0-9._-]{1,80}$') then cover := ''; end if;
  subj := d->>'subject';
  if subj is null or subj not in ('Mathematics','Physics','Chemistry','Biology','English','History','Geography','Computer Science','Economics','Business','Languages','Arts','Other') then subj := 'Other'; end if;
  if ex.id is null then
    insert into public.books (author_id, title) values (u, public.clip(d->>'title', 160)) returning id into bid;
  end if;
  update public.books set title = public.clip(d->>'title', 160), description = public.clip(d->>'description', 3000),
    subject = subj, level = public.clip(d->>'level', 40), cover_id = cover, units = units::text,
    book_file = coalesce(bf::text, ''), status = case when own then 'approved' else 'pending' end, review_note = '',
    review_due = now() + make_interval(days => case when coalesce(gp, false) then 3 else 7 end)
  where id = bid returning * into r;
  return jsonb_build_object('row', to_jsonb(r));
end $$;

-- ---------- owner review queue ----------
create or replace function public.rs_review(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_owner(); approve boolean := p->>'decision' = 'approve'; res jsonb; rid uuid;
begin
  begin rid := (p->>'id')::uuid; exception when others then raise exception 'Not found.'; end;
  if p->>'table' = 'books' then
    update public.books set status = case when approve then 'approved' else 'rejected' end, review_note = public.clip(p->>'note', 500)
      where id = rid returning to_jsonb(books.*) into res;
  else
    update public.resources set status = case when approve then 'approved' else 'rejected' end, review_note = public.clip(p->>'note', 500)
      where id = rid returning to_jsonb(resources.*) into res;
  end if;
  if res is null then raise exception 'Not found.'; end if;
  return jsonb_build_object('row', res);
end $$;

-- ---------- badges & accounts (owner only) ----------
create or replace function public.rs_setBadge(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_owner(); target uuid; val boolean := coalesce((p->>'value')::boolean, false); res jsonb;
begin
  begin target := (p->>'userId')::uuid; exception when others then raise exception 'User not found.'; end;
  if not exists (select 1 from auth.users where id = target) then raise exception 'User not found.'; end if;
  insert into public.standing (id) values (target) on conflict (id) do nothing;
  if p->>'badge' = 'verified' then
    update public.standing set verified = val where id = target returning to_jsonb(standing.*) into res;
  elsif p->>'badge' = 'goplus' then
    update public.standing set goplus = val where id = target returning to_jsonb(standing.*) into res;
  else raise exception 'Unknown badge.'; end if;
  return jsonb_build_object('row', res);
end $$;

create or replace function public.rs_suspend(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_owner(); target uuid; on_ boolean := coalesce((p->>'suspend')::boolean, false);
begin
  begin target := (p->>'userId')::uuid; exception when others then raise exception 'User not found.'; end;
  if target = u then raise exception 'You cannot suspend yourself.'; end if;
  if exists (select 1 from public.standing where id = target and owner) then raise exception 'The owner cannot be suspended.'; end if;
  update public.standing set suspended = on_ where id = target;
  update auth.users set banned_until = case when on_ then 'infinity'::timestamptz else null end where id = target;
  if on_ then delete from auth.sessions where user_id = target; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- ratings ----------
create or replace function public.rs_rate(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); r public.resources; avg_ real; n int;
begin
  begin select * into r from public.resources where id = (p->>'id')::uuid; exception when others then r := null; end;
  if r.id is null or r.status <> 'approved' then raise exception 'Resource not found.'; end if;
  if r.author_id = u then raise exception 'You cannot rate your own resource.'; end if;
  insert into public.ratings (resource_id, user_id, stars, comment)
    values (r.id, u, public.clamp_int(p->'stars', 1, 5, 5), public.clip(p->>'comment', 500))
    on conflict (resource_id, user_id) do update set stars = excluded.stars, comment = excluded.comment;
  select avg(stars), count(*) into avg_, n from public.ratings where resource_id = r.id;
  update public.resources set rating = round(avg_::numeric, 1), ratings = n where id = r.id;
  return jsonb_build_object('rating', avg_, 'ratings', n);
end $$;

-- ---------- written answers & assessment ----------
create or replace function public.rs_submitAnswer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); r public.resources; qs jsonb; qi int; q jsonb; ans text; nm text; res jsonb; recent int;
begin
  begin select * into r from public.resources where id = (p->>'id')::uuid; exception when others then r := null; end;
  if r.id is null or r.status <> 'approved' then raise exception 'Resource not found.'; end if;
  qs := r.questions::jsonb; qi := public.clamp_int(p->'qIndex', 0, 999);
  q := qs->qi;
  if q is null or q->>'type' <> 'written' then raise exception 'Question not found.'; end if;
  ans := public.clip(p->>'answer', 6000);
  if char_length(ans) < 5 then raise exception 'Write a bit more before submitting.'; end if;
  select count(*) into recent from public.answers where student_id = u and created_at > now() - interval '1 hour';
  if recent >= 60 then raise exception 'You have submitted a lot of answers — take a short break and try again.'; end if;
  select name into nm from public.profiles where id = u;
  insert into public.answers (resource_id, resource_title, author_id, student_id, student_name, q_index, question, answer, max_score)
    values (r.id, r.title, r.author_id, u, coalesce(nm, 'Student'), qi, left(q->>'q', 1000), ans, coalesce((q->>'marks')::int, 5))
    returning to_jsonb(answers.*) into res;
  return jsonb_build_object('row', res);
end $$;

create or replace function public.rs_assess(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); a public.answers; res jsonb;
begin
  begin select * into a from public.answers where id = (p->>'id')::uuid; exception when others then a := null; end;
  if a.id is null then raise exception 'Answer not found.'; end if;
  if a.author_id <> u and not public.is_owner() then raise exception 'Only the resource author can assess this.' using errcode = '42501'; end if;
  update public.answers set score = public.clamp_int(p->'score', 0, a.max_score), feedback = public.clip(p->>'feedback', 3000), status = 'assessed'
    where id = a.id returning to_jsonb(answers.*) into res;
  return jsonb_build_object('row', res);
end $$;

-- ---------- Rosett Support ----------
create or replace function public.rs_ticket(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_user(); k text := p->>'kind'; msg text := public.clip(p->>'message', 4000); recent int; res jsonb; em text; nm text;
begin
  if k is null or k not in ('help','verification','goplus','report','bug') then k := 'help'; end if;
  if char_length(msg) < 5 then raise exception 'Please describe what you need.'; end if;
  select count(*) into recent from public.tickets where user_id = u and created_at > now() - interval '1 day';
  if recent >= 10 then raise exception 'You have sent a lot of messages today — we will get back to you soon.'; end if;
  select email into em from auth.users where id = u;
  select name into nm from public.profiles where id = u;
  insert into public.tickets (user_id, user_name, email, kind, subject, message)
    values (u, coalesce(nm, ''), coalesce(em, ''), k, coalesce(nullif(public.clip(p->>'subject', 160), ''), k), msg)
    returning to_jsonb(tickets.*) into res;
  return jsonb_build_object('row', res);
end $$;

create or replace function public.rs_replyTicket(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := public.require_owner(); res jsonb;
begin
  update public.tickets set reply = public.clip(p->>'reply', 4000), status = case when coalesce((p->>'close')::boolean, false) then 'closed' else 'answered' end
    where id = (p->>'id')::uuid returning to_jsonb(tickets.*) into res;
  if res is null then raise exception 'Ticket not found.'; end if;
  return jsonb_build_object('row', res);
end $$;

-- ---------- function permissions ----------
-- Nothing is callable unless granted below.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.rs_me(jsonb), public.rs_saveResource(jsonb), public.rs_deleteResource(jsonb),
  public.rs_deleteBook(jsonb), public.rs_saveBook(jsonb), public.rs_review(jsonb), public.rs_setBadge(jsonb),
  public.rs_suspend(jsonb), public.rs_rate(jsonb), public.rs_submitAnswer(jsonb), public.rs_assess(jsonb),
  public.rs_ticket(jsonb), public.rs_replyTicket(jsonb), public.is_owner()
  to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------- storage: one bucket for uploads ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', true, 31457280, array[
  'application/pdf', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.apple.keynote', 'application/x-iwork-keynote-sffkey',
  'application/vnd.oasis.opendocument.presentation', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text', 'text/plain', 'text/csv',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/epub+zip',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "upload into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text
              and not exists (select 1 from public.standing s where s.id = (select auth.uid()) and s.suspended));
create policy "manage own files" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_owner())));
