-- Sandwake leaderboard for Supabase. Paste into the SQL editor and run. Safe to run again: it keeps players and scores.
--
-- The game is a public page, so anyone can read its code and call these functions. The rules here assume that:
--  * Tables live in the schema "game", which the web API does not expose. The browser can only call the lb_ functions.
--  * A player is a random key kept in their browser. Only its hash is stored. No email, no password, no address kept.
--  * A run needs a ticket from lb_start. It works once, and the run can't claim more seconds than have really passed.
--  * Scores must fit the course's limits (table game.boards).
-- A determined cheat who plays by those limits still gets in. To remove one, see the end of this file.

create schema if not exists game;
revoke all on schema game from public, anon, authenticated;

create table if not exists game.boards (
  id text primary key,                 -- mode-course, for example race-dunes
  mode text not null,
  v int not null default 1,            -- scoring version. Raise it to start a fresh board
  min_time numeric not null default 5, -- seconds a finished run takes at the very least
  max_time numeric not null default 3600,
  max_score int not null,
  rules jsonb not null default '{}'    -- extra checks per mode, see game.refuse
);
create table if not exists game.players (
  id bigint generated always as identity primary key,
  key_hash bytea not null unique,
  name text,
  name_key text unique,
  named_at timestamptz,
  hidden boolean not null default false, -- true takes a player off every board
  created_at timestamptz not null default now()
);
create table if not exists game.runs (
  id uuid primary key default gen_random_uuid(),
  player bigint not null references game.players on delete cascade,
  board text not null references game.boards on delete cascade,
  v int not null,
  origin bytea,                        -- salted hash of the address, for the speed limit; deleted with the run after two days
  started_at timestamptz not null default now(),
  used boolean not null default false
);
create index if not exists runs_player on game.runs (player, started_at);
create index if not exists runs_origin on game.runs (origin, started_at);
create index if not exists runs_started on game.runs (started_at);
-- One row per player and day with the best run of that day, plus one with day = '-infinity' for the best ever.
create table if not exists game.scores (
  board text not null references game.boards on delete cascade,
  v int not null,
  day date not null,
  player bigint not null references game.players on delete cascade,
  score int not null,
  time numeric(8,2) not null,
  info jsonb not null default '{}',
  at timestamptz not null default now(),
  primary key (board, v, day, player)
);
create index if not exists scores_order on game.scores (board, v, day, score desc, time, at);
create index if not exists scores_player on game.scores (player);
create table if not exists game.blocked (word text primary key); -- a name containing one of these is refused
create table if not exists game.secret (salt text not null);
insert into game.secret select gen_random_uuid()::text || gen_random_uuid()::text where not exists (select 1 from game.secret);
insert into game.blocked values ('fuck'), ('shit'), ('cunt'), ('nigg'), ('fagg'), ('hitler'), ('porn'), ('bitch'), ('whore') on conflict do nothing;

alter table game.boards enable row level security;
alter table game.players enable row level security;
alter table game.runs enable row level security;
alter table game.scores enable row level security;
alter table game.blocked enable row level security;
alter table game.secret enable row level security;

-- BOARDS (kept in step with js/races.js)
insert into game.boards (id, mode, v, min_time, max_time, max_score, rules) values
  ('spice-daily', 'spice', 1, 20, 1800, 3000, '{}'),
  ('race-dunes', 'race', 1, 35, 400, 36650, '{"len": 3500, "par": 78, "style": 30000, "downed": 60}'),
  ('race-needle', 'race', 1, 43, 400, 67630, '{"len": 4300, "par": 95, "style": 60000, "downed": 60}'),
  ('race-worm', 'race', 1, 44, 400, 67840, '{"len": 4400, "par": 98, "style": 60000, "downed": 60}'),
  ('race-storm', 'race', 1, 47, 400, 68170, '{"len": 4700, "par": 104, "style": 60000, "downed": 60}'),
  ('race-gauntlet', 'race', 1, 57, 400, 99470, '{"len": 5700, "par": 126, "style": 90000, "downed": 60}')
on conflict (id) do update set mode = excluded.mode, v = excluded.v, min_time = excluded.min_time, max_time = excluded.max_time, max_score = excluded.max_score, rules = excluded.rules;

-- Who is calling: the player that owns this key, or null.
create or replace function game.who(p_key text) returns game.players language sql stable set search_path = '' as $$
  select p from game.players p where p.key_hash = sha256(convert_to(p_key, 'UTF8'))
$$;

-- Why a result can't be true, or null when it can.
create or replace function game.refuse(b game.boards, r jsonb) returns text language plpgsql immutable set search_path = '' as $$
declare s numeric := (r->>'score')::numeric; t numeric := (r->>'time')::numeric; fin boolean := coalesce((r->>'finished')::boolean, false);
begin
  if s is null or t is null or s <> trunc(s) or s < 0 or t < 0 then return 'shape'; end if;
  if s > b.max_score or t > b.max_time or (fin and t < b.min_time) then return 'limits'; end if;
  if b.mode = 'race' then -- the same sum as total() in js/races.js. rules: len, par, style, downed
    declare m int := (r->>'metres')::int; y int := (r->>'style')::int; hull int := (r->>'hull')::int; dn int := (r->>'downed')::int; med int := (r->>'medal')::int;
    begin
      if m is null or y is null or hull is null or dn is null or med is null or least(m, y, hull, dn, med) < 0 or hull > 100 or med > 3 then return 'shape'; end if;
      if y > (b.rules->>'style')::int or dn > (b.rules->>'downed')::int or m > (b.rules->>'len')::int or m > t * 114 + 60 then return 'limits'; end if;
      if fin and (m <> (b.rules->>'len')::int or hull = 0) or not fin and med > 0 then return 'sum'; end if;
      if s <> floor(m / 10.0) + y + (case when fin then 1000 + 100 * greatest(0, floor((b.rules->>'par')::numeric - t)) + 10 * hull else 0 end) then return 'sum'; end if;
    end;
  end if;
  return null;
end $$;

create or replace function game.rank(p_board text, p_v int, p_day date, p_player bigint) returns int language sql stable set search_path = '' as $$
  select 1 + count(*)::int from game.scores m
    join game.scores o on o.board = m.board and o.v = m.v and o.day = m.day and o.player <> m.player
      and (o.score > m.score or o.score = m.score and (o.time < m.time or o.time = m.time and o.at < m.at))
    join game.players p on p.id = o.player and p.name is not null and not p.hidden
  where m.board = p_board and m.v = p_v and m.day = p_day and m.player = p_player
  having exists (select 1 from game.scores where board = p_board and v = p_v and day = p_day and player = p_player)
$$;

-- Start a run: returns { run } or { error }.
create or replace function public.lb_start(p_key text, p_board text, p_v int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players; b game.boards; ip text; o bytea; id uuid; h json := nullif(current_setting('request.headers', true), '')::json;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return '{"error":"key"}'; end if;
  select * into b from game.boards x where x.id = p_board;
  if b.id is null then return '{"error":"board"}'; end if;
  if b.v is distinct from p_v then return '{"error":"version"}'; end if;
  ip := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1));
  if ip <> '' then
    o := sha256(convert_to((select salt from game.secret limit 1) || ip, 'UTF8'));
    if (select count(*) from game.runs where origin = o and started_at > now() - interval '10 minutes') >= 150 then return '{"error":"slow"}'; end if;
  end if;
  me := game.who(p_key);
  if me.id is null then
    insert into game.players (key_hash) values (sha256(convert_to(p_key, 'UTF8'))) on conflict (key_hash) do nothing;
    me := game.who(p_key);
  elsif (select count(*) from game.runs where player = me.id and started_at > now() - interval '10 minutes') >= 60 then return '{"error":"slow"}';
  end if;
  insert into game.runs (player, board, v, origin) values (me.id, b.id, b.v, o) returning runs.id into id;
  if random() < 0.01 then
    delete from game.runs where started_at < now() - interval '2 days';
    delete from game.scores where day > '-infinity' and day < current_date - 8;
    delete from game.players p where p.name is null and p.created_at < now() - interval '60 days' and not exists (select 1 from game.runs where player = p.id);
  end if;
  return jsonb_build_object('run', id);
end $$;

-- Finish a run: returns { score, best, isBest, today, all, name } or { error }. Sending the same run twice changes nothing.
create or replace function public.lb_finish(p_key text, p_run uuid, p_result jsonb, p_day date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.who(p_key); q game.runs; b game.boards; why text; s int; t numeric; d date; info jsonb; n int; first boolean := false;
begin
  if me.id is null then return '{"error":"key"}'; end if;
  if p_result is null or jsonb_typeof(p_result) <> 'object' or length(p_result::text) > 1000 then return '{"error":"shape"}'; end if;
  select * into q from game.runs where id = p_run and player = me.id for update;
  if q.id is null or q.started_at < now() - interval '1 day' then return '{"error":"run"}'; end if;
  select * into b from game.boards where id = q.board;
  if b.v <> q.v then return '{"error":"version"}'; end if;
  if not q.used then
    begin why := game.refuse(b, p_result); exception when others then why := 'shape'; end;
    if why is not null then return jsonb_build_object('error', why); end if;
    s := (p_result->>'score')::int; t := round((p_result->>'time')::numeric, 2);
    if extract(epoch from now() - q.started_at) < t * 0.97 - 2 then return '{"error":"clock"}'; end if;
    -- The player's own calendar day, at most one away from the server's.
    d := case when p_day between current_date - 1 and current_date + 1 then p_day else current_date end;
    info := jsonb_strip_nulls(jsonb_build_object('finished', p_result->'finished', 'medal', p_result->'medal', 'downed', p_result->'downed'));
    update game.runs set used = true where id = q.id;
    insert into game.scores as x (board, v, day, player, score, time, info) values (b.id, b.v, d, me.id, s, t, info), (b.id, b.v, '-infinity', me.id, s, t, info)
      on conflict (board, v, day, player) do update set score = excluded.score, time = excluded.time, info = excluded.info, at = now()
      where excluded.score > x.score or excluded.score = x.score and excluded.time < x.time;
    first := exists (select 1 from game.scores x where x.board = b.id and x.v = b.v and x.day = '-infinity' and x.player = me.id and x.at = now());
  end if;
  return jsonb_build_object('best', (select score from game.scores where board = b.id and v = b.v and day = '-infinity' and player = me.id), 'isBest', first,
    'today', game.rank(b.id, b.v, coalesce(d, p_day), me.id), 'all', game.rank(b.id, b.v, '-infinity', me.id), 'name', me.name);
end $$;

-- Choose or change the name shown on the boards: returns { name } or { error }.
create or replace function public.lb_name(p_key text, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me game.players := game.who(p_key); n text; k text; plain text;
begin
  if me.id is null then return '{"error":"key"}'; end if;
  n := btrim(regexp_replace(normalize(left(coalesce(p_name, ''), 100), NFKC), '\s+', ' ', 'g'));
  if char_length(n) < 2 or char_length(n) > 16 then return '{"error":"length"}'; end if;
  if n ~ '[<>&"\\/@:]' or n ~ U&'[\0001-\001F\007F-\00A0\00AD\034F\061C\115F\1160\17B4\17B5\180B-\180F\200B-\200F\2028-\202E\2060-\206F\3164\FE00-\FE0F\FEFF\FFA0\FFF0-\FFFF]' then return '{"error":"letters"}'; end if;
  k := lower(n); plain := regexp_replace(translate(k, '013457@$!', 'oieastasi'), '[\s._-]', '', 'g');
  if exists (select 1 from game.blocked where position(word in plain) > 0 or position(word in k) > 0) then return '{"error":"rude"}'; end if;
  if me.name = n then return jsonb_build_object('name', n); end if;
  if me.named_at > now() - interval '20 seconds' then return '{"error":"slow"}'; end if;
  begin update game.players set name = n, name_key = k, named_at = now() where id = me.id;
  exception when unique_violation then return '{"error":"taken"}'; end;
  return jsonb_build_object('name', n);
end $$;

-- Read a board: { rows: [{ rank, name, score, time, info, me }], me: { ... } or null, total }. p_day null means all time.
create or replace function public.lb_board(p_board text, p_day date default null, p_key text default null, p_limit int default 50) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me bigint := (game.who(p_key)).id; b game.boards; d date := coalesce(p_day, '-infinity'); r jsonb; mine jsonb; total int;
begin
  select * into b from game.boards where id = p_board;
  if b.id is null then return '{"error":"board"}'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('rank', y.rank, 'name', y.name, 'score', y.score, 'time', y.time, 'info', y.info, 'me', y.player is not distinct from me) order by y.rank), '[]') into r
    from (select row_number() over (order by s.score desc, s.time, s.at) as rank, p.name, s.score, s.time, s.info, s.player
          from game.scores s join game.players p on p.id = s.player and p.name is not null and not p.hidden
          where s.board = b.id and s.v = b.v and s.day = d order by s.score desc, s.time, s.at limit greatest(1, least(coalesce(p_limit, 50), 100))) y;
  select count(*) into total from game.scores s join game.players p on p.id = s.player and p.name is not null and not p.hidden where s.board = b.id and s.v = b.v and s.day = d;
  select jsonb_build_object('rank', game.rank(b.id, b.v, d, me), 'name', p.name, 'score', s.score, 'time', s.time, 'info', s.info) into mine
    from game.scores s join game.players p on p.id = s.player where s.board = b.id and s.v = b.v and s.day = d and s.player = me;
  return jsonb_build_object('rows', r, 'me', mine, 'total', total);
end $$;

-- Forget me: deletes the player, their name and every score.
create or replace function public.lb_forget(p_key text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin delete from game.players where id = (game.who(p_key)).id; return '{"ok":true}'; end $$;

revoke all on all tables in schema game from public, anon, authenticated;
revoke execute on all functions in schema game from public, anon, authenticated;
revoke execute on function public.lb_start(text, text, int), public.lb_finish(text, uuid, jsonb, date), public.lb_name(text, text), public.lb_board(text, date, text, int), public.lb_forget(text) from public;
grant execute on function public.lb_start(text, text, int), public.lb_finish(text, uuid, jsonb, date), public.lb_name(text, text), public.lb_board(text, date, text, int), public.lb_forget(text) to anon, authenticated;
notify pgrst, 'reload schema';

-- Housekeeping, run by hand:
--   Take a player off the boards:   update game.players set hidden = true where name_key = 'their name in small letters';
--   Clear a rude name:              update game.players set name = null, name_key = null where name_key = '...';
--   Refuse another word in names:   insert into game.blocked values ('word');
