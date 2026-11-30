# RC2 · Pavellons i calendari

## Utilització al pilot

A la fitxa del partit, obre el generador de WhatsApp i desplega **Dades del partit i ubicació**. La cerca afegeix l’equip amfitrió, el pavelló, l’adreça i el municipi quan consten. Enganxa l’enllaç de compartir, comprova la ubicació i desa-la. Tria **Assigna’l a aquest partit** per confirmar-ne l’ús. Per a una excepció, crea o selecciona un pavelló alternatiu i conserva el pavelló habitual. Els pavellons tancats o en obres continuen al catàleg i els seus enllaços queden fora de les convocatòries.

La fitxa mostra les correccions provisionals i el seu historial. Els responsables amb abast d’edició poden actualitzar l’horari de Madrid, el pavelló o l’estat indicant-ne el motiu. Els avisos del tauler enllacen a l’historial. La revisió d’un canvi conserva la convocatòria i el circuit d’aprovació existents. Les preferències habituals de text de WhatsApp continuen al navegador.

## Fonts i cas de referència

El registre local de jornada 13 d’Infantil Or 4 correspon a FECAPA 4786, grup 4920, equips externs 11302 i 12413, UUID `858d9c6a-27a6-f7f6-9d68-8ac6f213347e`. Hi figura el 19/12/2026 a les 13.45, hora de Madrid, sense pavelló ni identificador federatiu d’acta. [La fitxa de HoqueiHub 94335](https://hoqueihub.cat/match/94335-martinelia-manlleu-a-vs-igualada-hc-d) indica el 04/12/2026 a les 20.30 i Pista Manlleu. L’identificador d’aquest portal no acredita un número d’acta FECAPA. Es conserva el registre local.

El portal de [competicions FECAPA](https://www.hoqueipatins.fecapa.cat/league/4786) i el domini editorial [FC Patinatge](https://www.fcpatinatge.cat/) tenen funcions diferents. La col·lecció WordPress `wp/v2/pages` és editorial. La consulta del domini editorial ha retornat 403 en l’entorn de verificació. [Stick Live](https://github.com/angelrobledano/sticklive) documenta un projecte tancat que obtenia dades de RFEP via SIDGAD. La disponibilitat del codi no acredita una API autoritzada. No s’ha contactat cap proveïdor.

## Publicació i reversió

L’ordre és `20261130150000_shared_match_venues.sql` i `20261130150100_calendar_revision_workflow.sql`. Les taules són a `app_private` amb RLS i sense grants directes a clients. Les RPC públiques comproven el partit, el club i el rol. La ingesta requereix una font habilitada a la competició i accés de servei. Les cadències estan desactivades i no s’han creat jobs.

Amb autorització de publicació, obtén una còpia xifrada actualitzada de producció, restaura-la aïlladament, verifica el baseline i assaja amb el rol efectiu de desplegament. Aplica els dos fitxers en l’ordre indicat i verifica denegacions, lectura de les convocatòries i compatibilitat de la versió anterior abans de publicar Pages. Per revertir la interfície, torna a desplegar `2a7dc47`. Si falla el backend, atura la funcionalitat afectada i conserva les ubicacions, revisions i escriptures noves per a una correcció cap endavant. La restauració productiva requereix reconciliar les escriptures posteriors. Continua vigent la prova multiclub en producció abans d’incorporar usuaris o clubs.
