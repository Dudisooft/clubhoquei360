# Integració de la imatge de l’Igualada en ClubHoquei360

URL de treball: http://127.0.0.1:56382/. Branca local: `ops/ihc-integrated`. Comparadors preservats: pilot WSL `56380`, redisseny `56381`, worktree de jerarquia i worktree de revisió de la PR #54.

S’ha comparat `6931868` (referència local de la PR #54), `383cb48` (jerarquia incorporada al pilot), `60f6255` (pilot operatiu) i `4e49e16` (redisseny). També s’han revisat els canvis pendents dels worktrees WSL, IHC i jerarquia, el catàleg i la repetició local a `ClubHoquei360`, i l’assaig de reconciliació de `release-selector-20261114` (`287ab95`). Les integracions d’aquest canvi parteixen de la branca IHC i reincorporen les entrades i la configuració del pilot funcional. Les còpies anteriors i les dades locals s’han conservat al seu lloc.

## Matriu

| Àmbit | Abans · 56380 / PR #54 | Ara · 56381 | Recuperat · 56382 | Pendent |
| --- | --- | --- | --- | --- |
| Superadministració | Alta CSV de clubs, previsualització dins dels permisos existents, diagnòstic a Historial | Portada i inventari; el filtre del pilot desactiva l’alta i la portada tapa el contingut operatiu | Configuració i navegació compartides, amb inventari cercable de 38 inscripcions i accés al Centre de dades | Validar un compte operatiu autoritzat i el diagnòstic amb dades reals |
| Administració de club | Imports CSV de temporades i equips del seu club | Abast restringit per la selecció rígida de l’Igualada | Abast del backend i importació existents; els comptes multiclub poden seleccionar el club accessible | Pantalla d’altes/baixes d’afiliacions, que ja constava pendent. Cal una afiliació real de prova per validar el recorregut amb dades |
| Coordinació general | Tasques, setmana/equip, preparació, repàs, aprovació/publicació i recepcions. Assignació per categoria via RPC | Motor present; la portada oculta tasques i el filtre pot deixar equips fora | Tasques al tauler, mateix circuit i mateixa RPC; ús de dades autoritzades | Gestió visual d’assignacions per categoria i prova amb una convocatòria real del club |
| Coordinació de secció | Plantilles i preferències dels equips assignats, reforços i propostes | Motor present però subjecte al filtre del pilot | Mateix àmbit, accions i persistència | Validar plantilles, assignacions i elegibilitat reals de l’Igualada |
| Entrenadors | Plantilla pròpia i sol·licitud de reforç amb motiu i seguiment | Motor present; l’accés visual pot dependre de dades de prova | Recuperat al detall d’un partit autoritzat | Validar amb plantilla real |
| Delegats | Publicacions per equip, recepció per revisió i WhatsApp logístic | Motor present; la mostra de consulta és una ruta separada | Circuit habitual amb les accions del rol i confirmació per revisió, sota el mateix tema | Validar amb una publicació real |
| Club, equips, jugadors, fitxes, competicions | Centre de dades: categories, fitxes, plantilla, classificació, comparatives i historial. El catàleg antic tenia un magatzem local propi | Historial desconnectat del menú; Equips apuntava a «En construcció» | Entrades a les pestanyes reals del Centre de dades i selector jeràrquic, amb tema compartit | Enllaçar el catàleg/actes verificats del magatzem antic amb els identificadors i permisos del PostgreSQL del pilot. Les inscripcions no acrediten plantilles completes |
| Partits, directe i diferit | Selector per temporada/competició/equip/partit, consulta, Base, Avançat i vídeo quan la capacitat del partit ho permet | Fitxers existents, però selectores i part dels enllaços s’amaguen | Selector i accés de sessió al menú. Base, Consulta, Avançat, historial i estadístiques mantenen les rutes i el context | El registre SIMAR–Vic i les anotacions en diferit es conserven al magatzem PGlite anterior. Cal reconciliar-lo amb el PostgreSQL del pilot abans de reobrir aquell registre des d’aquesta URL |
| Estadístiques i historial | Incidències, revisió postpartit, comparatives i estadístiques del Centre de partit | Rutes presents, fora del menú local | Accés des del tauler, tema fosc/clar persistent, consulta compatible amb el pilot sense `clubs.short_name` | L’historial real només apareixerà amb partits i permisos presents al pilot |
| Calendari FECAPA/RFEP | Adaptadors, catàleg i selector existents. Les còpies de novembre tenen cobertura diferent | 54 partits RFEP de consulta i 38 inscripcions; sincronització amagada pel pilot | Instantànies verificades mantingudes com a consulta. Es recupera la petició de sincronització si l’equip i el rol l’admeten | Cobertura completa FECAPA; sincronització externa i importació de plantilles al pilot. La instantània RFEP és del 10/11, i els 54 partits corresponen a tres competicions |
| Tasques i altres mòduls | Tasques derivades de convocatòries. Hi havia enllaços a pantalles en construcció de Tasques, Entrenaments, Documents i Coordinació | Enllaços amagats | «Tasques» obre les tasques reals del tauler quan hi ha equips operatius. Les accions de coordinació són dins Convocatòries | Mòduls independents que ja estaven pendents |
| Supabase i dades | Pilot WSL amb PostgreSQL REST/Auth local i dades de proves. Catàleg i repetició anteriors amb altres bases locals | Mateixa base local i endpoint de mostra | Mateixa sessió i RPC per a tots els mòduls; no se serveix l’endpoint de mostra i el catàleg visible exclou els IDs del banc WSL | Les dades, les migracions i els workers productius poden diferir. El pilot no executa les Edge Functions productives. No s’ha modificat producció |

## Dades i permisos

Les instantànies de l’Igualada són consultables a través del mateix tauler. Són dades de referència federativa. L’àmbit esportiu, la persistència i totes les escriptures continuen passant per les mateixes RPC, RLS i afiliacions. El tema es basa en el club accessible triat i en la configuració visual disponible. La preferència clar/fosc és del navegador.

L’exclusió dels IDs coneguts del banc de proves és un filtre de presentació en aquest pilot, sense modificar files, afiliacions ni polítiques. El banc de proves original es conserva i està identificat en les proves. Les evidències de Chrome amb els rols de prova verifiquen la interfície i els límits d’accés. No equivalen a validar comptes o documents reals del club.

## Represa

Amb GoTrue/PostgREST del pilot ja actius, des d’aquest worktree a Windows:

```powershell
wsl -u root -e env CH360_STAGING_WORK=/root/clubhoquei360-pilot/state CH360_PILOT_WEB_PORT=56382 /root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin/node scripts/wsl-pilot-web.mjs
```

Aquesta ordre només inicia el servidor local de presentació. No executa el provisionament de dades, les migracions ni el desplegament.

## Verificació

- Node i PostgreSQL de proves: 340 proves superades.
- Chrome: 112 regressions de la passada inicial i les 7 que fallaven pel valor nul del tema superades en reexecutar-les després de la correcció. La darrera passada dirigida de convocatòries i navegació ha superat 24 proves.
- `node scripts/verify-ihc-integrated.mjs`: Chrome amb GoTrue i PostgREST de 56382, cinc rols del banc, verificació de l’inventari i del calendari, l’accés a l’historial i al selector, els temes entre pàgines i el disseny de 390 px.
- `scripts/wsl-pilot-smoke.mjs` contra 56382: reforç, proposta, publicació i recepció amb comptes de prova, denegacions entre rols i clubs i neteja del partit temporal.
- Compilació estàtica i verificació de sintaxi, identificadors i enllaços relatius.

Les captures locals són a `work/ihc-*.png`. L’administració del club es manté a través de les capacitats del backend, però el banc GoTrue d’aquest port no disposa d’un compte d’administració de club amb dades reals per a un recorregut autenticat complet.
