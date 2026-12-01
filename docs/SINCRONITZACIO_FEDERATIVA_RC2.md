# Sincronització federativa RC2

El comparador `scripts/preview-calendar-observation.mjs` accepta un JSON local amb `source`, `observedAt`, `observation` i `catalogue`. Treballa en només lectura i requereix dates amb zona horària explícita. Les observacions amb identificador coincident i una identitat federativa completa preparen els paràmetres de la RPC de calendari. És el servidor qui verifica si la font està habilitada i és autoritativa per a aquella competició.

La coincidència alternativa combina federació, temporada, competició, grup, jornada i equips local i visitant. Serveix per trobar un candidat per a revisió. Amb un codi d’acta absent, desconegut o contradictori, no prepara cap escriptura automàtica. Una observació de resultat es mostra com a discrepància i el comparador no la publica. Les actes verificades segueixen el connector i el procediment existents.

Per començar amb una font autoritzada, obtenir un canal documentat o un export facilitat pel titular amb abast, límits i permís de reutilització explícits. Demanar un exemple de calendari amb codis estables, estats, zona horària, data d’actualització i vinculació a l’acta. Primer executar la comparació en sec; després assajar contra el pilot amb còpia restaurable. Activar una font o una cadència requereix autorització específica. No s’ha activat cap consulta periòdica.

La consulta pública de WordPress de FC Patinatge ha retornat pàgines editorials, incloent-hi pàgines anomenades Calendari i Inscripcions. Aquesta mostra no ha retornat registres de competicions ni referències de SIDGAD. La [circular de la FCP](https://www.fcpatinatge.cat/wp-content/uploads/2025/06/Circular01_edatsinscricpcionssorteig-_.pdf) documenta la plataforma de gestió de clubs. El [portal RFEP](https://www.hockeypatines.fep.es/) requereix autorització expressa per a l’extracció automatitzada i la reutilització sistemàtica. [Stick Live](https://github.com/angelrobledano/sticklive) descriu una arquitectura de recuperació, ETL, PostgreSQL i API pròpia. La llicència MIT del codi no concedeix drets sobre les fonts. JOK.cat, HoqueiHub i Hoquei.info es poden consultar com a pistes de contrast, sense equiparar-los a una acta o a un canal autoritzat.

El partit Manlleu – Igualada Infantil D resta al registre original. HoqueiHub 94335 és una referència de tercers i no substitueix el codi federatiu absent. La prova del comparador verifica que la nova hora es presenta per a revisió sense crear un segon partit ni generar una ordre d’actualització.

Els fitxers d’observacions poden conservar l’identificador propi de la font a `source_match_reference`. Es mostra amb la procedència i queda fora de la lògica d’identificació federativa. Els connectors de contrast han de marcar `review_only: true`, que permet comparar discrepàncies però impedeix que el comparador prepari una actualització, fins i tot si l’observació inclou un identificador federatiu coincident. Per al cas Manlleu–Igualada, s’ha de demanar a la FECAPA un export autoritzat de la competició 4786, grup 4920, jornada 13, amb codi de partit, hora vigent i data de publicació de l’eventual canvi. Si la font de contrast ofereix una via autoritzada de consulta, es pot demanar com vincula la referència 94335 amb el codi FECAPA. Cap consulta periòdica ni contacte s’ha iniciat.

Amb una captura RFEP obtinguda i cedida amb autorització, `node scripts/verify-rfep-report-capture.mjs /ruta/privada/acta.har catalogue.json` compara l’acta amb el catàleg normalitzat. El verificador actual utilitza la referència visual versionada de l’acta RFEP 35559. Requereix una coincidència única d’identificador, temporada, competició i equips. L’opció `lineup_sha256` de la fila local permet detectar canvis d’alineació per costat. La sortida conté recomptes, empremtes i procedència, sense noms, tokens ni operacions d’escriptura. Les proves utilitzen captures sintètiques i no efectuen cap consulta externa.

La consulta de només lectura `scripts/review-local-federation-evidence.sql` contrasta els cinc casos amb els registres reals ja desats al pilot. A data d’1 de desembre de 2026:

| Cas | Competició / equip | Partits | Actes marcades com a verificades | Files d’alineació desades |
|---|---|---:|---:|---:|
| Infantil D – Manlleu | FECAPA 4786 / 12413 | 1 | 0 | 0 |
| SIMAR – Vic | RFEP 3575 / 3697 | 1 | 1 | 0 |
| FEM11 | FECAPA 4806 / 12422 | 13 | 5 | 77 |
| FEM15 | FECAPA 4802 / 12419 | 24 | 6 | 85 |
| Júnior A | FECAPA 4782 / 12081 | 12 | 5 | 77 |

El registre SIMAR–Vic té el codi 35559. Hi ha evidència visual separada, i el pilot no conserva files d’alineació per a aquest partit. La consulta no ha trobat esdeveniments federatius desats per als cinc casos. El Manlleu–Igualada figura al grup 4920, jornada 13, a les 13.45 h del 19 de desembre i sense codi oficial. La pista de canvi continua pendent. Els recomptes descriuen les importacions desades i no confirmen l’actualitat del calendari.

El 02/12/2026, la jornada 13 del calendari públic FECAPA ha mostrat Manlleu A – Igualada HC D el 04/12/2026 a les 20.30 h. L’evidència preparada a `ops/calendar-p0/MANLLEU_FECAPA_EVIDENCE.json` confirma exclusivament la data i hora. El pavelló i el codi d’acta continuen pendents. Qualsevol actualització posterior ha de conservar la revisió interna 1.

Per previsualitzar un ICS local autoritzat, executeu `node scripts/preview-calendar-observation.mjs correspondencies.json calendari.ics`. El JSON inclou `source`, `observedAt`, `catalogue` i `bindings`, un objecte que associa cada UID revisat amb la identitat federativa completa del comparador. L’adaptador utilitza l’UID exclusivament per trobar aquesta correspondència, emet una empremta i deixa les observacions en revisió. No recupera fitxers per xarxa ni habilita fonts. Les recurrències i els UID sense correspondència queden pendents.

Per contrastar dues captures completes del mateix calendari, afegiu el fitxer ICS anterior com a tercer argument. Els partits futurs presents a la captura anterior i absents de l’actual es marquen per revisar. `feedTeamId` permet limitar la taula de correspondències a l’equip del calendari. El lector compara data i hora normalitzades, ubicació i coordenades. Ignora `SEQUENCE` i `LAST-MODIFIED`. La cancel·lació explícita es presenta a revisió. Per a valors no estàndard com els ajornaments, `statusMap` ha de reflectir el contracte verificat de la font. Un partit es considera jugat quan el catàleg en té un resultat o un estat explícit.
