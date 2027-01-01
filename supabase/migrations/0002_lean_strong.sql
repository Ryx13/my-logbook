-- Logbook 2: the exercise tracker, check-ins, and a few missing columns.
-- Safe to run more than once. Nothing is deleted.

-- Stable names, so entry types and built-in habits keep their links.
alter table formats add column if not exists key text;
alter table formats add column if not exists archived boolean not null default false;
alter table habits  add column if not exists key text;
alter table habits  add column if not exists points int;
alter table habits  add column if not exists since date;
alter table entries add column if not exists earlier jsonb not null default '[]';
alter table daily   add column if not exists weight numeric;
alter table daily   add column if not exists steps int;
alter table daily   add column if not exists walk int; -- daytime treadmill minutes
alter table ticks   add column if not exists ticked_at timestamptz not null default now();

-- One review per week or month, so saving twice updates it.
create unique index if not exists reviews_user_id_kind_period_key on reviews (user_id, kind, period);

-- Training sessions: one per session per day, saved as you go.
create table if not exists workouts (
  id           uuid primary key,
  user_id      uuid not null references auth.users on delete cascade,
  day          date not null,
  session_key  text not null,
  title        text not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  duration_min int  not null default 0,
  sets         jsonb not null default '{}',
  swapped      jsonb not null default '{}',
  effort       int,
  note         text
);
create index if not exists workouts_user_day on workouts (user_id, day desc);

-- Sunday check-ins.
create table if not exists checkins (
  user_id uuid not null references auth.users on delete cascade,
  day     date not null,
  waist   numeric,
  weight  numeric,
  height  numeric,
  pushups int,
  pullups int,
  plank   int,
  photos  boolean not null default false,
  primary key (user_id, day)
);

-- Small settings: plan choices, skill stages, milestones, routine version.
create table if not exists settings (
  user_id uuid not null references auth.users on delete cascade,
  key     text not null,
  value   jsonb not null default '{}',
  primary key (user_id, key)
);

do $$
declare t text;
begin
  foreach t in array array['workouts','checkins','settings']
  loop
    execute format('alter table %I enable row level security;', t);
    execute format('drop policy if exists own_rows on %I;', t);
    execute format(
      'create policy own_rows on %I for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));',
      t
    );
  end loop;
end $$;
