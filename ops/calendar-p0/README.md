# P0 — intervenció preparada, no aplicada

Migració canònica: ../../supabase/migrations/20261201085720_calendar_reliability_p0.sql. Nom generat per CLI en CI 46611693992 després de migration new --help. No executar db push global.
Les dues migracions RC2 originals ja existeixen a producció. No reaplicar.
MANLLEU_CORRECTION.json usa l'RPC existent; autorització productiva i relectura de revisió/identitat obligatòries. Conserva la data antiga, no inventa pavelló.
club-source.example.json té 35 mappings contrastats, no partits confirmats ni credencials. No està actiu. Minis sense mapping i Rigat absent del full.
Automatització Sheets: credencial OAuth pròpia de lectura al backend autoritzat. No usar tokens de ChatGPT, fer públic el document ni canviar comparticions. No hi ha planificador activat.
Fallback manual: JSON amb documentId/clubId/seasonId/tab i blocs de tres files de calendari, validat amb manualSheetReader. Qualsevol fila extra es rebutja. Revisar propostes abans de registrar evidències amb RPC i rol autoritzats. No importar XLSX sencer amb menors.
Comparador b2f3183 pendent de recuperació: injectar-lo a l'adaptador, no substituir-lo per fuzzy matching.
Cal prova real entre dispositius abans d'invitar delegats. Fixtures i PGlite no l'acrediten.
