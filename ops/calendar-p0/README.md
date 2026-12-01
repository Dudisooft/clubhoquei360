# P0 — intervenció preparada, no aplicada

Estat vigent: docs/P0_FINAL_CANDIDATE_20261201.md i docs/CODEX_PROGRESS.md. PR55 completa CI:377 Node/124 Chromium, dos scripts d'integració PASS. PR56 reconciliació privada:382/124. No Auth Cloud ni dispositius físics acreditats amb aquests fixtures.

Migració única P0: supabase/migrations/20261201085720_calendar_reliability_p0.sql. Les dues RC2 originals ja consten instal·lades: NO reaplicar, ni usar db push global. Nova P0 i publicació NO autoritzades/aplicades.

MANLLEU_CORRECTION.json usa l'RPC existent. La correcció exclusiva està AUTORITZADA; falta sessió Auth legítima disponible. Rellegir identitat i revisió abans de fer-la; preservar oficial/historial/convocatòries. No usar postgres amb claims falsificats. No inventar pavelló/acta.

Maps hardening JA APLICAT i provat. PENDING_MAP_LINK_HARDENING.patch és històric, no reaplicar.

El Dashboard inclou lector Sheets amb OAuth públic propi, només spreadsheets.readonly i token en memòria. Configuració local per club/navegador;35 mappings revisables, Minis pendent/Rigat absent. docs/COORDINATION_CALENDAR_OAUTH.md conté els passos. No tokens ChatGPT, ni canvi de comparticions, ni fer públic el full.
Temporitzador només amb pàgina oberta i token vigent; no servei permanent. Desament d'evidències després de revisió explícita. Manual JSON restringit als blocs de calendari configurats, cap fila/camp personal addicional.

Comparador existent recuperat de17e7188 i reutilitzat en una única implementació. b2f3183 Windows encara no recuperable, no se n'afirma identitat exacta.

Cap canvi productiu, migració, delegat real ni publicació. Cal validació real entre dispositius abans d'incorporar delegats.
