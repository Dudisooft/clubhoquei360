const census = 'https://www.fcpatinatge.cat/wp-content/uploads/2025/07/CENS-DEFINITIU-MODIFICAT-04-07-25.pdf';

export const clubDemos = {
 igualada: {
  name: 'Igualada Hoquei Club',
  municipality: 'Igualada',
  pilotClubId: '80000000-0000-4000-8000-000000000001',
  skin: {
   crest: './igualada-crest.png',
   source: 'https://www.igualadahc.com/wp-content/uploads/2022/08/logo_igualada-300x300.png',
   primary: '#183d7d',
   secondary: '#871835'
  }
 },
 manresa: {
  name: 'Club Patí Manresa',
  municipality: 'Manresa',
  pilotClubId: '80000000-0000-4000-8000-000000000002',
  federation: { registration: '04971', discipline: 'Hoquei sobre patins', source: census },
  kit: {
   description: 'Segona equipació 2025/26 · Samarreta gris fosc amb els pantalons i les mitgetes de la primera equipació.',
   source: 'https://infoclubpatimanresa.wordpress.com/wp-content/uploads/2026/01/dossier-informacions-generals-cp-manresa-2025-26.pdf#page=9'
  },
  skin: {
   crest: './manresa-crest.png',
   source: 'https://infoclubpatimanresa.wordpress.com/wp-content/uploads/2020/04/cropped-escut-cpm-icona-web.png',
   primary: '#f60707',
   secondary: '#e4e2e2'
  }
 },
 manlleu: {
  name: 'Club Patí Manlleu',
  municipality: 'Manlleu',
  federation: { registration: '01632', discipline: 'Hoquei sobre patins i patinatge artístic', source: census }
 }
};

const neutral = {primary: '#344054', secondary: '#475467'};

function luminance(hex) {
 const channels = hex.slice(1).match(/../g).map(channel => {
  const value = Number.parseInt(channel, 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
 });
 return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function foreground(background) {
 return (luminance(background) + 0.05) / 0.05 >= 4.5 ? '#000000' : '#ffffff';
}

export function applyClubSkin(style, skin = neutral) {
 style.setProperty('--brand', skin.primary);
 style.setProperty('--brand-ink', foreground(skin.primary));
 style.setProperty('--club-header', skin.secondary);
 style.setProperty('--club-header-ink', foreground(skin.secondary));
 // Links are used on white and on the shared pale page background.
 style.setProperty('--club-link', luminance(skin.primary) <= (luminance('#f1f5fa') + 0.05) / 4.5 - 0.05
  ? skin.primary : neutral.primary);
}
