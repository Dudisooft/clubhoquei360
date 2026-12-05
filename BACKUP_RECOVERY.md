# Còpies i recuperació

## Assaig del pilot del 5 de desembre de 2026

El paquet privat WSL `/root/.local/state/clubhoquei360-ihc-main/backup-20261205.v9uMZr` conté el dump complet de la base principal i les definicions de rols sense contrasenyes, xifrats amb GPG AES-256 durant l’exportació. La clau de recuperació es conserva a `backup-keys`, fora del paquet i al mateix dispositiu.

La restauració es va executar en un contenidor PostgreSQL de la mateixa imatge, sense xarxa i amb les dades en memòria temporal. El rebut `restore-proof.txt` acredita la restauració transaccional, les sumes de verificació, la comparació d’esquema, propietaris, ACL i RLS, i els comptatges seleccionats d’equips, partits federatius, comptes i estadístiques. L’única diferència de representació del DDL era l’agrupació de parèntesis d’una comprovació de PDF. El contenidor temporal es va retirar després de l’assaig. La prova cobreix PostgreSQL i els rols. La recuperació completa del servei Auth també requereix la configuració privada del pilot.

El rebut privat `auth-restore-20261205.vbzilh/auth-restore-proof.txt` documenta l’assaig complementari amb GoTrue i PostgREST de les mateixes imatges que el pilot. Es va restaurar el mateix paquet en un PostgreSQL temporal connectat a una xarxa interna sense ports publicats. S’hi van crear credencials de servei i una clau JWT noves. Dos comptes ficticis van iniciar sessió, van consultar el seu compte i van seleccionar el rol autoritzat. Les lectures REST d’equips del club rival i la selecció de rol rival van quedar denegades, igual que el registre públic. L’assaig acredita l’accés d’una sessió nova després de recuperar la base. La continuïtat dels tokens anteriors requereix recuperar la clau privada original i queda fora d’aquesta prova amb clau nova.

La matriu autenticada posterior és al rebut privat `auth-matrix-20261205.9pyNnC/matrix-proof.txt`. El paquet xifrat és anterior a la reparació del catàleg `public.stats_actions`. En recuperar-lo, comprova que hi hagi les 55 entrades de l’`INSERT` de la migració `20261017005241_match_statistics.sql`. Si falten, aplica només aquest `INSERT` amb `ON CONFLICT (code) DO NOTHING` i compara les files amb el catàleg canònic. El rebut `auth-stats-20261205.NjRaql/stats-proof.txt` acredita que, després de la reparació local, un permís temporal de partit permet desar una acció i una sessió amb marcador, rebutja una revisió concurrent i perd l’accés en revocar el permís durant la mateixa sessió.

| Evidència | Ubicació | Validació |
|---|---|---|
| Git protegit | `../git-protection-2026-11-09T10-15-44-439Z-69aa2364-18f5-4634-ab57-2f86864d6ca5/` | Bundle, refs, manifest SHA-256, pendents i repositori de restauració presents. L'informe del 10/11 va validar 46 artefactes. Cobertura de canvis posteriors pendent. |
| Sis arxius de pilots del 23/11 | `C:/Users/dudis/ClubHoquei360-local-backups/` | Noms localitzats. L'informe anterior verifica `pilot-20261123T162648Z-f655a0d-zCPi7V.tar.gpg` comparant comptatges i empremtes de 74 taules a `ch360_restore_20261123162649_42441`, una base del clúster antic. |
| Directoris xifrats de l'origen | `C:/ClubHoquei360-Backups/Encrypted/` | Tres directoris (dos del 10/11 i un del 16/11). L'informe anterior identifica dues exportacions xifrades i restauració pendent. Dos directoris contenen un dump xifrat. S’ha autenticat el flux age del 16/11 i se n’ha extret l’esquema, sense restaurar dades d’origen. |
| Destí principal | `ch360_ihc_main_pgdata` | Còpia xifrada de l’esquema i rols, amb zero usuaris i zero files esportives, restaurada i contrastada en un contenidor sense xarxa. |

Per fer la còpia de preimport, comprovar la identitat del clúster i fer `pg_dump -Fc` del destí amb xifrat durant l'exportació. Guardar la identitat de recuperació i el dump en espais privats fora del Git. Restaurar en un clúster nou sense ports ni muntatges compartits, recrear els rols NOLOGIN necessaris i verificar claus, comptatges, empremtes, definicions, grants i RLS. Les còpies dels pilots antics no serveixen com a evidència de restauració del nou destí.

Procediments existents: [pilot WSL](docs/WSL_PRIVATE_PILOT.md), [backup independent verificat amb dades fictícies](docs/PHASE_3A13_ENCRYPTED_BACKUP_VALIDATION.md) i [operativa de còpia](ops/cloud-backup/RUNBOOK.md). La custòdia de recuperació independent del portàtil queda pendent de comprovació per a les còpies de producció.


## Còpia del principal del 24/11

Directori privat WSL `/root/.local/state/clubhoquei360-ihc-main/preimport-20261124.QGbp5d`. Conté `database.dump.age`, `roles.sql.age` sense contrasenyes, `SHA256SUMS` i `restore-proof.txt`. La identitat es guarda al subdirectori privat `backup-keys`, fora del paquet i al mateix portàtil. Les empremtes de dumps d'esquema (inclou ACL i RLS) i de dades de destí i restauració coincideixen. PostgreSQL va emetre un avís de referències circulars de `pilot_events` durant l'empremta `--data-only`; la restauració va fer servir el dump complet amb `--exit-on-error` i va acabar correctament.

El DDL per inicialitzar una base buida prové de la còpia xifrada `20261116T135128Z-f93ff097d028474a9ce22cdad5bbe193`. Es va extreure amb `pg_restore --schema-only --no-owner --schema=public --schema=app_private` i es conserva amb mode 0600 a `/root/.local/state/clubhoquei360-ihc-main/source-schema-20261116.JUtfxT`. El procés d'instal·lació inclou els prerequisits locals i les migracions posteriors. La còpia del 24/11 acredita el destí actual, mentre que les proves finals de permisos i la còpia just abans de l'import s'han de repetir quan hi hagi comptes autoritzats.

## Còpia prèvia a l'import amb el compte autoritzat

`/root/.local/state/clubhoquei360-ihc-main/preimport-authorized.pYdOlv`. Còpia xifrada de base i rols, restaurada en PostgreSQL sense xarxa després d'activar el compte global i abans de la càrrega federativa. L'esquema i les dades del destí i de la restauració van donar empremtes idèntiques.
