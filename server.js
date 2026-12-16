const express = require('express');
const session = require('express-session');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const app = express();
const port = process.env.PORT || 3000;
const REDIRECT_URI = 'https://rob-run-hungary-dashboard-production.up.railway.app/auth/discord/callback';
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1582880168387805326';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const DATA_DIR = process.env.DATA_DIR || '/data';
fs.mkdirSync(DATA_DIR, { recursive: true });
const CONFIG_FILE = path.join(DATA_DIR, 'dashboard-config.json');
const readConfigs = () => { try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch { return { guilds: {} }; } };
let configs = readConfigs();
const saveConfigs = () => {
  const temp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(configs, null, 2), { mode: 0o600 });
  fs.renameSync(temp, CONFIG_FILE);
};

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use(session({
  name: 'rrh.sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(48).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: 'auto', sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

const requireAuth = (req, res, next) => req.session.discordUser ? next() : res.status(401).json({ error: 'Bejelentkezés szükséges.' });
const discordApi = async (url, token) => {
  const response = await fetch('https://discord.com/api/v10' + url, {
    headers: { Authorization: 'Bearer ' + token }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'Discord API hiba: ' + response.status);
  return data;
};
async function requireGuildManager(req, res, next) {
  const guildId = String(req.params.guildId || '');
  if (!/^\d{17,20}$/.test(guildId)) return res.status(400).json({ error: 'Érvénytelen szerverazonosító.' });
  try {
    const guilds = await discordApi('/users/@me/guilds', req.session.discordAccessToken);
    const guild = guilds.find(g => g.id === guildId);
    if (!guild || !(guild.owner || (BigInt(guild.permissions) & 0x8n) === 0x8n || (BigInt(guild.permissions) & 0x20n) === 0x20n)) {
      return res.status(403).json({ error: 'Ehhez a szerverhez nincs kezelési jogosultságod.' });
    }
    req.guildId = guildId;
    next();
  } catch (error) {
    return res.status(502).json({ error: 'A Discord-jogosultság ellenőrzése nem sikerült.' });
  }
}
const defaultConfig = () => ({
  raid: { raidRoleId: '', notificationChannelId: '' },
  moderation: { logChannelId: '', defaultTimeoutMinutes: 10, enabledCommands: ['warn','warnings','clearwarns','timeout','untimeout','kick','ban','tempban','unban','purge','lock','unlock','slowmode','userinfo','history','modstats','nickname','note','notes','automod'], automod: { enabled: false, blockInvites: false, spamLimit: 5, badWords: [] } }
});

app.get('/auth/discord', (req, res) => {
  if (!CLIENT_SECRET) return res.status(503).send('Hiányzik a DISCORD_CLIENT_SECRET Railway változó.');
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, response_type: 'code', scope: 'identify guilds', state });
  res.redirect('https://discord.com/oauth2/authorize?' + params.toString());
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error) return res.redirect('/?login=cancelled');
    if (!code || !state || state !== req.session.oauthState) return res.status(400).send('Érvénytelen OAuth állapot. Próbálj újra belépni.');
    delete req.session.oauthState;
    if (!CLIENT_SECRET) return res.status(503).send('Hiányzik a DISCORD_CLIENT_SECRET beállítás.');
    const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code', code: String(code), redirect_uri: REDIRECT_URI })
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok) throw new Error(tokens.error_description || tokens.error || 'Token csere sikertelen.');
    const user = await discordApi('/users/@me', tokens.access_token);
    req.session.discordUser = { id: user.id, username: user.username, global_name: user.global_name, avatar: user.avatar };
    req.session.discordAccessToken = tokens.access_token;
    res.redirect('/dashboard');
  } catch (error) {
    console.error('Discord OAuth callback:', error.message);
    res.status(500).send('A Discord-belépés nem sikerült. Kérjük, próbáld újra.');
  }
});

app.get('/api/me', (req, res) => {
  if (!req.session.discordUser) return res.json({ loggedIn: false });
  res.json({ loggedIn: true, user: req.session.discordUser });
});
app.get('/api/guilds', requireAuth, async (req, res) => {
  try {
    const guilds = await discordApi('/users/@me/guilds', req.session.discordAccessToken);
    const manageable = guilds.filter(g => g.owner || (BigInt(g.permissions) & 0x8n) === 0x8n || (BigInt(g.permissions) & 0x20n) === 0x20n)
      .map(g => ({ id: g.id, name: g.name, icon: g.icon, owner: g.owner }));
    res.json({ guilds: manageable });
  } catch (error) {
    console.error('Guild list:', error.message);
    res.status(502).json({ error: 'Nem sikerült lekérni a Discord-szervereket. Jelentkezz be újra.' });
  }
});
app.get('/api/config/:guildId', requireAuth, requireGuildManager, (req, res) => {
  res.json(configs.guilds[req.guildId] || defaultConfig());
});
app.put('/api/config/:guildId', requireAuth, requireGuildManager, (req, res) => {
  const body = req.body || {};
  const raid = body.raid || {}, moderation = body.moderation || {}, automod = moderation.automod || {};
  const id = v => typeof v === 'string' && /^\d{17,20}$/.test(v) ? v : '';
  const minutes = Number(moderation.defaultTimeoutMinutes);
  const allowed = new Set(defaultConfig().moderation.enabledCommands);\n  const badWords = Array.isArray(automod.badWords) ? [...new Set(automod.badWords.filter(x => typeof x === 'string').map(x => x.trim().toLowerCase()).filter(x => x.length > 0 && x.length <= 50))].slice(0, 100) : [];
  const enabledCommands = Array.isArray(moderation.enabledCommands) ? [...new Set(moderation.enabledCommands.filter(x => allowed.has(x)))] : defaultConfig().moderation.enabledCommands;
  configs.guilds[req.guildId] = {
    raid: { raidRoleId: id(raid.raidRoleId), notificationChannelId: id(raid.notificationChannelId) },
    moderation: {
      logChannelId: id(moderation.logChannelId),
      defaultTimeoutMinutes: Number.isInteger(minutes) ? Math.min(40320, Math.max(1, minutes)) : 10,
      enabledCommands
    }
  };
  saveConfigs();
  res.json({ ok: true, config: configs.guilds[req.guildId], note: 'A beállítások a vezérlőpult tárhelyére mentődtek. A futó botokkal való szinkronizálás külön integrációs lépés.' });
});

app.post('/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/health', (req, res) => res.json({ ok: true, service: 'rob-run-hungary-dashboard' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/dashboard', (req, res) => {
  if (!req.session.discordUser) return res.redirect('/?login=required');
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(port, '0.0.0.0', () => console.log('Dashboard listening on ' + port));
