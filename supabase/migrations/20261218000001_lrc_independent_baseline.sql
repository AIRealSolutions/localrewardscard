-- ─────────────────────────────────────────────────────────────────────────────
-- LocalRewardsCard — independent baseline schema (L01–L03, L06, L08 subset)
--
-- Target: a DEDICATED Supabase project for LocalRewardsCard. This schema shares
-- nothing with MagicFishbowl: no members/merchants/offers tables from another
-- product, no cross-database queries.
--
-- This directory (supabase/migrations) is the single migration authority.
-- drizzle/schema.ts mirrors these definitions for typed queries only — never
-- run `drizzle-kit push/generate` against the database.
--
-- Access model: the browser never queries these tables directly. All reads and
-- writes go through the server API (tRPC), which enforces roles and tenancy.
-- RLS is therefore enabled on every table with NO policies for anon or
-- authenticated, and table privileges are revoked from those roles, so a leaked
-- anon key can read nothing (fail closed).
-- ─────────────────────────────────────────────────────────────────────────────

create extension if not exists pgcrypto;

-- ─── Enums ───────────────────────────────────────────────────────────────────
create type public.consumer_status as enum ('active', 'suspended', 'deleted');
create type public.merchant_status as enum ('pending_review', 'approved', 'suspended', 'closed', 'rejected');
create type public.merchant_role as enum ('owner', 'manager', 'cashier');
create type public.community_status as enum ('active', 'inactive');
create type public.offer_type as enum ('giveaway', 'discount', 'service', 'other');
create type public.offer_status as enum ('draft', 'active', 'paused', 'archived');
create type public.redemption_status as enum ('pending', 'confirmed', 'cancelled', 'flagged');
create type public.loyalty_tier as enum ('bronze', 'silver', 'gold', 'platinum');
create type public.points_transaction_type as enum ('earn', 'redeem', 'bonus', 'expire', 'adjustment');

-- ─── updated_at helper ───────────────────────────────────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─── Consumers (L02) ─────────────────────────────────────────────────────────
-- One local profile per Supabase Auth user. card_code is an opaque, random
-- identifier shown on the consumer's card; it is never exposed by public APIs.
create table public.consumers (
  id              uuid primary key default gen_random_uuid(),
  auth_user_id    uuid not null unique references auth.users(id) on delete cascade,
  email           text not null,
  full_name       text not null check (char_length(full_name) between 1 and 120),
  phone           text check (phone is null or char_length(phone) <= 32),
  card_code       text not null unique default encode(gen_random_bytes(12), 'hex'),
  status          public.consumer_status not null default 'active',
  terms_version   text not null,
  terms_accepted_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger consumers_updated_at before update on public.consumers
  for each row execute function public.set_updated_at();

-- ─── Communities (L03) ───────────────────────────────────────────────────────
create table public.communities (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  state       text not null default 'NC',
  timezone    text not null default 'America/New_York',
  status      public.community_status not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger communities_updated_at before update on public.communities
  for each row execute function public.set_updated_at();

-- ─── Merchants (L02/L03) ─────────────────────────────────────────────────────
-- Lifecycle: pending_review -> approved -> suspended/closed (or rejected).
-- A merchant appears publicly only when status = 'approved' AND is_published.
create table public.merchants (
  id                  uuid primary key default gen_random_uuid(),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  business_name       text not null check (char_length(business_name) between 1 and 120),
  category            text not null,
  description         text check (description is null or char_length(description) <= 2000),
  address             text,
  city                text,
  state               text default 'NC',
  postal_code         text,
  phone               text,
  website             text,
  logo_url            text,
  hours               jsonb,
  status              public.merchant_status not null default 'pending_review',
  is_published        boolean not null default false,
  created_by_user_id  uuid not null references auth.users(id),
  reviewed_by_user_id uuid references auth.users(id),
  reviewed_at         timestamptz,
  review_note         text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint merchants_published_requires_approval check (not is_published or status = 'approved')
);
create index merchants_public_idx on public.merchants (status, is_published, created_at desc);
create trigger merchants_updated_at before update on public.merchants
  for each row execute function public.set_updated_at();

-- Staff/team membership. Merchant access is ALWAYS derived from this table on
-- the server; never from user-editable auth metadata.
create table public.merchant_members (
  merchant_id  uuid not null references public.merchants(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.merchant_role not null,
  created_at   timestamptz not null default now(),
  primary key (merchant_id, user_id)
);
create index merchant_members_user_idx on public.merchant_members (user_id);

create table public.merchant_communities (
  merchant_id   uuid not null references public.merchants(id) on delete cascade,
  community_id  uuid not null references public.communities(id) on delete restrict,
  created_at    timestamptz not null default now(),
  primary key (merchant_id, community_id)
);
create index merchant_communities_community_idx on public.merchant_communities (community_id);

-- ─── Offers (L03 — basic catalog; claims/consent arrive in Phase 2) ──────────
create table public.offers (
  id                 uuid primary key default gen_random_uuid(),
  merchant_id        uuid not null references public.merchants(id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 120),
  description        text check (description is null or char_length(description) <= 2000),
  terms              text check (terms is null or char_length(terms) <= 4000),
  offer_type         public.offer_type not null default 'giveaway',
  value_cents        integer check (value_cents is null or value_cents >= 0),
  max_total_uses     integer check (max_total_uses is null or max_total_uses > 0),
  per_consumer_limit integer not null default 1 check (per_consumer_limit > 0),
  total_redeemed     integer not null default 0 check (total_redeemed >= 0),
  points_required    integer check (points_required is null or points_required >= 0),
  starts_at          timestamptz,
  expires_at         timestamptz,
  status             public.offer_status not null default 'draft',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint offers_window check (starts_at is null or expires_at is null or starts_at < expires_at),
  constraint offers_inventory check (max_total_uses is null or total_redeemed <= max_total_uses)
);
create index offers_merchant_status_idx on public.offers (merchant_id, status);
create trigger offers_updated_at before update on public.offers
  for each row execute function public.set_updated_at();

-- ─── Redemptions (history; Phase 2 adds claims + atomic confirm) ─────────────
create table public.redemptions (
  id             uuid primary key default gen_random_uuid(),
  consumer_id    uuid not null references public.consumers(id) on delete restrict,
  merchant_id    uuid not null references public.merchants(id) on delete restrict,
  offer_id       uuid not null references public.offers(id) on delete restrict,
  staff_user_id  uuid references auth.users(id),
  status         public.redemption_status not null default 'pending',
  created_at     timestamptz not null default now(),
  confirmed_at   timestamptz
);
create index redemptions_consumer_idx on public.redemptions (consumer_id, created_at desc);
create index redemptions_merchant_idx on public.redemptions (merchant_id, status);

-- ─── Loyalty (L06) ───────────────────────────────────────────────────────────
create table public.loyalty_accounts (
  id              uuid primary key default gen_random_uuid(),
  consumer_id     uuid not null references public.consumers(id) on delete cascade,
  merchant_id     uuid not null references public.merchants(id) on delete cascade,
  points_balance  integer not null default 0 check (points_balance >= 0),
  lifetime_points integer not null default 0 check (lifetime_points >= 0),
  visit_count     integer not null default 0 check (visit_count >= 0),
  tier            public.loyalty_tier not null default 'bronze',
  enrolled_at     timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (consumer_id, merchant_id)
);
create index loyalty_accounts_merchant_idx on public.loyalty_accounts (merchant_id);
create trigger loyalty_accounts_updated_at before update on public.loyalty_accounts
  for each row execute function public.set_updated_at();

-- Immutable ledger: rows are only ever inserted.
create table public.points_ledger (
  id                  uuid primary key default gen_random_uuid(),
  loyalty_account_id  uuid not null references public.loyalty_accounts(id) on delete cascade,
  redemption_id       uuid references public.redemptions(id),
  event_key           text unique,
  type                public.points_transaction_type not null,
  points              integer not null,
  amount_spent_cents  integer check (amount_spent_cents is null or amount_spent_cents >= 0),
  description         text,
  created_at          timestamptz not null default now()
);
create index points_ledger_account_idx on public.points_ledger (loyalty_account_id, created_at desc);

create or replace function public.points_ledger_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'points_ledger is append-only; insert an adjustment instead';
end;
$$;
create trigger points_ledger_no_update before update or delete on public.points_ledger
  for each row execute function public.points_ledger_immutable();

create table public.merchant_accrual_rules (
  merchant_id        uuid primary key references public.merchants(id) on delete cascade,
  points_per_dollar  numeric(10,2) not null default 1.00 check (points_per_dollar >= 0),
  points_per_visit   integer not null default 0 check (points_per_visit >= 0),
  bonus_multiplier   numeric(5,2) not null default 1.00 check (bonus_multiplier >= 0),
  tier_thresholds    jsonb,
  updated_at         timestamptz not null default now()
);

create table public.patronage_milestones (
  id                  uuid primary key default gen_random_uuid(),
  merchant_id         uuid not null references public.merchants(id) on delete cascade,
  visit_count         integer not null check (visit_count > 0),
  title               text not null,
  reward_description  text,
  bonus_points        integer not null default 0 check (bonus_points >= 0),
  offer_id            uuid references public.offers(id) on delete set null,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now()
);

-- ─── Platform admins ─────────────────────────────────────────────────────────
-- Provisioned explicitly (see docs/SEPARATION.md); never granted during login.
create table public.platform_admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  granted_by  text not null,
  created_at  timestamptz not null default now()
);

-- ─── Audit log ───────────────────────────────────────────────────────────────
create table public.audit_log (
  id           bigint generated always as identity primary key,
  actor_user_id uuid,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  detail       jsonb,
  created_at   timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);

-- ─── Lock down (L08) ─────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'consumers','communities','merchants','merchant_members','merchant_communities',
    'offers','redemptions','loyalty_accounts','points_ledger','merchant_accrual_rules',
    'patronage_milestones','platform_admins','audit_log'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- The server connects as the `postgres` role via DATABASE_URL. That role owns
-- these tables (and has BYPASSRLS on Supabase), so the API keeps working while
-- anon/authenticated (PostgREST, leaked anon key) see nothing.

-- ─── Seed: launch communities ────────────────────────────────────────────────
insert into public.communities (slug, name) values
  ('southport', 'Southport'),
  ('oak-island', 'Oak Island'),
  ('brunswick-county', 'Brunswick County')
on conflict (slug) do nothing;
