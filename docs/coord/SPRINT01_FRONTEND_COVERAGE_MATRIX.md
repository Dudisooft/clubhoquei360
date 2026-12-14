# SPRINT01_FRONTEND_COVERAGE_MATRIX

| Àrea funcional | Fitxers principals | Cobertura multicategoria / multiclub | Estat Sprint 01 |
|---|---|---|---|
| **Inici i targetes de partit** | `match-cards.js`, `match-cards.css`, `club-dashboard.js` | Totes les categories (`OK Lliga` fins a `Minis`/`Escola`) i equips | Millorat (`4d5415a`) + verificat |
| **Jerarquia esportiva i etiquetes** | `sport-category-display.js` | 48 equips CSV (37 IHC + 11 Manresa) + `Okplata`, femenines, mixtes i 3r club sintètic | Millorat (`4d5415a`) + provat |
| **Vista setmanal de coordinació** | `dashboard.html`, `club-dashboard.js`, `callup-week.js` | Tots els equips autoritzats del club actiu | Millorat (`7966637`) + provat |
| **Excel d'esborrany i publicades** | `callup-xlsx.js`, `callup-xlsx-template.js`, `club-dashboard.js` | Exportació separada (`ESBORRANY` vs publicades) per a coordinació general | Verificat (`ed4f242` + confirmació UX) |
| **Convocatòries, selecció i dorsals** | `club-dashboard.js`, `callup-review.js`, `club-jersey-kit.js` | Titulars, reforços, conflictes d'horari/dorsal, 1a/2a/porter | Verificat (`sprint01-frontend-coverage.test.mjs`) |
| **Navegació i fitxes esportives** | `profile-links.js`, `match-navigation.js`, `partit-consulta.html` | Enllaços segurs per club, equip, jugador i consulta de partit | Verificat (CSP + links `verify.mjs`) |
| **Registre de partit i estadístiques** | `partit.html`, `base.html`, `avancat.html`, `estadistiques.html`, `historial.html` | CSP estricta (`script-src 'self'`), zero scripts inline i `touch-action` tàctil | Verificat (`verify.mjs` + CSP) |
| **Ergonomia mòbil / tauleta / PC** | `club-dashboard.css`, `match-cards.css`, `basic.css` | `390×844`, `768×1024`, `1440×900` sense desbordament horitzontal | Millorat + validat en Chromium |
