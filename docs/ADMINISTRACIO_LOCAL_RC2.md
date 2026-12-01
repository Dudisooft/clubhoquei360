# Administració local RC2

Al pilot 56382, obre **Configuració del club i importació CSV**, tria el club i prem **Gestiona esborranys d’invitació**. El servidor limita la consulta i la revocació al club de l’administrador i comprova que l’equip triat pertany al mateix club. Només la superadministració pot preparar esborranys per al rol d’administració de club.

Per provar el flux amb una adreça nova `@example.invalid`, desa l’esborrany, indica una data de fi si cal i prem **Prepara el correu de prova**. El pilot genera un enllaç GoTrue i el deixa en un fitxer privat a `/root/.local/state/clubhoquei360-ihc-main/lab-mailbox/`. Llegeix el fitxer des de WSL i obre l’enllaç en un perfil separat del navegador per mantenir la sessió d’administració. El destinatari tria la seva contrasenya, verifica el correu i obté l’afiliació del club i l’equip escollits. L’enllaç caduca quan caduca l’esborrany o el codi de GoTrue, el que passi primer.

Cada compte de laboratori pot activar una afiliació. **Suspèn**, **Reactiva** i **Revoca l’accés** actuen sobre el compte de laboratori vinculat. PostgREST comprova l’estat a cada petició i rebutja les sessions obertes quan l’accés és inactiu. Al pilot cal configurar `pgrst.db_pre_request` per al rol `authenticator` amb `public.enforce_lab_session` i recarregar configuració i esquema. L’emissió i l’acceptació s’aturen si falta aquesta comprovació.

El botó **Historial** registra els canvis a partir de la migració `20261201181000`: emissió, acceptació, suspensió, reactivació, revocació i renovació. Les dades queden limitades al club i els esborranys d’administració de club són visibles a la superadministració. La caducitat es comprova per data a cada petició.

El registre públic segueix tancat. La bústia és local i la pàgina d’activació queda fora de l’artefacte de GitHub Pages. Abans d’incorporar usuaris reals queden pendents l’abast per afiliació en comptes amb diversos rols o clubs, un canal de correu autoritzat i la validació amb rols ordinaris a producció.

La regressió SQL `tests/club-invitation-drafts.sql` es pot executar després de la migració en una restauració descartable. Insereix comptes ficticis i verifica permisos entre clubs, assignació de rol, revocació i deduplicació. Cal executar-la en una sola transacció perquè els paràmetres de la prova tenen abast transaccional.

`scripts/verify-lab-invitation.mjs` comprova el flux integral a 56382 usant GoTrue i PostgREST reals. Crea comptes ficticis amb identificadors únics i en retira les dades de la prova en finalitzar.
