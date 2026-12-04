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
