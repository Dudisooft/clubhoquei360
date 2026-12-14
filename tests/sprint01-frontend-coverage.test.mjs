import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

import { categoryHierarchyRank, formatTeamLabel } from '../sport-category-display.js';
import { matchCards, newMatchCardState, handleMatchCards } from '../match-cards.js';
import { callupFixtureBucket, summarizeCallupWeek, filterCallupWeekByStatus } from '../callup-week.js';
import { scopeCallupFixtures } from '../callup-scope.js';
import { renderJersey } from '../club-jersey-kit.js';

const inventoryCsv = readFileSync(new URL('../docs/INVENTARI_CONVOCATORIES_2026_27.csv', import.meta.url), 'utf8')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(';'));

test('A01/A05: jerarquia esportiva universal ordena totes les categories (incloent Okplata, femenines, mixtes i 48 equips inventariats)', () => {
  const ordered = [
    'OK Lliga',
    'OK Lliga Femenina',
    'Okplata',
    'Nacional Catalana',
    '1a Catalana',
    '2a Catalana',
    '3a Catalana',
    'Sènior',
    'Júnior',
    'Juvenil',
    'Fem17',
    'Infantil',
    'Fem15',
    'Aleví',
    'Fem13',
    'Benjamí',
    'Fem11',
    'Prebenjamí',
    'Fem9',
    'Escola',
    'Minis'
  ];
  for (let i = 0; i < ordered.length - 1; i += 1) {
    assert.ok(
      categoryHierarchyRank(ordered[i]) <= categoryHierarchyRank(ordered[i + 1]),
      `${ordered[i]} (${categoryHierarchyRank(ordered[i])}) ha d'anar abans o igual que ${ordered[i + 1]} (${categoryHierarchyRank(ordered[i + 1])})`
    );
  }
  assert.ok(categoryHierarchyRank('Okplata') < categoryHierarchyRank('Nacional Catalana'));
  assert.ok(categoryHierarchyRank('OK Lliga') < categoryHierarchyRank('Okplata'));

  // Cobertura completa de tots els 48 equips del CSV (37 Igualada HC + 11 CP Manresa) + 3r club sintètic
  assert.equal(inventoryCsv.length, 48);
  const allTeams = [
    ...inventoryCsv.map(([, , , competition, , , variant]) => ({
      category: competition,
      name: [competition, variant].filter(Boolean).join(' ')
    })),
    { category: 'Benjamí Mixt', name: 'Benjamí Mixt A (Club Sintètic)' },
    { category: 'Okplata', name: 'Okplata (Club Sintètic)' }
  ];
  for (const team of allTeams) {
    const label = formatTeamLabel(team);
    assert.ok(label && label !== '—', `Etiqueta vàlida per a ${team.name}`);
    assert.ok(
      Number.isFinite(categoryHierarchyRank(team.category)),
      `Rang finit per a ${team.category}`
    );
  }
});

test('A01/A05: matchCards ordena selects jeràrquicament, evita duplicar categoria i mostra comptador accessible', () => {
  const entries = [
    { club_team_id: 't-ale', competition_id: 'c-ale', display_name: 'Aleví A' },
    { club_team_id: 't-okp', competition_id: 'c-okp', display_name: 'Okplata' },
    { club_team_id: 't-fem15', competition_id: 'c-fem15', display_name: 'Fem15 Or' },
    { club_team_id: 't-juv', competition_id: 'c-juv', display_name: 'Juvenil A' }
  ];
  const rows = [
    {
      id: 'm1',
      competition: 'Aleví Nivell A',
      category: 'Aleví',
      startsAt: '2026-12-20T10:00:00Z',
      scheduleStatus: 'scheduled',
      home: { name: 'Club Sintètic Aleví A', filterName: 'Aleví A', target: { club: 'c1', team: 't-ale' } },
      away: { name: 'Rival Aleví', target: null },
      href: './partit-consulta.html?catalogue=m1'
    },
    {
      id: 'm2',
      competition: 'Okplata',
      category: 'Okplata',
      startsAt: '2026-12-20T18:00:00Z',
      scheduleStatus: 'scheduled',
      home: { name: 'Club Sintètic Okplata', filterName: 'Okplata', target: { club: 'c1', team: 't-okp' } },
      away: { name: 'Rival Okplata', target: null },
      href: './partit-consulta.html?catalogue=m2'
    },
    {
      id: 'm3',
      competition: 'Fem15 Or',
      category: 'Fem15',
      startsAt: '2026-12-10T11:00:00Z',
      scheduleStatus: 'scheduled',
      home: { name: 'Club Sintètic Fem15', filterName: 'Fem15 Or', target: { club: 'c1', team: 't-fem15' } },
      away: { name: 'Rival Fem15', target: null },
      homeScore: 4,
      awayScore: 2,
      href: './partit-consulta.html?catalogue=m3'
    },
    {
      id: 'm4',
      competition: 'Preferent',
      category: 'Juvenil',
      startsAt: null,
      scheduleStatus: 'postponed',
      home: { name: 'Club Sintètic Juvenil A', filterName: 'Juvenil A', target: { club: 'c1', team: 't-juv' } },
      away: { name: 'Rival Juvenil', target: null },
      href: './partit-consulta.html?catalogue=m4'
    }
  ];
  assert.equal(entries.length, 4);

  const state = newMatchCardState();
  const html = matchCards(rows, { id: 'test-grid', state, scope: true });
  const { document } = parseHTML(html);

  const catOptions = [...document.querySelectorAll('select[data-match-scope="category"] option')]
    .map((o) => o.textContent)
    .slice(1);
  assert.deepEqual(catOptions, ['Okplata', 'Juvenil', 'Fem15', 'Aleví']);

  const teamOptions = [...document.querySelectorAll('select[data-match-scope="team"] option')]
    .map((o) => o.textContent)
    .slice(1);
  assert.deepEqual(teamOptions, ['Okplata', 'Juvenil A', 'Fem15 Or', 'Aleví A']);

  const contexts = [...document.querySelectorAll('.match-card-context')].map((el) => el.textContent);
  assert.ok(contexts.includes('Okplata'), 'No ha de duplicar Okplata · Okplata');
  assert.ok(contexts.includes('Preferent · Juvenil'));
  assert.equal(document.querySelector('.match-card-count')?.textContent, '4 partits');

  const playedBtn = document.querySelector('button[data-match-filter="played"]');
  assert.equal(handleMatchCards(playedBtn, 'test-grid', state), true);
  assert.equal(state.filter, 'played');
  const playedHtml = matchCards(rows, { id: 'test-grid', state, scope: true });
  const { document: playedDoc } = parseHTML(playedHtml);
  assert.equal(playedDoc.querySelector('.match-card-count')?.textContent, '1 partit');
});

test('A03/A04: resum setmanal, filtres per estat i abast multiclub/multicategoria sense dades creuades', () => {
  const clubA = 'club-a';
  const clubB = 'club-b';
  const clubC = 'club-c';
  const teams = new Map([
    ['t-a1', { club_id: clubA, team_name: 'Sènior A' }],
    ['t-a2', { club_id: clubA, team_name: 'Fem15' }],
    ['t-a3', { club_id: clubA, team_name: 'Benjamí B' }],
    ['t-a4', { club_id: clubA, team_name: 'Prebenjamí A' }],
    ['t-b1', { club_id: clubB, team_name: 'OK Lliga' }],
    ['t-c1', { club_id: clubC, team_name: 'Infantil Mixt' }]
  ]);
  const fixtures = [
    { fixture_id: 'f1', team_id: 't-a1', club_id: clubA, published: true, revision: 2 },
    { fixture_id: 'f2', team_id: 't-a2', club_id: clubA, published: false, revision: 1 },
    { fixture_id: 'f3', team_id: 't-a3', club_id: clubA, published: false, revision: 0 },
    { fixture_id: 'f4', team_id: 't-a4', club_id: clubA, published: true, revision: 3, pending_amendment: true },
    { fixture_id: 'f4', team_id: 't-a4', club_id: clubA, published: true, revision: 3, pending_amendment: true },
    { fixture_id: 'f5', team_id: 't-b1', club_id: clubB, published: false, revision: 1 },
    { fixture_id: 'f6', team_id: 't-c1', club_id: clubC, published: true, revision: 1 }
  ];

  const scopedA = scopeCallupFixtures(fixtures, teams, clubA);
  assert.equal(scopedA.length, 4);
  assert.equal(callupFixtureBucket(scopedA[0]), 'published');
  assert.equal(callupFixtureBucket(scopedA[1]), 'draft');
  assert.equal(callupFixtureBucket(scopedA[2]), 'pending');
  assert.equal(callupFixtureBucket(scopedA[3]), 'amendment');

  assert.deepEqual(summarizeCallupWeek(scopedA), {
    total: 4,
    published: 1,
    drafts: 1,
    pending: 1,
    amendments: 1
  });
  assert.equal(filterCallupWeekByStatus(scopedA, 'draft').length, 1);
  assert.equal(filterCallupWeekByStatus(scopedA, 'published').length, 1);
  assert.equal(filterCallupWeekByStatus(scopedA, 'pending').length, 1);
  assert.equal(filterCallupWeekByStatus(scopedA, 'all').length, 4);
});

test('A01/A05: samarretes minimalistes adapten 1, 2 i 3 xifres per a 1a, 2a equipació i porter', () => {
  for (const kit of ['first', 'second', 'goalkeeper']) {
    for (const dorsal of ['9', '14', '100']) {
      const svg = renderJersey(dorsal, kit);
      const { document } = parseHTML(svg);
      const text = document.querySelector('svg text');
      assert.ok(text);
      assert.equal(text.textContent, dorsal);
      const expectedSize = dorsal.length < 2 ? '78' : dorsal.length === 2 ? '74' : '54';
      assert.equal(text.getAttribute('font-size'), expectedSize);
      if (dorsal.length > 1) {
        assert.equal(text.getAttribute('textLength'), '46');
        assert.equal(text.getAttribute('lengthAdjust'), 'spacingAndGlyphs');
      }
    }
  }
});

test('A05: seguretat CSP (sense onclick= a les 8 pantalles i sense scripts inline a les pantalles CSP-strict)', () => {
  const strictPages = [
    'dashboard.html',
    'partit.html',
    'historial.html',
    'partit-consulta.html',
    'accept-lab-invitation.html'
  ];
  for (const page of [...strictPages, 'base.html', 'avancat.html', 'estadistiques.html', 'convocatoria.html']) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    assert.equal(/\sonclick\s*=/i.test(html), false, `${page} no pot contenir onclick=`);
    if (strictPages.includes(page)) {
      const { document } = parseHTML(html);
      for (const s of document.querySelectorAll('script')) {
        assert.ok(s.getAttribute('src'), `${page} ha de carregar tots els scripts amb src`);
        assert.equal(s.textContent.trim(), '', `${page} no pot contenir scripts inline`);
      }
    }
  }
});
