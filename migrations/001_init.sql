create table if not exists rooms (
  code text primary key,
  state jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leaderboard (
  id text primary key,
  room_code text not null,
  player_name text not null,
  hot_seat_points integer not null default 0,
  guesser_points integer not null default 0,
  total_points integer not null default 0,
  calls_correct integer not null default 0,
  calls_total integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists leaderboard_room_idx on leaderboard (room_code);
create index if not exists leaderboard_total_idx on leaderboard (total_points desc);
