# Borderlink Platform

Website + CMS for **Borderlink** (b'OrderLink, "Shop Beyond Borders"): cross-border shopping between Indonesia and Taiwan / Singapore.

- **Building with Claude Code?** Start with [CLAUDE.md](CLAUDE.md).
- **Infra IDs, status, open tasks, roadmap:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

| Layer | Service | Notes |
|---|---|---|
| Frontend + backend | **Vercel** (project `globeli-platform`) | Next.js 16 App Router, Server Actions, functions in `hnd1` (Tokyo) |
| Database, auth, storage | **Supabase** (project `Globeli Indonesia Platform`, Tokyo) | Postgres 17, Row Level Security on every table |
| Code | **GitHub** `globeliindonesia/Globeli-Platform` | Push to `main` → production deploy. Other branches → preview deploy |

## Structure

```
src/
  app/
    (site)/               Public website: homepage, Minta Beliin form, katalog, terms
    (auth)/login/         CMS login (email + password)
    admin/                CMS, protected: admin & editor only
      requests/           Minta Beliin requests from the website
      users/              Manage CMS users and roles (admin only)
      content/ products/ media/ settings/   Upcoming modules
    no-access/            Shown to signed-in users with the viewer role
  lib/
    auth.ts               getCurrentProfile, requireStaff, requireAdmin
    supabase/             Supabase clients (server / browser)
  proxy.ts                Refreshes the session, guards /admin and /login
  types/database.ts       Generated Supabase types
supabase/migrations/      SQL applied to the Supabase project
```

## Roles

| Role | Access |
|---|---|
| `admin` | Everything, including users and settings |
| `editor` | Content, products, media |
| `viewer` | Can sign in, no CMS access (default for new accounts) |

The **first account ever created becomes admin** automatically.

## Adding CMS users

1. Supabase → Authentication → Users → **Add user** (email + password, tick "Auto confirm").
2. The user appears in **/admin/users** as `viewer`. An admin changes the role there.

Public sign-up is not offered in the app. Turn it off in Supabase too:
Authentication → Sign In / Providers → disable **Allow new users to sign up**.

## Local development

```bash
npm install
cp .env.example .env.local   # or: vercel env pull .env.local
npm run dev
```

## Security rules for new code

- Every admin page and every Server Action calls `requireStaff()` or `requireAdmin()` first.
- Every new table gets RLS enabled and explicit policies in a new file in `supabase/migrations/`.
- Regenerate `src/types/database.ts` after schema changes.
- Never expose the Supabase service role key to the browser (no `NEXT_PUBLIC_` prefix).
