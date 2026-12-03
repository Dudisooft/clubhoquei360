-- Store bookmarks in the existing operator session and under its revision lock.
do $$
declare definition text:=pg_get_functiondef('app_private.stats_save_session(uuid,jsonb,integer)'::regprocedure);
 marker constant text:=' perform pg_advisory_xact_lock(hashtextextended(''stats-session:''||p_match::text||uid::text,0));';
 state_marker constant text:='values(p_match,uid,p_state-''running'',1)';
begin
 if strpos(definition,marker)=0 or strpos(definition,state_marker)=0
 then raise exception 'Unexpected statistics session definition';end if;
 definition:=replace(definition,marker,$validation$
 if p_state ? 'videoBookmarks' then
  if jsonb_typeof(p_state->'videoBookmarks') is distinct from 'array' then
   raise exception 'Invalid video bookmarks' using errcode='22023';
  end if;
  if jsonb_array_length(p_state->'videoBookmarks')>32 or exists(
   select from jsonb_array_elements(p_state->'videoBookmarks') as b(item)
   where jsonb_typeof(item) is distinct from 'object' or
    case when jsonb_typeof(item)='object' then
     item-'period'-'ms'<>'{}'::jsonb or jsonb_typeof(item->'period') is distinct from 'number'
      or jsonb_typeof(item->'ms') is distinct from 'number'
      or not coalesce(item->>'period' ~ '^[1-8]$',false)
      or case when item->>'ms' ~ '^[0-9]{1,8}$' then (item->>'ms')::int>21600000 else true end
     else true end
  ) or exists(select from jsonb_array_elements(p_state->'videoBookmarks') as b(item)
   group by item having count(*)>1)
  then raise exception 'Invalid video bookmarks' using errcode='22023';end if;
 end if;
 $validation$||marker);
 execute replace(definition,state_marker,$state$
 values(p_match,uid,
  case when not (p_state ? 'videoBookmarks') and result.state ? 'videoBookmarks'
   then jsonb_set(p_state-'running','{videoBookmarks}',result.state->'videoBookmarks')
   else p_state-'running' end,1)
 $state$);
end $$;
