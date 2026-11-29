# Split

A simple app for two roommates to split bills.

- Each person has their own account (email + password).
- One person creates a split and the other joins with a 6-character invite code. A split holds at most 2 people.
- Expenses can be split 50/50, by percent, or by exact amounts.
- A running balance shows who owes whom. "Settle up" records a payment: who paid, how much, the method (Venmo/Zelle/Cash/Check/Other) and the date.
- The history shows every expense and payment. Each expense is marked **Paid**, **Partly paid** or **Unpaid**, with payments applied to the oldest expenses first.

The app is plain HTML/CSS/JS with no build step. [Supabase](https://supabase.com) (free tier) handles accounts, the database and live updates.

## One-time setup

1. Create a free project at supabase.com.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and click **Run**.
3. **Project Settings → API**: copy the **Project URL** and the **anon / publishable key** into `config.js`.
4. **Authentication → URL Configuration**: set **Site URL** to the address where the app will live (e.g. `https://<you>.github.io/split/`).

## Run locally

```
python -m http.server 8000
```

Open http://localhost:8000. Add `http://localhost:8000` to Supabase's redirect URLs if you test email confirmation locally.

## Deploy (GitHub Pages)

1. Push this folder to a GitHub repo.
2. Go to **Settings → Pages → Deploy from branch → `main` / root**.

## Files

- `index.html`: the screens
- `app.js`: logic (auth, data, balance math)
- `style.css`: styling
- `config.js`: Supabase URL + key
- `supabase/schema.sql`: database tables, security rules, create/join functions
