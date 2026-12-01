begin read only;
with cases(label, federation, competition, own_team, rival, round) as (
 values ('Infantil D – Manlleu','FECAPA','4786','12413','11302','13'),
        ('SIMAR – Vic','RFEP','3575','3697','3727','5'),
        ('FEM11','FECAPA','4806','12422',null,null),
        ('FEM15','FECAPA','4802','12419',null,null),
        ('Júnior A','FECAPA','4782','12081',null,null)
), known as (
 select x.label,m.id,m.external_match_id,m.federation_start_at,m.fetched_at,
        m.raw_data->>'report_status' as report_status,m.home_score,m.away_score
 from cases x
 join public.federation_competitions c on c.federation=x.federation and c.external_competition_id=x.competition
 join public.clubs club on club.id=c.club_id and club.name='Igualada Hoquei Club'
 join public.federation_team_entries e on e.competition_id=c.id and e.external_team_id=x.own_team and e.club_team_id is not null
 join public.federation_groups g on g.competition_id=c.id
 join public.federation_matches m on m.group_id=g.id
 where (x.rival is null and exists(
  select from public.federation_match_teams mt where mt.match_id=m.id and mt.entry_id=e.id
 )) or (
  (regexp_match(m.round_label,'([0-9]+)[[:space:]]*$'))[1]=x.round and (
   (m.raw_data->>'home_team_id'=x.own_team and m.raw_data->>'away_team_id'=x.rival)
   or (m.raw_data->>'away_team_id'=x.own_team and m.raw_data->>'home_team_id'=x.rival)
  )
 )
), totals as (
 select k.*,
  (select count(*) from public.federation_match_lineups l where l.match_id=k.id) as lineup_rows,
  (select count(*) from public.federation_match_events v where v.match_id=k.id) as event_rows
 from known k
)
select x.label,x.federation,x.competition,x.own_team,count(t.id) as fixtures,
 count(t.external_match_id) as official_ids,count(t.home_score) as results,
 count(*) filter(where t.report_status='verified') as verified_reports,
 count(*) filter(where t.lineup_rows>0) as fixtures_with_lineups,
 coalesce(sum(t.lineup_rows),0) as lineup_rows,coalesce(sum(t.event_rows),0) as event_rows,
 max(t.fetched_at) as latest_local_source,
 case when x.rival is not null and count(t.id)=1 then min(t.external_match_id) end as target_official_id,
 case when x.rival is not null and count(t.id)=1 then min(t.federation_start_at) end as target_starts_at
from cases x left join totals t on t.label=x.label
group by x.label,x.federation,x.competition,x.own_team,x.rival order by x.label;
rollback;
