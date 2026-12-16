const express = require('express');
const session = require('express-session');
const path = require('node:path');
const crypto = require('node:crypto');

const app = express();
const port = process.env.PORT || 3000;
const REDIRECT_URI = 'https://rob-run-hungary-dashboard-production.up.railway.app/auth/discord/callback';
const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1582880168387805326';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json());
app.use(session({
  name: 'rrh.sid',
  secret: process.env.SESSION_SECRET || 'CHANGE_THIS_SESSION_SECRET_BEFORE_LOGIN',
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

app.get('/auth/discord', (req, res) => {
  if (!CLIENT_SECRET) return res.status(503).send('A Discord OAuth még nincs teljesen beállítva. Hiányzik a DISCORD_CLIENT_SECRET Railway változó.');
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify guilds',
    state
  });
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
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: REDIRECT_URI
      })
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok) throw new Error(tokens.error_description || tokens.error || 'Token csere sikertelen.');
    const user = await discordApi('/users/@me', tokens.access_token);
    req.session.discordUser = { id: user.id, username: user.username, global_name: user.global_name, avatar: user.avatar };
    req.session.discordAccessToken = tokens.access_token;
    req.session.discordRefreshToken = tokens.refresh_token;
    req.session.discordTokenExpiresAt = Date.now() + (tokens.expires_in || 604800) * 1000;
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

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/health', (req, res) => res.json({ ok: true, service: 'rob-run-hungary-dashboard' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/dashboard', (req, res) => {
  if (!req.session.discordUser) return res.redirect('/?login=required');
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(port, '0.0.0.0', () => console.log('Dashboard listening on ' + port));
