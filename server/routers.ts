import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CONSUMER_TERMS_VERSION, MERCHANT_CATEGORIES } from "../shared/const.js";
import type { MerchantRole } from "../drizzle/schema.js";
import type { AuthenticatedUser } from "./_core/auth.js";
import { systemRouter } from "./_core/systemRouter.js";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc.js";
import * as db from "./db.js";

// ─── Shared input schemas ─────────────────────────────────────────────────────
const uuid = z.string().uuid();
const page = z.object({
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).max(10_000).default(0),
});
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(64);

const merchantProfileInput = z.object({
  businessName: z.string().trim().min(1).max(120),
  category: z.enum(MERCHANT_CATEGORIES),
  description: optText(2000),
  address: optText(200),
  city: optText(80),
  state: optText(40),
  postalCode: optText(20),
  phone: optText(32),
  website: z
    .string()
    .trim()
    .max(200)
    .url()
    .refine((u) => /^https?:\/\//i.test(u), "Website must start with http:// or https://")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
});

const offerInput = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: optText(2000),
    terms: optText(4000),
    offerType: z.enum(["giveaway", "discount", "service", "other"]),
    valueCents: z.number().int().min(0).max(10_000_000).nullable().optional(),
    maxTotalUses: z.number().int().min(1).max(1_000_000).nullable().optional(),
    perConsumerLimit: z.number().int().min(1).max(100).default(1),
    pointsRequired: z.number().int().min(0).max(1_000_000).nullable().optional(),
    startsAt: z.date().nullable().optional(),
    expiresAt: z.date().nullable().optional(),
  })
  .refine((o) => !o.startsAt || !o.expiresAt || o.startsAt < o.expiresAt, {
    message: "Start must be before expiry",
    path: ["expiresAt"],
  });

// ─── Guards ───────────────────────────────────────────────────────────────────
function requireConsumer(user: AuthenticatedUser) {
  if (!user.consumer || user.consumer.status !== "active") {
    throw new TRPCError({ code: "FORBIDDEN", message: "No active member profile. Finish signing up first." });
  }
  return user.consumer;
}

/**
 * Merchant access is re-read from the database for the specific merchant on
 * every call — never trusted from the client or from cached session data.
 */
async function requireMerchantRole(user: AuthenticatedUser, merchantId: string, allowed: MerchantRole[]) {
  const role = await db.getMerchantRole(user.authId, merchantId);
  if (!role || !allowed.includes(role)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "You don't have access to this business." });
  }
  return role;
}

const MANAGERS: MerchantRole[] = ["owner", "manager"];
const ANY_STAFF: MerchantRole[] = ["owner", "manager", "cashier"];

// ─── Auth ─────────────────────────────────────────────────────────────────────
const authRouter = router({
  /** Safe self-projection: no card code or internal ids beyond the user's own. */
  me: publicProcedure.query(({ ctx }) => {
    const u = ctx.user;
    if (!u) return null;
    return {
      authId: u.authId,
      email: u.email,
      name: u.name,
      role: u.role,
      isAdmin: u.isAdmin,
      consumer: u.consumer
        ? { id: u.consumer.id, fullName: u.consumer.fullName, status: u.consumer.status }
        : null,
      merchants: u.merchants,
    };
  }),
  logout: publicProcedure.mutation(() => {
    // Session is managed client-side by Supabase; nothing to invalidate server-side.
    return { success: true } as const;
  }),
});

// ─── Communities ──────────────────────────────────────────────────────────────
const communitiesRouter = router({
  list: publicProcedure.query(() => db.listActiveCommunities()),
});

// ─── Public merchant directory ────────────────────────────────────────────────
const merchantsRouter = router({
  getLive: publicProcedure
    .input(page.extend({ communitySlug: slug.optional() }))
    .query(({ input }) => db.getPublicMerchants(input)),

  getById: publicProcedure.input(z.object({ id: uuid })).query(async ({ input }) => {
    return (await db.getPublicMerchantById(input.id)) ?? null;
  }),

  getBySlug: publicProcedure.input(z.object({ slug })).query(async ({ input }) => {
    return (await db.getPublicMerchantBySlug(input.slug)) ?? null;
  }),
});

// ─── Consumer ─────────────────────────────────────────────────────────────────
const consumerRouter = router({
  /** Creates the caller's local LocalRewardsCard membership. Idempotent. */
  register: protectedProcedure
    .input(
      z.object({
        fullName: z.string().trim().min(1).max(120),
        phone: optText(32),
        acceptTerms: z.literal(true),
        termsVersion: z.literal(CONSUMER_TERMS_VERSION),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user.email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Your sign-in has no verified email address." });
      }
      const consumer = await db.createConsumer({
        authUserId: ctx.user.authId,
        email: ctx.user.email,
        fullName: input.fullName,
        phone: input.phone,
        termsVersion: input.termsVersion,
      });
      return { id: consumer.id };
    }),

  /** The member's own card code, shown in-store. Never on a public procedure. */
  getMyCardCode: protectedProcedure.query(({ ctx }) => {
    const consumer = requireConsumer(ctx.user);
    return { cardCode: consumer.cardCode };
  }),

  getMyCards: protectedProcedure.query(({ ctx }) => {
    const consumer = requireConsumer(ctx.user);
    return db.getLoyaltyAccountsByConsumer(consumer.id);
  }),

  getTransactions: protectedProcedure.input(z.object({ loyaltyAccountId: uuid })).query(async ({ ctx, input }) => {
    const consumer = requireConsumer(ctx.user);
    const accounts = await db.getLoyaltyAccountsByConsumer(consumer.id);
    if (!accounts.some((a) => a.id === input.loyaltyAccountId)) throw new TRPCError({ code: "FORBIDDEN" });
    return db.getPointsLedgerByAccount(input.loyaltyAccountId);
  }),

  /** Public: live offers for an approved, published business (+ own account if signed in). */
  getAvailableOffers: publicProcedure.input(z.object({ merchantId: uuid })).query(async ({ ctx, input }) => {
    const merchant = await db.getPublicMerchantById(input.merchantId);
    if (!merchant) throw new TRPCError({ code: "NOT_FOUND", message: "Business not found." });
    const offers = await db.getLiveOffersForMerchant(input.merchantId);
    let account = null;
    if (ctx.user?.consumer) {
      const accounts = await db.getLoyaltyAccountsByConsumer(ctx.user.consumer.id);
      account = accounts.find((a) => a.merchantId === input.merchantId) ?? null;
    }
    return { merchant, offers, account };
  }),

  getRedemptions: protectedProcedure.query(({ ctx }) => {
    const consumer = requireConsumer(ctx.user);
    return db.getRedemptionsByConsumer(consumer.id);
  }),
});

// ─── Merchant self-service ────────────────────────────────────────────────────
const merchantRouter = router({
  /** Independent business application. Starts in pending_review, unpublished. */
  register: protectedProcedure
    .input(merchantProfileInput.extend({ communitySlugs: z.array(slug).min(1).max(10) }))
    .mutation(async ({ ctx, input }) => {
      const { communitySlugs, ...profile } = input;
      if (ctx.user.merchants.length >= 5) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Contact support to add more businesses." });
      }
      try {
        const merchant = await db.registerMerchant(ctx.user.authId, profile, Array.from(new Set(communitySlugs)));
        return { id: merchant.id, slug: merchant.slug, status: merchant.status };
      } catch (e) {
        if (e instanceof Error && e.message === "UNKNOWN_COMMUNITY") {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown or inactive community." });
        }
        throw e;
      }
    }),

  getMine: protectedProcedure.query(({ ctx }) => ctx.user.merchants),

  getDashboard: protectedProcedure.input(z.object({ merchantId: uuid })).query(async ({ ctx, input }) => {
    const role = await requireMerchantRole(ctx.user, input.merchantId, ANY_STAFF);
    const [merchant, stats, communitySlugs] = await Promise.all([
      db.getMerchantPrivate(input.merchantId),
      db.getMerchantStats(input.merchantId),
      db.getMerchantCommunitySlugs(input.merchantId),
    ]);
    if (!merchant) throw new TRPCError({ code: "NOT_FOUND" });
    const offers = MANAGERS.includes(role) ? await db.getMerchantOffers(input.merchantId) : [];
    return {
      role,
      merchant: {
        ...db.toPublicMerchant(merchant),
        postalCode: merchant.postalCode,
        status: merchant.status,
        isPublished: merchant.isPublished,
        reviewNote: merchant.reviewNote,
        communitySlugs,
      },
      stats,
      offers,
    };
  }),

  updateProfile: protectedProcedure
    .input(z.object({ merchantId: uuid, profile: merchantProfileInput.partial() }))
    .mutation(async ({ ctx, input }) => {
      await requireMerchantRole(ctx.user, input.merchantId, MANAGERS);
      await db.updateMerchantProfile(ctx.user.authId, input.merchantId, input.profile);
      return { success: true } as const;
    }),

  offers: router({
    create: protectedProcedure.input(z.object({ merchantId: uuid, offer: offerInput })).mutation(async ({ ctx, input }) => {
      await requireMerchantRole(ctx.user, input.merchantId, MANAGERS);
      const offer = await db.createOffer(ctx.user.authId, input.merchantId, input.offer);
      return { id: offer.id };
    }),

    update: protectedProcedure
      .input(z.object({ merchantId: uuid, offerId: uuid, offer: offerInput }))
      .mutation(async ({ ctx, input }) => {
        await requireMerchantRole(ctx.user, input.merchantId, MANAGERS);
        const row = await db.updateOffer(ctx.user.authId, input.merchantId, input.offerId, input.offer);
        if (!row) throw new TRPCError({ code: "NOT_FOUND" });
        return { id: row.id };
      }),

    setStatus: protectedProcedure
      .input(z.object({ merchantId: uuid, offerId: uuid, status: z.enum(["draft", "active", "paused", "archived"]) }))
      .mutation(async ({ ctx, input }) => {
        await requireMerchantRole(ctx.user, input.merchantId, MANAGERS);
        const row = await db.setOfferStatus(ctx.user.authId, input.merchantId, input.offerId, input.status);
        if (!row) throw new TRPCError({ code: "NOT_FOUND" });
        return { id: row.id, status: row.status };
      }),
  }),
});

// ─── Admin ────────────────────────────────────────────────────────────────────
const adminRouter = router({
  getStats: adminProcedure.query(() => db.getPlatformStats()),

  getAllMerchants: adminProcedure
    .input(page.extend({ status: z.enum(["pending_review", "approved", "suspended", "closed", "rejected"]).optional() }))
    .query(({ input }) => db.adminListMerchants(input)),

  setMerchantStatus: adminProcedure
    .input(
      z.object({
        merchantId: uuid,
        status: z.enum(["pending_review", "approved", "suspended", "closed", "rejected"]),
        isPublished: z.boolean(),
        note: optText(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await db.adminSetMerchantStatus(ctx.user.authId, input.merchantId, input.status, input.isPublished, input.note);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      return { id: row.id, status: row.status, isPublished: row.isPublished };
    }),

  listCommunities: adminProcedure.query(() => db.listAllCommunities()),

  createCommunity: adminProcedure
    .input(z.object({ slug, name: z.string().trim().min(1).max(80), state: z.string().trim().min(2).max(40).default("NC") }))
    .mutation(({ input }) => db.createCommunity(input)),
});

// ─── App Router ───────────────────────────────────────────────────────────────
export const appRouter = router({
  system: systemRouter,
  auth: authRouter,
  communities: communitiesRouter,
  merchants: merchantsRouter,
  consumer: consumerRouter,
  merchant: merchantRouter,
  admin: adminRouter,
});

export type AppRouter = typeof appRouter;
