# Borderlink Platform: project status and handoff

_Last updated: 2026-12-17. Update this file whenever infrastructure, schema or status changes._

## 0. Business concept (from the owner)

- **Company:** Borderlink (formerly Globeli). **Brand:** b'OrderLink, tagline "Shop Beyond Borders".
  Logo: orange gradient + charcoal; files in `public/brand/`.
- **Domain:** wanted `borderlink.co` or `borderlink.id`. As of 2026-12-14 `borderlink.co` and
  `borderlink.com` are taken; `borderlink.id` cannot be checked via Vercel (check at an Indonesian
  registrar). Available via Vercel: `borderlink.shop`, `borderlink.asia`, `borderlinkid.com`.
- **What:** cross-border shopping for Indonesians, both directions:
  - abroad → Indonesia: people in Indonesia buying from shops/sites abroad;
  - Indonesia → abroad: Indonesian diaspora (PMI migrant workers, students, etc.) buying Indonesian goods.
- **Routes:** start with **Singapore ⇄ Indonesia**, **Taiwan ⇄ Indonesia**,
  **Australia ⇄ Indonesia** (added 2026-12-14) **Hong Kong ⇄ Indonesia** and **Japan ⇄ Indonesia** (both added 2026-12-16). Always shown in that order. Later:
  South Korea, Saudi Arabia, China, New Zealand, US, UK, Canada, Malaysia, Thailand. Stored in `public.countries` (`is_active` opens a route).
- **Service 1, Katalog:** products the owner finds and sells directly. Price is final: markup +
  shipping to Indonesia already included.
- **Service 2, Minta Beliin** (named "Titip Beli" until 2026-12-16; old `/titip-beli` links redirect to `/minta-beliin`): customer fills a form (identity, items, link or specific description,
  country, shipping method, delivery or meetup). Staff contacts the customer to **discuss the items** (WhatsApp, email or chat), then sends an **all-in quote** (item +
  fee + shipping), customer accepts and **pays 100% upfront**, staff buys and ships.
- **Shipping:** regular via **ekspedisi** (shipping company; DB value `forwarder`, never shown as
  "forwarder" in the UI), or **handcarry** by the owner as a **premium** service (depends on the
  owner's travel schedule).
- **Handover:** regular/ekspedisi is **always delivered** to the customer's address (courier or
  shipping company). **Handcarry handover is airport-based** (2026-12-16): the team carries the item to the destination country's airport; the customer picks it up there ("Ambil di bandara": Soekarno-Hatta for Indonesia, Taoyuan for Taiwan, and the same rule elsewhere: Changi, Sydney, Hong Kong, Narita; SG/AU/JP airports still to be confirmed by the owner) or it goes on with a local courier to their address. No other meetup points. Not COD: payment is always 100% upfront (rule added 2026-12-14,
  enforced in the form, the Server Action and a DB check constraint).
- **Customer accounts** (optional, owner's rules 2026-12-16): `/masuk` has two tabs, **Masuk** and **Daftar**.
  - **Daftar** with the form: full name, gender, place + date of birth, email, phone (ID/SG/TW/AU/HK/JP), full address,
    password (+ optional referral code). Then an OTP to the email **and** the phone; the account is ready once both are
    confirmed. Or **Daftar dengan Google / Facebook**: the personal data is filled in after signing in (`/akun/lengkapi`),
    then email + phone OTP (`/akun/verifikasi`).
  - **Masuk**: email or phone number + password, then an OTP to that email / number (every sign-in). Or Google / Facebook.
  - **Method lock**: an account made with Google / Facebook always signs in with that provider; an email / phone account
    always signs in with email or phone + password (`customers.signup_provider`). "Lupa password": OTP to the email / phone,
    then a new password.
  - **Changing contact details**: a new email needs an OTP to the new address and then admin approval. Phones: with two
    numbers, either can be removed freely and a new one is added with an OTP; with only one number, replacing it needs an
    OTP to the new number and then admin approval (CMS → Pelanggan).
  - Every email / phone entered is confirmed with an OTP. Signed-in customers get a prefilled form and see their requests on
    `/akun`. The email of the Google/Facebook login is kept in `customers.signup_email` (+ `signup_provider`).
- **Loyalty v2 (2026-12-16, owner's rules, replaces the v1 money bonuses and the rewards catalogue):**
  - **Points:** 1 point = Rp1.000 (`point_value_idr`). Earned: **10** for signing up (once, when the profile is complete;
    no phone verification needed), **1 per full Rp50.000** of a completed order (total minus the points discount, also for
    guest orders claimed later), and **50 for the inviter** when an invited friend's first order is "Selesai" (no minimum).
    Spent: as a **discount with no cap** when accepting a quote, or **converted into saldo from 200 points**.
  - **Referral:** every customer has a code (`BL` + 6 chars, link `/undang/CODE`). The friend enters it in the identity
    form (`/akun/lengkapi`) or arrives through the link (code applied at sign-in); later only within 30 days and before a
    completed order. The friend gets the normal 10 sign-up points, nothing extra; the inviter gets nothing at sign-up.
  - **Saldo Borderlink (IDR):** **top up** by manual transfer (customer gets a `TU…` code for the transfer note, staff
    confirm the amount received in CMS → Loyalty → Top up saldo), points conversion, pays orders, **withdrawable** to a
    bank account / e-wallet with no purchase requirement (minimum Rp25.000). Staff transfer by hand and mark it paid in
    CMS → Loyalty → Pencairan saldo. Note for the owner: top-up + withdrawal makes saldo look like stored value (e-money
    rules of Bank Indonesia); check with a legal adviser before launch.
  - A quote fully covered by points + saldo becomes "Lunas" at once. Cancel/reject returns points and saldo.
  - Every number is editable in CMS → Loyalty. The old rewards catalogue tables (`rewards`, `reward_redemptions`) are kept,
    unused, until the owner confirms deleting them.
- **Guests:** their WhatsApp and email are stored on the request; when they later create an account and verify the
  same email or primary phone, the old requests move into the account (history, points).

### Business rules still to confirm with the owner
1. Item out of stock / price rises after payment: refund or substitute? (Site currently says:
   we offer a substitute or refund.)
2. Actual weight higher than estimated: who pays?
3. Import duty / taxes: included in the all-in price or billed separately?
4. Quote validity (24h? 48h?).
5. Payment method: manual bank transfer first, or a payment gateway (QRIS / VA)? Do diaspora pay in IDR or TWD/SGD?
6. Fee model for Minta Beliin (percentage, flat, or per request).
7. Meetup cities.
8. Customs rules for handcarry goods that are resold (personal-goods exemption may not apply): get advice.
9. Contact details for the site: WhatsApp number, email, Instagram (set in `src/lib/site.ts`).

## 1. Accounts and services

| Service | Account / owner | Resource | Identifier |
|---|---|---|---|
| GitHub | `globeliindonesia` (personal account) | Repo `Globeli-Platform` | https://github.com/globeliindonesia/Globeli-Platform |
| Vercel | `globeliindonesia-8598` (globeliindonesia@gmail.com), **Hobby** plan | Project `globeli-platform` | Project ID `prj_sDrERDM2qrLq7cyO2ZEiz3xt3NB8`, Team ID `team_3OVvBajsTgOW8Nc16UDH23SH` |
| Supabase | Organization **Globeli Indonesia** (`okwphasnwlqeobbebiad`) | Project **Globeli Indonesia Platform** | Project ref `ubxqvrwxuczhtxmoqddo`, region `ap-northeast-1` (Tokyo), Postgres 17 |

### URLs

| What | URL |
|---|---|
| Live site + Company Portal (Vercel, branch `claude/borderlink-website`) | https://borderlinkdevelopment.vercel.app (portal at `/companyportal`; `/login` redirects there) |
| Production (Vercel, branch `main`) | https://globeli-platform.vercel.app |
| Supabase API | https://ubxqvrwxuczhtxmoqddo.supabase.co |
| Supabase dashboard | https://supabase.com/dashboard/project/ubxqvrwxuczhtxmoqddo |
| Vercel dashboard | https://vercel.com/globeliindonesia-8598/globeli-platform |

Vercel Authentication (deployment protection) was **turned off** on 2026-12-14 at the owner's request: every
`*.vercel.app` URL, previews included, is public.

**The link the owner uses and shares is https://borderlinkdevelopment.vercel.app** (added 2026-12-16; the owner
wants no "claude" or "globeliindonesia" in the URL). It is a project domain bound to the git branch
`claude/borderlink-website`, so it always serves that branch's latest deployment. The branch was merged
(fast-forward) into `main` on 2026-12-16 at the owner's request (commit `413d76b`), so production
https://globeli-platform.vercel.app now runs the same site. On 2026-12-17 the owner approved merging the Company Portal
work (portal, worker ID sign-in, social v2, realtime, location-aware time): `main` was fast-forwarded to `c93808b`.
The domain stays on the branch for now (the temporary test
shopper login works only on Preview); moving it to production (Vercel → Project → Settings → Domains, clear the branch)
is the owner's call.
The long branch URL https://globeli-platform-git-claude-border-1c4bbf-globeliindonesia-8598.vercel.app still works.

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
| `NEXT_PUBLIC_SITE_URL` | plain | `https://borderlinkdevelopment.vercel.app` (Production + Preview). Public base URL for referral links, email links, the OAuth return URL and `metadataBase`. Inlined at build time: redeploy after changing it. Without it the code falls back to `VERCEL_PROJECT_PRODUCTION_URL` |
| `CUSTOMER_TEST_LOGIN_EMAILS` | plain | **Temporary, Preview only** (added 2026-12-16): the developer test shopper email. Listed shopper accounts sign in on `/masuk` with their Supabase password, without the OTP step. Delete before launch (and never add it to Production) |

Not set yet (add only when a feature needs it):

| Key | Type | When |
|---|---|---|
| `SUPABASE_SECRET_KEY` | **sensitive** | Only for server-side operations RLS cannot cover (customer OTP and password accounts). Portal accounts do **not** need it. Copy from Supabase → Project Settings → API Keys. Never prefix with `NEXT_PUBLIC_`. |
| `GIPHY_API_KEY` | **sensitive** | Optional: GIF search in portal comments and chat (developers.giphy.com → create an API key). Without it the GIF button only offers "Unggah GIF". |
| `LIVEKIT_URL` | plain | Meet video server, e.g. `wss://<project>.livekit.cloud` (LiveKit Cloud → project → Settings). Production + Preview |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | **sensitive** | LiveKit API key pair (server-only: mints room tokens, host controls). Without the three LiveKit vars, Meet schedules meetings and keeps chat / files / minutes, but the video room says "Video meeting belum diaktifkan" |

Local: `vercel env pull .env.local` (after `vercel link`), or copy `.env.example` → `.env.local`
and paste the publishable key from Supabase → Project Settings → API Keys.

## 3. Database (current schema)

Migration files:
- `supabase/migrations/20261213040000_cms_profiles_and_roles.sql`
  (applied to Supabase as two migrations: `cms_profiles_and_roles` and `move_role_helper_to_private_schema`;
  the file in the repo is the combined final state).
- `supabase/migrations/20261214043000_countries_and_shopping_requests.sql` (applied as `countries_and_shopping_requests`).
- `supabase/migrations/20261214050000_activate_australia.sql` (data change, applied via SQL).
- `supabase/migrations/20261214090000_customers_settings_handover_rule.sql` (applied as `customers_settings_handover_rule`).
- `supabase/migrations/20261214120000_customer_profile_details_and_avatars.sql` (applied as `customer_profile_details_and_avatars`): birth date/place, address line 2, district, province on `customers`; public Storage bucket `avatars` (2 MB, webp/jpeg/png) with per-user folder policies.
- `supabase/migrations/20261214150000_customer_onboarding_phones_addresses_otp.sql` (applied as `customer_onboarding_phones_addresses_otp`): moved phone/address off `customers` (table was empty) into `customer_phones` (max 2) and `customer_addresses` (max 5); `customers.bio`, `email_verified_at`, `profile_completed_at`; server-only `verification_codes`; guard triggers so only the service role sets verified timestamps.
- `supabase/migrations/20261214180000_guest_orders_chat_email_change.sql` (applied as `guest_orders_chat_email_change`): `site_settings.threads_url`; `shopping_requests.photo_folder`; private bucket `request-photos` (3 MB, insert-only path policy for anon/authenticated, read for staff + owner); `request_messages` (chat, realtime); email lock after onboarding + `email_change_requests` + `review_email_change()`; verified phones only deletable via server; `claim_guest_requests()`.
- `supabase/migrations/20261214210000_inquiries_and_discussing_status.sql` (applied as `inquiries_and_discussing_status`): `request_status` value `discussing`; `inquiries` (website widget questions, flood guard trigger) and `inquiry_replies`.
- `supabase/migrations/20261214230000_separate_staff_and_customer_accounts.sql` (applied as `separate_staff_and_customer_accounts`): email+password users get only a CMS `profiles` row, OAuth users only a `customers` row; staff cannot create a customers row; removed the empty shopper row of the CMS test account.
- `20261216090000_activate_hong_kong.sql`, `20261216110000_activate_japan.sql` (data changes).
- `supabase/migrations/20261216130000_loyalty_wallet_referrals.sql` (applied as `loyalty_wallet_referrals`): phase 1 of the
  purchase system: `private.staff_can()`, `loyalty_settings`, referral code + signup email on `customers`, money columns on
  `shopping_requests`, ledgers `wallet_entries` / `point_entries`, `referrals`, `rewards`, `reward_redemptions`,
  `withdrawal_requests`, and the RPCs listed below. Guest claim by verified email.
- `20261216133000_fix_customer_defaults_guard.sql`: `customer_defaults` trigger is SECURITY INVOKER (customers cannot
  change their referral code / signup email); definer helpers `private.signup_info()`, `private.new_referral_code()`.
- `20261216140000_payment_instructions.sql`: `site_settings.payment_instructions` (shown to the customer after accepting a quote).
- `20261216150000_loyalty_staff_summaries.sql`: `loyalty_overview()` and `customer_loyalty(id)` for the CMS.
- `20261216170000_staff_roles_permissions.sql` (applied as `staff_roles_permissions`): phase 2 access model:
  `staff_roles` (4 starter roles: Admin, Customer service, Keuangan, Editor konten), `profiles.staff_role_id` +
  `is_owner` (the temporary admin became the master), every staff policy rewritten to `private.staff_can()`,
  `access_settings.staff_email_domain`, `staff_directory()` (last sign-in, master only).
- `20261216190000_site_content.sql` (applied as `site_content`): phase 3 website copy: `site_content` (one JSON row per
  section) + `site_content_history` (previous versions, last 30 per key, written by trigger).
- `20261216210000_loyalty_points_v2.sql` (applied as `loyalty_points_v2`): loyalty v2: new `loyalty_settings` columns (the two
  v1 referral IDR columns dropped, no data), points kinds + `referee_id`, `wallet_topups` + `request_topup` / `cancel_topup` /
  `review_topup`, `convert_points`, sign-up bonus trigger, inviter points on the friend's first completed order,
  `accept_quote(id, wallet, points)`, points refund on cancel, withdrawals without a purchase requirement, rewards functions dropped.
- `20261216230000_customer_password_auth.sql` (applied as `customer_password_auth`): customer email / phone + password
  accounts: `customers.gender`, server-only `customer_credentials` (scrypt hash, lockout), unique verified phone across
  accounts, `remove_my_phone(id)`, `phone_change_requests` + `review_phone_change(id, approve)`,
  `email_change_requests.verified_at` (OTP first; customers can no longer insert these rows, the server does).
- `20261216231000_fix_handle_new_user_staff.sql`, `20261216232000_customer_flag_user_metadata.sql`: `handle_new_user` makes a
  `customers` row for OAuth users and for email users created with `user_metadata.account = 'customer'` (password
  customers, created by the server); every other email user (staff) gets only a `profiles` row.
- `20261217090000_company_portal_accounts.sql` (Company Portal part 1, applied 2026-12-17): `profiles.rank`
  (founder / cofounder / staff; `is_owner` derived), `positions` (jabatan), employee profile columns (username,
  employee_code `BL-0001…`, position, birth place / date, join date, phone, avatar, bio, is_active, last_seen_at,
  permissions_override), `private.can_manage()`, account RPCs writing `auth.users` directly (no service role), assigned
  password copy in Vault, `portal_login_email()` (username or email, lockout in `private.portal_login_attempts`),
  `profile_change_requests` + request / review RPCs, public bucket `portal-avatars`. The former temporary master became
  a staff account with the Admin role.
- `20261217100000_company_portal_social.sql` (part 2): `portal_posts`, `portal_post_comments` (one reply level),
  `portal_post_reactions`, `portal_comment_reactions`, `portal_stories` (24 h) + `portal_story_views` (views + reaction),
  `portal_conversations` (direct / group), `portal_conversation_members` (`last_read_at` = read receipts, role admin /
  member), `portal_messages` (reply, mentions, attachments, story reply, edit, unsend via `portal_unsend_message()`), `portal_unsent_messages` (founder-only copies of messages others unsent), `portal_message_reactions`; guard
  triggers; chat RPCs (`portal_open_direct`, `portal_create_group`, `portal_rename_group`, `portal_add_group_members`,
  `portal_remove_group_member`, `portal_set_group_admin`, `portal_mark_read`, `portal_conversation_list`), `portal_pin_post`.
- `20261217101000_company_portal_notifications_media.sql` (part 3): `portal_notifications` (written by triggers:
  mentions, tags, comments, replies, reactions, chat mentions, story reactions, profile requests / decisions),
  `portal_read_notifications`, `portal_unread_counts`, realtime publication, private bucket `portal-media` (50 MB, paths
  `feed/<uid>/`, `stories/<uid>/`, `chat/<conversation>/<uid>/`).
- `20261217120000_portal_worker_id_login.sql` (part 4): `portal_login_email()` also accepts the worker ID
  (`employee_code`, case-insensitive, e.g. BL-0001); username is optional (`portal_check_fields` only checks a non-empty
  one, trigger `profiles_blank_username` stores blank as null).
- `20261217140000_portal_social_v2.sql` (part 5): `profiles.gender` (male / female) and `profiles.timezone`
  (`portal_set_timezone`); `portal_create_account` / `portal_save_account` take `p_gender` and change the company email
  through `private.portal_set_email` (auth user + identity + profile); employee change requests also cover gender and
  email (email domain checked for staff). Feed post kinds `portal_posts.kind` post / announcement (pimpinan only, notifies
  every active member) / poll / kudos, `extra` (poll options, multiple, closes_at; kudos badge) cleaned by
  `private.portal_clean_post_extra`, `background` 1-10 (short text-only posts); `portal_poll_votes` (`portal_vote`),
  `portal_post_views` (`portal_mark_seen`), `portal_post_saves` (own rows). Notification kinds `announcement`, `kudos`.
  Realtime publication adds comments, post / comment reactions, stories, story views, poll votes, post views, profiles,
  profile change requests; RLS on `realtime.messages` for the private channels `portal:presence`, `portal:feed` and
  `portal:chat:<conversation id>` (members only).
- `20261217160000_portal_remove_username_step1.sql` (2026-12-17): usernames removed from the app; `portal_login_email()`
  accepts only the worker ID or the email; new 13-argument `portal_create_account` / `portal_save_account` without
  `p_username` (the old overloads stay until step 2).
- `20261217160100_portal_remove_username_step2.sql`: applied after production runs the new code: drops the old
  overloads, the username check / trigger and the `profiles.username` column.
- `20261217170000_portal_meet.sql` (Meet): `portal_meetings`, `portal_meeting_members`, `portal_meeting_messages`,
  `portal_meeting_items`, `portal_meeting_recordings`, `portal_meeting_consents`, `portal_meet_storage_access`; every
  `portal_meet_*` RPC (request / review / schedule / members / rights / start / join / admit / remove / heartbeat /
  connect / minutes / recording consent + segments / storage grants); `private.meet_sweep()`; notification kinds
  `meeting_*` (+ `portal_notifications.meeting_id`; pending meetings count in the approvals badge); private bucket
  `meet-recordings` (50 MB a segment, webm / mp4; insert only by the person recording while recording, read only by
  `private.meet_can_view_recordings()` = founder or granted, delete founder); `portal-media` accepts `meet/<meeting>/<uid>/`.
- `20261218120000_portal_departments.sql` (departments, 2026-12-18): `portal_departments` (name, description, `head_id`,
  `permissions`), `profiles.department_id`; only rank `founder` (label "Managing Director") is owner; access = override
  or the department's permissions; head helpers `private.headed_department()` / `is_head()` / `leads()` / `can_lead()` /
  `reviewers_of()`; heads approve profile changes and meetings of their members and may view / reset passwords and
  (de)activate them; `portal_account_requests` + `portal_request_account` / `portal_cancel_account_request` /
  `portal_review_account_request` (notification kinds `account_request`, `account_reviewed`); new
  `portal_create_account` / `portal_save_account` (department + override, no rank / role), `portal_save_department`,
  `portal_delete_department`; `portal_set_rank` dropped. Data: positions "Managing Director", "Marketing Director",
  "IT Director"; departments Marketing (head BL-0002) and IT (no head yet); co-founder rank removed.
- `20261218150000_portal_department_functions.sql`: `portal_department_functions` (+ `profiles.function_id`,
  `portal_account_requests.function_id`), access override → function → department, `private.managed_function()`,
  `leads()` / `is_head()` / `reviewers_of()` include function managers, `portal_save_function` / `portal_delete_function`
  / `portal_set_function`; data: position "IT Director" removed, "Platform Manager" and "Software Manager" added, IT
  department access = settings, functions Platform and Software.
- `20261218200000_portal_workspace_tasks.sql` (department workspace, part 1): helpers `in_department()` /
  `runs_department()` / `is_leader()` / `colleague()`, `portal_work_messages` (department discussion), `portal_projects`,
  `portal_task_columns`, `portal_tasks`, `portal_task_assignees`, `portal_task_checklist`, `portal_task_comments`,
  `portal_task_submissions`, `portal_task_activity` (all read-only under RLS, writes via `portal_task_*` /
  `portal_project_*` / `portal_column_*` RPCs), notification columns `task_id`, `department_id` and the task kinds.
- `20261218210000_portal_work_sessions.sql` (part 2): `portal_work_schedules`, `portal_schedule_exceptions`,
  `portal_leave_requests`, `portal_work_sessions`, `portal_work_session_guests`, `portal_work_presence`,
  `portal_work_segments` (clock), `portal_attendance_days`, `portal_work_recordings`, `portal_work_recording_access`,
  bucket `work-recordings`, helpers `supervises()` / `sees_attendance()` / `approvers_of()` /
  `work_can_view_recordings()` / `attendance_compute()`, every `portal_work_*` / `portal_schedule_*` / `portal_leave_*` /
  `portal_attendance_*` RPC, pg_cron jobs, `portal_unread_counts()` counts pending leave.
- `20261219090000_portal_work_sessions_recording_viewers.sql`: recording viewers read the sessions of their recordings.
- `20261219091000_portal_public_meeting_owner_approval.sql`: only the Executive Lead approves Public Meeting rooms.
- `20261221090000_portal_meeting_guests.sql`: Public Meeting guest link (`portal_meeting_guest_links`, `portal_meeting_guests`,
  `portal_meet_guest_*` functions, five of them callable by anon and gated by token / secret), meetings with 0 other employees.
- `20261221091000_portal_attendance_refine.sql`: status `no_session`, leader lateness from the scheduled start, automatic
  `attendance_missing` reminder (`missing_notified_at`, `private.attendance_remind`).

| Object | Details |
|---|---|
| `public.app_role` (enum) | `admin`, `editor`, `viewer` |
| `public.profiles` | `id` (= `auth.users.id`, cascade delete), `email`, `full_name`, `role` (default `viewer`), `created_at`, `updated_at`. RLS on |
| `public.set_updated_at()` | Reusable trigger function for `updated_at` |
| `private.current_user_role()` | Security definer; returns the caller's role. Used inside RLS policies. `private` schema is not exposed via the API |
| `public.handle_new_user()` + trigger `on_auth_user_created` | Email user without the customer flag (staff) → only a `profiles` row (no access until given a role); Google/Facebook sign-up or an email user with `raw_user_meta_data.account = 'customer'` (password shopper, created by `src/lib/customer-auth.ts`) → only a `customers` row. Staff and shoppers are separate accounts. **No automatic admin** |
| `public.countries` | `code` (ISO-2, PK), `name` (Indonesian), `currency`, `is_active`, `sort_order`. Active: ID, SG, TW, AU, HK, JP (sort 0/10/20/30/40/50); 9 upcoming inactive. Anyone can read; admins insert/update |
| `public.request_status` (enum) | `new`, `quoted`, `accepted`, `paid`, `purchased`, `in_transit`, `arrived`, `completed`, `cancelled`, `rejected` |
| `public.shipping_method` / `public.handover_method` (enums) | `forwarder`, `handcarry` / `delivery`, `meetup` |
| `public.shopping_requests` | Minta Beliin form: `code` (`BL-XXXXXX`), `status`, contact fields, `origin_country`/`destination_country` (one must be `ID`), `items` jsonb array (name, url, description, quantity, budget), shipping/handover + address or meetup location, `notes`, `agreed_terms`, `user_id` (signed-in customer, nullable); staff fields `quoted_total_idr`, `quote_valid_until`, `staff_notes`. Check constraint `shopping_requests_meetup_requires_handcarry` |
| `public.customers` | One row per shopper: `full_name`, `gender` (male/female), `email`, `avatar_url`, `bio`, `birth_date`, `birth_place`, `email_verified_at` (server-only), `profile_completed_at`, `signup_provider` (`email` = password account, `google`, `facebook`: the only sign-in method allowed). RLS: owner reads/inserts/updates own row; staff read |
| `public.customer_credentials` | Password of email / phone shoppers: scrypt `password_hash`, `failed_attempts`, `locked_until` (5 wrong → 15 min). RLS on, no policies, no grants: service role only (`src/lib/customer-auth.ts`). These users have no Supabase password |
| `public.customer_phones` | 1-2 per customer, E.164, `is_primary`, `verified_at` (server-only). A number can be verified on one account only (unique partial index). RLS: owner CRUD, staff read. Trigger limit 2. Removal via `remove_my_phone(id)` (keeps at least one verified number) |
| `public.phone_change_requests` | Single-number accounts replacing their number: `old_phone`, `new_phone`, `reason`, `verified_at` (OTP to the new number, set by the server), `status`. Inserted by the server only; customer reads / cancels own pending; staff `customers.view` read; `review_phone_change(id, approve)` needs `customers.manage` |
| `public.customer_addresses` | 1-5 per customer, ID/SG/TW/AU/HK/JP fields (HK: no postal code, stored as ""), `label`, `recipient_name`, `is_default`. RLS: owner CRUD, staff read. Trigger limit 5 |
| `public.request_messages` | Chat per request: `sender_role` customer/staff, `sender_id`, `body` 1-2000. RLS: owner of the request + staff read/insert. In publication `supabase_realtime` |
| `public.email_change_requests` | `old_email`, `new_email`, `reason`, `verified_at` (OTP to the new address, set by the server), `status` pending/approved/rejected, one pending per customer. Inserted by the server after the OTP; customer cancels; `customers.manage` decides via `public.review_email_change(id, approve)` (copies `verified_at` to `email_verified_at`) |
| `public.claim_guest_requests()` | Security definer: links guest requests (`user_id` null) whose `whatsapp` equals the caller's verified primary phone or whose `email` equals the caller's verified email. Returns count |
| `public.verification_codes` | OTP log/hashes. RLS on, no policies: service role only |
| `public.site_settings` | Single row (`id = 1`): `contact_email`, `whatsapp` (digits), `tiktok_url`, `instagram_url`, `facebook_url`, `threads_url`, `youtube_url`, `payment_instructions`. Anyone reads; admins update (CMS → Pengaturan) |
| `public.staff_roles` | Owner-defined roles: `name`, `description`, `permissions text[]` (subset of `private.all_permissions()`). Staff read; master manages |
| `profiles.staff_role_id` / `profiles.is_owner` | Staff member's role (null = no access) / master account. `profiles.role` is derived by trigger. At least one master always (trigger) |
| `private.staff_can(perm)` / `is_staff()` / `is_owner()` | Permission checks used by every staff RLS policy and staff RPC (master = all permissions) |
| `public.access_settings` | Single row: `staff_email_domain` (null = any email). Signed-in read; master updates |
| `public.site_content` | Website copy per section: `key` (e.g. `home.hero`), `data` jsonb (shape + defaults in `src/lib/content/schema.ts`), `updated_by`/`updated_at` (stamped by trigger). Anyone reads; `content` staff insert/update/delete. No row = default copy |
| `public.site_content_history` | Previous versions (`key`, `data`, `saved_by`, `saved_at`), kept by trigger on update/delete, last 30 per key. `content` staff read |
| `public.loyalty_settings` | Single row: `points_enabled`, `referral_enabled`, `point_value_idr` (1000), `idr_per_point` (50000, purchase points), `signup_bonus_points` (10), `referral_purchase_bonus_points` (50), `min_points_to_convert` (200), `topup_min_idr` (10000), `topup_max_idr` (10000000), `min_withdrawal_idr` (25000). Anyone reads; loyalty staff update |
| `public.wallet_entries` | Saldo ledger (IDR, signed): `topup`, `points_conversion`, `order_payment`, `order_refund`, `withdrawal`, `withdrawal_refund`, `adjustment` (+ v1 `referral_*`, unused). Owner + staff read; **only security definer functions write** |
| `public.point_entries` | Points ledger: `signup_bonus` (one per customer), `referral_purchase` (one per invited friend, `referee_id`), `purchase` (one per request), `order_discount`, `order_refund`, `conversion`, `adjustment` (+ v1 `redemption*`, unused). Same access as the wallet |
| `public.wallet_topups` | Top-ups by manual transfer: `code` (`TU` + 6), `amount_idr`, `confirmed_amount_idr`, `pending`→`confirmed`/`rejected`/`cancelled` (max 3 pending per customer). Owner + staff read; RPCs write |
| `public.referrals` | `referee_id` (PK), `referrer_id`, `code`, `purchase_bonus_at` (`signup_bonus_at` is v1, unused) |
| `public.rewards` / `public.reward_redemptions` | **Unused since loyalty v2** (catalogue removed, all rewards inactive). Kept until the owner confirms deletion |
| `public.withdrawal_requests` | Cash-out requests `pending`→`paid`/`rejected` (balance debited at request, refunded on reject) |
| `shopping_requests` money columns | `wallet_used_idr`, `points_used`, `points_discount_idr` (only `accept_quote` sets them; trigger `guard_money` reverts other changes), `paid_amount_idr`, `accepted_at`, `paid_at`, `completed_at` (stamped by the trigger). Cancel/reject refunds saldo and points; "completed" awards purchase points + the inviter's referral points |
| Customer RPCs | `apply_referral_code`, `my_referrals`, `my_loyalty`, `convert_points`, `request_topup`, `cancel_topup`, `request_withdrawal`, `accept_quote(id, wallet, points)`, `decline_quote`, `claim_guest_requests` |
| Staff RPCs | `review_topup`, `review_withdrawal`, `adjust_wallet`, `adjust_points`, `loyalty_overview`, `customer_loyalty` (all check `staff_can`) |
| `profiles` (portal) | `rank` founder / cofounder / staff, `employee_code` (worker ID, the sign-in and the identity together with the full name; no usernames), `position_id` → `positions`, `gender`, `birth_place`, `birth_date`, `join_date`, `phone`, `avatar_path`, `bio`, `is_active`, `permissions_override`, `last_seen_at`, `timezone` (device time zone, set by the member's browser). Changed only through `portal_*` RPCs or approved change requests |
| `public.positions` | Jabatan (`name`, `sort_order`): Founder, Co-Founder, Operasional, Customer Service, Keuangan, Marketing & Konten (editable in Akun & akses → Jabatan) |
| `public.profile_change_requests` | Employee asks to change name / gender / company email / birth place / birth date / phone / bio / photo: `changes` jsonb, `status`, `review_note`, `reviewed_by`. One pending per person; approved by the founder **or** a co-founder |
| `portal_*` social tables | Posts (kinds post / announcement / poll / kudos), comments, reactions, poll votes, post views, saved posts, stories, story views, conversations, members, messages, message reactions, notifications. RLS: active portal members; authors edit / delete own; pimpinan delete, pin and announce; chat rows only for members; saves private |

RLS on `shopping_requests`: anon/authenticated may **insert only** a fresh row (`status = 'new'`,
staff fields null, `user_id` null or the caller); a signed-in customer reads only their own rows; staff (admin/editor) read and update; admins delete.
Verified on 2026-12-14 by inserting as `anon` in a rolled-back transaction.

RLS policies on `profiles`:
- Users can read their own profile
- Admins can read all profiles
- Admins can update profiles (role changes). Nobody can insert/delete via the API (the trigger inserts; cascade deletes)

Current data: **0 users** (as of 2026-12-13 12:27 Taipei).

Spam protection on the form is a honeypot field only. Add rate limiting or a captcha if spam appears.

Known advisor warning (not ours): `public.rls_auto_enable()` is a Supabase-created helper that is
executable by `anon`/`authenticated`. Left untouched; review in Supabase → Advisors if it matters.

## 4. What is built

### v0.7 (2026-12-21): Interviews with outside guests, automatic attendance refinements

- Public Meeting guest link: hosts, co-hosts and the Executive Lead create / copy / replace / turn off a link on the meeting
  page; outside guests (e.g. job candidates) open `/meet/<token>` without an account, enter their name, agree to recording,
  wait in the waiting room and join with camera + microphone once admitted (room panel "Tamu luar", notification
  `meeting_guest`). A meeting may now have no other employee (Executive Lead + candidate).
- Attendance stays automatic (camera = clock): leaders' lateness counts from their scheduled start, a member's day without any
  department session is "Sesi tidak dimulai" (not their fault), and a reminder goes to the person and their supervisor 10
  minutes after a scheduled start with nobody clocked in. Schedules stay manual; one weekly schedule can be applied to
  several members at once.
- Pegawai directory (2026-12-22): grouped per department (colour per department, head and function managers as pills,
  online count), department filter chips, "Per departemen" / "Per jabatan" and card / list views, search on name, ID
  pegawai (also without the dash, e.g. `bl0007`), login email, position or department with highlighted matches, copy email.

### v0.6 (2026-12-19): Department workspace, attendance, Public Meeting
- [x] Menu **Departemen** (`/admin/workspace`): each department's own space with tabs Ringkasan, Ruang kerja, Tugas &
      proyek, Jadwal & izin, Absensi, Rekaman. Members see only their department; leaders invite people from other
      departments into a live session; the Executive Lead enters every department (see CLAUDE.md → Department workspace)
- [x] **Tasks & projects** (Trello-like): projects with key / colour / lead / labels, kanban + list views, drag & drop,
      filters, task dialog (assignees, priority, dates, estimate, checklist, files, comments, activity), result
      submission → review (approve = done, or revision) (migration `20261218200000_portal_workspace_tasks.sql`)
- [x] **Ruang kerja** per department (LiveKit): a leader starts the session; camera on = working (clock in), camera off /
      leaving / no heartbeat for 2 minutes = clocked off; automatic per-person recordings (≈ 5-minute files, private
      bucket `work-recordings`, kept 30 days, only the Executive Lead or accounts they allow can watch; the Executive Lead
      alone downloads / deletes). The Executive Lead is never clocked or recorded and can take over the host role
- [x] **Schedules** (weekly hours + one-day changes), **leave** (izin / sakit / cuti with files, approved by the head /
      function manager; leaders by the Executive Lead, also in Persetujuan) and **attendance** (computed every 10 minutes:
      present / late > 5 min / absent / leave, worked time, 24-hour timeline, 7-day recap, approval by the supervisor)
      (migration `20261218210000_portal_work_sessions.sql`; pg_cron jobs `portal-work-sweep`, `portal-attendance-tick`,
      `portal-task-due`)
- [x] Meet renamed **Public Meeting** (meetings with outsiders, e.g. interviews); only the Executive Lead approves rooms
      (migration `20261219091000_portal_public_meeting_owner_approval.sql`). Manajemen menu "Departemen" renamed
      **Struktur organisasi**
- [x] SQL rollback tests of tasks, sessions, attendance, guests, Executive Lead behaviour and the new meeting approval
- [ ] Next (needs the owner's go-ahead): a guest link so outsiders (job candidates) can join a Public Meeting without an
      account (name + waiting room, admitted by the host)

### v0.5 (2026-12-18): Departments, Executive Lead
- [x] **Business** department headed by the Executive Lead, functions **HR** (HR Manager, default access
      `attendance`) and **Finance** (Finance Manager, default access `requests` + `loyalty`); managers not appointed
      yet. New permission `attendance`. Heads and function managers set their members' access (subset of their own)
      on the departments page (migration `20261218190000_portal_business_department.sql`)
- [x] Top title renamed "Executive Lead" (was "Managing Director"); job title choices are only the presets Executive
      Lead, Marketing Director, Platform Manager, Software Manager; every other account's title is typed by hand
      (migration `20261218170000_portal_position_presets.sql`, `positions.is_preset`, cleanup trigger; the old titles
      Operasional, Customer Service, Keuangan, Marketing & Konten had no holders and were removed)
- [x] Department functions (owner changed their mind about an IT Director): IT stays one department with two
      functions, **Platform** (Platform Manager: content, media, products, settings) and **Software** (Software
      Manager: settings); each manager leads their function's members like a head. Managers not appointed yet
- [x] The top account is the **Managing Director** (was "Founder"); the Co-Founder title is gone, BL-0002 is
      Marketing Director with Marketing access only
- [x] Departemen page: the Managing Director creates departments, picks heads and sets each department's business
      access; heads see only their department (members, password help, deactivate) and request new staff
- [x] Persetujuan for heads (their members' profile changes and meetings) and new staff requests for the Managing
      Director (approve = account created in that department, password visible to the MD and the head)
- [x] SQL rollback tests of every rule (head refused: create account, edit data, departments, the MD's account;
      allowed: request, approve, reset, deactivate members)

### v0.4 (2026-12-17): Meet + /companyportal + no usernames
- [x] Company Portal sign-in moved to `/companyportal` (old `/login` redirects); usernames removed everywhere: the worker
      ID (BL-0001) + full name are the identity, mentions are `@BL-0002`
- [x] Meet: request a room (2-20 people, agenda, schedule, settings), approval by the founder or a co-founder (Persetujuan
      + notifications), pimpinan's meetings approved at once; list (Mendatang / Menunggu / Riwayat) and month calendar;
      RSVP, `.ics` and Google Calendar; invite / remove people, co-hosts
- [x] Room (LiveKit): lobby with camera / mic preview and device choice; waiting room with admit / deny / admit all;
      grid, speaker and screen-share layouts (pin, active speaker), up to 20 people, adaptive stream + simulcast;
      mic / camera / screen share (screen, window or tab, with audio), raise hand, reactions, join / leave notices,
      connection quality; host controls: mute mic / camera / stop screen, per-person rights (speak / camera / share),
      co-host, remove + readmit, mute all, lock meeting, chat on / off, end for everyone
- [x] Chat & files per meeting (photos, videos, documents, preview + download), kept with the meeting; minutes:
      summary, decisions, action items (assignee + due date, notified), notes
- [x] Recording with everyone's consent (asked again of late joiners), recorded in the requester's browser and saved in
      3-minute parts to Meeting Storage with metadata (title, date, time, duration, host, recorder, participants);
      player with one timeline + downloads; only the founder (and accounts the founder grants) can open it
- [ ] Needs `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in Vercel before the video room works
- [x] Verified on 2026-12-17 against a local LiveKit dev server (v1.14.1) with the real Supabase project, Playwright with
      fake camera / mic, founder + co-founder: schedule (co-founder, approved at once) → invite notification → start →
      waiting room → admit → two-way video → chat + unread badge → raise hand → host mutes the founder → screen share →
      recording with consent (1 part, 1280×720 WebM, metadata + participants) → end for everyone → co-founder blocked from
      Meeting Storage, founder plays the recording; mobile layout checked. Test meetings, recordings and files deleted.

### v0.3 (2026-12-17): Company Portal
The CMS became the **Company Portal** for every employee (UI never says "CMS").
- [x] Accounts made by the founder / co-founder (Akun & akses): name, ID pegawai, company email, jabatan,
      birth place / date, join date, phone, photo; access by role or custom checklist; view the assigned password until
      the employee changes it, reset password, deactivate, delete; jabatan and role editors; rank (founder only)
- [x] Sign-in with the ID pegawai (BL-0001) or email (`/companyportal` since v0.4), lockout after 5 wrong attempts
- [x] Profil saya: changes to name, gender, company email, birth data, phone, bio and photo need approval by the founder
      or a co-founder (Persetujuan); change own password. Pimpinan set gender and company email directly in Akun & akses
      (the founder for everyone, a co-founder for everyone except the founder)
- [x] Pegawai: directory grouped by department (or jabatan), search by name / ID pegawai / login email; profile page with details
- [x] Beranda: feed (text, photos, videos, documents, tags, mentions, pin, edit, delete), emoji reactions on posts and
      comments, comments with replies, GIF / emoji / photo / document; stories (photo, video, text) with viewers and reactions
- [x] Chat: direct and group, reply to a message, mentions, emoji reactions, photos / videos / GIFs / documents, edit and
      delete, read receipts (ticks, "Dibaca", who read in groups), typing indicator, group admin tools, shared media
- [x] Notifikasi (live), unread badges for chat / notifications / approvals (approvals live for pimpinan)
- [x] Social v2: feed tabs (Semua, Pengumuman, Polling, Apresiasi, Foto & video, Disimpan), #hashtags (links, `?tag=`
      filter, "Tagar populer"), composer modes (post with coloured backgrounds, poll with live results, kudos with six
      badges, announcement for pimpinan with "Dibaca x dari y"), double-tap ❤️, live floating reactions, "dilihat"
      counts, saved posts, "sedang menulis komentar…", Beranda hero with live greeting / online colleagues / shortcuts
- [x] Realtime everywhere: posts, comments, reactions, polls, views, stories, colleague data (name, photo, time zone),
      online status via Presence, account / approval / profile pages refresh themselves when their data changes
- [x] Location-aware time: header clock (local time + zone, popover with Jakarta and the five route countries), every
      portal date in the device time zone (cookie `bl_tz`, Vercel IP time zone before the first visit), colleagues'
      local time on profiles and in chat
- [ ] GIF search: needs `GIPHY_API_KEY` (upload GIF works without it)
- [x] Verified live on 2026-12-17 (borderlinkdevelopment, Playwright, founder + co-founder accounts): sign-in with
      username, every portal page, post with a photo upload, reaction, comment, notifications + badge, direct chat both
      ways with realtime delivery and read ticks, mobile layout, deleting a post removes its file. Test data was removed.
      The cloud environment "Globeli-Platform" allows `ubxqvrwxuczhtxmoqddo.supabase.co` so browser tests can reach Supabase
- [x] Worker ID sign-in verified live on 2026-12-17: founder with `BL-0001`, co-founder with `bl-0002` (old usernames
      rejected); the co-founder created an employee with no username (auto `BL-0003`), that employee signed in with the ID,
      the co-founder could not edit the founder's account, `@BL-0001` in a post rendered as the founder's name and
      notified them, then the co-founder deleted the test account. Test data removed, ID counter reset (next: BL-0003)
- [x] Social v2, realtime and time verified live on 2026-12-17 with two browsers (founder in Asia/Tokyo, co-founder in
      Asia/Jakarta): header clock JST / WIB and the world clocks, presence (online card), a poll from the hero shortcut
      reaching the other browser ("postingan baru") with live vote results, a live reaction, "sedang menulis komentar…"
      and the comment arriving live, an announcement with a background showing "Dibaca 1 dari 1" live, saved tab, kudos
      card + "memberi Anda apresiasi" notification, `?tag=` page, colleague local time both ways ("2 jam lebih lambat /
      cepat dari Anda"), an employee created with a gender requesting a gender + company email change, approved in
      Persetujuan, their page refreshing itself, sign-in with the approved email, account deleted. No page errors.
      Found and fixed during the test: last-active pings, the saved time zone, post views and story views were never
      sent (a Supabase query only runs once awaited; use `fireAndForget()`). Test data removed, time zones and
      last-active reset, ID counter reset (next: BL-0003)

### v0.2 (branch `claude/borderlink-website`): Borderlink website
- [x] Rebrand to b'OrderLink: logos, favicon/app icon, palette (white/silver + charcoal + orange), Plus Jakarta Sans
- [x] Public homepage: hero, promises, services (Katalog / Minta Beliin), shipping (forwarder / handcarry premium),
      how it works, routes (from `countries`), audience, FAQ, CTA, footer
- [x] `/minta-beliin` form → `shopping_requests`, confirmation page with request code
- [x] `/katalog` (coming soon), `/syarat-ketentuan` (draft terms, review before launch)
- [x] CMS `/admin/requests`: list, status filter, status + internal notes update; dashboard shows new requests
- [x] Motion layer (`src/components/motion.tsx`): Lenis smooth scroll, scroll reveal (`data-reveal`), 3D tilt cards,
      pointer parallax, scroll progress bar, page enter animation; canvas 3D globe in the hero (`globe.tsx`)
- [x] Customer login with Google / Facebook (`/masuk`, `/auth/callback`), account page `/akun` (profile + my requests),
      prefilled Minta Beliin form
- [x] CMS → Pengaturan: contact email, WhatsApp, Instagram, TikTok, Facebook, YouTube (icons in the footer)
- [x] CMS restyled in the same character as the website
- [x] Guest ordering (`/minta-beliin?tamu=1`): full contact + address form, 1-5 photos per item, variant/description;
      confirmation email to customer + notice to CMS contact email (Resend)
- [x] Account ordering: pick saved address + phone; request detail `/akun/permintaan/[code]` with realtime chat
- [x] CMS request detail with photos + chat reply (emails the customer); "Menunggu balasan" badge in the list
- [x] Account phone management (add/verify/primary/delete with OTP), email change via admin approval (CMS → Pelanggan)
- [x] Customer email / phone + password accounts (2026-12-16): `/masuk` tabs Masuk / Daftar, 3-step sign-up form, OTP on
      sign-up and every sign-in (`/masuk/verifikasi`), "Lupa password" (`/masuk/lupa-password`), method lock, gender,
      change password on `/akun`, phone change (single number) and email change with OTP + approval in CMS → Pelanggan.
      **Inactive until `SUPABASE_SECRET_KEY`, Resend and Twilio are set** (see "Verification (OTP) setup")
- [x] Guest history linked to an account via verified primary phone (`claim_guest_requests`)
- [x] Customer-service widget "Tanya kami" (name + WhatsApp/email + question) → CMS → Pesan masuk (reply by email/WhatsApp, notes, status)
- [x] Five-step flow with a discussion step before the quote (status "Sedang didiskusikan")
- [ ] Products module (catalogue): must reuse the Minta Beliin guest/account flow (guest fills the full form,
      account picks saved address/phone)
- [x] Purchase system phase 1 (2026-12-16): staff quote (total + validity, emailed) and payment recording on the CMS request
      page; customer accepts/declines the quote on `/akun/permintaan/[code]` and can pay part of it with Saldo; payment
      instructions from CMS → Pengaturan; points, rewards and redemptions (`/akun/poin`); referral code/link, invite page
      `/undang/[code]`, saldo + withdrawals (`/akun/saldo`); CMS → Loyalty (settings, rewards, redemption and withdrawal
      queues); CMS → Pelanggan detail (profile, orders, ledgers, referrals, manual adjustments)
- [x] Phase 2 (2026-12-16): CMS → Staf & akses (master only): create staff logins with a temporary password, role per
      staff, master flag, reset password, delete; Role & izin editor with permission checkboxes; optional company email
      domain; "Akun saya" (change own password); menus, pages, actions and RLS follow permissions
- [x] Phase 3 (2026-12-16): CMS → Konten: every text on the homepage (hero, promises, services, shipping, steps, routes,
      audience, FAQ, closing CTA), the Minta Beliin intro, the Katalog page, Syarat & Ketentuan, the footer and the SEO
      description are editable; lists (points, steps, FAQ, terms) can be added, removed and reordered; `**tebal**` and
      tokens (`{negara}`, `{negara_berikutnya}`, `{nama}`, `{brand}`, `{perusahaan}`); live preview of formatting;
      version history with restore; "Kembalikan ke teks bawaan". Images, products and articles are not part of it yet
- [x] Loyalty v2 (2026-12-16): points (sign-up 10, purchase 1 per Rp50.000, inviter 50 on the friend's first order),
      points as an uncapped discount on the quote or converted to saldo from 200, saldo top-up by manual transfer (CMS →
      Loyalty → Top up saldo), withdrawals without a purchase requirement, referral code field in the identity form,
      invite page copy in CMS → Konten ("Undangan teman") with loyalty number tokens; rewards catalogue removed
- [ ] Payment gateway (today: manual bank transfer, staff marks "Lunas")

### v0.1 (commit `c5f6681` + docs)

- [x] Next.js 16 app scaffolded, Tailwind v4, TypeScript strict, ESLint
- [x] Supabase SSR auth: `src/proxy.ts` refreshes the session and guards `/admin` and `/login`
- [x] `/login`: email + password, Indonesian errors, safe `next` redirect
- [x] `/admin` shell: sidebar (role-filtered), mobile menu, header with name/role, sign-out
- [x] `/admin`: dashboard with stats and module cards
- [x] `/admin/users`: list users, change roles (admin only, cannot change own role)
- [x] `/no-access` for viewers
- [x] Placeholders: `/admin/content` (built in v0.2 phase 3), `/admin/products`, `/admin/media`, `/admin/settings` (built)
- [x] First production deploy on Vercel: READY
- [x] Verified: build, type-check, lint pass; `/admin` → `/login` redirect works
- [ ] **Not yet verified: a real login** (no user exists yet; see open tasks)

## 5. Open tasks for the owner (manual, in dashboards)

- Supabase → Authentication → Providers → Email → turn on **Leaked password protection** (staff use passwords).
- **Temporary shopper test account** `test@borderlink.id` (created 2026-12-16 at the owner's request, weak password
  known to the owner, so developers can try the website as a shopper; complete profile "Akun Uji Developer", verified
  email and a fake verified phone, one Jakarta address, 10 sign-up points). It has a Supabase password and signs in
  without OTP only because of the env var `CUSTOMER_TEST_LOGIN_EMAILS` (Preview). It is not a CMS account. Before
  launch: delete the env var and the user (Supabase → Authentication → Users).
- **Portal accounts (2026-12-17, titles changed 2026-12-18)**: Managing Director (ID pegawai BL-0001) and Marketing
  Director (BL-0002, head of Marketing), real names and company emails
  set in the portal (not written here). They sign in at `/companyportal` with the ID pegawai or the email. Their first
  password was set at the owner's request and is known to the owner (not written here); both should change it in Profil
  saya → Ganti password. The old test account `test@borderlink.com` was deleted at the owner's request; the next new
  account gets BL-0003.
- **Vercel env `SUPABASE_SECRET_KEY`** (Sensitive, server-only) is not set yet: needed for OTP codes and for customer
  email / phone + password accounts (sign-up, sign-in, reset). Portal accounts work without it.
- **Optional `GIPHY_API_KEY`** for GIF search in the portal.
- **LiveKit for Public Meeting and the department work rooms**: create a project at cloud.livekit.io (free tier to
  start), then add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` in Vercel (Production + Preview) and redeploy.
  Until then rooms show only your own camera; clocking in and recordings still work.
- **Storage for work recordings**: ≈ 125 MB per person per working hour, kept 30 days. The Supabase Free plan has 1 GB
  of storage in total: before the team works daily in the rooms, move to Supabase Pro (100 GB included).
- **Company email domain**: once the company domain has mailboxes, set it in Akun & akses → Email perusahaan.

1. **Create the first admin account**: Supabase → Authentication → Users → **Add user** →
   email + password → tick **Auto Confirm User**. Then promote it once (Claude can do this):
   `update public.profiles set role = 'admin' where email = '<email>';`
2. **Keep sign-up ON** (customers create accounts via Google/Facebook), but turn **off email
   sign-ups for the public**: Supabase → Authentication → Sign In / Providers → Email → disable
   "Allow new users to sign up" only if staff accounts are always created by hand. New accounts
   are `viewer` and cannot enter the CMS either way.
3. **Enable Google and Facebook login** (needed before customer login works):
   - Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web). Authorised
     redirect URI: `https://ubxqvrwxuczhtxmoqddo.supabase.co/auth/v1/callback`. Paste client ID +
     secret into Supabase → Authentication → Sign In / Providers → Google.
   - Meta for Developers → create app → Facebook Login → Valid OAuth Redirect URI: the same
     Supabase callback URL. Paste App ID + App Secret into Supabase → Providers → Facebook.
   - Supabase → Authentication → URL Configuration: Site URL = `https://borderlinkdevelopment.vercel.app`;
     Redirect URLs: `https://borderlinkdevelopment.vercel.app/**`, `https://globeli-platform.vercel.app/**`,
     `https://*-globeliindonesia-8598.vercel.app/**`, `http://localhost:3000/**` (and the custom domain later).
4. **Make the GitHub repo private**: GitHub → repo Settings → General → Danger Zone →
   Change visibility → Private. (It is public right now.)
5. Log in at `https://borderlinkdevelopment.vercel.app/login` and confirm the dashboard and `/admin/users` work.
6. Later: custom domain (Vercel → Project → Settings → Domains), brand colours/logo.

## 6. Decisions still open (ask the owner before building)

- Business rules listed in section 0.
- Catalogue: ready stock in Indonesia or pre-order? Also Indonesian products for diaspora?
- Product fields (name, description, all-in price in IDR, category, origin country, images, stock, …).
- Languages of the public website (Indonesian only, or also English).
- Custom domain (see section 0).

## 7. Suggested roadmap

0. **Staff permissions (phase 2)** and **content editor (phase 3)**: see section 4.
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

## Verification (OTP) setup: owner TODO

Email and phone verification, and the email / phone + password sign-up and sign-in on `/masuk`, stay
"sedang disiapkan" until these server-only env vars exist in Vercel (type **sensitive**, Production + Preview), then
redeploy. Sign-up needs all three (Supabase key, Resend, Twilio); sign-in works with the Supabase key plus Resend (email)
or Twilio (phone). Twilio bills every SMS / WhatsApp code, and every password sign-in sends one.

| Var | Where |
|---|---|
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API keys → secret key |
| `RESEND_API_KEY`, `EMAIL_FROM` | resend.com: add + verify the sending domain, create an API key. `EMAIL_FROM="b'OrderLink <noreply@domain>"` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` | twilio.com → Verify → create a service; enable SMS and WhatsApp channels |

Without `RESEND_API_KEY` the Minta Beliin confirmation and chat notification emails are skipped silently
(requests are still saved). Set the team inbox in CMS → Pengaturan → email to receive new-request notices.
