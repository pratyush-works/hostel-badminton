# Inter-Hostel Badminton Tournament Manager

A working prototype: hostel reps sign in, submit their players, and see
everyone else's team, schedule, and points table. Management signs in
separately and can create/edit hostels, players, matches, and results.

## Stack (and why)

- **Node.js + Express** — routing and server rendering, minimal setup.
- **EJS** — server-rendered HTML, so there's no separate frontend build step.
- **express-session + bcryptjs** — simple cookie-based login, passwords hashed.
- **A JSON file (`data.json`) as the database** — via `db.js`. No native
  modules, no DB server to install. It reads/writes one file with `fs`. This
  is the right amount of infrastructure for a tournament run by a few
  people, but it's the first thing to swap out if this grows (see below).

## Run it

```
cd hostel-badminton
npm install
npm start
```

Then open **http://localhost:3000**.

On first run, `data.json` is created automatically (empty). There's no
seeded admin account — you create one yourself:

1. Go to **Sign up → Management**, and use the code `ADMIN2026`
   (you can change this by setting the `ADMIN_CODE` environment variable
   before starting the server, e.g. `ADMIN_CODE=mycode npm start`).
2. Log in as management and add your hostels under the **Hostels** tab.
3. Send hostel reps to `/signup` — they pick their hostel from the dropdown
   (or type a new one, which creates it on the fly).
4. Reps add players from their dashboard. Everyone (reps and management)
   can see every hostel's roster.
5. Management schedules matches and, once a match is played, records the
   score and winner. The points table (2 pts per win) updates automatically
   for everyone.

Two roles, two dashboards:
- `/rep` — your own hostel's roster (add/remove players), read-only view
  of all other hostels, the schedule, and the points table.
- `/admin` — full control: hostels, every hostel's players, match
  scheduling, results entry, and a list of registered accounts.

## What I'd extend first

1. **Move off the JSON file to a real database** (SQLite via `better-sqlite3`,
   or Postgres) once more than a handful of people use it at once — the
   current setup reads/writes the whole file per request, which is simple
   but won't scale past light concurrent use.
2. **Rep signup approval / one-rep-per-hostel enforcement** — right now
   anyone can sign up and claim to represent a hostel. For a real
   tournament you'll want either an invite code per hostel or admin
   approval before a rep account is active.
3. **A bracket/fixture generator** — matches are currently entered one by
   one by management. For a knockout or round-robin format, auto-generating
   the fixture list from the hostel + player list would save a lot of
   manual entry.
4. **CSV export** of the roster and points table, for printing or sharing
   outside the app.
5. **Live updates** — right now the points table/schedule need a page
   refresh. A websocket or simple polling refresh would make it feel live
   during match day.

## File structure

```
hostel-badminton/
├── server.js         # all routes (auth, rep, admin)
├── db.js             # JSON file storage helpers
├── data.json          # created on first run — your data lives here
├── views/             # EJS templates
│   ├── login.ejs
│   ├── signup.ejs
│   ├── rep_dashboard.ejs
│   ├── admin_dashboard.ejs
│   └── partials/
└── public/style.css   # all styling
```
