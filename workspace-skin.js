import {profileHref} from './profile-links.js';
import {applyClubSkin,clubDemos} from './club-skins.js';

const root = document.documentElement;
const hex = value => /^#[0-9a-f]{6}$/i.test(value ?? '');
const normalize = name => String(name ?? '').normalize('NFD')
 .replace(/\p{Diacritic}/gu,'').trim().toLowerCase();
const known = new Map([
 ['igualada hc',clubDemos.igualada.skin],
 ['igualada hoquei club',clubDemos.igualada.skin],
 ['club pati manresa',clubDemos.manresa.skin]
]);

function renderIdentity(name, skin) {
 const identity = document.getElementById('workspaceIdentity');
 if (!identity) return;
 identity.replaceChildren();
 if (!name) return;
 const link = document.createElement('a');
 link.href = profileHref({club: skin.clubId});
 link.className = 'profile-link';
 identity.append(link);
 if (skin.crest) {
  const img = document.createElement('img');
  img.alt = '';
  img.src = skin.crest;
  img.addEventListener('error', () => { img.hidden = true; });
  link.append(img);
 }
 if (name) {
  const label = document.createElement('strong');
  label.textContent = name;
  link.append(label);
 }
}

export function applyWorkspaceSkin(name, metadata = {}) {
 const fallback = known.get(normalize(name));
 const skin = {
  clubId: metadata.club_id,
  primary: hex(metadata.primary_color) ? metadata.primary_color : fallback?.primary || '#344054',
  secondary: hex(metadata.header_color) ? metadata.header_color : fallback?.secondary || '#475467',
  crest: /^https:\/\//i.test(metadata.club_crest ?? '') ? metadata.club_crest : fallback?.crest || metadata.side_crest
 };
 applyClubSkin(root.style, skin);
 renderIdentity(name, skin);
 return skin;
}

if (!document.getElementById('clubName')) applyWorkspaceSkin('');
