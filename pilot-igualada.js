import {clubDemos} from './club-skins.js';

export const isIgualadaPilot = document.documentElement.dataset.pilot === 'igualada';
export const igualada = clubDemos.igualada;
const $ = id => document.getElementById(id);
const normalized = value => String(value ?? '').normalize('NFD')
 .replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
const localDate = value => new Intl.DateTimeFormat('ca-ES', {dateStyle:'short',timeZone:'Europe/Madrid'})
 .format(new Date(value));

export const isIgualadaName = name => ['igualada hc', 'igualada hoquei club'].includes(normalized(name));

export function pilotScope(access, fixtures, demo) {
 const ids = new Set([
  ...(access?.clubs || []).filter(c => isIgualadaName(c.name)).map(c => c.id),
  ...[...(access?.teams || []), ...fixtures].filter(row => isIgualadaName(row.club_name)).map(row => row.club_id)
 ].filter(id => id && id !== igualada.pilotClubId));
 if (demo || (!access?.global_admin && !ids.size)) return new Set([igualada.pilotClubId]);
 return ids;
}

function renderRows(id, rows, headerColumn) {
 $(id).replaceChildren(...rows.map(row => {
  const tr = document.createElement('tr');
  for (const [index, value] of row.entries()) {
   const header = index === headerColumn;
   const cell = document.createElement(header ? 'th' : 'td');
   if (header) cell.scope = 'row';
   cell.textContent = value || '—';
   tr.append(cell);
  }
  return tr;
 }));
}

async function loadSource(name) {
 const response = await fetch('./pilot/igualada-' + name);
 if (!response.ok) throw Error();
 return response.json();
}

let inventoryRequest;
export function showPilotInventory(show) {
 $('pilotOverview').hidden = !show;
 if (!show || inventoryRequest) return;
 const search = $('inventorySearch');
 inventoryRequest = loadSource('inventory').then(({entries, verifiedAt}) => {
  const render = () => {
   const query = normalized(search.value);
   const results = entries.filter(row => normalized(row.join(' ')).includes(query));
   $('inventorySummary').textContent = results.length + ' de ' + entries.length + ' inscripcions · Revisió del ' + localDate(verifiedAt);
   renderRows('inventoryRows', results, 0);
  };
  search.disabled = false;
  search.oninput = render;
  render();
 }).catch(() => {
  $('inventorySummary').textContent = 'No s’ha pogut carregar l’inventari. Recarrega la pàgina per tornar-ho a provar.';
  inventoryRequest = null;
 });
}

let calendarRequest;
export function showPilotCalendar(show) {
 $('pilotCalendar').hidden = !show;
 if (!show || calendarRequest) return;
 const picker = $('calendarCompetition');
 calendarRequest = loadSource('calendar').then(({competitions}) => {
  picker.replaceChildren(...competitions.map(({name,id}) => new Option(name,id)));
  const total = competitions.reduce((count, competition) => count + competition.fixtures.length, 0);
  const render = () => {
   const {id, verifiedAt, fixtures} = competitions.find(competition => competition.id === picker.value);
   $('calendarStatus').textContent = fixtures.length + ' de ' + total + ' partits · Instantània RFEP del ' + localDate(verifiedAt);
   const source = $('calendarSource');
   source.href = 'https://www.hockeypatines.fep.es/league/' + encodeURIComponent(id);
   source.hidden = false;
   renderRows('calendarRows', fixtures.map(({date,time,home,away,round,venue}) =>
    [[date,time].filter(Boolean).join(' · '), home + ' – ' + away, round, venue]), 1);
  };
  picker.disabled = false;
  picker.onchange = render;
  render();
 }).catch(() => {
  $('calendarStatus').textContent = 'No s’ha pogut carregar el calendari. Recarrega la pàgina per tornar-ho a provar.';
  calendarRequest = null;
 });
}
