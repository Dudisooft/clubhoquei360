import {escapeHtml as esc, profileLink} from './profile-links.js';
import {categoryHierarchyRank} from './sport-category-display.js';

const sortHierarchy = (a, b) =>
  categoryHierarchyRank(a[1]) - categoryHierarchyRank(b[1]) ||
  a[1].localeCompare(b[1], 'ca', {numeric: true, sensitivity: 'base'});

const normContext = value =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();

const pageSize = 12;
const date = new Intl.DateTimeFormat('ca-ES', {dateStyle:'medium', timeZone:'Europe/Madrid'});
const dateTime = new Intl.DateTimeFormat('ca-ES', {dateStyle:'medium', timeStyle:'short', timeZone:'Europe/Madrid'});
const filters = [['all','Tots'], ['upcoming','Pròxims'], ['played','Disputats'], ['pending','Pendents']];
const timestamp = row => Date.parse(row.startsAt);
const unavailable = new Map([['postponed','Ajornat'],['suspended','Suspès'],['cancelled','Cancel·lat']]);

export function fixtureState(row, now = Date.now()) {
  if (unavailable.has(row.scheduleStatus)) return 'pending';
  if (Number.isFinite(timestamp(row)) && timestamp(row) > now) return 'upcoming';
  if ([row.homeScore,row.awayScore].every(score => score !== null && score !== undefined && score !== '')) return 'played';
  return 'pending';
}

export function matchCards(rows, {id, state, scope = false, empty = 'Cap partit amb aquests filtres.'}) {
  const categories = new Map(scope ? rows.filter(row => row.category).map(row => [row.category,row.category]) : []);
  if (!categories.has(state.category)) state.category = '';
  const categoryRows = rows.filter(row => !state.category || row.category === state.category);
  const teams = new Map();
  for (const row of categoryRows) {
    for (const side of [row.home,row.away]) {
      if (scope && side.target?.team) teams.set(side.target.team,side.filterName || side.name);
    }
  }
  if (!teams.has(state.team)) state.team = '';
  const selected = categoryRows.filter(row =>
    (state.filter === 'all' || fixtureState(row) === state.filter) &&
    (!state.team || [row.home.target?.team,row.away.target?.team].includes(state.team)));
  const picker = (key,label,all,options) => options.size ?
    '<label>'+label+'<select data-card-list="'+esc(id)+'" data-match-scope="'+key+'"><option value="">'+all+'</option>'+
    [...options].sort(sortHierarchy).map(([value,name]) =>
      '<option value="'+esc(value)+'"'+(state[key]===value?' selected':'')+'>'+esc(name)+'</option>').join('')+
    '</select></label>' : '';
  const sorted = selected.slice().sort((a,b) => {
    const upcoming = fixtureState(a) === 'upcoming', otherUpcoming = fixtureState(b) === 'upcoming';
    if (upcoming !== otherUpcoming) return upcoming ? -1 : 1;
    return ((timestamp(a) || 0) - (timestamp(b) || 0)) * (upcoming ? 1 : -1);
  });
  const visible = sorted.slice(0, state.limit || pageSize);
  const countText = sorted.length
    ? (visible.length < sorted.length ? `Mostrant ${visible.length} de ${sorted.length} partits` : `${sorted.length} ${sorted.length === 1 ? 'partit' : 'partits'}`)
    : '';
  return '<div class="match-card-list"><div class="match-card-filters" aria-label="Estat dels partits">' +
    filters.map(([filter,label]) => '<button type="button" data-card-list="'+esc(id)+'" data-match-filter="'+filter+
      '" aria-pressed="'+(state.filter===filter)+'">'+label+'</button>').join('') + '</div>' +
    (scope ? '<div class="match-card-scope">'+picker('category','Categoria','Totes les categories',categories)+
    picker('team','Equip','Tots els equips',teams)+'</div>' : '') +
    (countText ? '<p class="match-card-count" role="status">'+esc(countText)+'</p>' : '') +
    (visible.length ? '<div class="match-card-grid">' + visible.map(card).join('') + '</div>' : '<p>'+esc(empty)+'</p>') +
    (visible.length < sorted.length ? '<button type="button" class="match-card-more" data-card-list="'+esc(id)+
      '" data-match-more>Mostra més partits ('+visible.length+' de '+sorted.length+')</button>' : '') + '</div>';
}

export function newMatchCardState() {return {filter:'all',category:'',team:'',limit:pageSize};}

export function handleMatchCards(target, id, state) {
  const button = target.closest('button[data-card-list]');
  if (button?.dataset.cardList !== id) return false;
  if (button.hasAttribute('data-match-more')) state.limit += pageSize;
  else Object.assign(state, {filter:button.dataset.matchFilter,limit:pageSize});
  return true;
}

export function handleMatchCardScope(target,id,state,render) {
  const key = target.dataset?.matchScope;
  if (target.dataset?.cardList !== id || !['category','team'].includes(key)) return;
  state[key] = target.value;
  state.limit = pageSize;
  render();
}

function card(row) {
  const status = fixtureState(row), at = timestamp(row);
  const when = Number.isFinite(at) ? (status==='upcoming' ? dateTime : date).format(at) : 'Data pendent';
  const dateLabel = Number.isFinite(at) ? '<time datetime="'+esc(row.startsAt)+'">'+esc(when)+'</time>' : esc(when);
  const side = (team, score) => '<div class="match-card-side">'+profileLink(team.name,team.target,team.crest)+
    (status==='played' ? '<strong>'+esc(score)+'</strong>' : '')+'</div>';
  const action = row.href ? '<a href="'+esc(row.href)+'">'+esc(row.action || 'Consulta el partit')+' →</a>' :
    '<button type="button" data-choose-fixture="'+esc(row.id)+'">'+esc(row.action || 'Selecciona el partit')+' →</button>';
  const compNorm = normContext(row.competition);
  const catNorm = normContext(row.category);
  const contextParts = [row.competition, row.category && (!compNorm || !compNorm.includes(catNorm)) ? row.category : ''].filter(Boolean);
  return '<article class="match-card"><p class="match-card-context">'+esc(contextParts.join(' · '))+'</p>'+
    '<p class="match-card-date">'+dateLabel+(unavailable.has(row.scheduleStatus)?' · '+unavailable.get(row.scheduleStatus):
      row.scheduleStatus==='rescheduled'?' · Reprogramat':status==='pending'?' · Resultat pendent':'')+'</p>'+
    side(row.home,row.homeScore)+side(row.away,row.awayScore)+'<div class="match-card-action">'+action+'</div></article>';
}

export function catalogueCard(row, entries, href) {
  const {fixture, competition} = row;
  const side = name => {
    const teamId = row[name+'Team'];
    const entry = entries.find(e => e.club_team_id === teamId && e.competition_id === competition?.id);
    return {
      name: fixture[name+'_team'],
      filterName: entry?.display_name,
      crest: fixture.raw_data?.[name+'_crest'] || entry?.raw_data?.crest_url,
      target: teamId ? {club:competition?.club_id,team:teamId} : null
    };
  };
  return {
    id:fixture.id, competition:competition?.name || competition?.external_competition_id,
    category:competition?.category || row.category, startsAt:fixture.federation_start_at,scheduleStatus:fixture.schedule_status,
    home:side('home'), away:side('away'), homeScore:fixture.home_score, awayScore:fixture.away_score, href
  };
}
