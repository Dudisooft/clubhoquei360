// Adapted from the C4 coordination bridge. Only return links for the already
// reconciled club and team, and leave all changes for authorized manual review.
export function coordinationReviewLinks(clubId,fixture,observation){
 if(!clubId||fixture?.clubId!==clubId||fixture.id!==observation?.matchId||fixture.teamId!==observation.teamId)return null;
 const match='./partit-consulta.html?'+new URLSearchParams({club:clubId,catalogue:fixture.id});
 const impacts=observation.comparison?.changes?.some(change=>['starts_at','venue','status'].includes(change.field));
 return {match,callup:impacts?'./dashboard.html?'+new URLSearchParams({
  vista:'convocatories',club:clubId,partit:fixture.id,equip:fixture.teamId
 }):null};
}
