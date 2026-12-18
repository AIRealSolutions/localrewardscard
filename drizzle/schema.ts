import {
  bigint,
  boolean,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// ─────────────────────────────────────────────────────────────────────────────
// LocalRewardsCard — independent schema.
//
// supabase/migrations/*.sql is the single source of truth. These declarations
// mirror it for typed queries only. Do NOT run drizzle-kit push/generate.
//
// LocalRewardsCard shares no tables, database or identity with MagicFishbowl.
// ─────────────────────────────────────────────────────────────────────────────

export const consumerStatusEnum = pgEnum("consumer_status", ["active", "suspended", "deleted"]);
export const merchantStatusEnum = pgEnum("merchant_status", ["pending_review", "approved", "suspended", "closed", "rejected"]);
export const merchantRoleEnum = pgEnum("merchant_role", ["owner", "manager", "cashier"]);
export const communityStatusEnum = pgEnum("community_status", ["active", "inactive"]);
export const offerTypeEnum = pgEnum("offer_type", ["giveaway", "discount", "service", "other"]);
export const offerStatusEnum = pgEnum("offer_status", ["draft", "active", "paused", "archived"]);
export const redemptionStatusEnum = pgEnum("redemption_status", ["pending", "confirmed", "cancelled", "flagged"]);
export const loyaltyTierEnum = pgEnum("loyalty_tier", ["bronze", "silver", "gold", "platinum"]);
export const pointsTransactionTypeEnum = pgEnum("points_transaction_type", ["earn", "redeem", "bonus", "expire", "adjustment"]);

export type MerchantStatus = (typeof merchantStatusEnum.enumValues)[number];
export type MerchantRole = (typeof merchantRoleEnum.enumValues)[number];
export type OfferStatus = (typeof offerStatusEnum.enumValues)[number];
export type OfferType = (typeof offerTypeEnum.enumValues)[number];

// ─── Consumers ────────────────────────────────────────────────────────────────
export const consumers = pgTable("consumers", {
  id: uuid("id").primaryKey().defaultRandom(),
  authUserId: uuid("auth_user_id").notNull().unique(),
  email: text("email").notNull(),
  fullName: text("full_name").notNull(),
  phone: text("phone"),
  cardCode: text("card_code").notNull(),
  status: consumerStatusEnum("status").notNull().default("active"),
  termsVersion: text("terms_version").notNull(),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Consumer = typeof consumers.$inferSelect;
export type InsertConsumer = typeof consumers.$inferInsert;

// ─── Communities ──────────────────────────────────────────────────────────────
export const communities = pgTable("communities", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  state: text("state").notNull().default("NC"),
  timezone: text("timezone").notNull().default("America/New_York"),
  status: communityStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Community = typeof communities.$inferSelect;

// ─── Merchants ────────────────────────────────────────────────────────────────
export const merchants = pgTable("merchants", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  businessName: text("business_name").notNull(),
  category: text("category").notNull(),
  description: text("description"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  postalCode: text("postal_code"),
  phone: text("phone"),
  website: text("website"),
  logoUrl: text("logo_url"),
  hours: jsonb("hours"),
  status: merchantStatusEnum("status").notNull().default("pending_review"),
  isPublished: boolean("is_published").notNull().default(false),
  createdByUserId: uuid("created_by_user_id").notNull(),
  reviewedByUserId: uuid("reviewed_by_user_id"),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewNote: text("review_note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Merchant = typeof merchants.$inferSelect;
export type InsertMerchant = typeof merchants.$inferInsert;

export const merchantMembers = pgTable(
  "merchant_members",
  {
    merchantId: uuid("merchant_id").notNull(),
    userId: uuid("user_id").notNull(),
    role: merchantRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.merchantId, t.userId] })],
);
export type MerchantMember = typeof merchantMembers.$inferSelect;

export const merchantCommunities = pgTable(
  "merchant_communities",
  {
    merchantId: uuid("merchant_id").notNull(),
    communityId: uuid("community_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.merchantId, t.communityId] })],
);

// ─── Offers ───────────────────────────────────────────────────────────────────
export const offers = pgTable("offers", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  terms: text("terms"),
  offerType: offerTypeEnum("offer_type").notNull().default("giveaway"),
  valueCents: integer("value_cents"),
  maxTotalUses: integer("max_total_uses"),
  perConsumerLimit: integer("per_consumer_limit").notNull().default(1),
  totalRedeemed: integer("total_redeemed").notNull().default(0),
  pointsRequired: integer("points_required"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  status: offerStatusEnum("status").notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type Offer = typeof offers.$inferSelect;
export type InsertOffer = typeof offers.$inferInsert;

// ─── Redemptions ──────────────────────────────────────────────────────────────
export const redemptions = pgTable("redemptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  consumerId: uuid("consumer_id").notNull(),
  merchantId: uuid("merchant_id").notNull(),
  offerId: uuid("offer_id").notNull(),
  staffUserId: uuid("staff_user_id"),
  status: redemptionStatusEnum("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});
export type Redemption = typeof redemptions.$inferSelect;

// ─── Loyalty ──────────────────────────────────────────────────────────────────
export const loyaltyAccounts = pgTable("loyalty_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  consumerId: uuid("consumer_id").notNull(),
  merchantId: uuid("merchant_id").notNull(),
  pointsBalance: integer("points_balance").notNull().default(0),
  lifetimePoints: integer("lifetime_points").notNull().default(0),
  visitCount: integer("visit_count").notNull().default(0),
  tier: loyaltyTierEnum("tier").notNull().default("bronze"),
  enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type LoyaltyAccount = typeof loyaltyAccounts.$inferSelect;
export type InsertLoyaltyAccount = typeof loyaltyAccounts.$inferInsert;

export const pointsLedger = pgTable("points_ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  loyaltyAccountId: uuid("loyalty_account_id").notNull(),
  redemptionId: uuid("redemption_id"),
  eventKey: text("event_key").unique(),
  type: pointsTransactionTypeEnum("type").notNull(),
  points: integer("points").notNull(),
  amountSpentCents: integer("amount_spent_cents"),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type PointsLedgerEntry = typeof pointsLedger.$inferSelect;
export type InsertPointsLedgerEntry = typeof pointsLedger.$inferInsert;

export const merchantAccrualRules = pgTable("merchant_accrual_rules", {
  merchantId: uuid("merchant_id").primaryKey(),
  pointsPerDollar: numeric("points_per_dollar", { precision: 10, scale: 2 }).notNull().default("1.00"),
  pointsPerVisit: integer("points_per_visit").notNull().default(0),
  bonusMultiplier: numeric("bonus_multiplier", { precision: 5, scale: 2 }).notNull().default("1.00"),
  tierThresholds: jsonb("tier_thresholds"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type MerchantAccrualRule = typeof merchantAccrualRules.$inferSelect;

export const patronageMilestones = pgTable("patronage_milestones", {
  id: uuid("id").primaryKey().defaultRandom(),
  merchantId: uuid("merchant_id").notNull(),
  visitCount: integer("visit_count").notNull(),
  title: text("title").notNull(),
  rewardDescription: text("reward_description"),
  bonusPoints: integer("bonus_points").notNull().default(0),
  offerId: uuid("offer_id"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export type PatronageMilestone = typeof patronageMilestones.$inferSelect;

// ─── Platform admins & audit ──────────────────────────────────────────────────
export const platformAdmins = pgTable("platform_admins", {
  userId: uuid("user_id").primaryKey(),
  grantedBy: text("granted_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  actorUserId: uuid("actor_user_id"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  detail: jsonb("detail"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
