# Calendari de coordinació — configuració i límits

La PR55 incorpora un lector Google Sheets i una alternativa manual a la mateixa aplicació. No escriu al document, no canvia permisos ni consulta fitxes federatives. Només sol·licita les tres files de calendari configurades de cada secció. Per a IHC: A3:T5 i A21:T23. Cap jugador, llicència ni dada personal és necessari.

## Google OAuth: passos de l'administrador

1. A Google Cloud Console, selecciona un projecte propi del club i habilita Google Sheets API. No cal habilitar Drive API ni contractar serveis.
2. A Google Auth Platform, configura Branding/Audience. Si l'aplicació és External en mode Testing, afegeix el compte Google que ja té lectura del full com a test user. No canviïs la compartició del full.
3. A Clients, crea un OAuth Client ID de tipus Web application. A Authorized JavaScript origins afegeix exactament https://dudisooft.github.io (sense /clubhoquei360). Per a un staging diferent, afegeix només el seu origen HTTPS verificat.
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

Aquesta interfície, la nova migració P0 i qualsevol lectura/ingesta programada continuen sense desplegar. La correcció productiva del Manlleu només està autoritzada per al seu UUID via una sessió legítima; el connector SQL administratiu amb auth.uid nul no la substitueix. No s'han alterat dades reals, permisos, document ni visibilitat.
