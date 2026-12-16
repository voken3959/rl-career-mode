-- Road To Pro — 2027 Season Predictor schema
-- Run this in Supabase → SQL Editor. It is safe to run again.
--
-- Tables:
--   predict_events    official 2027 events and results (read-only for players)
--   predict_profiles  leaderboard names (players can edit only their own row)
--   predictions       locked picks (insert-only; no update or delete)
-- Function:
--   predict_leaderboard()  public leaderboard, ranked by points

create table if not exists public.predict_events (
  event_id text primary key,
  name text not null,
  season text not null default '2027',
  start_at timestamptz not null,
  status text not null default 'upcoming' check (status in ('upcoming', 'completed')),
  champion text,
  runner_up text,
  updated_at timestamptz not null default now()
);

create table if not exists public.predict_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.predictions (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null references public.predict_events(event_id) on delete restrict,
  pick text not null check (char_length(pick) between 1 and 120),
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

-- Events are public to read. Only the service role can change them.
alter table public.predict_events enable row level security;
revoke all on public.predict_events from anon, authenticated;
grant select on public.predict_events to anon, authenticated;
drop policy if exists "predict_events are public" on public.predict_events;
create policy "predict_events are public"
  on public.predict_events for select
  using (true);

-- Profiles: each player can read and change only their own name.
alter table public.predict_profiles enable row level security;
revoke all on public.predict_profiles from anon, authenticated;
grant select, insert, update on public.predict_profiles to authenticated;
drop policy if exists "predict_profiles read own" on public.predict_profiles;
create policy "predict_profiles read own"
  on public.predict_profiles for select to authenticated
  using (auth.uid() = id);
drop policy if exists "predict_profiles insert own" on public.predict_profiles;
create policy "predict_profiles insert own"
  on public.predict_profiles for insert to authenticated
  with check (auth.uid() = id);
drop policy if exists "predict_profiles update own" on public.predict_profiles;
create policy "predict_profiles update own"
  on public.predict_profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Predictions: insert-only. Players can read their own picks and add a pick
-- only before the event starts. There is no update or delete grant or policy.
alter table public.predictions enable row level security;
revoke all on public.predictions from anon, authenticated;
grant select, insert on public.predictions to authenticated;
drop policy if exists "predictions read own" on public.predictions;
create policy "predictions read own"
  on public.predictions for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "predictions insert own before lock" on public.predictions;
create policy "predictions insert own before lock"
  on public.predictions for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.predict_events e
      where e.event_id = predictions.event_id
        and e.season = '2027'
        and e.status <> 'completed'
        and e.start_at > now()
    )
  );

-- Extra guard: even if a grant or policy is added by mistake, rows cannot change.
create or replace function public.prevent_prediction_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Predictions cannot be changed once entered.' using errcode = 'P0001';
end;
$$;
revoke all on function public.prevent_prediction_change() from public;
drop trigger if exists predictions_immutable on public.predictions;
create trigger predictions_immutable
  before update or delete on public.predictions
  for each row execute function public.prevent_prediction_change();

-- Public leaderboard. Security definer lets it read all profiles and picks
-- without exposing any other player's picks.
create or replace function public.predict_leaderboard()
returns table (
  rank bigint,
  user_id uuid,
  display_name text,
  points bigint,
  correct bigint,
  settled bigint,
  picks bigint,
  last_pick_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  with scored as (
    select
      p.user_id,
      coalesce(nullif(trim(pr.display_name), ''), 'Player') as display_name,
      count(*) as picks,
      count(*) filter (where e.status = 'completed' and e.champion is not null) as settled,
      count(*) filter (where e.status = 'completed' and e.champion is not null and p.pick = e.champion) as correct,
      max(p.created_at) as last_pick_at
    from public.predictions p
    join public.predict_events e on e.event_id = p.event_id
    left join public.predict_profiles pr on pr.id = p.user_id
    group by p.user_id, pr.display_name
  )
  select
    row_number() over (order by (correct * 3) desc, settled desc, last_pick_at asc, user_id asc) as rank,
    user_id,
    display_name,
    (correct * 3)::bigint as points,
    correct,
    settled,
    picks,
    last_pick_at
  from scored
  order by points desc, settled desc, last_pick_at asc, user_id asc;
$$;
revoke all on function public.predict_leaderboard() from public;
grant execute on function public.predict_leaderboard() to anon, authenticated;

-- Seed the current 2027 events. Re-running this file refreshes names, dates
-- and champions. For later data updates, run tools/sync-predict-events.mjs.
insert into public.predict_events (event_id, name, season, start_at, status, champion, runner_up)
values
  ('rlcs-club-league-open-apac-2027', 'RLCS Club League Open APAC 2027', '2027', '2027-01-16T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-oce-2027', 'RLCS Club League Open OCE 2027', '2027', '2027-01-16T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-ssa-2027', 'RLCS Club League Open SSA 2027', '2027', '2027-01-16T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-eu-2027', 'RLCS Club League Open EU 2027', '2027', '2027-01-15T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-mena-2027', 'RLCS Club League Open MENA 2027', '2027', '2027-01-15T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-na-2027', 'RLCS Club League Open NA 2027', '2027', '2027-01-15T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-league-open-sam-2027', 'RLCS Club League Open SAM 2027', '2027', '2027-01-15T00:00:00Z', 'upcoming', null, null),
  ('rlcs-club-championship-kick-off-2027', 'RLCS Club Championship Kick-Off 2027', '2027', '2026-12-09T00:00:00Z', 'completed', 'Gentle Mates', 'Twisted Minds'),
  ('rlcs-club-kick-off-open-eu-2027', 'RLCS Club Kick-Off Open EU 2027', '2027', '2026-11-20T00:00:00Z', 'completed', 'Geekay Esports', 'BIG'),
  ('rlcs-club-kick-off-open-na-2027', 'RLCS Club Kick-Off Open NA 2027', '2027', '2026-11-13T00:00:00Z', 'completed', 'M80', 'lsf'),
  ('rlcs-club-kick-off-open-sam-2027', 'RLCS Club Kick-Off Open SAM 2027', '2027', '2026-11-13T00:00:00Z', 'completed', 'PCS Stride', 'True Neutral'),
  ('rlcs-club-kick-off-open-mena-2027', 'RLCS Club Kick-Off Open MENA 2027', '2027', '2026-11-12T00:00:00Z', 'completed', 'NOT', '5Head')
on conflict (event_id) do update set
  name = excluded.name,
  season = excluded.season,
  start_at = excluded.start_at,
  status = excluded.status,
  champion = excluded.champion,
  runner_up = excluded.runner_up,
  updated_at = now();
