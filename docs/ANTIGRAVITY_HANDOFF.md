# Coordinació amb Antigravity

Codex manté el pilot 56382 al directori `clubhoquei360-ihc-integrated`, branca `ops/ihc-integrated`. La reconciliació del calendari es valida a `clubhoquei360-p0-integration`, branca `integration/p0-coordination-local`. Les PR #55 i #56 conserven els canvis originals de calendari i la reconciliació amb les eines privades. Les invitacions fictícies i el contrast federatiu local continuen a la branca del pilot.

Per a futurs desenvolupaments d’Antigravity, useu un directori germà `clubhoquei360-antigravity` i una branca pròpia `antigravity/federation-<tema>` a partir d’un SHA validat de `ops/ihc-integrated`. Cap procés d’Antigravity ha de fer servir el directori actiu de Codex, el port 56382 o la seva base local. Compareu els SHA abans de començar i llegiu l’`AGENTS.md` del repositori. Conserveu-ne les instruccions.

Traslladeu a Codex el SHA base, els commits, un resum del contracte de la font i de l’autorització de reutilització, les proves executades i una mostra sintètica o anonimitzada. Mantingueu captures privades, tokens i dades de menors fora de Git. Diferencieu els identificadors de cada font i les evidències internes i federatives. Codex reprodueix les proves, revisa l’abast i integra els canvis autoritzats. Només Codex prepara la publicació controlada i l’executa amb l’autorització corresponent.
