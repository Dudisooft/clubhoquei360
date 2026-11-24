# Especificació funcional

La [matriu de la integració IHC](docs/INTEGRACIO_IHC.md) és la referència de funcions recuperades, diferències històriques i cobertura del pilot anterior. Per al principal, l'estat verificat consta a [PROJECT_STATUS](PROJECT_STATUS.md).

| Entrada | Funció |
|---|---|
| `/`, `dashboard.html` | Tauler, selecció de club, permisos, configuració CSV i tasques derivades |
| `dashboard.html?vista=convocatories`, `convocatoria.html` | Setmana/equip, preparació, propostes, revisió, publicació i recepció |
| `historial.html` | Centre de dades: equips, fitxes, composició, competicions i historial |
| `partit-consulta.html`, `partit.html` | Consulta del partit, font oficial i entrades de mode segons capacitat |
| `base.html`, `avancat.html` | Preparació, alineacions, registre en directe, diferit i vídeo segons permisos |
| `estadistiques.html` | Incidències, revisió, cobertura, sessió i estadístiques |

La [jerarquia de convocatòries](docs/JERARQUIA_CONVOCATORIES_PR54.md) documenta l'abast. L'administració global té configuració de plataforma; l'administració de club opera dins l'àmbit del club. La coordinació general aprova i publica; coordinació de secció prepara propostes dins les assignacions. L'entrenador consulta la plantilla pròpia i demana reforços justificats. El delegat consulta publicacions del seu equip i confirma la recepció per revisió. El WhatsApp es previsualitza i es copia localment. Les accions de partit i estadística segueixen [els permisos del mòdul](docs/statistics-operations.md).

La identitat IHC fa servir l'escut, accents del club, el mode fosc inicial i el clar persistent al navegador. `club-theme.js`, `club-theme.css`, `dashboard-theme.js` i `workspace-skin.js` porten el tema per les pantalles. Vegeu [disseny corporatiu](docs/DISSENY_CORPORATIU_PILOT.md). La validació amb comptes de prova del pilot antic és evidència històrica. Al principal falta la passada autenticada.
