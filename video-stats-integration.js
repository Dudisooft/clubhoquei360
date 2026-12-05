// C4's bookmark contract, shared by the existing StatsStore and PostgreSQL.
export function validateVideoBookmarkContract(bookmarks){
 const invalid=()=>Object.assign(new Error('Els marcadors de vídeo no són vàlids.'),{code:'22023'});
 if(!Array.isArray(bookmarks)||bookmarks.length>32)throw invalid();
 const seen=new Set();
 for(const mark of bookmarks){
  if(!mark||typeof mark!=='object'||Array.isArray(mark)||Object.keys(mark).length!==2||
   !Object.hasOwn(mark,'period')||!Object.hasOwn(mark,'ms')||
   !Number.isInteger(mark.period)||mark.period<1||mark.period>8||
   !Number.isInteger(mark.ms)||mark.ms<0||mark.ms>21600000)throw invalid();
  const key=mark.period+':'+mark.ms;
  if(seen.has(key))throw invalid();
  seen.add(key);
 }
 return bookmarks;
}

// Keep the analysis session, recovery copy and revision in the existing store.
// The video UI and live analytics can both open this same match-scoped adapter.
export class StatsStoreAnalyticsAdapter {
 constructor(store){this.store=store;}

 async loadSession(matchId,{uid=this.store.uid}={}){
  await this.store.open(matchId,uid);
  if(this.store.match!==matchId||this.store.uid!==uid||!this.store.access.read)return null;
  const local=this.store.localClock(),remote=this.store.session;
  const preferLocal=local&&(!remote||
   (local.serverRevision>=remote.revision&&Date.parse(local.savedAt)>Date.parse(remote.updated_at)));
  return {state:preferLocal?local.state:remote?.state,local,remote,preferLocal};
 }

 async saveVideoSessionState({clock}){
  if(!this.store.match||!this.store.access.read)throw Object.assign(Error('Sessió d’anàlisi no autoritzada.'),{code:'42501'});
  return this.store.saveSession(clock.snapshot());
 }

 recordEvent(event,expectedRevision=0){
  return this.store.enqueue(event,expectedRevision);
 }

 async correctEvent(event,patch,expectedRevision){
  const updated={...event,...patch};
  delete updated.mutation_id;
  await this.recordEvent(updated,expectedRevision);
  if(this.store.pending.some(item=>item.event.id===updated.id&&item.blocked)){
   throw Error(this.store.error||'Correcció pendent de revisar.');
  }
 }

 async prepareLocalRecovery(){
  const generation=this.store.generation;
  await this.store.refresh();
  if(this.store.generation!==generation||!await this.store.refreshSession())return null;
  const local=this.store.localClock();
  return {state:local?.state||this.store.session?.state,pendingPossession:local?.state?.pendingPossession};
 }
}
