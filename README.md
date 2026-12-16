# ROB RUN HUNGARY Dashboard

A ROB RUN HUNGARY botközpontja. A weboldal nyilvános botmeghívókat és Discord-alapú szerverválasztó vezérlőpultot tartalmaz.

## Discord botok

- RAID Bot Application ID: `1572613819522621481`
- Moderátor Bot Application ID: `1576857637474009119`
- Klán Bot: privát, nincs nyilvános meghívó.

A főoldalon a RAID és Moderátor Bot meghívólinkje a fenti Application ID-ket használja. A bot tokenje soha nem kerülhet a weboldalba vagy a GitHubra.

## Railway environment variables

A dashboard service-en:

- `DISCORD_CLIENT_ID` — a vezérlőpult Discord OAuth alkalmazásának Client ID-ja (nem a RAID vagy Moderátor Bot ID-ja).
- `DISCORD_CLIENT_SECRET` — a vezérlőpult OAuth alkalmazásának titka. Csak Railway Variables mezőben tárold.
- `SESSION_SECRET` — hosszú, véletlenszerű titok, csak Railway Variables mezőben.
- `PORT` — a Railway által biztosított port.

OAuth Redirect URI:

`https://rob-run-hungary-dashboard-production.up.railway.app/auth/discord/callback`

OAuth scopes: `identify`, `guilds`.

## Jelenlegi állapot és korlátok

- A főoldal tartalmazza a RAID Bot és Moderátor Bot meghívását.
- A Klán Bot privát marad.
- A Discord OAuth belépés és a kezelhető szerverek listázása a dashboard kódjában szerepel.
- A szerver kiválasztása és a vezérlőpult felülete jelenleg csak alapváz: a beállítások tényleges mentése és továbbítása a futó botoknak MÉG NINCS összekötve.
- A botok több szerveren történő biztonságos használatához a konfigurációt és minden tárolt adatot guild ID szerint kell elkülöníteni.
- A webes vezérlőpult beállításaihoz szerveroldali jogosultságellenőrzés szükséges. A böngészőből érkező guild ID önmagában nem tekinthető jogosultságnak.
- Éles használathoz tartós session store szükséges; az Express alapértelmezett MemoryStore-ja csak kezdeti tesztelésre való.
- Bot tokeneket kizárólag szerveroldali Railway Variables mezőben tárolj. Soha ne küldd el chatben, és ne commitold GitHubra.

## Következő telepítési lépés

A GitHub módosításai önmagukban nem bizonyítják a Railway deploy sikerét. A Railway szolgáltatás logjában ellenőrizd a sikeres buildet és az alkalmazás indulását. A dashboard és a botok tényleges összekötéséhez a Railway szolgáltatások környezeti változóit és a bot API-kódját is be kell állítani.
