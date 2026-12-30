-- Shared rate limits for chat questions, receipt file replacements and AI
-- receipt checks.
--
-- The app used to count these in server memory, so every server instance had
-- its own count and a restart cleared it. These functions keep one count per
-- key in the database. Only the server (service_role) can use them. Until this
-- migration is run, the app falls back to its in-memory counts.

begin;

create table if not exists public.rate_limits (
  key text primary key,
  hits timestamptz[] not null default '{}',
  expires_at timestamptz not null
);

comment on table public.rate_limits is
  'Recent request times per rate limit key. Expired rows are removed by consume_rate_limit.';

create index if not exists idx_rate_limits_expires_at on public.rate_limits (expires_at);

-- No policies: users must never read or reset these counts.
alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.rate_limits to service_role;

-- Counts one request against a sliding window. Returns 0 when it is allowed,
-- otherwise the milliseconds until the next one is. Blocked requests are not
-- counted.
create or replace function public.consume_rate_limit(
  p_key text,
  p_max integer,
  p_window_ms integer
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_window interval := make_interval(secs => p_window_ms / 1000.0);
  v_now timestamptz;
  v_hits timestamptz[];
begin
  if p_max < 1 or p_window_ms < 1 then
    raise exception 'p_max and p_window_ms must be positive.';
  end if;

  -- The upsert locks this key's row, so simultaneous requests for the same key
  -- are counted one after another.
  insert into public.rate_limits as rl (key, expires_at)
  values (p_key, clock_timestamp() + v_window)
  on conflict (key) do update
    set expires_at = greatest(rl.expires_at, excluded.expires_at)
  returning rl.hits into v_hits;

  -- Read the clock after getting the lock, which may have taken a moment.
  v_now := clock_timestamp();

  select coalesce(array_agg(hit order by hit), '{}')
  into v_hits
  from unnest(v_hits) as hit
  where hit > v_now - v_window;

  if cardinality(v_hits) >= p_max then
    return greatest(
      1,
      ceil(extract(epoch from (v_hits[1] + v_window - v_now)) * 1000)
    )::integer;
  end if;

  update public.rate_limits
  set hits = v_hits || v_now,
      expires_at = v_now + v_window
  where key = p_key;

  -- Remove a few expired rows each time so the table stays small.
  delete from public.rate_limits
  where key in (
    select rl.key
    from public.rate_limits rl
    where rl.expires_at < v_now
    limit 50
    for update skip locked
  );

  return 0;
end;
$$;

-- Gives back the most recent request, for work that should not count.
create or replace function public.refund_rate_limit(p_key text)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.rate_limits
  set hits = hits[1:cardinality(hits) - 1]
  where key = p_key
    and cardinality(hits) > 0;
$$;

-- Functions are callable by everyone by default, so limit them to the server.
revoke all on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.refund_rate_limit(text) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;
grant execute on function public.refund_rate_limit(text) to service_role;

commit;

-- Make the new functions available through the API right away.
notify pgrst, 'reload schema';
