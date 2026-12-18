# LocalRewardsCard ⇄ MagicFishbowl separation

LocalRewardsCard (LRC) is now a standalone product. It has its own database
schema, its own Supabase Auth users, its own merchant onboarding and its own
admin moderation. It does not read, write, link to or redirect through
MagicFishbowl.

## What changed (Phase 1)

| Area | Before | Now |
|---|---|---|
| Database | Read MagicFishbowl's `members`, `merchants`, `offers`, `redemptions` tables via a shared `DATABASE_URL` | Own schema in `supabase/migrations/` for a **dedicated** Supabase project |
| Consumer signup | Redirected to `magicfishbowl.com/join` | `/login?mode=signup` → `/onboarding` creates a local member card (`consumer.register`) |
| Business signup | Redirected to `magicfishbowl.com/biz` | `/merchant/register` → pending review → admin approves at `/admin/businesses` |
| Business portal | None (lived on MagicFishbowl) | `/merchant`: status, stats, offers (draft/activate/pause/archive), profile |
| Public directory | Any non-canceled merchant, full DB row | Only `approved` + published merchants; explicit public field list; live, in-window, in-stock offers only |
| Admin access | Auto-granted at login to `OWNER_EMAIL` | Provisioned explicitly in SQL (below); login has no side effects |
| Roles | One role per user | A person can be member, business staff (owner/manager/cashier) and admin at once; access re-checked per business on every call |
| Direct DB access | Unknown | RLS on, all privileges revoked from `anon`/`authenticated`; only the server API touches data |
| Missing config | Empty lists | `SERVICE_UNAVAILABLE` error, so a broken deploy never looks like an empty marketplace |

The old Drizzle `0000` migration was removed (it described a schema that was
never the live one). `supabase/migrations/*.sql` is now the only migration
authority; `drizzle/schema.ts` mirrors it for typed queries. Never run
`drizzle-kit push`.

## Go-live checklist (owner actions)

Nothing below has been done yet. Each step needs your accounts.

1. **Create the Supabase project.** In the Supabase dashboard create a new
   project named `localrewardscard` (us-east-1 is closest to NC).
2. **Apply the schema.** Supabase → SQL Editor → paste and run
   `supabase/migrations/20261218000001_lrc_independent_baseline.sql`.
   (Or `supabase db push` with the Supabase CLI linked to the new project.)
   Do **not** run `supabase/tests/local_supabase_stubs.sql` there.
3. **Auth settings.** Authentication → URL Configuration: set Site URL to the
   production URL and add `https://<your-domain>/onboarding` to redirect URLs.
   Keep "Confirm email" on.
4. **Point Vercel at the new project** (Project → Settings → Environment
   Variables), then redeploy:

   | Variable | Where to find it |
   |---|---|
   | `DATABASE_URL` | Supabase → Connect → Transaction pooler URI (port 6543) |
   | `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | Same page → `service_role` key (server only) |
   | `VITE_SUPABASE_URL` | Same as `SUPABASE_URL` |
   | `VITE_SUPABASE_ANON_KEY` | Same page → `anon` / publishable key |

   Remove `OWNER_EMAIL`; it is no longer used.
5. **Make yourself admin.** Sign up on the site, then in the SQL Editor:

   ```sql
   insert into public.platform_admins (user_id, granted_by)
   select id, 'initial owner setup' from auth.users where email = 'YOUR-EMAIL';
   ```
6. **Smoke test:** visit `/api/trpc/communities.list` (should list Southport,
   Oak Island, Brunswick County), sign up as a member, apply as a business,
   approve it at `/admin/businesses`, activate an offer, and confirm it shows
   at `/directory`.

## Running the integration tests

```bash
# any disposable Postgres 15+; example uses a local server on 55432
psql "$TEST_DATABASE_URL" -f supabase/tests/local_supabase_stubs.sql
psql "$TEST_DATABASE_URL" -f supabase/migrations/20261218000001_lrc_independent_baseline.sql
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/lrc_test pnpm test
```

Without `TEST_DATABASE_URL` the integration suite is skipped and only the unit
tests run.

## Not done yet (Phase 2+)

- Claim → one-time QR → cashier redeem flow with atomic inventory (`claims`,
  idempotency keys). Cashier role exists but has no tools yet.
- Per-merchant, per-channel consent ledger and authorized contact release.
  Until then **no consumer contact data is shown to merchants at all.**
- Final Terms/Privacy text (current pages are placeholders) — counsel review
  is required before launch, and before any incentive-conditioned marketing
  permission or SMS.
- Stripe billing, community operators, sponsorships, AI assistants.
- Custom domain mapping (`localrewardscard.com` is not attached to the Vercel
  project yet).
