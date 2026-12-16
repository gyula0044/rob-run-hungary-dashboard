# ROB RUN HUNGARY Dashboard

Discord OAuth2 login and server selection for the ROB RUN HUNGARY bot dashboard.

## Railway environment variables

Set these in the dashboard service:

- `DISCORD_CLIENT_ID=1582880168387805326`
- `DISCORD_CLIENT_SECRET` — copy from Discord Developer Portal → OAuth2 → Client Secret. Keep it secret; never commit it to GitHub or send it in chat.
- `SESSION_SECRET` — generate a long random value (at least 32 bytes). Keep it only in Railway Variables.

## Discord Developer Portal

Add this exact OAuth2 Redirect URI:

`https://rob-run-hungary-dashboard-production.up.railway.app/auth/discord/callback`

OAuth scopes used: `identify`, `guilds`. The app uses the authorization-code flow and validates the OAuth state value.

## Current functionality and limitations

- Discord login and listing servers where the signed-in user owns the server or has Manage Server / Administrator permissions.
- Server selection UI and bot dashboard shell.
- The RAID Bot and Moderator Bot are public invite targets. Clan Bot remains private.
- Actual live configuration forms and bot API integration are not implemented yet. Do not treat the dashboard shell as changing bot settings.
- For production multi-user use, configure a persistent session store (the default Express MemoryStore is suitable only for initial testing / single-instance development).
- Bot tokens must remain server-side in Railway Variables and must never be exposed to browser code.
