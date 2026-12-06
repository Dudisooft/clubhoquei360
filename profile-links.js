import {renderJersey} from './club-jersey-kit.js';
import {safeCrest} from './basic-roster.js';

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);

export function profileHref({club, team, person} = {}) {
  const params = new URLSearchParams();
  if (club) params.set('club', club);
  if (team) params.set('team', team);
  if (person) params.set('person', person);
  return './historial.html' + (params.size ? '?' + params : '');
}

export function profileLink(name, target, crest) {
  const logo = safeCrest(crest) ?? (['./igualada-crest.png', './manresa-crest.png'].includes(crest) ? crest : null);
  return entityLine(name,target,logo ? '<img src="' + escapeHtml(logo) + '" alt="" loading="lazy">' : '');
}

export function playerProfileLink(name,target,dorsal,kit){
  return entityLine(name,target,profileShirt(dorsal,kit));
}

export function profileShirt(dorsal,kit){
  return renderJersey(dorsal,kit);
}
function entityLine(name,target,icon){
  const contents=icon+'<span>'+escapeHtml(name)+'</span>';
  return target ? '<a class="profile-link" href="' + escapeHtml(profileHref(target)) + '">' + contents + '</a>' :
    '<span class="profile-link">' + contents + '</span>';
}
