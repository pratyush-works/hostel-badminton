const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const path = require('path');
const { load, save, nextId } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_CODE = process.env.ADMIN_CODE || 'ADMIN2026';
// Max players a single hostel can register. Change this one number (6-8 works well).
const MAX_PLAYERS_PER_HOSTEL = parseInt(process.env.MAX_PLAYERS_PER_HOSTEL || '8', 10);

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'hostel-badminton-dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 8 } // 8 hour session
}));

// Make current user available to every template
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.error = null;
  next();
});

// Wrap async route handlers so thrown errors reach Express's error handler
// instead of crashing the process.
function ah(fn) {
  return (req, res, next) => fn(req, res, next).catch(next);
}

// ---------- helpers ----------

function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user || req.session.user.role !== role) {
      return res.status(403).send('Forbidden — wrong account type for this page.');
    }
    next();
  };
}

// Compute standings table from match results
function computeStandings(data) {
  const table = {};
  for (const h of data.hostels) {
    table[h.id] = { hostelId: h.id, name: h.name, played: 0, won: 0, lost: 0, points: 0 };
  }
  for (const m of data.matches) {
    if (m.status !== 'completed' || !m.winnerHostelId) continue;
    const loserId = m.hostel1Id === m.winnerHostelId ? m.hostel2Id : m.hostel1Id;
    if (table[m.winnerHostelId]) {
      table[m.winnerHostelId].played += 1;
      table[m.winnerHostelId].won += 1;
      table[m.winnerHostelId].points += 2;
    }
    if (table[loserId]) {
      table[loserId].played += 1;
      table[loserId].lost += 1;
    }
  }
  return Object.values(table).sort((a, b) => b.points - a.points || b.won - a.won);
}

function hostelName(data, id) {
  const h = data.hostels.find(h => h.id === id);
  return h ? h.name : '—';
}

// ---------- auth ----------

app.get('/', (req, res) => {
  if (req.session.user) return res.redirect(req.session.user.role === 'admin' ? '/admin' : '/rep');
  res.redirect('/login');
});

app.get('/signup', ah(async (req, res) => {
  const data = await load();
  res.render('signup', { hostels: data.hostels, error: null, formData: {} });
}));

app.post('/signup', ah(async (req, res) => {
  const data = await load();
  const { username, password, role, hostelChoice, newHostelName, adminCode } = req.body;

  if (!username || !password || !role) {
    return res.render('signup', { hostels: data.hostels, error: 'Please fill in all fields.', formData: req.body });
  }
  if (data.users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
    return res.render('signup', { hostels: data.hostels, error: 'That username is already taken.', formData: req.body });
  }

  let hostelId = null;

  if (role === 'rep') {
    if (newHostelName && newHostelName.trim()) {
      const trimmed = newHostelName.trim();
      let existing = data.hostels.find(h => h.name.toLowerCase() === trimmed.toLowerCase());
      if (existing) {
        hostelId = existing.id;
      } else {
        hostelId = nextId(data, 'hostel');
        data.hostels.push({ id: hostelId, name: trimmed });
      }
    } else if (hostelChoice) {
      hostelId = parseInt(hostelChoice, 10);
    } else {
      return res.render('signup', { hostels: data.hostels, error: 'Pick your hostel or add a new one.', formData: req.body });
    }
  } else if (role === 'admin') {
    if (adminCode !== ADMIN_CODE) {
      return res.render('signup', { hostels: data.hostels, error: 'Incorrect management sign-up code.', formData: req.body });
    }
  } else {
    return res.render('signup', { hostels: data.hostels, error: 'Invalid account type.', formData: req.body });
  }

  const id = nextId(data, 'user');
  const passwordHash = bcrypt.hashSync(password, 10);
  data.users.push({ id, username, passwordHash, role, hostelId });
  await save(data);

  req.session.user = { id, username, role, hostelId };
  res.redirect(role === 'admin' ? '/admin' : '/rep');
}));

app.get('/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/login', ah(async (req, res) => {
  const data = await load();
  const { username, password } = req.body;
  const user = data.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.passwordHash)) {
    return res.render('login', { error: 'Wrong username or password.' });
  }
  req.session.user = { id: user.id, username: user.username, role: user.role, hostelId: user.hostelId };
  res.redirect(user.role === 'admin' ? '/admin' : '/rep');
}));

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

// ---------- hostel rep area ----------

app.get('/rep', requireLogin, requireRole('rep'), ah(async (req, res) => {
  const data = await load();
  const myHostel = data.hostels.find(h => h.id === req.session.user.hostelId);
  const myPlayers = data.players.filter(p => p.hostelId === req.session.user.hostelId);
  const allPlayersByHostel = data.hostels.map(h => ({
    hostel: h,
    players: data.players.filter(p => p.hostelId === h.id)
  }));
  const standings = computeStandings(data);
  const matches = data.matches
    .slice()
    .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''))
    .map(m => ({ ...m, hostel1Name: hostelName(data, m.hostel1Id), hostel2Name: hostelName(data, m.hostel2Id) }));

  res.render('rep_dashboard', {
    myHostel,
    myPlayers,
    allPlayersByHostel,
    standings,
    matches,
    maxPlayers: MAX_PLAYERS_PER_HOSTEL,
    limitReached: req.query.error === 'limit'
  });
}));

app.post('/rep/players/add', requireLogin, requireRole('rep'), ah(async (req, res) => {
  const data = await load();
  const { name, category, partner } = req.body;
  const currentCount = data.players.filter(p => p.hostelId === req.session.user.hostelId).length;

  if (currentCount >= MAX_PLAYERS_PER_HOSTEL) {
    return res.redirect('/rep?error=limit');
  }

  if (name && category) {
    const id = nextId(data, 'player');
    data.players.push({
      id,
      hostelId: req.session.user.hostelId,
      name: name.trim(),
      category,
      partner: (partner || '').trim(),
      addedBy: req.session.user.id
    });
    await save(data);
  }
  res.redirect('/rep');
}));

app.post('/rep/players/:id/delete', requireLogin, requireRole('rep'), ah(async (req, res) => {
  const data = await load();
  const playerId = parseInt(req.params.id, 10);
  const player = data.players.find(p => p.id === playerId);
  // Reps can only delete their own hostel's players
  if (player && player.hostelId === req.session.user.hostelId) {
    data.players = data.players.filter(p => p.id !== playerId);
    await save(data);
  }
  res.redirect('/rep');
}));

// ---------- admin area ----------

app.get('/admin', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const standings = computeStandings(data);
  const matches = data.matches
    .slice()
    .sort((a, b) => (a.scheduledTime || '').localeCompare(b.scheduledTime || ''))
    .map(m => ({ ...m, hostel1Name: hostelName(data, m.hostel1Id), hostel2Name: hostelName(data, m.hostel2Id) }));
  const playersByHostel = data.hostels.map(h => ({
    hostel: h,
    players: data.players.filter(p => p.hostelId === h.id)
  }));

  res.render('admin_dashboard', {
    hostels: data.hostels,
    playersByHostel,
    standings,
    matches,
    users: data.users
  });
}));

app.post('/admin/hostels/add', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const name = (req.body.name || '').trim();
  if (name && !data.hostels.find(h => h.name.toLowerCase() === name.toLowerCase())) {
    data.hostels.push({ id: nextId(data, 'hostel'), name });
    await save(data);
  }
  res.redirect('/admin');
}));

app.post('/admin/hostels/:id/delete', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const hostelId = parseInt(req.params.id, 10);
  data.hostels = data.hostels.filter(h => h.id !== hostelId);
  data.players = data.players.filter(p => p.hostelId !== hostelId);
  data.matches = data.matches.filter(m => m.hostel1Id !== hostelId && m.hostel2Id !== hostelId);
  await save(data);
  res.redirect('/admin');
}));

app.post('/admin/players/:id/delete', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const playerId = parseInt(req.params.id, 10);
  data.players = data.players.filter(p => p.id !== playerId);
  await save(data);
  res.redirect('/admin');
}));

app.post('/admin/matches/add', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const { round, category, hostel1Id, hostel2Id, scheduledTime, venue } = req.body;
  if (round && hostel1Id && hostel2Id && hostel1Id !== hostel2Id) {
    data.matches.push({
      id: nextId(data, 'match'),
      round,
      category: category || 'Open',
      hostel1Id: parseInt(hostel1Id, 10),
      hostel2Id: parseInt(hostel2Id, 10),
      scheduledTime: scheduledTime || '',
      venue: venue || '',
      status: 'scheduled',
      score: '',
      winnerHostelId: null
    });
    await save(data);
  }
  res.redirect('/admin');
}));

app.post('/admin/matches/:id/result', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const matchId = parseInt(req.params.id, 10);
  const { score, winnerHostelId } = req.body;
  const match = data.matches.find(m => m.id === matchId);
  if (match) {
    match.score = score || '';
    if (winnerHostelId) {
      match.winnerHostelId = parseInt(winnerHostelId, 10);
      match.status = 'completed';
    } else {
      match.winnerHostelId = null;
      match.status = 'scheduled';
    }
    await save(data);
  }
  res.redirect('/admin');
}));

app.post('/admin/matches/:id/delete', requireLogin, requireRole('admin'), ah(async (req, res) => {
  const data = await load();
  const matchId = parseInt(req.params.id, 10);
  data.matches = data.matches.filter(m => m.id !== matchId);
  await save(data);
  res.redirect('/admin');
}));

// Basic error handler so a DB hiccup shows a message instead of a blank page
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Something went wrong talking to the database. Check your DATABASE_URL and try again.');
});

app.listen(PORT, () => {
  console.log(`Hostel Badminton Tournament running at http://localhost:${PORT}`);
  console.log(`Management sign-up code: ${ADMIN_CODE}`);
});
