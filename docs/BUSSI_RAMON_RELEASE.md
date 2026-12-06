# Candidata Bussi i Ramon

## Preparació de producció

La base d’acceptació local és `61c2e3a`. Les tres migracions del bloc són
`20261206005731_callup_dorsal_overrides.sql`,
`20261206010355_confirm_callup_dorsal_snapshot.sql` i
`20261206010543_delegate_calendar_receipts.sql`, en aquest ordre.

1. Abans d’autoritzar l’aplicació, compara les signatures i les definicions productives amb
   les assajades. Les substitucions de les funcions existents comproven el text esperat.
   Revisa també els permisos d’execució i la versió de PostgreSQL.
2. Captura una còpia xifrada actualitzada de producció i en verifica la restauració aïllada.
   Desa en privat les definicions exactes anteriors de
   `app_private.save_club_callup_with_staff(uuid,uuid,integer,uuid[],boolean,uuid[],jsonb)`
   i `app_private.match_calendar_state(uuid)`, inclosos els permisos i la propietat.
3. En una còpia restaurada, aplica les tres migracions en una transacció i verifica
   la publicació amb rols ordinaris dels dos clubs, les denegacions, els dorsals
   publicats i la independència entre la lectura del delegat i la revisió de coordinació.
4. Després de l’autorització final, aplica la mateixa seqüència sobre producció,
   actualitza la memòria cau de PostgREST i verifica les RPC abans de publicar el frontend.

## Reversió

Recupera el frontend anterior. Restaura les dues definicions desades i revoca
l’execució de les RPC noves. Recarrega la memòria cau de PostgREST. Conserva les
taules noves i les revisions de convocatòries per preservar les escriptures
posteriorment autoritzades. Assaja aquesta seqüència sobre la còpia restaurada
abans d’adoptar-la com a reversió productiva. La còpia completa queda com a recurs
de recuperació per a una incidència que no es pugui revertir amb aquests canvis.

## Activació de Drive

L’XLSX es descarrega sense Google. El planificador d’exportació encara requereix
la integració del selector, un adaptador Drive autenticat i un registre persistent
amb exclusió mútua al servidor. El destí ha de ser la carpeta triada per
coordinació, separada del document font. El consentiment ha de limitar-se a
`drive.file`. L’adaptador ha de recuperar una operació incerta per la clau
club-setmana-carpeta abans de repetir una escriptura. Valida la versió remota i
exigeix confirmació explícita per substituir un fitxer.

## Criteris pendents

- Recorregut únic de navegador amb GoTrue i comptes ficticis per als dos perfils,
  incloses la preparació de partit i la persistència després de tornar a iniciar sessió.
- Validació del nou Excel amb coordinació sobre una setmana representativa.
- Resolució expressa del permís històric de Vicio PHC Sant Cugat A – Igualada HC A.
- Assaig de les tres migracions i de la reversió amb una còpia actualitzada de producció.
