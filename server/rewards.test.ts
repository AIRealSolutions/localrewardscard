import { beforeEach, describe, expect, it, vi } from "vitest";
import { CONSUMER_TERMS_VERSION } from "../shared/const.js";
import type { AuthenticatedUser } from "./_core/auth.js";
import type { TrpcContext } from "./_core/context.js";

vi.mock("./db.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./db.js")>();
  const fns = [
    "getPublicMerchants", "getPublicMerchantById", "getPublicMerchantBySlug", "getLiveOffersForMerchant",
    "listActiveCommunities", "createConsumer", "getLoyaltyAccountsByConsumer", "getPointsLedgerByAccount",
    "getRedemptionsByConsumer", "getMerchantRole", "registerMerchant", "getMerchantPrivate", "getMerchantStats",
    "getMerchantCommunitySlugs", "getMerchantOffers", "updateMerchantProfile", "createOffer", "updateOffer",
    "setOfferStatus", "getPlatformStats", "adminListMerchants", "adminSetMerchantStatus",
  ] as const;
  return { ...actual, ...Object.fromEntries(fns.map((f) => [f, vi.fn()])) };
});

import * as db from "./db.js";
import { appRouter } from "./routers.js";

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const MERCHANT_A = "00000000-0000-4000-8000-00000000000a";
const MERCHANT_B = "00000000-0000-4000-8000-00000000000b";
const OFFER_1 = "00000000-0000-4000-8000-000000000011";

const publicMerchant: db.PublicMerchant = {
  id: MERCHANT_A, slug: "test-cafe", businessName: "Test Café", category: "Restaurant & Café", description: null,
  address: "123 Moore St", city: "Southport", state: "NC", phone: null, website: null, logoUrl: null, hours: null,
};

const consumer = {
  id: "00000000-0000-4000-8000-000000000002", authUserId: "consumer-auth-1", email: "c@example.com", fullName: "Test Consumer",
  phone: null, cardCode: "secretcardcode", status: "active" as const, termsVersion: CONSUMER_TERMS_VERSION,
  termsAcceptedAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
};

const loyaltyAccount = {
  id: "00000000-0000-4000-8000-000000000003", consumerId: consumer.id, merchantId: MERCHANT_A, pointsBalance: 200,
  lifetimePoints: 200, visitCount: 3, tier: "bronze" as const, enrolledAt: new Date(), updatedAt: new Date(),
};

function ctxFor(user: Partial<AuthenticatedUser> | null): TrpcContext {
  const full: AuthenticatedUser | null = user
    ? { authId: "auth-1", email: "u@example.com", name: "U", role: "unregistered", isAdmin: false, consumer: null, merchants: [], ...user }
    : null;
  return { user: full, req: { headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] };
}
const anon = () => appRouter.createCaller(ctxFor(null));
const asConsumer = () => appRouter.createCaller(ctxFor({ authId: consumer.authUserId, role: "consumer", consumer }));
const asUser = (authId = "merchant-auth-1") => appRouter.createCaller(ctxFor({ authId, role: "merchant" }));
const asAdmin = () => appRouter.createCaller(ctxFor({ authId: "admin-auth-1", role: "admin", isAdmin: true }));

beforeEach(() => vi.clearAllMocks());

// ─── Auth ─────────────────────────────────────────────────────────────────────
describe("auth", () => {
  it("me returns null when anonymous", async () => {
    expect(await anon().auth.me()).toBeNull();
  });

  it("me never exposes the member card code", async () => {
    const me = await asConsumer().auth.me();
    expect(me?.consumer).toEqual({ id: consumer.id, fullName: consumer.fullName, status: "active" });
    expect(JSON.stringify(me)).not.toContain("secretcardcode");
  });

  it("logout reports success", async () => {
    expect(await asConsumer().auth.logout()).toEqual({ success: true });
  });
});

// ─── Public directory ─────────────────────────────────────────────────────────
describe("merchants (public)", () => {
  it("getLive returns the public projection and bounds page size", async () => {
    vi.mocked(db.getPublicMerchants).mockResolvedValue([publicMerchant]);
    const result = await anon().merchants.getLive({ limit: 10, offset: 0, communitySlug: "southport" });
    expect(result[0]!.businessName).toBe("Test Café");
    expect(db.getPublicMerchants).toHaveBeenCalledWith({ limit: 10, offset: 0, communitySlug: "southport" });
    await expect(anon().merchants.getLive({ limit: 5000, offset: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("getById returns null for unknown or unpublished businesses", async () => {
    vi.mocked(db.getPublicMerchantById).mockResolvedValue(undefined);
    expect(await anon().merchants.getById({ id: MERCHANT_B })).toBeNull();
  });

  it("getAvailableOffers is NOT_FOUND for non-public businesses", async () => {
    vi.mocked(db.getPublicMerchantById).mockResolvedValue(undefined);
    await expect(anon().consumer.getAvailableOffers({ merchantId: MERCHANT_B })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(db.getLiveOffersForMerchant).not.toHaveBeenCalled();
  });

  it("getAvailableOffers includes the caller's own account only when signed in", async () => {
    vi.mocked(db.getPublicMerchantById).mockResolvedValue(publicMerchant);
    vi.mocked(db.getLiveOffersForMerchant).mockResolvedValue([]);
    vi.mocked(db.getLoyaltyAccountsByConsumer).mockResolvedValue([{ ...loyaltyAccount, merchant: publicMerchant }]);
    expect((await anon().consumer.getAvailableOffers({ merchantId: MERCHANT_A })).account).toBeNull();
    expect((await asConsumer().consumer.getAvailableOffers({ merchantId: MERCHANT_A })).account?.id).toBe(loyaltyAccount.id);
  });

  it("surfaces a missing database as SERVICE_UNAVAILABLE, not an empty list", async () => {
    vi.mocked(db.getPublicMerchants).mockRejectedValue(new db.DatabaseUnavailableError());
    await expect(anon().merchants.getLive({ limit: 10, offset: 0 })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });
});

// ─── Consumer ─────────────────────────────────────────────────────────────────
describe("consumer.register", () => {
  const input = { fullName: "New Person", phone: "", acceptTerms: true as const, termsVersion: CONSUMER_TERMS_VERSION };

  it("creates a local profile from the verified session email", async () => {
    vi.mocked(db.createConsumer).mockResolvedValue({ ...consumer, id: "new-id" });
    const result = await asUser("new-auth").consumer.register(input);
    expect(result).toEqual({ id: "new-id" });
    expect(db.createConsumer).toHaveBeenCalledWith({
      authUserId: "new-auth", email: "u@example.com", fullName: "New Person", phone: null, termsVersion: CONSUMER_TERMS_VERSION,
    });
  });

  it("requires sign-in, accepted terms, and the current terms version", async () => {
    await expect(anon().consumer.register(input)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(asUser().consumer.register({ ...input, acceptTerms: false as unknown as true })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(asUser().consumer.register({ ...input, termsVersion: "old" as typeof CONSUMER_TERMS_VERSION })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.createConsumer).not.toHaveBeenCalled();
  });
});

describe("consumer (own records)", () => {
  it("getMyCards is scoped to the caller", async () => {
    vi.mocked(db.getLoyaltyAccountsByConsumer).mockResolvedValue([{ ...loyaltyAccount, merchant: publicMerchant }]);
    await asConsumer().consumer.getMyCards();
    expect(db.getLoyaltyAccountsByConsumer).toHaveBeenCalledWith(consumer.id);
  });

  it("rejects users without a member profile", async () => {
    await expect(asUser().consumer.getMyCards()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser().consumer.getMyCardCode()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("getTransactions refuses another member's account", async () => {
    vi.mocked(db.getLoyaltyAccountsByConsumer).mockResolvedValue([]);
    await expect(asConsumer().consumer.getTransactions({ loyaltyAccountId: loyaltyAccount.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getPointsLedgerByAccount).not.toHaveBeenCalled();
  });
});

// ─── Merchant self-service ────────────────────────────────────────────────────
describe("merchant", () => {
  const profile = { businessName: "Harbor Bikes", category: "Retail" as const, website: "" };

  it("register creates a pending application for the caller", async () => {
    vi.mocked(db.registerMerchant).mockResolvedValue({ id: MERCHANT_A, slug: "harbor-bikes", status: "pending_review" } as never);
    const result = await asUser().merchant.register({ ...profile, communitySlugs: ["southport", "southport"] });
    expect(result).toEqual({ id: MERCHANT_A, slug: "harbor-bikes", status: "pending_review" });
    expect(db.registerMerchant).toHaveBeenCalledWith("merchant-auth-1", expect.objectContaining({ businessName: "Harbor Bikes", website: null }), ["southport"]);
  });

  it("register rejects unknown categories, missing communities and non-http websites", async () => {
    await expect(asUser().merchant.register({ ...profile, category: "Casino" as never, communitySlugs: ["southport"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(asUser().merchant.register({ ...profile, communitySlugs: [] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(asUser().merchant.register({ ...profile, website: "javascript:alert(1)", communitySlugs: ["southport"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("staff of merchant A cannot read or change merchant B", async () => {
    vi.mocked(db.getMerchantRole).mockResolvedValue(null);
    await expect(asUser().merchant.getDashboard({ merchantId: MERCHANT_B })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser().merchant.updateProfile({ merchantId: MERCHANT_B, profile: { businessName: "x" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      asUser().merchant.offers.create({ merchantId: MERCHANT_B, offer: { title: "x", offerType: "giveaway" } }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser().merchant.offers.setStatus({ merchantId: MERCHANT_B, offerId: OFFER_1, status: "active" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.getMerchantRole).toHaveBeenCalledWith("merchant-auth-1", MERCHANT_B);
    expect(db.updateMerchantProfile).not.toHaveBeenCalled();
    expect(db.createOffer).not.toHaveBeenCalled();
    expect(db.setOfferStatus).not.toHaveBeenCalled();
  });

  it("cashiers cannot manage offers or profile", async () => {
    vi.mocked(db.getMerchantRole).mockResolvedValue("cashier");
    await expect(asUser().merchant.offers.create({ merchantId: MERCHANT_A, offer: { title: "x", offerType: "giveaway" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser().merchant.updateProfile({ merchantId: MERCHANT_A, profile: { businessName: "x" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("owners create offers as drafts, tenant-scoped", async () => {
    vi.mocked(db.getMerchantRole).mockResolvedValue("owner");
    vi.mocked(db.createOffer).mockResolvedValue({ id: OFFER_1 } as never);
    await asUser().merchant.offers.create({ merchantId: MERCHANT_A, offer: { title: "Free coffee", offerType: "giveaway", valueCents: 450 } });
    expect(db.createOffer).toHaveBeenCalledWith("merchant-auth-1", MERCHANT_A, expect.objectContaining({ title: "Free coffee", valueCents: 450 }));
  });

  it("setStatus on an offer from another merchant is NOT_FOUND", async () => {
    vi.mocked(db.getMerchantRole).mockResolvedValue("owner");
    vi.mocked(db.setOfferStatus).mockResolvedValue(undefined);
    await expect(asUser().merchant.offers.setStatus({ merchantId: MERCHANT_A, offerId: OFFER_1, status: "active" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("offer validation rejects negative value and inverted dates", async () => {
    vi.mocked(db.getMerchantRole).mockResolvedValue("owner");
    await expect(asUser().merchant.offers.create({ merchantId: MERCHANT_A, offer: { title: "x", offerType: "discount", valueCents: -1 } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      asUser().merchant.offers.create({ merchantId: MERCHANT_A, offer: { title: "x", offerType: "discount", startsAt: new Date("2027-02-01"), expiresAt: new Date("2027-01-01") } }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

// ─── Admin ────────────────────────────────────────────────────────────────────
describe("admin", () => {
  it("is forbidden to non-admins, including merchants and consumers", async () => {
    await expect(asConsumer().admin.getStats()).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(asUser().admin.setMerchantStatus({ merchantId: MERCHANT_A, status: "approved", isPublished: true })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(anon().admin.getAllMerchants({ limit: 10, offset: 0 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("approves a merchant with an audited reviewer id", async () => {
    vi.mocked(db.adminSetMerchantStatus).mockResolvedValue({ id: MERCHANT_A, status: "approved", isPublished: true } as never);
    const r = await asAdmin().admin.setMerchantStatus({ merchantId: MERCHANT_A, status: "approved", isPublished: true });
    expect(r).toEqual({ id: MERCHANT_A, status: "approved", isPublished: true });
    expect(db.adminSetMerchantStatus).toHaveBeenCalledWith("admin-auth-1", MERCHANT_A, "approved", true, null);
  });
});
