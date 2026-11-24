-- PostgREST exposes public. Invoker RPCs need schema lookup for their helpers.
GRANT USAGE ON SCHEMA app_private TO authenticated;
