# Contractes compartits

Codex manté SQL, funcions de servidor, adaptadors i proves de backend. Antigravity manté la interfície i les proves visuals al seu clon. Canvis a mòduls compartits requereixen acord previ.

## Excel d’esborrany

La vista setmanal consulta read_callup_week_draft_export(p_monday date, p_club uuid) amb la sessió actual. Dilluns local Europe/Madrid. Només coordinació general activa amb assignació vigent de club, permisos efectius i esborrany desat amb participants. Una assignació d’equip o l’edició no són suficients. La resposta és una llista de partits amb team_id, club_id, fixture_id, starts_at, revision, draft_players i draft_staff. Vegeu [la migració](../../supabase/migrations/20261208153000_weekly_draft_xlsx_export.sql).

Buida, denegada (42501) o funció absent: amaga l’acció. Dilluns incorrecte: 22023. Reinicia l’estat en canviar de rol, club, setmana o equip i torna a consultar en descarregar. Conserva ESBORRANY i l’exportació publicada independent. Cap notificació ni operació de publicació.

## Fonts federatives

Conserva l’àmbit federació, temporada, competició, grup, jornada i identificadors dels rivals. Un zero observat és vàlid. Un resultat absent, una acta incompleta i una plantilla acreditada tenen significats diferents. Els diagnòstics SQL són d’operació interna i no s’exposen com a RPC.
