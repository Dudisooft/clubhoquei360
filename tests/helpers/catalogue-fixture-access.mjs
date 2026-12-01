// Synthetic metadata baseline for the local cross-PR transport only.
// No production migration, no writes granted. Real authorization still uses match_mode_access.
export async function installCatalogueFixtureReads(db){
 await db.exec(String.raw`
 create function app_private.fixture_calendar_can_read(p_group uuid,p_entry uuid,p_match uuid,p_competition uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.federation_matches fixture
  join public.federation_groups grouping on grouping.id=fixture.group_id
  left join public.federation_match_teams link on link.match_id=fixture.id
  where (p_group is null or fixture.group_id=p_group)
   and (p_entry is null or link.entry_id=p_entry)
   and (p_match is null or fixture.id=p_match)
   and (p_competition is null or grouping.competition_id=p_competition)
   and coalesce((public.match_mode_access(fixture.id,null::uuid)->>'read')::boolean,false)
 );
 $$;
 revoke all on function app_private.fixture_calendar_can_read(uuid,uuid,uuid,uuid) from public,anon,service_role;
 grant execute on function app_private.fixture_calendar_can_read(uuid,uuid,uuid,uuid) to authenticated;
 `);
 const predicates={
  federation_groups:'app_private.fixture_calendar_can_read(id,null,null,null)',
  federation_competitions:'app_private.fixture_calendar_can_read(null,null,null,id)',
  federation_team_entries:'app_private.fixture_calendar_can_read(null,id,null,competition_id)',
  federation_match_teams:'app_private.fixture_calendar_can_read(null,entry_id,match_id,null)',
  clubs:'exists(select 1 from public.federation_competitions c where c.club_id=clubs.id and app_private.fixture_calendar_can_read(null,null,null,c.id))'
 };
 for(const [table,predicate] of Object.entries(predicates)){
  await db.exec('alter table public.'+table+' enable row level security; grant select on public.'+table+' to authenticated; create policy fixture_scoped_calendar_read on public.'+table+' for select to authenticated using('+predicate+');');
 }
}
