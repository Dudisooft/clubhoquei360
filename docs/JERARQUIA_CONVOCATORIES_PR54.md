# ClubHoquei360 · Jerarquia de convocatòries

Còpia aïllada de la PR #54 a `6931868`, preparada el 23 de novembre de 2026. Abast funcional del Dashboard, la configuració CSV que mostra i les RPC de convocatòries. Els permisos de registre de partit, estadístiques i consulta federativa de la resta del producte es gestionen amb els seus fluxos existents.

## Jerarquia

```mermaid
flowchart TD
    P["Superadministració de plataforma"]
    I["Igualada HC"]
    M["CP Manresa"]
    P -->|Alta de clubs| I
    P -->|Alta de clubs| M
    I --> AI["Administració general IHC"]
    I --> GI["Coordinació general IHC"]
    M --> AM["Administració general Manresa"]
    M --> GM["Coordinació general Manresa"]
    AI --> EI["Temporades i equips IHC"]
    AM --> EM["Temporades i equips Manresa"]
    GI --> SI["Coordinació de secció IHC"]
    GM --> SM["Coordinació de secció Manresa"]
    SI --> TI["Equips i categories assignats IHC"]
    SM --> TM["Equips i categories assignats Manresa"]
    TI --> RI["Entrenadors i delegats per equip"]
    TM --> RM["Entrenadors i delegats per equip"]
```

| Rol | Àmbit | Accions de convocatòries i configuració |
|---|---|---|
| Superadministració | Plataforma | Alta de clubs per CSV. Les afiliacions explícites donen accés als àmbits esportius del compte. |
| Administració general | Club propi | Temporades i equips per CSV. L’accés esportiu requereix una afiliació esportiva pròpia. |
| Coordinació general | Club propi | Preparació directa, revisió de propostes, aprovació i publicació, modificacions, historial i comprovació de recepcions. Gestiona les assignacions per categoria del seu club i temporada. |
| Coordinació de secció | Equips assignats, categories assignades o tots dos | Selecció manual, reforços elegibles, revisió de peticions i desament de propostes inicials o de modificació. Pot gestionar la plantilla i les preferències dels equips assignats. |
| Entrenadors | Equips assignats | Consulta de la plantilla pròpia, selecció d’un reforç elegible per a un partit i motiu esportiu obligatori. Seguiment de les peticions pròpies. |
| Delegats | Equips assignats | Consulta de convocatòries publicades i confirmació de recepció per revisió. Previsualització i còpia del text de WhatsApp sense noms. |

El servidor agrega les afiliacions actives per club i equip. Un entrenador amb afiliació de delegat al mateix equip pot demanar reforços i confirmar una publicació. Una afiliació de coordinació general d'un club només habilita les publicacions d'aquell club.

Les assignacions individuals reutilitzen `club_memberships` amb `section_coordinator` i l'identificador de cada equip. Per donar d'alta o retirar una categoria a un membre del club, el coordinador general pot operar la RPC `set_callup_section_category` amb temporada, categoria, compte i estat. Es poden combinar diverses files de cadascun dels dos tipus. La pantalla de gestió d'afiliacions i assignacions queda pendent de la revisió visual.

## Flux de convocatòries

1. L'entrenador consulta la plantilla i, quan cal, tria un reforç elegible i en justifica la petició. La petició queda desada per als coordinadors amb accés a l'equip.
2. La coordinació de secció revisa les peticions i prepara una proposta amb selecció manual. La coordinació general també la pot preparar directament. Una proposta de modificació preserva la revisió publicada mentre es revisa.
3. La coordinació general revisa jugadors, responsables i solapaments i confirma l'aprovació i la publicació en una sola operació. El servidor comprova l'elegibilitat i la revisió vigent abans de fer visible la convocatòria.
4. El delegat consulta la publicació i confirma la recepció de la revisió concreta. La revisió nova requereix confirmació pròpia.
5. Les pantalles amb previsualització de WhatsApp generen text logístic editable i permeten copiar-lo al porta-retalls.

## Inventari per a la revisió visual

| Rol | Pantalles, controls i subcategories existents | Punts per revisar |
|---|---|---|
| Superadministració | `dashboard.html`, accés intern, Vista del compte, previsualització dels rols i configuració CSV de clubs. La previsualització utilitza les dades a què ja té accés el compte. | Directori i fitxa del club, alta d'administradors, selecció de club en comptes multirol i previsualització amb dades fictícies. |
| Administració general | `dashboard.html`, configuració CSV, Clubs propis, Temporades, Equips, previsualització i confirmació d'importació. | Pantalla pròpia del club, altes i baixes d'afiliacions, límits entre dades administratives i esportives. |
| Coordinació general | `dashboard.html?vista=convocatories`, tasques, vista setmanal, equip seleccionat, tria de club/equip, partits anteriors, candidatures, selecció, responsables, repàs de l'acta quan és comparable, historial, diàleg d'aprovació, recepcions i text de WhatsApp. | Destacar propostes pendents, assignacions per equip i categoria, accés a la temporada i a les seccions femení, base i sènior segons el catàleg real. |
| Coordinació de secció | Mateix Dashboard en els seus equips, plantilla, reforços elegibles, peticions, proposta, historial, acta comparable, preferències i importació de plantilla. | Fer visibles els equips/categories assignats i distingir una proposta de la publicació vigent. |
| Entrenadors | Dashboard amb equip assignat, plantilla de l'equip i detall del partit amb formulari de reforç, motiu i peticions pròpies. | Accés a plantilla quan l'equip queda sense calendari i recorregut mòbil per demanar reforç. |
| Delegats | Dashboard amb publicacions, llista nominal, responsables, historial publicat, recepció i previsualització logística. | Prioritzar publicacions pendents de confirmació i indicador de revisió al mòbil. |

Menú compartit existent. `Inici` i `Convocatòries` obren el Dashboard. `convocatoria.html` hi redirigeix. `Partit` i `Historial` tenen recorreguts propis. `Equips i jugadors`, `Coordinació`, `Entrenaments`, `Tasques` i `Documents` apunten a pantalles en construcció. Es podran revisar les pantalles per rol i els enllaços a Mode Base, Avançat, Estadístiques i Consulta de partit quan es defineixi la revisió visual.

## Equips 2026/27 i abast de la verificació

[Inventari CSV](INVENTARI_CONVOCATORIES_2026_27.csv) amb 37 entrades d'Igualada HC i 11 del CP Manresa. Les 46 entrades FECAPA es basen en el registre local de la revisió prèvia. La Lliga Catalana pot repetir un equip que també juga en una altra competició. Les dues entrades RFEP d'Igualada són SIMAR i Rigat. S'ha mantingut buit el codi d'equip de Rigat pendent de verificació. [Índex d'Igualada HC](https://hoqueicat.cat/clubs/igualada-hc) · [Índex del CP Manresa](https://hoqueicat.cat/clubs/cp-manresa) · [RFEP OK Liga](https://www.hockeypatines.fep.es/league/3150?liga=3568&vista=plantillas) · [RFEP OK Liga Plata Sud](https://www.hockeypatines.fep.es/league/3575).

La prova crea un partit de catàleg i una plantilla fictícia per cada entrada. Verifica proposta de secció, denegació al coordinador de l'altre club i als entrenadors, aprovació i publicació pròpies i recepció pel delegat. També cobreix la vista setmanal, les assignacions a diversos equips i categories, la modificació privada d'una publicació, l'elegibilitat i els multirols. Les proves de navegador utilitzen respostes simulades de les RPC.

Queda per contrastar amb els clubs l'escola sense calendari federatiu, la iniciació del Manresa, la composició dels equips mixtos i les possibles inscripcions addicionals. La verificació directa FECAPA de la revisió anterior va quedar limitada per HTTP 403. La càrrega i la vinculació de l'inventari amb comptes, calendaris i plantilles reals queden pendents. La passada integral GoTrue/PostgREST també queda pendent. La verificació present utilitza Chromium i PostgreSQL local PGlite amb usuaris ficticis.

La passada dirigida ha completat 20 proves Node amb PGlite per al flux i els permisos, i 18 proves Playwright amb Chromium per al Dashboard, l'accés directe, la còpia del missatge i els recorreguts per rol. La compilació estàtica local ha acabat correctament. El compte de WSL ha rebut «permission denied» al sòcol Docker en comprovar la disponibilitat del banc GoTrue/PostgREST.
