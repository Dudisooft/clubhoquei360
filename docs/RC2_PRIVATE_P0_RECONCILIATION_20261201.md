# Reconciliació aïllada RC2/P0

Base P0 dbd999c9a8beec020218dc9f811cb54f23b7bd80; branca privada17e71887d322f47edfb07cbc0e81599dba951d1b. Original #55 i release/rc2-private-tools preservats; main i producció intactes.

S'integren notes privades, llibre de documents dels convocats, directori d'accessos, exportació setmanal i estat del calendari. Conflicte de club-dashboard resolt conservant la revisió Sheets/estats P0 i afegint l'accés documental només a una convocatòria publicada; cap càrrega automàtica de PDF. El comparador es conserva en una sola implementació calendar-observation.js; el CLI antic el reexporta, sense duplicar-lo.

Taules privades i RPC del bloc17e es mantenen amb els controls originals de club/equip/rol. No s'ha aplicat cap SQL ni creat afiliacions. Migracions privades existents20261130150200,20261130223000,20261130223500 i candidataP0 pendents de revisar/aplicar autoritzadament; no inferir-ne l'estat productiu d'una prova local.

CI conjunta pendent del push. Aquesta branca només prepara la revisió; no fusionar ni desplegar. La correcció productiva d'un únic partit autoritzada requereix una sessió legítima Auth, no el connector SQL administratiu. No incorporar delegats reals.
