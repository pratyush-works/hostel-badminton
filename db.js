// Storage layer, backed by Postgres (works great with Supabase's free tier).
// We keep the exact same data "shape" as before (hostels, users, players,
// matches, nextId) and just store that whole object as one JSONB blob in a
// single-row table. This means server.js barely had to change — only load()
// and save() became async.
//
// Set DATABASE_URL as an environment variable, e.g.:
//   postgresql://postgres.xxxx:PASSWORD@aws-0-region.pooler.supabase.com:6543/postgres

const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('Missing DATABASE_URL environment variable. See README for setup.');
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false } // required for Supabase's hosted Postgres
});

function defaultData() {
  return {
    hostels: [],   // { id, name }
    users: [],     // { id, username, passwordHash, role: 'rep'|'admin', hostelId }
    players: [],   // { id, hostelId, name, category, partner, addedBy }
    matches: [],   // { id, round, category, hostel1Id, hostel2Id, scheduledTime, venue, status, score, winnerHostelId }
    nextId: { hostel: 1, user: 1, player: 1, match: 1 }
  };
}

let ready = null;

// Makes sure the table exists and has a starting row. Runs once, cached.
function init() {
  if (!ready) {
    ready = pool.query(`
      CREATE TABLE IF NOT EXISTS app_data (
        id INTEGER PRIMARY KEY,
        data JSONB NOT NULL
      )
    `).then(async () => {
      const { rows } = await pool.query('SELECT 1 FROM app_data WHERE id = 1');
      if (rows.length === 0) {
        await pool.query('INSERT INTO app_data (id, data) VALUES (1, $1)', [defaultData()]);
      }
    });
  }
  return ready;
}

async function load() {
  await init();
  const { rows } = await pool.query('SELECT data FROM app_data WHERE id = 1');
  return rows[0].data;
}

async function save(data) {
  await init();
  await pool.query('UPDATE app_data SET data = $1 WHERE id = 1', [data]);
}

function nextId(data, kind) {
  const id = data.nextId[kind]++;
  return id;
}

module.exports = { load, save, nextId };
