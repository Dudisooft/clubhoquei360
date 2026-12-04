// Adapted from the C4 club search. The caller supplies its authorized catalogue.
const normalized=value=>String(value??'').normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

export function searchVisibleSportsRows(rows,query,describe){
 const term=normalized(query);
 if(!term)return rows;
 const tokens=term.split(' ');
 return rows.map(row=>{
  const [name,...context]=describe(row);
  const title=normalized(name);
  const text=normalized([name,...context].join(' '));
  const score=!tokens.every(token=>text.includes(token))?0:
   title===term?100:title.startsWith(term)?75:title.includes(term)?50:25;
  return {row,score};
 }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score).map(entry=>entry.row);
}
