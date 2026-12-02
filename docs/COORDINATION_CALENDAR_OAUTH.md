# Calendari de coordinació — configuració i límits

La PR55 incorpora un lector Google Sheets i una alternativa manual a la mateixa aplicació. No escriu al document, no canvia permisos ni consulta fitxes federatives. Només sol·licita les tres files de calendari configurades de cada secció. Per a IHC: A3:T5 i A21:T23. Cap jugador, llicència ni dada personal és necessari.

## Google OAuth: passos de l'administrador

1. A Google Cloud Console, selecciona un projecte propi del club i habilita Google Sheets API. No cal habilitar Drive API ni contractar serveis.
2. A Google Auth Platform, configura Branding/Audience. Si l'aplicació és External en mode Testing, afegeix el compte Google que ja té lectura del full com a test user. No canviïs la compartició del full.
3. A Clients, crea un OAuth Client ID de tipus Web application. Per provar al pilot, afegeix exactament `http://127.0.0.1:56382` a Authorized JavaScript origins. Per a una futura publicació autoritzada, l’origen és `https://dudisooft.github.io`, sense el camí `/clubhoquei360`. [Configuració del client web de Google](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid)
4. L'abast utilitzat és únicament https://www.googleapis.com/auth/spreadsheets.readonly. El model és GIS Token Model amb popup; no introdueix un client secret ni necessita publicar el full.
5. Copia només el Client ID públic. A Dashboard → Revisa el calendari de coordinació, amb el club correcte, enganxa'l a «Client ID OAuth de Google» i prem «Connecta Google en mode lectura». Completa personalment el consentiment amb el compte autoritzat.
6. Revisa la temporada, el document, els blocs i les correspondències. Una selecció aproximada no es valida automàticament: identifica explícitament el partit quan no hi ha una equivalència revisada.
7. Desa l'evidència revisada i obre la fitxa per corregir/confirmar els valors operatius amb els permisos del servidor. Una lectura del full no modifica automàticament el calendari.

No enviïs contrasenyes, tokens, client secret ni credencials a Codex. L'ID públic no és secret. L'access token només es manté en memòria i es perd en tancar/canviar de sessió/club. El codi limita les peticions al document configurat. La configuració/àlies es conserven en aquest navegador per club; encara no són una configuració compartida del backend.

## Revisió periòdica

L'opció és explícita i només funciona mentre aquesta pantalla està oberta i el token continua vigent. Cadència normal 6h; dimecres a partir de les 18h de Madrid i dies següents 1h, configurables i mínim15min. No es creen Cron, Edge Functions, ni jobs productius. Quan caduca Google cal reconnectar amb acció de l'usuari; no s'obren popups automàtics. No es presenta això com un worker permanent.

Les evidències revisades es desen a Supabase mitjançant record_club_calendar_evidence, amb autorització per partit i revisió optimista. La comprovació de vigència és al servidor (72h). La lectura coincident pot renovar la verificació; un canvi posterior exigeix una nova revisió. Un responsable pot ratificar una correcció interna motivada sense esperar indefinidament la federació; no es converteix en dada federativa.

## Alternativa manual

Admet un JSON amb clubId, seasonId, documentId, tab:{id,title,index} i blocks:[{firstRow,rows:[capçaleres,partits,hores]}]. Només els blocs configurats, exactament tres files, màxim27columnes i50KB. No adjuntis l'exportació íntegra del full ni un Excel amb jugadors.

La pestanya actual IHC és «5-6 Des», id996901646. Blocs firstRow3 i21. La primera columna de les files segon/tercer ha de dir Partit/Hora. Les cel·les buides i NO PARTIT no cancel·len partits. El mateix parser fa servir l'entrada OAuth i la manual. Les dates, grups i equips dubtosos queden pendents; no es creen partits ni identificadors federatius.

## Autoritzacions pendents

Aquesta interfície i la nova migració P0 continuen sense desplegar a producció. La correcció específica del Manlleu es va desar per l’aplicació publicada amb una sessió legítima el 01/12/2026. La revisió 1 conserva l’horari federatiu anterior i fixa l’horari operatiu al divendres 04/12 a les 20.30 h. El pavelló i el codi d’acta continuen buits. El document i els seus permisos s’han mantingut.

## Revisió local fora del navegador

El procés `node scripts/review-coordination-calendar.mjs entrada.json` acaba després d’una revisió. L’entrada porta `clubId`, `seasonId` i un `catalogue` reduït als camps de calendari. Opcionalment pot incloure `manual` amb el paquet descrit abans, `previousTabs`, `cadence` i `priorObservations` amb elements `{matchId,source,values}`. L’adaptador ICS pot proporcionar observacions amb aquest format. El procés informa de divergències per camp i de la cadència següent en minuts. Un conflicte queda per revisar. El procés no modifica el full ni la base.

El mode `--scheduled` repeteix la revisió amb la cadència configurada i es pot aturar amb Ctrl+C. Una fallada temporal es torna a provar al cap de 15 minuts. Una revocació o denegació d’accés atura el procés. Abans d’autoritzar l’arrencada automàtica, el responsable del club ha de configurar l’accés fora de línia i consentir només la lectura de fulls amb el compte que ja té accés al document. Ha de guardar el token de renovació en un gestor privat, fora del repositori. Per revocar el consentiment, cal retirar l’aplicació de les connexions del compte de Google i eliminar el token del gestor. [OAuth de servidor de Google](https://developers.google.com/identity/protocols/oauth2/web-server)

Per fer una primera prova real cal el consentiment personal amb un client propi de servidor, flux de codi d’autorització, accés fora de línia i l’abast únic `https://www.googleapis.com/auth/spreadsheets.readonly`. Les credencials `CH360_GOOGLE_CLIENT_ID`, `CH360_GOOGLE_CLIENT_SECRET` i `CH360_GOOGLE_REFRESH_TOKEN` s’injecten només al procés local des d’un gestor privat. La lectura en xarxa requereix `CH360_COORDINATION_READ=1`. No hi ha cap planificador instal·lat. Abans de programar l’execució cal verificar el consentiment, la renovació del token i l’abast amb el compte autoritzat. [OAuth de servidor de Google](https://developers.google.com/identity/protocols/oauth2/web-server)
