create table plays (id uuid primary key default gen_random_uuid(), mode text not null default 'full',
  calls int not null default 0, created_at timestamptz not null default now());
create table choices (id bigserial primary key, play_id uuid not null references plays(id),
  test text not null check (test in ('whisper','grief')), shown jsonb not null, target text not null,
  picked text not null, created_at timestamptz not null default now(), unique (play_id, test));
