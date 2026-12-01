insert into auth.users(id,email) values
 ('a42304e6-8232-41a6-915e-d57039089a40','draft-admin@example.invalid'),
 ('a42304e6-8232-41a6-915e-d57039089a41','draft-outsider@example.invalid');
select set_config('test.club',(select club_id::text from public.teams order by club_id limit 1),true);
select set_config('test.other_club',(select club_id::text from public.teams where club_id::text<>current_setting('test.club') limit 1),true);
select set_config('test.team',(select id::text from public.teams where club_id::text=current_setting('test.club') limit 1),true);
select set_config('test.other_team',(select id::text from public.teams where club_id::text=current_setting('test.other_club') limit 1),true);
insert into public.club_memberships(club_id,user_id,role)
 values(current_setting('test.club')::uuid,'a42304e6-8232-41a6-915e-d57039089a40','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','a42304e6-8232-41a6-915e-d57039089a40',true);
do $$
declare club uuid := current_setting('test.club')::uuid;
 other_club uuid := current_setting('test.other_club')::uuid;
 team uuid := current_setting('test.team')::uuid;
 other_team uuid := current_setting('test.other_team')::uuid;
 response jsonb;
 draft uuid;
begin
 response := public.manage_club_invitation_drafts(club,'create','Recipient@example.invalid','delegate',team);
 draft := (response #>> '{drafts,0,id}')::uuid;
 if draft is null or response #>> '{drafts,0,status}' is distinct from 'pending' then raise exception 'Draft missing'; end if;
 response := public.manage_club_invitation_drafts(club,'create','recipient@example.invalid','delegate',team);
 if jsonb_array_length(response->'drafts')<>1 then raise exception 'Duplicate draft'; end if;
 begin
  perform public.manage_club_invitation_drafts(other_club,'list');
  raise exception 'Cross-club read accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.manage_club_invitation_drafts(other_club,'revoke',p_id=>draft);
  raise exception 'Cross-club revocation accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.manage_club_invitation_drafts(club,'create','other@example.invalid','delegate',other_team);
  raise exception 'Cross-club team accepted';
 exception when invalid_parameter_value then null; end;
 begin
  perform public.manage_club_invitation_drafts(club,'create','other@example.invalid','admin');
  raise exception 'Club administrator was able to assign admin';
 exception when invalid_parameter_value then null; end;
 response := public.manage_club_invitation_drafts(club,'revoke',p_id=>draft);
 if response #>> '{drafts,0,status}' is distinct from 'revoked' then raise exception 'Draft still active'; end if;
 perform set_config('request.jwt.claim.sub','a42304e6-8232-41a6-915e-d57039089a41',true);
 begin
  perform public.manage_club_invitation_drafts(club,'list');
  raise exception 'Unassigned account had access';
 exception when insufficient_privilege then null; end;
end $$;
