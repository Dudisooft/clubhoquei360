import test from 'node:test';
import assert from 'node:assert/strict';
import {applyClubSkin,clubDemos} from '../club-skins.js';

function luminance(hex) {
 const [r,g,b] = hex.slice(1).match(/../g).map(channel => {
  const component = parseInt(channel, 16) / 255;
  return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
 });
 return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(first, second) {
 const levels = [luminance(first), luminance(second)].sort((a,b) => b-a);
 return (levels[0] + 0.05) / (levels[1] + 0.05);
}

for (const [id, {skin}] of Object.entries(clubDemos)) {
 test(id + ' has at least 4.5:1 contrast on text, controls and links', () => {
  const css = new Map();
  applyClubSkin({setProperty: (name, value) => css.set(name, value)}, skin);
  for (const [first, second] of [
   [css.get('--brand'), css.get('--brand-ink')],
   [css.get('--club-header'), css.get('--club-header-ink')],
   [css.get('--club-link'), '#ffffff'],
   [css.get('--club-link'), '#f1f5fa']
  ]) assert.ok(contrast(first, second) >= 4.5, first + ' on ' + second);
 });
}
