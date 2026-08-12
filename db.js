// Tiny file-based "database". No native modules, no setup —
// just a JSON file on disk. Fine for a small tournament's traffic.
// Swap this out for real SQL later (see README "What to extend").

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data.json');

function defaultData() {
  return {
    hostels: [],   // { id, name }
    users: [],     // { id, username, passwordHash, role: 'rep'|'admin', hostelId }
    players: [],   // { id, hostelId, name, category, partner, addedBy }
    matches: [],   // { id, round, category, hostel1Id, hostel2Id, scheduledTime, venue, status, score, winnerHostelId }
    nextId: { hostel: 1, user: 1, player: 1, match: 1 }
  };
}

function load() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultData(), null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

function save(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

function nextId(data, kind) {
  const id = data.nextId[kind]++;
  return id;
}

module.exports = { load, save, nextId };
