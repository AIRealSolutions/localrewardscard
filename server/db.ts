import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  type Consumer,
  type InsertOffer,
  type LoyaltyAccount,
  type Merchant,
  type MerchantRole,
  type MerchantStatus,
  type Offer,
  type OfferStatus,
  type PointsLedgerEntry,
  auditLog,
  communities,
  consumers,
  loyaltyAccounts,
  merchantCommunities,
  merchantMembers,
  merchants,
  offers,
  platformAdmins,
  pointsLedger,
  redemptions,
} from "../drizzle/schema.js";

// ─── Connection ───────────────────────────────────────────────────────────────

let _db: ReturnType<typeof drizzle> | null = null;

/** Thrown when DATABASE_URL is missing so callers fail loudly, never with empty data. */
export class DatabaseUnavailableError extends Error {
  constructor() {
    super("Database is not configured (DATABASE_URL missing)");
    this.name = "DatabaseUnavailableError";
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb() {
  if (!_db) {
    if (!process.env.DATABASE_URL) throw new DatabaseUnavailableError();
    const client = postgres(process.env.DATABASE_URL, { prepare: false, max: 5 });
    _db = drizzle(client);
  }
  return _db;
}

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

// ─── Public projections ───────────────────────────────────────────────────────
// Only these fields ever leave the server on public procedures. Review status,
// reviewer, creator user id, and internal notes stay private.

export const publicMerchantColumns = {
  id: merchants.id,
  slug: merchants.slug,
  businessName: merchants.businessName,
  category: merchants.category,
  description: merchants.description,
  address: merchants.address,
  city: merchants.city,
  state: merchants.state,
  phone: merchants.phone,
  website: merchants.website,
  logoUrl: merchants.logoUrl,
  hours: merchants.hours,
};
export type PublicMerchant = {
  id: string;
  slug: string;
  businessName: string;
  category: string;
  description: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  phone: string | null;
  website: string | null;
  logoUrl: string | null;
  hours: unknown;
};

export const publicOfferColumns = {
  id: offers.id,
  merchantId: offers.merchantId,
  title: offers.title,
  description: offers.description,
  terms: offers.terms,
  offerType: offers.offerType,
  valueCents: offers.valueCents,
  pointsRequired: offers.pointsRequired,
  startsAt: offers.startsAt,
  expiresAt: offers.expiresAt,
};
export type PublicOffer = {
  id: string;
  merchantId: string;
  title: string;
  description: string | null;
  terms: string | null;
  offerType: Offer["offerType"];
  valueCents: number | null;
  pointsRequired: number | null;
  startsAt: Date | null;
  expiresAt: Date | null;
};

export function toPublicMerchant(m: Merchant): PublicMerchant {
  return {
    id: m.id,
    slug: m.slug,
    businessName: m.businessName,
    category: m.category,
    description: m.description,
    address: m.address,
    city: m.city,
    state: m.state,
    phone: m.phone,
    website: m.website,
    logoUrl: m.logoUrl,
    hours: m.hours,
  };
}

const merchantIsPublic = and(eq(merchants.status, "approved"), eq(merchants.isPublished, true));

function offerIsLive(now: Date) {
  return and(
    eq(offers.status, "active"),
    or(isNull(offers.startsAt), lte(offers.startsAt, now)),
    or(isNull(offers.expiresAt), gt(offers.expiresAt, now)),
    or(isNull(offers.maxTotalUses), sql`${offers.totalRedeemed} < ${offers.maxTotalUses}`),
  );
}

// ─── Identity ─────────────────────────────────────────────────────────────────

export async function getConsumerByAuthUserId(authUserId: string): Promise<Consumer | undefined> {
  const rows = await getDb().select().from(consumers).where(eq(consumers.authUserId, authUserId)).limit(1);
  return rows[0];
}

export type MerchantMembershipSummary = {
  merchantId: string;
  role: MerchantRole;
  businessName: string;
  slug: string;
  status: MerchantStatus;
  isPublished: boolean;
};

export async function getMerchantMembershipsForUser(userId: string): Promise<MerchantMembershipSummary[]> {
  return getDb()
    .select({
      merchantId: merchantMembers.merchantId,
      role: merchantMembers.role,
      businessName: merchants.businessName,
      slug: merchants.slug,
      status: merchants.status,
      isPublished: merchants.isPublished,
    })
    .from(merchantMembers)
    .innerJoin(merchants, eq(merchants.id, merchantMembers.merchantId))
    .where(eq(merchantMembers.userId, userId))
    .orderBy(asc(merchants.businessName));
}

export async function getMerchantRole(userId: string, merchantId: string): Promise<MerchantRole | null> {
  const rows = await getDb()
    .select({ role: merchantMembers.role })
    .from(merchantMembers)
    .where(and(eq(merchantMembers.userId, userId), eq(merchantMembers.merchantId, merchantId)))
    .limit(1);
  return rows[0]?.role ?? null;
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const rows = await getDb().select({ userId: platformAdmins.userId }).from(platformAdmins).where(eq(platformAdmins.userId, userId)).limit(1);
  return rows.length > 0;
}

// ─── Consumers ────────────────────────────────────────────────────────────────

export async function createConsumer(input: {
  authUserId: string;
  email: string;
  fullName: string;
  phone: string | null;
  termsVersion: string;
}): Promise<Consumer> {
  const db = getDb();
  // Idempotent: one local profile per auth user.
  const inserted = await db
    .insert(consumers)
    .values({ ...input, cardCode: randomBytes(12).toString("hex") })
    .onConflictDoNothing({ target: consumers.authUserId })
    .returning();
  if (inserted[0]) return inserted[0];
  const existing = await getConsumerByAuthUserId(input.authUserId);
  if (!existing) throw new Error("Consumer insert conflicted but no row found");
  return existing;
}

// ─── Communities ──────────────────────────────────────────────────────────────

export async function listActiveCommunities() {
  return getDb()
    .select({ id: communities.id, slug: communities.slug, name: communities.name, state: communities.state })
    .from(communities)
    .where(eq(communities.status, "active"))
    .orderBy(asc(communities.name));
}

export async function listAllCommunities() {
  return getDb().select().from(communities).orderBy(asc(communities.name));
}

export async function createCommunity(input: { slug: string; name: string; state: string }) {
  const [row] = await getDb().insert(communities).values(input).returning();
  return row!;
}

// ─── Public merchant directory ────────────────────────────────────────────────

export async function getPublicMerchants(opts: {
  limit: number;
  offset: number;
  communitySlug?: string;
}): Promise<PublicMerchant[]> {
  const db = getDb();
  if (opts.communitySlug) {
    return db
      .select(publicMerchantColumns)
      .from(merchants)
      .innerJoin(merchantCommunities, eq(merchantCommunities.merchantId, merchants.id))
      .innerJoin(communities, eq(communities.id, merchantCommunities.communityId))
      .where(and(merchantIsPublic, eq(communities.slug, opts.communitySlug), eq(communities.status, "active")))
      .orderBy(asc(merchants.businessName))
      .limit(opts.limit)
      .offset(opts.offset);
  }
  return db
    .select(publicMerchantColumns)
    .from(merchants)
    .where(merchantIsPublic)
    .orderBy(asc(merchants.businessName))
    .limit(opts.limit)
    .offset(opts.offset);
}

export async function getPublicMerchantById(id: string): Promise<PublicMerchant | undefined> {
  const rows = await getDb().select(publicMerchantColumns).from(merchants).where(and(eq(merchants.id, id), merchantIsPublic)).limit(1);
  return rows[0];
}

export async function getPublicMerchantBySlug(slug: string): Promise<PublicMerchant | undefined> {
  const rows = await getDb().select(publicMerchantColumns).from(merchants).where(and(eq(merchants.slug, slug), merchantIsPublic)).limit(1);
  return rows[0];
}

export async function getLiveOffersForMerchant(merchantId: string, now = new Date()): Promise<PublicOffer[]> {
  return getDb()
    .select(publicOfferColumns)
    .from(offers)
    .innerJoin(merchants, eq(merchants.id, offers.merchantId))
    .where(and(eq(offers.merchantId, merchantId), merchantIsPublic, offerIsLive(now)))
    .orderBy(desc(offers.createdAt));
}

// ─── Merchant self-service ────────────────────────────────────────────────────

export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return s || "business";
}

async function uniqueMerchantSlug(tx: Tx, name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
    const taken = await tx.select({ id: merchants.id }).from(merchants).where(eq(merchants.slug, candidate)).limit(1);
    if (!taken[0]) return candidate;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

export type MerchantProfileInput = {
  businessName: string;
  category: string;
  description?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  phone?: string | null;
  website?: string | null;
};

export async function registerMerchant(
  userId: string,
  profile: MerchantProfileInput,
  communitySlugs: string[],
): Promise<Merchant> {
  return getDb().transaction(async (tx) => {
    const communityRows = communitySlugs.length
      ? await tx
          .select({ id: communities.id })
          .from(communities)
          .where(and(inArray(communities.slug, communitySlugs), eq(communities.status, "active")))
      : [];
    if (communityRows.length !== communitySlugs.length) {
      throw new Error("UNKNOWN_COMMUNITY");
    }

    const slug = await uniqueMerchantSlug(tx, profile.businessName);
    const [merchant] = await tx
      .insert(merchants)
      .values({ ...profile, slug, status: "pending_review", isPublished: false, createdByUserId: userId })
      .returning();
    await tx.insert(merchantMembers).values({ merchantId: merchant!.id, userId, role: "owner" });
    if (communityRows.length) {
      await tx.insert(merchantCommunities).values(communityRows.map((c) => ({ merchantId: merchant!.id, communityId: c.id })));
    }
    await tx.insert(auditLog).values({
      actorUserId: userId,
      action: "merchant.register",
      entityType: "merchant",
      entityId: merchant!.id,
      detail: { communities: communitySlugs },
    });
    return merchant!;
  });
}

/** Full merchant row — only for that merchant's own staff or platform admins. */
export async function getMerchantPrivate(merchantId: string): Promise<Merchant | undefined> {
  const rows = await getDb().select().from(merchants).where(eq(merchants.id, merchantId)).limit(1);
  return rows[0];
}

export async function getMerchantCommunitySlugs(merchantId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ slug: communities.slug })
    .from(merchantCommunities)
    .innerJoin(communities, eq(communities.id, merchantCommunities.communityId))
    .where(eq(merchantCommunities.merchantId, merchantId));
  return rows.map((r) => r.slug);
}

export async function updateMerchantProfile(userId: string, merchantId: string, profile: Partial<MerchantProfileInput>) {
  const db = getDb();
  await db.update(merchants).set(profile).where(eq(merchants.id, merchantId));
  await db.insert(auditLog).values({ actorUserId: userId, action: "merchant.update_profile", entityType: "merchant", entityId: merchantId, detail: { fields: Object.keys(profile) } });
}

export async function getMerchantOffers(merchantId: string): Promise<Offer[]> {
  return getDb().select().from(offers).where(eq(offers.merchantId, merchantId)).orderBy(desc(offers.createdAt));
}

export type OfferInput = Pick<
  InsertOffer,
  "title" | "description" | "terms" | "offerType" | "valueCents" | "maxTotalUses" | "perConsumerLimit" | "pointsRequired" | "startsAt" | "expiresAt"
>;

export async function createOffer(userId: string, merchantId: string, input: OfferInput): Promise<Offer> {
  const db = getDb();
  const [row] = await db.insert(offers).values({ ...input, merchantId, status: "draft" }).returning();
  await db.insert(auditLog).values({ actorUserId: userId, action: "offer.create", entityType: "offer", entityId: row!.id, detail: { merchantId } });
  return row!;
}

/** Updates an offer only if it belongs to merchantId (tenant-checked in SQL). */
export async function updateOffer(userId: string, merchantId: string, offerId: string, input: Partial<OfferInput>): Promise<Offer | undefined> {
  const db = getDb();
  const [row] = await db.update(offers).set(input).where(and(eq(offers.id, offerId), eq(offers.merchantId, merchantId))).returning();
  if (row) await db.insert(auditLog).values({ actorUserId: userId, action: "offer.update", entityType: "offer", entityId: offerId, detail: { fields: Object.keys(input) } });
  return row;
}

export async function setOfferStatus(userId: string, merchantId: string, offerId: string, status: OfferStatus): Promise<Offer | undefined> {
  const db = getDb();
  const [row] = await db.update(offers).set({ status }).where(and(eq(offers.id, offerId), eq(offers.merchantId, merchantId))).returning();
  if (row) await db.insert(auditLog).values({ actorUserId: userId, action: "offer.set_status", entityType: "offer", entityId: offerId, detail: { status } });
  return row;
}

export async function getMerchantStats(merchantId: string) {
  const db = getDb();
  const [customers] = await db.select({ n: count() }).from(loyaltyAccounts).where(eq(loyaltyAccounts.merchantId, merchantId));
  const [redeemed] = await db.select({ n: count() }).from(redemptions).where(and(eq(redemptions.merchantId, merchantId), eq(redemptions.status, "confirmed")));
  const [activeOffers] = await db.select({ n: count() }).from(offers).where(and(eq(offers.merchantId, merchantId), eq(offers.status, "active")));
  return {
    customerCount: Number(customers?.n ?? 0),
    redemptionCount: Number(redeemed?.n ?? 0),
    activeOffers: Number(activeOffers?.n ?? 0),
  };
}

// ─── Consumer loyalty (own records only) ──────────────────────────────────────

export async function getLoyaltyAccountsByConsumer(consumerId: string): Promise<(LoyaltyAccount & { merchant: PublicMerchant | null })[]> {
  const rows = await getDb()
    .select({ account: loyaltyAccounts, merchant: publicMerchantColumns })
    .from(loyaltyAccounts)
    .leftJoin(merchants, eq(merchants.id, loyaltyAccounts.merchantId))
    .where(eq(loyaltyAccounts.consumerId, consumerId));
  return rows.map((r) => ({ ...r.account, merchant: r.merchant }));
}

export async function getPointsLedgerByAccount(loyaltyAccountId: string, limit = 50): Promise<PointsLedgerEntry[]> {
  return getDb()
    .select()
    .from(pointsLedger)
    .where(eq(pointsLedger.loyaltyAccountId, loyaltyAccountId))
    .orderBy(desc(pointsLedger.createdAt))
    .limit(limit);
}

export async function getRedemptionsByConsumer(consumerId: string, limit = 50) {
  return getDb()
    .select({
      id: redemptions.id,
      merchantId: redemptions.merchantId,
      offerId: redemptions.offerId,
      status: redemptions.status,
      createdAt: redemptions.createdAt,
      confirmedAt: redemptions.confirmedAt,
      offerTitle: offers.title,
      merchantName: merchants.businessName,
    })
    .from(redemptions)
    .leftJoin(offers, eq(offers.id, redemptions.offerId))
    .leftJoin(merchants, eq(merchants.id, redemptions.merchantId))
    .where(eq(redemptions.consumerId, consumerId))
    .orderBy(desc(redemptions.createdAt))
    .limit(limit);
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function adminListMerchants(opts: { limit: number; offset: number; status?: MerchantStatus }) {
  const db = getDb();
  const base = db
    .select({
      id: merchants.id,
      slug: merchants.slug,
      businessName: merchants.businessName,
      category: merchants.category,
      address: merchants.address,
      city: merchants.city,
      status: merchants.status,
      isPublished: merchants.isPublished,
      createdAt: merchants.createdAt,
      reviewedAt: merchants.reviewedAt,
      reviewNote: merchants.reviewNote,
    })
    .from(merchants);
  const q = opts.status ? base.where(eq(merchants.status, opts.status)) : base;
  return q.orderBy(desc(merchants.createdAt)).limit(opts.limit).offset(opts.offset);
}

export async function adminSetMerchantStatus(
  adminUserId: string,
  merchantId: string,
  status: MerchantStatus,
  isPublished: boolean,
  note: string | null,
): Promise<Merchant | undefined> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(merchants)
      .set({
        status,
        // The DB CHECK also enforces this: only approved merchants can be published.
        isPublished: status === "approved" ? isPublished : false,
        reviewedByUserId: adminUserId,
        reviewedAt: new Date(),
        reviewNote: note,
      })
      .where(eq(merchants.id, merchantId))
      .returning();
    if (row) {
      await tx.insert(auditLog).values({
        actorUserId: adminUserId,
        action: "admin.merchant.set_status",
        entityType: "merchant",
        entityId: merchantId,
        detail: { status, isPublished: row.isPublished, note },
      });
    }
    return row;
  });
}

export async function getPlatformStats() {
  const db = getDb();
  const [consumerCount] = await db.select({ n: count() }).from(consumers);
  const [merchantCount] = await db.select({ n: count() }).from(merchants);
  const [pendingCount] = await db.select({ n: count() }).from(merchants).where(eq(merchants.status, "pending_review"));
  const [liveCount] = await db.select({ n: count() }).from(merchants).where(merchantIsPublic);
  const [points] = await db.select({ total: sql<number>`coalesce(sum(${pointsLedger.points}), 0)` }).from(pointsLedger).where(eq(pointsLedger.type, "earn"));
  const [redeemed] = await db.select({ n: count() }).from(redemptions).where(eq(redemptions.status, "confirmed"));
  return {
    totalConsumers: Number(consumerCount?.n ?? 0),
    totalMerchants: Number(merchantCount?.n ?? 0),
    pendingMerchants: Number(pendingCount?.n ?? 0),
    liveMerchants: Number(liveCount?.n ?? 0),
    totalPointsIssued: Number(points?.total ?? 0),
    totalRedemptions: Number(redeemed?.n ?? 0),
  };
}
