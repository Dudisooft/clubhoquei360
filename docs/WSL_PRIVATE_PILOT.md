# Pilot privat de ClubHoquei360 a WSL

La branca local `ops/wsl-private-pilot` parteix de la PR #54, commit `6931868`. El commit `383cb48` hi integra la jerarquia de convocatòries i l’inventari 2026/27. El pilot actualitza la seva base sintètica existent a l’arrencada i registra la migració amb el resum SHA-256 dins de PostgreSQL.

## Arrencada, estat i aturada

Des de PowerShell al directori del pilot al portàtil actual:

```powershell
.\pilot.ps1 start
.\pilot.ps1 status
.\pilot.ps1 verify
.\pilot.ps1 stop
```

Obriu una segona finestra per consultar l’estat o executar les proves. `start` manté la primera finestra ocupada. `verify` inicia sessió amb comptes ficticis i crea un partit de prova temporal. Comprova petició de reforç, proposta, publicació i recepció, a més de les denegacions segons el rol i el club.

Cal Ubuntu 24.04 WSL2, Node.js 24, npm i accés al Docker local. Executeu les ordres des de la còpia del pilot a WSL. Al portàtil actual, l'usuari WSL no té accés al socket de Docker. Codex ha executat les comprovacions amb l'usuari root de WSL, sense canviar grups ni permisos del socket.

```bash
npm ci --no-audit --no-fund
bash scripts/wsl-pilot.sh start
```

Mantingueu oberta la sessió d'arrencada i el portàtil despert. El web respon a `http://127.0.0.1:56380/` des de Windows. En una altra sessió, amb el mateix usuari WSL i el mateix estat:

```bash
bash scripts/wsl-pilot.sh status
bash scripts/wsl-pilot.sh verify
bash scripts/wsl-pilot.sh stop
```

El fitxer privat `accounts-private.json` dins del directori d'estat conté les credencials fictícies. El directori és `$HOME/.local/state/clubhoquei360-wsl-pilot` per defecte. Per a la sessió validada del portàtil es va usar `CH360_STAGING_WORK=/root/clubhoquei360-pilot/state` i el binari Node 24.16.0 a `/root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin`. Conserveu aquest directori en reiniciar el mateix pilot. L'aturada manté el volum PostgreSQL.

El pilot reutilitza el banc sintètic PostgreSQL, Supabase GoTrue i PostgREST del projecte. Comparteix els noms de contenidor i volum amb el banc 3A.3 i s'ha d'executar en exclusiva respecte a aquell banc. La xarxa Docker és interna i els dos processos HTTP escolten a loopback. El web serveix l'SDK del lockfile, configura Supabase al mateix origen i usa les sessions pròpies del pilot. Només presenta les rutes d'Auth necessàries i l'API de dades, subjecta a RLS. El portal d'administració, l'alta de comptes, les Edge Functions federatives i Storage queden fora de l'entrada web. El conjunt sintètic prescindeix de quatre migracions de l'importador que requereixen l'esquema federatiu preexistent.

## Còpia i restauració locals

Amb la base local engegada, executeu des de PowerShell:

```powershell
.\pilot.ps1 backup
$copia = Get-ChildItem "$env:USERPROFILE\ClubHoquei360-local-backups\*.tar.gpg" |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
.\pilot.ps1 restore $copia.FullName
```

La còpia xifrada amb GPG AES-256 es desa a `C:\Users\dudis\ClubHoquei360-local-backups`. Inclou el codi i la configuració versionats a `HEAD` i un bolcat complet de la base local amb els comptes ficticis. Confirmeu a Git els canvis que vulgueu incloure. Els fitxers privats d’operació, les credencials i les claus de WSL queden fora de l’arxiu. La clau de xifratge es genera a WSL al directori privat d’estat i cal conservar-la per desxifrar la còpia.

`restore` extreu el codi i la configuració en un directori privat nou de WSL i crea una base independent `ch360_restore_…` dins del PostgreSQL local. Requereix el contenidor del pilot arrencat amb els seus rols locals. La comanda retorna els noms del directori i de la base recuperats. L’aplicació en servei continua fent servir el seu volum habitual. La còpia i la clau depenen del mateix portàtil fins que es disposi d’un segon suport físic. Aquest procediment cobreix el pilot local. El Supabase productiu continua sense còpia restaurable verificada.

## Accés privat des de fora

Després de validar la jerarquia i l'inventari amb les proves locals, activeu Tailscale amb un node efímer a WSL. Les ordres següents usen el mateix directori d'estat. Mantingueu obertes les sessions de `daemon` i `serve`.

```bash
bash scripts/wsl-pilot-tailscale.sh prepare
bash scripts/wsl-pilot-tailscale.sh daemon
```

En una altra sessió, executeu `bash scripts/wsl-pilot-tailscale.sh login` i autoritzeu el node al tailnet escollit. Configureu l'accés HTTPS del tailnet perquè només les identitats o els dispositius del pilot puguin arribar al node pel port TCP 443. Amb la regla verificada, executeu `bash scripts/wsl-pilot-tailscale.sh serve`. Serve mostra l'adreça HTTPS privada. Consulteu-la també amb `bash scripts/wsl-pilot-tailscale.sh status`. Per retirar l'accés, atureu Serve i després el procés `daemon`.

Des d'un mòbil autoritzat amb Tailscale i dades mòbils, obriu l'adreça, inicieu sessió i comproveu lectura i desament d'un esborrany. Repetiu la prova d'accés amb un dispositiu fora del grup autoritzat i el rebuig entre comptes de clubs diferents. Només cal publicar el port HTTPS de Serve dins del tailnet. Mantingueu Funnel, redireccions del router i l'accés extern directe als ports de WSL desactivats.

## Pas de pilot a Supabase allotjat

1. Confirmeu amb cada club les categories pendents de l’[inventari](JERARQUIA_CONVOCATORIES_PR54.md) i el recorregut per rol. Les proves locals cobreixen 48 entrades amb PGlite i un recorregut amb JWT reals del pilot. La [proposta visual](DISSENY_CORPORATIU_PILOT.md) recull la revisió de pantalles i identitat.
2. Prepareu un projecte allotjat de preproducció amb credencials pròpies i un punt de restauració. Compareu l'esquema predecessor gestionat amb les migracions del repositori. Excloeu les llavors fictícies i distingiu les dades d'Auth, la configuració, els secrets server-side i els objectes Storage, si finalment es fan servir.
3. Assageu el desplegament i la restauració a preproducció. Verifiqueu l'accés de cada rol amb JWT reals, l'aïllament dels clubs, la compatibilitat de les migracions federatives i la recuperació. Abans d'apuntar el web a producció, obteniu l'autorització específica per a cada canvi i proveu el procediment de retorn.

Referències d'operació: [Supabase CLI local](https://supabase.com/docs/guides/local-development/cli/getting-started), [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve) i [Tailscale en espai d'usuari](https://tailscale.com/docs/concepts/userspace-networking).
