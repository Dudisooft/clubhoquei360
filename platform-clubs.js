import {clubDemos} from './club-skins.js';

const byId = id => document.getElementById(id);
const searchKey = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('ca').trim();
const search = byId('catalogSearch');
const picker = byId('catalogPicker');
const preview = byId('catalogPreview');
let entries = [];

function showSelection() {
 const entry = entries.find(item => item.key === picker.value);
 preview.replaceChildren();
 byId('catalogOpen').hidden = !entry;
 if (!entry) return;
 byId('catalogOpen').href = './dashboard.html?' + new URLSearchParams({
  vista: 'convocatories', [entry.demo ? 'demo' : 'club']: entry.id
 });
 byId('catalogOpen').textContent = entry.demo ? 'Obre la demo de convocatòries' : 'Obre les convocatòries';
 const descriptions = entry.demo
  ? [
   entry.municipality,
   entry.federation ? 'Registre al cens FCP de 2025 · ' + entry.federation.registration + ' · ' + entry.federation.discipline
    : 'Fitxa federativa pendent de revisar.',
   entry.pilotClubId ? 'La demo mostra partits del banc fictici del pilot.' : 'La demo s’obre sense equips ni partits.',
   entry.kit?.description,
   'La revisió inclou només la fitxa pública del club. La importació federativa encara no està disponible.'
  ]
  : ['Club donat d’alta al pilot.'];
 for (const description of descriptions.filter(Boolean)) {
  const paragraph = document.createElement('p');
  paragraph.textContent = description;
  preview.append(paragraph);
 }
 for (const [label, url] of [['Cens federatiu', entry.federation?.source], ['Escut publicat pel club', entry.skin?.source], ['Dossier d’equipacions', entry.kit?.source]]) {
  if (!url) continue;
  const source = document.createElement('a');
  source.href = url;
  source.textContent = label;
  const paragraph = document.createElement('p');
  paragraph.append(source);
  preview.append(paragraph);
 }
}

function showResults() {
 const previous = picker.value;
 const query = searchKey(search.value);
 const results = entries.filter(entry => searchKey(entry.name + ' ' + (entry.municipality || '')).includes(query));
 picker.replaceChildren(...results.map(entry => new Option(entry.name + (entry.demo ? ' · Demo' : ' · Actiu'), entry.key)));
 if (results.some(entry => entry.key === previous)) picker.value = previous;
 byId('catalogResults').textContent = results.length ? '' : 'Cap club coincideix amb la cerca.';
 showSelection();
}

export function renderPlatformCatalog(access, demoId) {
 const enabled = access?.global_admin === true;
 byId('platformCatalog').hidden = !enabled;
 entries = enabled ? [
  ...Object.entries(clubDemos).map(([id, entry]) => ({...entry, demo: true, id, key: 'demo:' + id})),
  ...(access.clubs || []).map(entry => ({...entry, key: 'club:' + entry.id}))
 ] : [];
 search.value = '';
 showResults();
 if (demoId && enabled) {
  picker.value = 'demo:' + demoId;
  showSelection();
 }
}

search.addEventListener('input', showResults);
picker.addEventListener('change', showSelection);
