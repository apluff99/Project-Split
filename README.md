# Project Split

A small web app for splitting shared household expenses (rent, electricity,
internet, gas, TV, groceries, misc) between roommates, with per-expense
custom splits, a running net balance ("who owes whom"), and a settle-up flow.
Login is email + a one-time code, no passwords. Installable to a phone home
screen as a PWA.

This is a standalone project — kept fully separate from any other app in
this account (different repo, different hosting, different config).

## Stack

- Next.js (App Router, TypeScript) + Tailwind CSS
- Auth.js (Credentials provider) with a custom email one-time-code flow
- Postgres via Prisma (driver adapter: `@prisma/adapter-pg`)
- Resend for sending login codes
- Vercel Blob for receipt photo uploads
- Deploys to Vercel

## One-time setup (before this runs end-to-end)

1. **Database** — create a free Postgres database (e.g. [Neon](https://neon.tech)
   or Vercel Postgres) and put its connection string in `.env.local` as
   `DATABASE_URL`.
2. **Run migrations**:
   ```bash
   npx prisma migrate dev --name init
   ```
3. **Seed the first admin roommate** — set `SEED_ADMIN_EMAIL` in `.env.local`
   to your own email, then:
   ```bash
   npx prisma db seed
   ```
   This is the only account that can log in until it adds other roommates'
   emails from the in-app Settings page.
4. **Resend** — create a free account at [resend.com](https://resend.com),
   generate an API key, and put it in `.env.local` as `RESEND_API_KEY`. For
   real use you'll want to verify a sending domain and set
   `RESEND_FROM_EMAIL`; for local testing Resend's default `onboarding@resend.dev`
   sender works but only delivers to the account owner's own email.
5. **Vercel Blob** — once the project is linked to Vercel, create a Blob
   store from the Vercel dashboard (Storage tab) and pull its token into
   `.env.local` as `BLOB_READ_WRITE_TOKEN` (`vercel env pull` does this
   automatically once attached).

`.env.example` lists every variable needed.

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You'll be redirected to
`/login` until you sign in with a seeded/allowed email.

## Deployment

Not yet set up — plan is a new Vercel project pointed at
`https://github.com/apluff99/Project-Split.git`, with `DATABASE_URL`,
`AUTH_SECRET`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and
`BLOB_READ_WRITE_TOKEN` configured as environment variables there.

## Backlog (not built yet)

- AI-vision receipt auto-read to prefill the total from a photo (v1
  intentionally takes the total as manual input; the photo is stored for
  reference only).
