# Coordinació Git · Sprint 02

La branca comuna és integration/sprint02-candidate. Codex integra i manté agent-tasks.json i contracts/. Cada agent edita només el seu fitxer d’estat i els fitxers que hi reserva. La plantilla inicial d’Antigravity és buida. L’estat vàlid és el de la seva branca publicada. Una branca absent es mostra com a no publicada.

1. Posa’t a la base comuna i executa `node scripts/coord/status.mjs --fetch`. Consulta el SHA, les dependències, les reserves, les peticions de revisió i els resultats. Utilitza el teu propi Git autenticat. La consulta només actualitza referències remotes, sense merge, checkout ni execució de codi remot.
2. Registra la tasca a active i les rutes relatives a reserved. Acaba les carpetes amb una barra. Publica el teu estat amb un commit a la teva branca i torna a sincronitzar. Si una reserva entra en conflicte, atura l’edició compartida i documenta el bloqueig. Una reserva és coordinació cooperativa, no un bloqueig del servidor.
3. Verifica l’estat local amb `node scripts/coord/status.mjs`. Publica commits funcionals, anota els SHA ja publicats, les proves i els contractes. Mou les tasques resoltes a completed. No incloguis dades personals ni secrets.
4. Si el contracte canvia, demana revisió a review. Compara el contracte de la còpia local amb el SHA candidat abans d’integrar. Codex revisa els diffs, executa les proves i actualitza la candidata amb un avançament directe quan correspongui. No es fan desplegaments automàtics.
