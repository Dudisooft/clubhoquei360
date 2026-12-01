# Administració local RC2

Al pilot 56382, obre **Configuració del club i importació CSV**, tria el club i prem **Gestiona esborranys d’invitació**. El servidor limita la consulta i la revocació al club de l’administrador i comprova que l’equip triat pertany al mateix club. Només la superadministració pot preparar esborranys per al rol d’administració de club.

Els esborranys són registres sense enllaç ni capacitat d’atorgar accés. Es poden revocar i caduquen al cap de 48 hores. Aquesta caducitat és independent de la futura vigència d’una invitació enviada i de la durada de l’afiliació.

Per completar el flux cal vincular el consum d’un enllaç d’un sol ús amb una sessió d’Auth amb correu verificat, provar el lliurament en una bústia de laboratori i comprovar que la suspensió, la revocació i la caducitat d’una afiliació s’apliquen a tots els camins d’autorització, també amb una sessió que ja era oberta. La validació amb rols ordinaris a producció continua sent obligatòria abans d’incorporar usuaris o clubs.

La regressió SQL `tests/club-invitation-drafts.sql` es pot executar després de la migració en una restauració descartable. Insereix comptes ficticis i verifica permisos entre clubs, assignació de rol, revocació i deduplicació. Cal executar-la en una sola transacció perquè els paràmetres de la prova tenen abast transaccional.
