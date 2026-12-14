# Codex · Sprint 02 · 14/12/2026

## Lliurament i cobertura

Tauler de coordinació, simulació per club i temporada, confirmació de lots revisats, control de versions i traçabilitat. La revisió amb Antigravity va confirmar els paràmetres de les RPC. La selecció del rol delegat, l’edició d’equip o l’administració per si soles no autoritzen les altes. Canviar de sessió elimina les dades de la simulació anterior.

Simulació local amb el cos de la consulta en transacció de només lectura. Les 595 combinacions d’equip i jugador de l’IHC es divideixen en 331 a punt, 195 pendents d’acreditar posició i 69 bloquejades. No equivalen a 595 persones. El Manresa té 11 equips i només un equip amb competició i partit disponibles, sense inscripcions acreditades per proposar. Els informes per equip queden fora de Git.

Les 37 entrades de referència de l’IHC són inscripcions a competicions de 36 equips. El catàleg local té una competició addicional. Els 184 partits sense marcador anteriors a la consulta tenien captures prèvies al partit. No es pot determinar el resultat ni si es van ajornar. Dels cinc partits sense hora completa, dos tenen dia i tres no tenen data. La diferència de grup revisada es correspon amb una fase final de la mateixa competició.

La [migració de plantilles](../../supabase/migrations/20261214001209_club_roster_import.sql) s’ha provat en aïllat. El recorregut de navegador utilitza sessió fictícia i executa la simulació i la confirmació en PGlite. Cap incorporació al pilot ni aplicació de migracions reals.

# Històric · Sprint 01 · 14/12/2026

## C01 · Cobertura

Executa `psql -X -q --csv -v ON_ERROR_STOP=1 -v club="Nom del club" -f scripts/club-coverage.sql` amb connexió local de lectura de l’operador. Conserva els CSV fora de Git. La matriu parteix de tots els equips i avalua els candidats amb la funció vigent del servidor. Els partits entre dos equips del club figuren a les dues files. Els totals de partits únics s’han calculat amb identificadors diferents.

- IHC: 36 equips amb categoria, temporada, competició, calendari, alineacions disponibles i alguna dada estadística federativa. 560 partits únics, 193 amb marcador, 178 futurs sense resultat, 184 anteriors sense marcador i 5 sense data ni marcador. Les xifres reflecteixen la captura local. 35 equips amb algun registre de plantilla oficial vigent. Un canvi de grup dins de la mateixa competició requereix revisió.
- Manresa: 11 equips, un amb partit i sense plantilla acreditada disponible. La manca de cobertura no és un error de referència.
- Cap enllaç invàlid en les comprovacions d’àmbit, cap duplicat de jugador dins una inscripció ni de codi de partit dins un grup. 161 claus foranes validades. Les assignacions comptades són afiliacions efectives, no inclouen el superadministrador global.
- No hi ha candidats interns actius ni convocatòries desades als dos clubs. L’operador ha de revisar la identitat i la posició a «Valida i incorpora a la plantilla interna». La matriu no altera l’elegibilitat.

## C02 i C03 · Proves dirigides

86 proves federatives i de compatibilitat, incloses 4 regressions noves reproduïdes abans del canvi. 27 proves de permisos, convocatòries i Excel. PGlite i respostes simulades. La bateria de jerarquia fa servir 37 inscripcions sintètiques de referència i 11 del segon club. No equival a iniciar sessió real per cada equip. Al pilot s’han comprovat les restriccions de les taules privades i els àmbits en lectura. Les taules internes de plantilla i convocatòria deneguen accés directe a anon i authenticated mitjançant permisos SQL.

## C04 · Procediment condicionat a autorització

La còpia xifrada restaurada prèviament té els tres hashes correctes. L’assaig previ sobre còpia local va validar la migració. Aquesta revisió ha provat la reversió i reaplicació en base sintètica amb esborrany preservat.

1. Abans d’aplicar, confirmar destí local, renovar i provar la còpia si hi ha canvis i comprovar que les dues signatures són absents. Si ja existeixen, aturar i revisar les definicions anteriors.
2. Només amb autorització expressa, aplicar el fitxer de migració del contracte amb psql -X -1 -v ON_ERROR_STOP=1, actualitzar la memòria cau de PostgREST i comprovar el rol general i la denegació als altres rols.
3. En cas d’incidència atribuïble al canvi, si les signatures corresponen a la migració, executar [la reversió](../../ops/sprint01/rollback-weekly-draft.sql) amb ON_ERROR_STOP i refrescar l’esquema. La reversió només retira les dues funcions, sense CASCADE. Comprovar l’exportació publicada i la conservació dels esborranys.

## C05 · Disponibilitat

Executar [el diagnòstic local](../../ops/sprint01/check-private-pilot.ps1) amb PowerShell 7. Han passat 13 comprovacions de tasca, PostgreSQL, xarxa, HTTPS, revisió i rutes. La tasca arrenca en iniciar sessió i permet tres reintents cada minut. Si falla, revisar primer WSL i el volum amb el llançador local en mode --check i iniciar la tasca des del Programador quan estigui aturada. Si només falla HTTPS, comprovar Tailscale Serve i la seva configuració privada. Sense reinici ni canvi de desplegament.
