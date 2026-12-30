-- Remove an old rate limiter that the app does not use.
--
-- The api_rate_limits table and check_rate_limit() function were added directly
-- to the live database in March 2026 and never saved in this repository. The app
-- uses public.rate_limits and consume_rate_limit() instead (see
-- 20261219010000_shared_rate_limits.sql), which only the server can call.
--
-- check_rate_limit() could be called by anyone with the public API key, and each
-- call could add a row, so it is removed rather than kept.
--
-- This permanently deletes the table. It held one row, from the day it was
-- created. Does nothing on a database that never had them.

begin;

drop function if exists public.check_rate_limit(text, text, integer, integer);
drop table if exists public.api_rate_limits;

commit;
