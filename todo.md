# LocalRewardsCard — TODO

The previous checklist described the MagicFishbowl-coupled prototype and is
retired. See `docs/SEPARATION.md` for what is built and the go-live checklist.

## Phase 1 — independent platform (this branch)
- [x] Independent schema + RLS lockdown (`supabase/migrations`)
- [x] Local consumer signup and member card
- [x] Local merchant application, staff roles, business dashboard, offers
- [x] Admin moderation (approve / publish / suspend / reject) with audit log
- [x] Public directory limited to approved + published businesses
- [x] All MagicFishbowl links, redirects and copy removed
- [ ] Owner: create Supabase project, apply migration, set Vercel env vars

## Phase 2 — reward exchange
- [ ] Claims with one-time tokens, atomic inventory reservation
- [ ] Cashier redeem screen (`/merchant/redeem`)
- [ ] Consent events per merchant/channel/purpose; revocation
- [ ] Authorized contact list for merchants (consented fields only)
- [ ] Counsel-approved Terms / Privacy / Merchant Terms
