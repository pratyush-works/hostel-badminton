# Inter-Hostel Badminton Tournament Manager

A working prototype: hostel reps sign in, submit their players, and see
everyone else's team, schedule, and points table. Management signs in
separately and can create/edit hostels, players, matches, and results.

## Stack

- **Node.js + Express** — routing and server rendering.
- **EJS** — server-rendered HTML, no separate frontend build step.
- **express-session + bcryptjs** — cookie-based login, hashed passwords.
- **Postgres (via Supabase's free tier) as the database** — see `db.js`.
  Your whole app's data is stored as one JSON blob in a single Postgres
  table, so it's simple to reason about but actually persists — unlike a
  local file, it survives restarts, redeploys, and free-tier spin-downs.

## Set up your free database (Supabase)

1. Go to **supabase.com** → sign up → **New project**. Pick any name and
   a database password (save that password somewhere).
2. Once it's created, go to **Project Settings → Database → Connection
   string**. Choose the **"Transaction pooler"** option (port `6543`) —
   it works reliably from hosts like Render. Copy the URI and replace
   `[YOUR-PASSWORD]` in it with the password you set in step 1.
   It looks like:
   ```
   postgresql://postgres.xxxxx:YOUR-PASSWORD@aws-0-region.pooler.supabase.com:6543/postgres
   ```
3. You'll set this as the `DATABASE_URL` environment variable — locally
   and on Render (see below). The app creates its own table automatically
   the first time it runs, so there's nothing to set up in Supabase's
   table editor.

## Run it locally

```
cd hostel-badminton
npm install
```

Create a file named `.env` is not auto-loaded by this app (kept dependency-free),
so instead set the variable directly when starting, for example:

**Mac/Linux:**
```
DATABASE_URL="postgresql://...your connection string..." ADMIN_CODE=BADMINTON2026 npm start
```

**Windows PowerShell:**
```
$env:DATABASE_URL="postgresql://...your connection string..."; $env:ADMIN_CODE="BADMINTON2026"; npm start
```

Then open **http://localhost:3000**.

## Deploy on Render

1. Push this project to GitHub (if you haven't already).
2. Render dashboard → your web service → **Environment** tab → add:
   - `DATABASE_URL` = your Supabase connection string
   - `ADMIN_CODE` = the code hostel management needs to sign up with
3. Save — Render will redeploy automatically. Because data now lives in
   Supabase, not on Render's disk, your data survives every redeploy and
   every free-tier spin-down/wake-up from now on.

## First-time usage

There's no seeded admin account — you create one yourself:

1. Go to **Sign up → Management**, using your `ADMIN_CODE`.
2. Log in as management and add your hostels under the **Hostels** tab.
3. Send hostel reps to `/signup` — they pick their hostel from the dropdown
   (or type a new one, which creates it on the fly).
4. Reps add players from their dashboard. Everyone can see every hostel's
   roster.
5. Management schedules matches and records scores/winners once played.
   The points table (2 pts per win) updates automatically for everyone.

## How long will my data last now?

As long as you want, practically speaking:
- Supabase's free Postgres doesn't expire on a fixed schedule, but it
  **pauses after 7 days with zero API requests** — a real tournament with
  reps checking in regularly won't hit that. If it ever does pause, your
  data isn't deleted — you just click "Restore" in the Supabase dashboard.
- Render's free web service still spins down after 15 minutes idle, but
  that only affects the app being asleep for ~30-60s on the next visit —
  it no longer touches your data at all, since the data isn't stored on
  Render anymore.

## What I'd extend next

1. **Rep signup approval / one-rep-per-hostel enforcement** — right now
   anyone can sign up and claim to represent a hostel. Add an invite code
   per hostel, or admin approval before a rep account is active.
2. **A bracket/fixture generator** instead of management entering every
   match by hand.
3. **CSV export** of the roster and points table.
4. **Live updates** to the schedule/points table without a page refresh.

## File structure

```
hostel-badminton/
├── server.js         # all routes (auth, rep, admin)
├── db.js             # Postgres storage helpers
├── views/             # EJS templates
│   ├── login.ejs
│   ├── signup.ejs
│   ├── rep_dashboard.ejs
│   ├── admin_dashboard.ejs
│   └── partials/
└── public/style.css   # all styling
```
