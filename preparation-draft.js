export function preparationDraft(db, mode) {
 let match = null;
 let revision = 0;
 let loaded = false;
 return {
  async open(id) {
   match = id;
   revision = 0;
   loaded = false;
   const result = await db.rpc('match_preparation_draft', {p_match:id,p_mode:mode});
   if (result.error) throw Error(result.error.message);
   if (match !== id) return null;
   revision = result.data?.revision ?? 0;
   loaded = true;
   return result.data?.selection ?? null;
  },
  async save(selection) {
   if (!match || !loaded) throw Error('Torna a obrir el partit per recuperar el provisional.');
   const id = match;
   const result = await db.rpc('match_preparation_draft', {p_match:id,p_mode:mode,p_revision:revision,p_selection:selection});
   if (result.error) {
    if (result.error.code==='40001') loaded=false;
    throw Error(result.error.message);
   }
   if (match===id) revision = result.data.revision;
  },
  reset() {match=null;loaded=false;}
 };
}
