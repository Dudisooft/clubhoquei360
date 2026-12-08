# Primer increment del pilot web compartit

Base funcional `72ec9a6` amb el traspàs `d5622f5`. L’increment inclou inici
de sessió, preparació i publicació d’una convocatòria fictícia i descàrrega
de l’XLSX setmanal. Drive queda fora d’aquesta acceptació.

## Destinació i prerequisit

Destinació proposada: l’HTTPS privat del pilot dins el tailnet autoritzat
del club, servit des de l’arrel del seu host. L’URL concreta s’ha de confirmar
quan l’administrador identifiqui el node privat i el seu nom DNS. El únic
workflow Pages disponible publica a l’entorn productiu `github-pages`.
Mantingueu aquesta destinació fora d’aquest increment.

L’entorn PR53 és reutilitzable com a base d’assaig. Els contenidors existeixen
i estaven aturats durant la verificació. El PostgreSQL de PR53 utilitza tmpfs
i necessita reprovisionament sintètic després de l’aturada. Cal confirmar
un host HTTPS privat existent, la regla d’accés per als dos dispositius i
l’autorització per reactivar el runtime fictici. Si el club no disposa
d’aquest host, cal que en designi un de separat amb HTTPS i Auth/PostgREST
sobre base fictícia. No s’ha creat cap recurs.

## Artefacte i desplegament per aprovar

1. Executeu `node ops/pr53-staging/build-shared-candidate.mjs` des de la
   revisió aprovada. L’artefacte desat a `work/shared-pilot-<sha>` conté
   exclusivament fitxers versionats de l’aplicació, l’SDK i la revisió.
2. En l’entorn PR53 ja marcat, confirmeu que la base és buida i provisioneu
   l’esquema i els fixtures amb les instruccions de PR53. Feu servir comptes
   ficticis existents o provisionats exclusivament a PR53.
3. En una còpia de l’artefacte, configureu `pilot-config.js` amb
   `window.CH360_PILOT_PUBLIC_KEY = "...";`, emprant la clau pública de PR53.
   La clau de servei, els tokens i les credencials de la base queden al servidor.
4. Configureu l’host HTTPS privat amb el web des de l’arrel, i el mateix origen
   per a `/auth/v1/` i `/rest/v1/`. El proxy ha d’encaminar aquestes rutes
   exclusivament al gateway de PR53 amb els seus controls de GoTrue i RLS.
   Cal adaptar la configuració d’origen del gateway de PR53 a l’HTTPS designat
   o validar el mateix origen al proxy privat. No publiqueu ports interns ni
   exposeu altres rutes del gateway. Si s’usa el tailnet, mantingueu Funnel
   desactivat. La ruta de producció i el workflow de Pages queden fora de l’operació.
5. Conserveu la configuració i l’artefacte anteriors del destí privat. Només
   després d’aprovació, activeu la revisió i confirmeu `REVISION.txt`, la
   denegació anònima de REST i l’accés d’un compte fictici autoritzat.
6. Repetiu el recorregut des de l’ordinador i des d’un mòbil autoritzat
   amb dades mòbils. Obriu la setmana, trieu convocats, deseu el canvi,
   torneu a iniciar sessió i descarregueu l’XLSX. Obriu-lo i verifiqueu que
   només conté la convocatòria fictícia publicada.

## Reversió

Recupereu l’artefacte i la configuració anteriors del mateix host privat,
i verifiqueu la revisió i la sessió fictícia. Si és el primer desplegament
en aquest destí, retireu la ruta privada. Conserveu el backend i les dades
fictícies. Si falla el backend, atureu l’accés pels dispositius i recupereu
la configuració anterior del gateway. No restaureu ni canvieu producció.

## Límits de la validació

Comprovacions dirigides del navegador per a convocatòria mòbil i descàrrega
setmanal, més proves del generador XLSX. L’acceptació en un mòbil físic
contra l’HTTPS privat depèn del destí. Si hi apareix un problema de descàrrega,
la peça acotada per a Gemini és el lliurament del fitxer a la vista setmanal
de `club-dashboard.js` i la seva prova de navegador, sense modificar el format
de `callup-xlsx.js` si el fitxer descarregat és correcte.
