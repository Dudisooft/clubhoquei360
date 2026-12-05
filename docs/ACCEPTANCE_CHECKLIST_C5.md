# Llista d’Acceptació Funcional — Cicle 5 (ClubHoquei360)

Document preparat per a la revisió del director sobre la instantània integrada `75580de`.
Distingeix estrictament entre les comprovacions estàtiques/sintètiques i les validacions que requereixen obligatòriament el servidor pilot real de Codex (`127.0.0.1:56382`) i el backend Supabase.

---

## Bloc A · Verificat en entorn independent (estàtic / DOM / sintètic)

> **Abast real d’aquesta revisió:** Inspecció estàtica dels fitxers HTML/JS/CSS principals i preparació de la suite automatitzada (`scripts/lib/c5-functional-auditor.mjs` i `tests/c5-functional-audit.test.mjs`). L’execució amb `node --test` queda pendent de llançar-se en l’entorn d’integració (en aquest cicle no s’ha executat `run_command`).

- [x] **Estructura dels 10 HTML principals inspeccionada**: `index.html`, `dashboard.html`, `historial.html`, `partit-consulta.html`, `convocatoria.html`, `partit.html`, `base.html`, `avancat.html`, `estadistiques.html`, `en-construccio.html`.
- [x] **Navegació relativa i compatibilitat amb subdirectoris**: Enllaços interns amb rutes relatives (`./...` o nom de fitxer) sense rutes arrel-relatives (`/`) que trenquin allotjament en subdirectoris.
- [x] **Redireccions heretades preservades**:
  - `index.html` → `./dashboard.html` (conservant query i hash).
  - `convocatoria.html` → `./dashboard.html?vista=convocatories` (mapejant `team`, `catalogue`, `club`).
  - `estadistiques.html` → `./avancat.html?view=stats` (eliminant `embedded`).
- [x] **Punts d’integració C4 presents al repositori**:
  - `sport-ui-integration.js` (`searchVisibleSportsRows`, `mountAuthorizedMatchHub`).
  - `import-coordination-integration.js` (`coordinationReviewLinks`).
  - `video-stats-integration.js` (`validateVideoBookmarkContract`, `StatsStoreAnalyticsAdapter`).
- [x] **Absència de missatgeria interna i accés de famílies**: Cap referència a xat intern, missatgeria interna ni portal/vista de famílies als HTML principals revisats.
- [x] **Identitat visual i tema fosc/clar (`dashboard-theme.js`, `club-theme.css`, `workspace-skin.js`)**: Presents directament o transitivament a `dashboard.html`, `historial.html`, `partit-consulta.html`, `partit.html`, `base.html` i `avancat.html`.
- [ ] **Execució automatitzada pendent**: Executar `node --test tests/c5-functional-audit.test.mjs` i `node scripts/verify.mjs` sobre la instantània integrada.

---

## Bloc B · Verificació obligatòria sobre backend real (`127.0.0.1:56382` / Supabase)

> **Important:** Cap prova amb mocks o dades sintètiques substitueix aquest bloc. Tots els punts següents s’han de validar contra el servidor real del pilot `56382` amb sessió autenticada i RLS activa.

### 1. Autenticació, permisos i navegació interconnectada
- [ ] **Accés intern (`dashboard.html`)**: Inici i tancament de sessió amb Supabase Auth; ocultació/visibilitat correcta de `#workspace`, `#rolePanel`, `#setupNav` i `#clubSetup` segons el rol real de l’usuari.
- [ ] **Navegació entre mòduls**: Salt fluid des de `dashboard.html` cap a `partit.html`, `partit-consulta.html`, `base.html`, `avancat.html`, `historial.html` i tornada conservant `club`, `equip` i paràmetres de partit.
- [ ] **Previsualització de rol (`#previewRole`)**: Confirmar al servidor que la vista previsualitzada mai no amplia permisos ni exposa equips no autoritzats.

### 2. Cercador global i Centre Esportiu (`historial.html`)
- [ ] **Cercador global (`#filter` / `searchVisibleSportsRows`)**: Cerca sense accents i multicamp per jugador, equip o partit sobre dades reals del club.
- [ ] **Pestanyes del Centre Esportiu**: `Club i categories`, `Resum`, `Partits`, `Equip i plantilla`, `Jugadors`, `Comparatives`, `Revisió postpartit` carreguen dades reals autoritzades i respecten els filtres de `Temporada`, `Categoria`, `Equip` i `Partit`.
- [ ] **Fitxes d’equip i jugador**: Visualització de plantilles, estadístiques acumulades i minuts reconstruïts (amb l’avís clar que són estimacions d’auditoria).

### 3. Calendaris, coordinació i convocatòries
- [ ] **Calendaris (`#pilotCalendar` i `#workspaceCalendar`)**: Càrrega de partits RFEP/FECAPA, avisos de canvis (`#calendarNotices`) i enllaços de revisió (`coordinationReviewLinks`) cap a `partit-consulta.html` i `dashboard.html?vista=convocatories`.
- [ ] **Convocatòries (`dashboard.html?vista=convocatories`)**: Vista setmanal (`#weeklyView`) i per equip (`#teamView`), navegació entre setmanes, selecció de jugadors/staff i diàleg de publicació (`#publication`).
- [ ] **Exportació XLSX (`#downloadCallupWeek`)**: Descàrrega real del llibre Excel setmanal amb format correcte i sense dades d’altres clubs.
- [ ] **Convocatòria WhatsApp (`partit-consulta.html`)**: Generació de text editable, selecció de pavelló/Google Maps i botó d’obertura a WhatsApp (comunicació externa, sense xat intern).

### 4. Centre de Partit, registre, estadístiques i recuperació de sessions
- [ ] **Selecció de partit (`partit.html`)**: Cerca per número d’acta (`#reportSearch`), jerarquia `Temporada → Competició → Equip → Partit` i obertura en Mode Base, Mode Avançat o Vídeo.
- [ ] **Consulta prèvia (`partit-consulta.html`)**: `mountAuthorizedMatchHub` mostra alineacions i incidències només quan l’acta és verificada i el club/partit estan autoritzats; activar el registre no duplica partits existents.
- [ ] **Registre en Mode Base (`base.html`)**: Selecció de participants, enregistrament d’incidències (gols, groga, blava, vermella, banqueta), reobertura local i sincronització amb Supabase.
- [ ] **Registre en Mode Avançat (`avancat.html`)**: Cinc titulars inicials, equipacions, cronòmetre principal i de sancions, temps morts, faltes d’equip, canvis de jugadors i finalització del partit.
- [ ] **Estadístiques i vídeo (`avancat.html?view=stats`, `video-stats-integration.js`)**: Validació de marcadors de vídeo (`validateVideoBookmarkContract`) i persistència real al backend.
- [ ] **Recuperació de sessions (`StatsStoreAnalyticsAdapter`)**: Recàrrega del navegador o pèrdua de connexió a mig partit; recuperació coherent comparant `localClock` vs `remote.revision` sense perdre esdeveniments.

### 5. Separació oficial vs interna
- [ ] **Dades federatives vs anotacions locals**: Confirmar a `base.html`, `avancat.html`, `partit-consulta.html` i `historial.html` que finalitzar un partit localment o desar estadístiques internes no altera mai les dades oficials RFEP/FECAPA i que tots dos blocs es mostren clarament diferenciats.

---

## Incidències detectades classificades per gravetat

### Crítica
- *Cap incidència crítica detectada en la inspecció estàtica dels 10 HTML principals.*

### Alta
- *Cap incidència alta detectada en la inspecció estàtica; pendent de validació funcional en viu contra `127.0.0.1:56382` i RLS de Supabase.*

### Mitjana
1. **Inconsistència visual a `en-construccio.html`**: Aquesta pàgina no carrega `club-theme.css`, `dashboard-theme.js` ni `workspace-skin.js` i utilitza un estil clar fix (`#f1f5fa`), trencant el tema fosc/clar i la identitat del club si s’obre un mòdul en construcció.
2. **Estat inicial estàtic i `inert` a `avancat.html`**: El `<main class="wrap" inert>` conté dades de mostra en cru (`IGUALADA RIGAT HC` vs `CERDANYOLA CCH`) i botons tècnics ocults (`#half`, `#toggleAssignments`) juntament amb un bloc `<style>` en línia molt extens (~55 KB). Cal confirmar al pilot `56382` que la hidratació JS elimina sempre el `inert` i substitueix les dades de mostra en tots els partits autoritzats.

### Baixa
1. **Càrrega transitiva d’identitat a `dashboard.html`**: `club-theme.css` s’importa dins `club-dashboard.css` i `workspace-skin.js` dins `club-dashboard.js`, en lloc de declarar-se explícitament al `<head>` com a `historial.html` o `partit-consulta.html`. Funciona correctament, però convé mantenir-ho present en futures auditories.
2. **Pàgines de redirecció (`index.html`, `convocatoria.html`, `estadistiques.html`)**: No apliquen `dashboard-theme.js`, fet que pot provocar un breu parpelleig clar abans de la redirecció immediata.

---

## Possibles conflictes amb Codex i bloquejos reals de publicació

### Possibles conflictes amb Codex
- **Aïllament de fitxers i ports**: L’auditoria de Cicle 5 s’ha mantingut dins el directori `scratch/c5-agent4/` sense modificar `clubhoquei360-ihc-integrated` ni interferir amb els ports `56382` / `56327` de Codex.
- **Coordinació amb `scripts/verify.mjs`**: Si s’incorpora `c5-functional-auditor.mjs` al repositori principal, cal decidir si les incidències de `en-construccio.html` passen a ser avisos informatius o requisit de compilació per no trencar la integració contínua de Codex.

### Bloquejos reals de publicació (Go / No-Go)
1. **Validació pendent sobre el pilot real `127.0.0.1:56382`**: Sense provar el Bloc B complet amb usuaris reals (directiu/coordinador/entrenador/estadístic) i Supabase actiu, no es pot donar l’acceptació funcional definitiva.
2. **Execució de proves de regressió i auditoria**: Cal executar `node scripts/verify.mjs` i `node --test tests/c5-functional-audit.test.mjs` després d’integrar qualsevol canvi.
3. **Dependències operatives del projecte (`AGENTS.md`)**: Segons el protocol del projecte, cal mantenir garantida la còpia productiva recuperable (restore PostgreSQL pendent de validació al portàtil) i autorització específica del director abans de qualsevol desplegament o fusió a la branca principal.
