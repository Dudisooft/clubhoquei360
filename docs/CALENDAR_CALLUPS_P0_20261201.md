# Estat vigent (01/12/2026, candidata completada)

Vegeu [resultat final verificat](P0_FINAL_CANDIDATE_20261201.md). PR55:377 Node/124 Chromium i dos scripts complets PASS. Maps patch APLICAT. Comparador existent recuperat de17e7188; b2f3183 local encara no accessible. OAuth propi i alternativa manual integrats, consentiment real pendent. La correcció Manlleu està AUTORITZADA però NO executada per manca de sessió Auth legítima. Nova migració i publicació pendents d'autorització. Les entrades següents són històriques i no revoquen aquesta autorització ni descriuen el runtime actual.

---

# P0 — calendari i convocatòries fiables (01/12/2026)

## Incidència oberta — NO declarar resolta

El partit existent és `858d9c6a-27a6-f7f6-9d68-8ac6f213347e`, FECAPA 4786, grup 4920, jornada 13, Manlleu A 11302 / IHC D 12413. Codi d'acta federativa: nul, no inventar-lo.
Producció llegida el 01/12: data oficial 19/12/2026 13:45 Europe/Madrid, pavelló nul, revisió manual 0.

El full de coordinació real s'ha llegit mitjançant el connector autenticat autoritzat, **sense escriptures**:
- Document [IHC Convocatòries 26-27](https://docs.google.com/spreadsheets/d/1JYZO7Tah3ntN7WxBAUFh13eAn0wg5syhWozzcB-3wFU/edit).
- Pestanya `5-6 Des`, sheetId `996901646`.
- El primer bloc és a files 3/4/5; Infantil D és al segon bloc, files **21/22/23**.
- B21: Infantil D; B22: Manlleu - IHC; B23: Div 20,30h.
- Amb la setmana 5–6/12 i temporada 2026/27, correspon al divendres **04/12/2026 20:30**.
- HoqueiHub 94335 corrobora 04/12 20:30 i diu PISTA MANLLEU. És font complementària, no prova d'una acta FECAPA.
- El Drive no acredita una ubicació ni Maps verificats ni una aprovació expressa de dimecres al vespre. La dada és evidència interna de coordinació, no confirmació federativa automàtica.

Només s'han llegit capçaleres i les files de partit/hora: A3:AA5 i A21:T23; cerca acotada del títol Infantil D. No s'han importat jugadors, noms de menors, dorsals ni fitxes federatives. No s'han modificat Drive, permisos o visibilitat.

## Backend RC2 ja instal·lat

Ledger productiu 53 versions inclou 20261130150000 i 20261130150100. 8 taules RLS, 20 cossos de funció coincidents amb 675abc1, trigger actiu, dues claus úniques parcials vàlides i FK/PK validades. Clients sense DML privat, ingesta només de servei. TRUNCATE de client: zero. No reaplicar aquestes migracions.
Pavellons, assignacions, revisions i observacions encara a zero en la lectura. Fonts i cadències automàtiques deshabilitades.

## Correcció immediata preparada, NO executada

[MANLLEU_CORRECTION.json](../ops/calendar-p0/MANLLEU_CORRECTION.json) identifica la fila i el payload per `match_calendar_correct`. Revalidar identitat i revisió abans d'aplicar. Canvia només la data efectiva/estat de reprogramació, amb motiu i font del club; conserva la data federativa antiga i l'historial mitjançant el mecanisme existent. No inclou pavelló inventat ni duplica el partit.

**Falta autorització productiva específica.** No s'ha cridat cap RPC mutatiu real. Després, validar ubicació/Maps, revisió de convocatòria i confirmació explícita per responsables. No presentar el canvi com federatiu.

## Candidata P0 — protecció abans de copiar

- Guard compartit `calendar-reliability.js` als dos generadors WhatsApp, mateixa aplicació.
- Cinc estats visibles: pendent, confirmat per coordinació, confirmat federativament, discrepància, canvi posterior a confirmació.
- Esborrany editable sempre disponible; còpia i obertura de WhatsApp bloquejades si falta suport del servidor, hi ha discrepància/revisió pendent o falten hora/ubicació verificades.
- Relectura GET autenticada immediatament abans de copiar/obrir. Comprova que els camps i el text editable encara concorden amb la data, hora, pavelló i Maps confirmats.
- Confirmació explícita de coordinació preparada a la fitxa de partit. No converteix fonts internes en federatives.
- Canvis posteriors deixen la confirmació pendent de revisió; es conserva l'historial i no s'envien missatges.
- Conserva la plantilla de WhatsApp existent. Un usuari pot copiar text manualment fora del botó: el guard és protecció del circuit de l'aplicació, no DRM.

`supabase/migrations/20261201085720_calendar_reliability_p0.sql` és la migració candidata revisable, no aplicada. Afegeix confirmacions històriques i tres RPC amb comprovacions de permisos existents; reutilitza calendar_match_state/calendar_observations. El nom s'ha generat amb Supabase CLI en CI (run 46611693992). No s'ha inventat el timestamp ni editat SQL ja aplicat. La candidata queda pendent de proves/revisió i autorització productiva.

## Integració de lectura de calendari

`calendar-source-reader.js` proporciona:
- Configuració per club, temporada, document, blocs de tres files i correspondències d'equips.
- Identificació exacta i única amb IDs i etiquetes/àlies revisats del catàleg; cap coincidència aproximada promoguda.
- Pestanyes noves, capçaleres canviades, empremta de dades modificades i procedència amb pestanya/cel·les.
- Cel·la buida o NO PARTIT no equival a cancel·lació.
- Conversió explícita Europe/Madrid, temporada i hores ambigües rebutjades.
- Lector OAuth propi GET-only limitat al document autoritzat; requereix credencials de la integració, mai tokens de ChatGPT.
- Alternativa manual només amb els tres rengles configurats, mateix parser i validació de club/temporada; rebutja exports amb files personals addicionals.
- Cadències configurables més intenses des de dimecres al vespre i cap de setmana; **cap planificador activat**.

El connector de desenvolupament té accés al document. Això **no concedeix** accés automàtic al runtime de l'aplicació. Encara cal configurar OAuth de lectura propi o utilitzar l'exportació manual autoritzada.

## Comparador b2f3183

La consulta directa a GitHub retorna 422 i la cerca de commits no el localitza. L'executor Cloud ha fallat abans de poder inspeccionar objectes locals; no s'ha accedit al portàtil. No s'afirma que el comparador no existeixi localment.
L'adaptador accepta el comparador revisat com a dependència. Si manca, marca `comparator_unavailable`; no se n'ha creat silenciosament un substitut ni s'accepten resultats aproximats. La reconciliació final amb b2f3183 continua pendent de recuperar-ne el codi.

## Proves i límits

Proves dirigides preparades per política, permisos SQL/PGlite, dates, múltiples equips, altres clubs/temporades, cel·les buides, DST, dos clients i textos editats. Proves Chromium a 390/820/1440 amb RPC fictícies explícites.
Les comprovacions natives s'executen a la CI existent perquè el Cloud local ha fallat. No són Auth productiu ni validació física del mòbil de l'usuari. Resultat de CI: pendent al primer checkpoint, s'actualitzarà sense atribuir resultats antics al nou codi.
No s'han repetit backups/restauracions. No hi ha desplegament ni dades productives modificades.

## Criteri de tancament

1. Recuperar/adaptar b2f3183 i completar les comprovacions dirigides.
2. Versionar/validar el SQL P0, revisar la candidata i obtenir autorització d'aplicació.
3. Aplicar autoritzadament la correcció del partit existent, verificar font interna, ubicació/Maps i confirmació.
4. Publicar només després d'autorització; comprovar calendari i WhatsApp amb **04/12/2026 20:30** i lectura independent des de mòbil/tauleta/ordinador.
Fins llavors: **INCIDÈNCIA NO RESOLTA**. No convidar delegats reals al circuit nou.

## Ampliació verificada i resultat intermedi de CI

35 capçaleres / 35 equips vinculats amb IDs del catàleg productiu, contrastant federació, competició i equip extern de l'inventari existent. Configuració revisable a ops/calendar-p0/club-source.example.json. No és una importació de partits ni acredita totes les correspondències de rivals. Minis queda sense mapping; Igualada Rigat HC és al catàleg però absent d'aquests blocs del full.

El parser ha processat les cel·les reals llegides amb el connector i ha extret una observació per al UUID existent: 2026-12-04T19:30:00Z (20:30 Madrid). Comparació final marcada comparator_unavailable perquè b2f3183 no està recuperat. Cap escriptura productiva.

La primera CI de 9e7deff va superar 365 Node, estàtica/build i regressions PostgreSQL existents, però la passada completa Chromium va acabar amb 91 PASS / 32 FAIL (run 46611550610). No es presenta com a candidata verda. Causes identificades: espera insuficient abans de completar la relectura asíncrona; selector de status ambigu; fixtures antigues de Dashboard que no implementen db.from per clubs/equips, ja requerit pel codi base RC2 abans d'aquesta PR. Es corregeixen els casos dirigits P0/delegat; resten regressions de contractes antics fora del grup dirigit. No s'ha canviat producció per fer passar tests.

El nou SQL conserva confirmacions històriques per revisió i marca d'evidència. Definidors privats, wrappers públics invoker, sense EXECUTE anònim. El flux existent d'avisos incorpora evidències de font que encara no hagin modificat la data efectiva.


## Validació dirigida del checkpoint 92c47ff

CI [46615833158](https://github.com/Dudisooft/clubhoquei360/actions/runs/46615833158), codi `92c47ffb80712045f32a6f81051570232d722e70`:
- 367/367 proves Node superades; inclou migracions reals executades a PGlite i el nou flux d'evidència, confirmació, canvi posterior i denegació entre clubs.
- Comprovació estàtica correcta (72 HTML/JS/CSS comprovats); build GitHub Pages correcte (74 fitxers desplegables).
- Regressions natives PostgreSQL 17 existents correctes. Aquest script no acredita que el nou flux P0 s'hagi provat amb Auth real.
- 11/11 Chromium dirigides correctes: tres amplades P0, set recorreguts delegat/predictius i recàrrega compartida de Maps.
- Fallada de delimitadors SQL de la primera versió corregida abans d'aquests resultats.
- Els RPC/porta-retalls dels recorreguts Chromium són dobles explícits. Dos contextos independents comparteixen un backend fictici; no és una prova de persistència productiva ni física de tres dispositius.
- La passada dirigida va ometre la suite Chromium completa i la integració històrica entre PR; **no valida tota la regressió**. Es restaura el workflow complet original a la candidata perquè aquests controls continuïn sent obligatoris. Les fallades de la primera passada completa continuen obertes fins a evidència contrària.

### Desplegament: ordre i condicions d'aturada

1. Revisar aquesta PR #55 contra RC2; recuperar el comparador b2f3183 i completar els contractes de proves de navegador pendents.
2. Verificar una font de pavelló/Maps i l'autorització explícita dels responsables. El full només acredita data i hora.
3. Amb autorització separada, aplicar la migració P0 versionada; no reaplicar les dues RC2 ja instal·lades. Aturar si falta qualsevol dependència, permís o coincideix un nom existent.
4. Amb una sessió Auth legítima autoritzada i autorització de canvi productiu, rellegir revisió i identitat del partit i executar només el payload preparat. No simular identitats amb capçaleres ni set_config des d'una connexió administrativa.
5. Rellegir oficial/effective/historial, revisar convocatòries afectades, confirmar coordinació explícitament i verificar Maps.
6. Publicar només amb autorització expressa i controls complets satisfets. Verificar des de sessions/dispositius independents que calendari i WhatsApp coincideixen.
7. Si la nova lectura RPC no existeix o falla, la candidata manté la còpia definitiva bloquejada; l'esborrany continua disponible. Per revertir codi usar el checkpoint frontend anterior; no eliminar la taula d'historial ni restaurar dades a cegues.

**No desplegar encara.** La correcció del partit, la migració P0, l'OAuth del runtime i la publicació no s'han executat. Fonts/cadències continuen inactives. No s'ha alterat cap dada de Supabase ni el document del club.


## Resultat final recuperat per a l'informe del 01/12/2026

Runtime c92fc6e; CI46620152193: **367 Node / 123 Chromium / check / build PASS**. El workflow falla després al script d'integració addicional verify-match-mode-integration.mjs:22 amb «Table not in local fixture». El segon script no s'executa. Les antigues fallades de la suite Chromium completa sí que queden superades; no es declara la CI global verda.

Patch addicional preparat abans de la petició d'informe: ops/calendar-p0/PENDING_MAP_LINK_HARDENING.patch, encara no aplicat ni provat amb Node/Chromium. Impedeix validar un enllaç Maps principal erroni perquè el correcte aparegui en observacions, i rebutja capçaleres duplicades. Les comprovacions V8 prèvies no equivalen a la suite nativa.

Branca independent release/rc2-private-tools17e7188 localitzada (notes privades, documents dels convocats, directori); no integrada en P0 ni instal·lació/publicació acreditades. Detall i represa a CODEX_PROGRESS.md. Cap canvi productiu, Drive, publicació o nova prova per redactar l'informe.
