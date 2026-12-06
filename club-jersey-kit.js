const bodies = {
 first: 'M36 22 48 16H72L84 22 108 42 96 60 86 50V106H34V50L24 60 12 42Z',
 second: 'M36 22 48 16H72L84 22 108 42 96 60 86 50V106H34V50L24 60 12 42Z',
 goalkeeper: 'M36 22 48 16H72L84 22 108 42 114 82 98 86 90 52 88 106H32L30 52 22 86 6 82 12 42Z'
};
const accents = {
 first: 'M34 24H54V106H34Z',
 second: 'M34 42H86V52H34Z',
 goalkeeper: 'M35 30 85 52V64L35 42Z'
};
const escapeText = value => value.replace(/[&<>]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;'})[char]);

export function renderJersey(dorsal, kit = 'first') {
 const type = Object.hasOwn(bodies, kit) ? kit : 'first';
 const number = String(dorsal ?? '').trim().replace(/^#/, '');
 const length = Array.from(number).length;
 const size = length < 2 ? 78 : length === 2 ? 74 : 54;
 const fit = length > 1 ? ' textLength="46" lengthAdjust="spacingAndGlyphs"' : '';
 return `<svg class="profile-shirt profile-shirt--${type}" viewBox="0 0 120 116" aria-hidden="true" focusable="false">
  <path class="jersey-body" d="${bodies[type]}"/>
  <path class="jersey-accent" d="${accents[type]}"/>
  <path class="jersey-collar" d="M48 16Q60 28 72 16" fill="none" stroke-width="3.2" stroke-linecap="round"/>
  ${number ? `<text x="60" y="66" text-anchor="middle" dominant-baseline="central" font-size="${size}"${fit}>${escapeText(number)}</text>` : ''}
 </svg>`;
}
