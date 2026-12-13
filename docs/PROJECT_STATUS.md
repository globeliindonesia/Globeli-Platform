# Globeli Platform: project status and handoff

_Last updated: 2026-12-13. Update this file whenever infrastructure, schema or status changes._

## 1. Accounts and services

| Service | Account / owner | Resource | Identifier |
|---|---|---|---|
| GitHub | `globeliindonesia` (personal account) | Repo `Globeli-Platform` | https://github.com/globeliindonesia/Globeli-Platform |
| Vercel | `globeliindonesia-8598` (globeliindonesia@gmail.com), **Hobby** plan | Project `globeli-platform` | Project ID `prj_sDrERDM2qrLq7cyO2ZEiz3xt3NB8`, Team ID `team_3OVvBajsTgOW8Nc16UDH23SH` |
| Supabase | Organization **Globeli Indonesia** (`okwphasnwlqeobbebiad`) | Project **Globeli Indonesia Platform** | Project ref `ubxqvrwxuczhtxmoqddo`, region `ap-northeast-1` (Tokyo), Postgres 17 |

### URLs

| What | URL |
|---|---|
| Production (Vercel) | https://globeli-platform.vercel.app |
| Supabase API | https://ubxqvrwxuczhtxmoqddo.supabase.co |
| Supabase dashboard | https://supabase.com/dashboard/project/ubxqvrwxuczhtxmoqddo |
| Vercel dashboard | https://vercel.com/globeliindonesia-8598/globeli-platform |

`*.vercel.app` URLs are behind **Vercel Authentication** (`ssoProtection: all_except_custom_domains`):
you must be logged in to the Vercel team to open them. A custom domain will be public.

### How the pieces connect

```
GitHub  globeliindonesia/Globeli-Platform
   │  push to main → production deploy, other branches → preview deploy
   ▼
Vercel  globeli-platform   (Next.js frontend + Server Actions backend, functions in hnd1 Tokyo)
   │  NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
   ▼
Supabase  Globeli Indonesia Platform   (Postgres + Auth + Storage, Tokyo)
```

- Vercel ↔ GitHub: linked through the **Vercel GitHub App** installed on `globeliindonesia`.
- Framework preset on Vercel: Next.js. Node version on Vercel: 26.x (local dev works on Node 22+).
- Region: `vercel.json` → `"regions": ["hnd1"]`.

## 2. Environment variables

Set in Vercel for **Production, Preview and Development**:

| Key | Type | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | plain | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | plain | Supabase publishable key (`sb_publishable_…`). Safe in the browser **because every table has RLS** |

Not set yet (add only when a feature needs it):

| Key | Type | When |
|---|---|---|
| `SUPABASE_SECRET_KEY` | **sensitive** | Only for server-side admin operations RLS cannot cover (e.g. inviting users from the CMS). Copy from Supabase → Project Settings → API Keys. Never prefix with `NEXT_PUBLIC_`. |

Local: `vercel env pull .env.local` (after `vercel link`), or copy `.env.example` → `.env.local`
and paste the publishable key from Supabase → Project Settings → API Keys.

## 3. Database (current schema)

Migration file: `supabase/migrations/20261213040000_cms_profiles_and_roles.sql`
(applied to Supabase as two migrations: `cms_profiles_and_roles` and `move_role_helper_to_private_schema`;
the file in the repo is the combined final state).

| Object | Details |
|---|---|
| `public.app_role` (enum) | `admin`, `editor`, `viewer` |
| `public.profiles` | `id` (= `auth.users.id`, cascade delete), `email`, `full_name`, `role` (default `viewer`), `created_at`, `updated_at`. RLS on |
| `public.set_updated_at()` | Reusable trigger function for `updated_at` |
| `private.current_user_role()` | Security definer; returns the caller's role. Used inside RLS policies. `private` schema is not exposed via the API |
| `public.handle_new_user()` + trigger `on_auth_user_created` | Creates a profile on sign-up. **First user ever → admin**, everyone after → viewer |

RLS policies on `profiles`:
- Users can read their own profile
- Admins can read all profiles
- Admins can update profiles (role changes). Nobody can insert/delete via the API (the trigger inserts; cascade deletes)

Current data: **0 users** (as of 2026-12-13 12:27 Taipei).

Known advisor warning (not ours): `public.rls_auto_enable()` is a Supabase-created helper that is
executable by `anon`/`authenticated`. Left untouched; review in Supabase → Advisors if it matters.

## 4. What is built (v0.1, commit `c5f6681` + docs)

- [x] Next.js 16 app scaffolded, Tailwind v4, TypeScript strict, ESLint
- [x] Supabase SSR auth: `src/proxy.ts` refreshes the session and guards `/admin` and `/login`
- [x] `/login`: email + password, Indonesian errors, safe `next` redirect
- [x] `/admin` shell: sidebar (role-filtered), mobile menu, header with name/role, sign-out
- [x] `/admin`: dashboard with stats and module cards
- [x] `/admin/users`: list users, change roles (admin only, cannot change own role)
- [x] `/no-access` for viewers
- [x] Placeholders: `/admin/content`, `/admin/products`, `/admin/media`, `/admin/settings`
- [x] First production deploy on Vercel: READY
- [x] Verified: build, type-check, lint pass; `/admin` → `/login` redirect works
- [ ] **Not yet verified: a real login** (no user exists yet; see open tasks)

## 5. Open tasks for the owner (manual, in dashboards)

1. **Create the first admin account**: Supabase → Authentication → Users → **Add user** →
   email + password → tick **Auto Confirm User**. The first user automatically becomes `admin`.
2. **Disable public sign-up**: Supabase → Authentication → Sign In / Providers →
   turn off **Allow new users to sign up**.
3. **Make the GitHub repo private**: GitHub → repo Settings → General → Danger Zone →
   Change visibility → Private. (It is public right now.)
4. Log in at `https://globeli-platform.vercel.app/login` and confirm the dashboard and `/admin/users` work.
5. Later: custom domain (Vercel → Project → Settings → Domains), brand colours/logo.

## 6. Decisions still open (ask the owner before building)

- What Globeli Platform is for (B2B marketplace? product catalogue for shops? distribution/orders?), and who the users are.
- Which CMS module comes first: **Products** or **Content**.
- Product fields (name, description, price in IDR and/or TWD, category, brand, origin region, images, stock, halal status, …).
- Languages of the public website (Indonesian only, or also English / Traditional Chinese).
- Brand colours, logo, custom domain.

## 7. Suggested roadmap

1. **Products module**: `categories`, `products`, `product_images` tables + Storage bucket `products`;
   admin list / create / edit / delete with image upload; draft / published status.
2. **Content module**: `pages` (slug, title, body, status, SEO fields), `banners`.
3. **Media library**: Storage bucket `media`, upload and pick images across modules.
4. **Settings**: single-row `site_settings` (site name, logo, contact, socials, default SEO).
5. **Public website**: homepage, product catalogue, product detail, static pages, reading only
   `published` rows through anon RLS policies.
6. Invite users from the CMS (needs `SUPABASE_SECRET_KEY`, server-only).

## 8. Setting up Claude Code on this repo

```bash
git clone https://github.com/globeliindonesia/Globeli-Platform.git
cd Globeli-Platform
npm install
npm i -g vercel && vercel link        # pick globeliindonesia-8598 / globeli-platform
vercel env pull .env.local
npm run dev
claude                                # Claude Code reads CLAUDE.md automatically
```

Recommended MCP servers for Claude Code (each asks you to log in once):

```bash
claude mcp add --transport http supabase "https://mcp.supabase.com/mcp?project_ref=ubxqvrwxuczhtxmoqddo"
claude mcp add --transport http vercel https://mcp.vercel.com
```

Check the current commands in the Supabase and Vercel MCP docs if these fail. Scoping Supabase
to `project_ref` keeps Claude Code from touching other projects. GitHub access in Claude Code
works through your local `git` / `gh` login.
