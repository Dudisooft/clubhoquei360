-- Club and match access is provisioned explicitly by administrators.
do $$
begin
  if to_regprocedure('public.pilot_claim_eduard_access()') is not null then
    revoke execute on function public.pilot_claim_eduard_access()
      from public, anon, authenticated;
  end if;
end
$$;
