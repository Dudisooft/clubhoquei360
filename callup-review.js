// Link only stable federation IDs. Names and shirt numbers are display data.
export function callupSaveError(error){
 if(error.code==='42501')return 'El servidor no autoritza aquesta acció amb el rol actiu.';
 if(error.code==='40001')return 'La convocatòria ha canviat. Torna-la a obrir i revisa la versió actual abans de desar.';
 return error.message||'No s’ha pogut desar la convocatòria.';
}

export function compareCallup(official,players){
 const internalIds=new Set(players.map(p=>p.catalogue_player_id).filter(Boolean));
 const officialIds=new Set(official.map(p=>p.catalogue_player_id).filter(Boolean));
 const uncertain=officialIds.size!==official.length||internalIds.size!==players.length;
 const onlyOfficial=official.filter(p=>p.catalogue_player_id&&!internalIds.has(p.catalogue_player_id));
 const onlyInternal=players.filter(p=>p.catalogue_player_id&&!officialIds.has(p.catalogue_player_id));
 const shirts=new Map(official.filter(p=>p.catalogue_player_id).map(p=>[p.catalogue_player_id,p.dorsal]));
 const differentShirts=players.filter(p=>{
  if(official.filter(row=>row.catalogue_player_id===p.catalogue_player_id).length!==1)return false;
  const dorsal=shirts.get(p.catalogue_player_id);
  return dorsal!=null&&p.dorsal!=null&&String(dorsal)!==String(p.dorsal);
 });
 return {uncertain,onlyOfficial,onlyInternal,differentShirts};
}

export function selectedDorsalConflicts(players){
 const byDorsal=new Map();
 for(const player of players){
  const dorsal=String(player.dorsal??'').trim();
  if(!dorsal)continue;
  const key=/^\d+$/.test(dorsal)?dorsal.replace(/^0+(?=\d)/,''):dorsal.toUpperCase();
  if(!byDorsal.has(key))byDorsal.set(key,[]);
  byDorsal.get(key).push(player);
 }
 return [...byDorsal].filter(([,entries])=>entries.length>1);
}
