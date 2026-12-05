const express = require('express');
const axios = require('axios');
const cookieSession = require('cookie-session');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(cookieSession({
  name: 'session',
  keys: ['strawberry_secret_key_999'],
  maxAge: 24 * 60 * 60 * 1000
}));

// Automatically strip any hidden spaces or newlines from Railway variables
const CLIENT_ID = (process.env.DISCORD_CLIENT_ID || '').replace(/\s+/g, '');
const CLIENT_SECRET = (process.env.DISCORD_CLIENT_SECRET || '').replace(/\s+/g, '');
const REDIRECT_URI = (process.env.REDIRECT_URI || '').replace(/\s+/g, '');

let keys = [{ key: 'KEY-TEST-1234', hwid: 'Unbound', status: 'Active' }];

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Strawberry Hub — Login</title>
      <style>
        body { margin:0; font-family:system-ui,sans-serif; background:#09090b; color:#fff; display:flex; min-height:100vh; align-items:center; justify-content:center; }
        .card { background:#121216; border:1px solid #27272a; border-radius:16px; padding:40px; max-width:420px; width:90%; text-align:center; }
        h1 { font-size:28px; margin-bottom:10px; }
        p { color:#a1a1aa; font-size:15px; line-height:1.5; margin-bottom:28px; }
        .btn { display:block; background:#5865F2; color:#fff; text-decoration:none; padding:14px; border-radius:10px; font-weight:600; font-size:16px; }
      </style>
    </head>
    <body>
      <div class="card">
        <div style="color:#818cf8; font-size:12px; font-weight:700; letter-spacing:1px; margin-bottom:8px;">YOUR NEXT RELEASE STARTS HERE</div>
        <h1>Code freely. <em>Ship confidently.</em></h1>
        <p>Connect your Discord account to manage Lua protection, whitelist keys, and server delivery.</p>
        <a href="/login" class="btn">Continue with Discord</a>
      </div>
    </body>
    </html>
  `);
});

app.get('/login', (req, res) => {
  if (!CLIENT_ID || !REDIRECT_URI.startsWith('http')) {
    return res.send(`Config Error: CLIENT_ID="${CLIENT_ID}" REDIRECT_URI="${REDIRECT_URI}"`);
  }
  const url = `https://discord.com{CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&response_type=code&scope=identify%20guilds`;
  res.redirect(url);
});

app.get('/callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.redirect('/');
  try {
    const tokenRes = await axios.post('https://discord.com', new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI
    }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });

    const userRes = await axios.get('https://discord.com', {
      headers: { Authorization: `Bearer ${tokenRes.data.access_token}` }
    });

    req.session.user = userRes.data;
    res.redirect('/dashboard');
  } catch (err) {
    res.send('Discord Login Error: ' + (err.response?.data?.error_description || err.message));
  }
});

app.get('/dashboard', (req, res) => {
  if (!req.session.user) return res.redirect('/');
  const rows = keys.map(k => `<tr><td>${k.key}</td><td>${k.hwid}</td><td>${k.status}</td></tr>`).join('');
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Workspace Dashboard</title>
      <style>
        body { margin:0; font-family:system-ui,sans-serif; background:#09090b; color:#fff; padding:24px; }
        .container { max-width:800px; margin:auto; }
        .header { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #27272a; padding-bottom:16px; margin-bottom:24px; }
        button { background:#5865F2; color:#fff; border:none; padding:10px 18px; border-radius:8px; font-weight:600; cursor:pointer; }
        table { width:100%; border-collapse:collapse; margin-top:20px; background:#121216; border-radius:10px; overflow:hidden; }
        th, td { padding:14px; text-align:left; border-bottom:1px solid #27272a; }
        th { color:#a1a1aa; font-size:13px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <div>Welcome, <strong>${req.session.user.username}</strong></div>
          <a href="/logout" style="color:#a1a1aa; text-decoration:none;">Logout</a>
        </div>
        <form action="/generate" method="POST">
          <button type="submit">+ Generate Whitelist Key</button>
        </form>
        <table>
          <thead><tr><th>License Key</th><th>Bound HWID</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </body>
    </html>
  `);
});

app.post('/generate', (req, res) => {
  if (!req.session.user) return res.redirect('/');
  const newKey = 'KEY-' + Math.random().toString(36).substring(2, 10).toUpperCase();
  keys.push({ key: newKey, hwid: 'Unbound', status: 'Active' });
  res.redirect('/dashboard');
});

app.get('/verify', (req, res) => {
  const { key, hwid } = req.query;
  const found = keys.find(k => k.key === key && k.status === 'Active');
  if (!found) return res.status(403).send('-- Invalid Key');
  if (found.hwid === 'Unbound' && hwid) found.hwid = hwid;
  if (found.hwid !== hwid) return res.status(403).send('-- HWID Mismatch');
  res.send('print("Whitelist Verified! Script Loaded.")');
});

app.get('/logout', (req, res) => {
  req.session = null;
  res.redirect('/');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
