# Proposta de disseny corporatiu per als clubs pilot

## Identitat visual

| Club | Referència visual verificada | Aplicació proposada |
|---|---|---|
| Igualada Hoquei Club | L’escut publicat pel club mostra blau i grana al contorn, amb blanc i groc al conjunt. [Escut publicat al web oficial](https://www.igualadahc.com/wp-content/uploads/2022/08/logo_igualada-300x300.png) | Escut a la capçalera del club. Blau i grana per a capçalera i accents, amb la distribució definitiva subjecta a contrast i aprovació del club. |
| Club Patí Manresa | La icona d’escut que publica el club mostra vermell i blanc grisós. [Escut publicat al web del club](https://infoclubpatimanresa.wordpress.com/wp-content/uploads/2020/04/cropped-escut-cpm-icona-web.png) | Escut a la capçalera, vermell als accents i superfícies clares. Demanar l’arxiu mestre i la paleta corporativa abans de fixar el tema. |

Els colors descriuen els arxius oficials publicats. Cal demanar els valors digitals aprovats i la variant d’escut per a fons clars i foscos. La proposta manté superfícies i estats funcionals compartits, amb etiquetes de text per a errors, propostes, publicacions i recepcions. En comptes multiclub, el tema segueix el club actiu. La vista global de plataforma fa servir la identitat de ClubHoquei360.

El model existent `app_private.callup_club_branding` ja associa color principal, color de capçalera i URL d’escut al club. En la fase visual cal validar aquests camps i reutilitzar la relació amb `club_id`. La vista prèvia de tema ha de funcionar amb les dades fictícies del pilot.

## Pantalles i navegació

| Àmbit | Pantalla actual i proposta |
|---|---|
| Superadministració | El Dashboard ofereix vista del compte i alta de clubs per CSV. Proposta de directori de clubs amb cerca i fitxa amb escut, estat i previsualització de la configuració dins dels permisos del compte. |
| Administració general | El Dashboard mostra clubs propis, temporades, equips i importació amb previsualització. Proposta de capçalera corporativa i pestanyes de temporades i equips, amb l’importador en el mateix context. Els accessos esportius depenen de les afiliacions existents. |
| Coordinació general | El Dashboard de convocatòries concentra setmana, equip, propostes, publicacions, recepcions i historial. Proposta de safata de propostes al costat de la setmana, filtres per temporada, secció, categoria i equip, i accés contextual a l’historial. El diàleg vigent manté l’aprovació i la publicació en una sola acció. Preveure a Configuració l’enllaç de Drive editable per temporada per al full setmanal, dins del rol de coordinació general i sense obrir ara el Drive privat. |
| Coordinació de secció | Mostrar les categories i equips assignats, les peticions de reforç, la plantilla i les propostes. Una proposta de modificació i la revisió publicada han de tenir etiquetes i ubicacions diferenciades. |
| Entrenador i delegat | Vista mòbil centrada en l’equip assignat. L’entrenador accedeix a la plantilla i demana reforços amb motiu. El delegat obre les publicacions i confirma la recepció de la revisió vigent. |

## Subcategories 2026/27

L’[inventari de convocatòries](INVENTARI_CONVOCATORIES_2026_27.csv) registra 37 entrades d’Igualada HC i 11 del CP Manresa. Les entrades representen inscripcions en competició. La Lliga Catalana pot coincidir amb un equip que ja figure en una altra competició.

- **Igualada HC** · Base amb Prebenjamí, Benjamí, Aleví, Infantil, Juvenil i Júnior. Femení amb FEM11, FEM13 i FEM15. Sènior amb Nacional Catalana, Segona, Tercera, OK Liga i OK Liga Plata Sud. La Lliga Catalana apareix com a competició al catàleg.
- **CP Manresa** · Base amb Prebenjamí, Benjamí, Aleví, Infantil, Juvenil i Júnior. Femení amb FEM17 i Segona Catalana. Sènior masculí amb Tercera Catalana.
- **Pendent de contrast amb els clubs** · Escola i iniciació fora del calendari federatiu, equip mixt i composició, possibles altes addicionals i codi RFEP del Rigat. Mostrar nivells Or, Plata i Bronze i variants A/B a partir del catàleg i l’assignació efectiva.

## Revisió

Primer es pot provar amb dades fictícies la capçalera multiclub i la pantalla setmanal de coordinació general a escriptori i mòbil. L’acceptació visual ha de verificar contrast, focus de teclat, club actiu i lectura dels estats. Les proves de rol del pilot comproven el flux aprovat.

Claude pot revisar el diff de disseny o els recorreguts per rol en una branca de revisió pròpia si es disposa d’accés. El material de revisió pot incloure fitxers versionats sense secrets, captures amb dades fictícies i el resum de proves. Codex integra les correccions a la branca del pilot després de revisar-les.
## Revisió del pilot Igualada HC · 23/11/2026

El tauler local ofereix una portada de superadministració, l’inventari cercable i l’accés a convocatòries. El tema fosc és el predeterminat i el selector desa la preferència al navegador. L’escut ve del web del club. El blau i el grana de la interfície s’inspiren en l’escut.

El tauler llegeix les 38 inscripcions del fitxer `ihc-inventory-2026-27.json`. La vista de convocatòries també ofereix un calendari de referència de 54 partits RFEP de les competicions 3568, 3575 i 3592. Aquest calendari deriva de la consulta federativa del 10/11/2026 i conserva només data, hora, equips, jornada i pavelló. La vista inclou un enllaç a la font per competició.

Hi ha una entrada explícita a la mostra fictícia de només lectura per a la superadministració. Els comptes de prova del club poden continuar exercitant els fluxos operatius sobre el banc fictici. Per validar convocatòries reals cal una còpia local autoritzada de les dades operatives del club.
