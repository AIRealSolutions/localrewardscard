/**
 * Integration tests against a real, disposable Postgres with the migrations
 * applied (see docs/SEPARATION.md → "Running the integration tests").
 * Skipped unless TEST_DATABASE_URL is set. Never point this at production.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite("database (integration)", () => {
  let sql: postgres.Sql;
  let db: typeof import("./db.js");
  const owner = randomUUID();
  const shopper = randomUUID();
  const admin = randomUUID();

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    sql = postgres(url!, { prepare: false, onnotice: () => {} });
    await sql`insert into auth.users (id, email) values (${owner}, 'owner@example.com'), (${shopper}, 'shopper@example.com'), (${admin}, 'admin@example.com')`;
    db = await import("./db.js");
  });

  afterAll(async () => {
    await sql?.end();
  });

  it("new merchant applications are pending, unpublished and invisible to the public", async () => {
    const m = await db.registerMerchant(owner, { businessName: "Harbor Bikes & Kayaks", category: "Retail" }, ["southport"]);
    expect(m.status).toBe("pending_review");
    expect(m.isPublished).toBe(false);
    expect(m.slug).toBe("harbor-bikes-kayaks");
    expect(await db.getMerchantRole(owner, m.id)).toBe("owner");
    expect(await db.getPublicMerchantById(m.id)).toBeUndefined();
    expect((await db.getPublicMerchants({ limit: 50, offset: 0, communitySlug: "southport" })).map((x) => x.id)).not.toContain(m.id);
  });

  it("unknown communities roll back the whole application", async () => {
    await expect(db.registerMerchant(owner, { businessName: "Ghost Shop", category: "Retail" }, ["atlantis"])).rejects.toThrow("UNKNOWN_COMMUNITY");
    const [{ n }] = await sql`select count(*)::int as n from public.merchants where business_name = 'Ghost Shop'`;
    expect(n).toBe(0);
  });

  it("the database refuses to publish an unapproved merchant", async () => {
    const m = await db.registerMerchant(owner, { businessName: "Sneaky Publish", category: "Retail" }, ["southport"]);
    await expect(sql`update public.merchants set is_published = true where id = ${m.id}`).rejects.toThrow(/merchants_published_requires_approval/);
  });

  it("approved+published merchants appear with only public fields; live offers only", async () => {
    const m = await db.registerMerchant(owner, { businessName: "Moore Street Café", category: "Restaurant & Café" }, ["southport", "oak-island"]);
    await db.adminSetMerchantStatus(admin, m.id, "approved", true, null);

    const pub = await db.getPublicMerchantById(m.id);
    expect(pub).toBeDefined();
    expect(Object.keys(pub!).sort()).toEqual(
      ["address", "businessName", "category", "city", "description", "hours", "id", "logoUrl", "phone", "slug", "state", "website"].sort(),
    );
    expect((await db.getPublicMerchants({ limit: 50, offset: 0, communitySlug: "oak-island" })).map((x) => x.id)).toContain(m.id);
    expect((await db.getPublicMerchants({ limit: 50, offset: 0, communitySlug: "brunswick-county" })).map((x) => x.id)).not.toContain(m.id);

    const draft = await db.createOffer(owner, m.id, { title: "Draft", offerType: "giveaway" });
    const live = await db.createOffer(owner, m.id, { title: "Live", offerType: "giveaway" });
    const expired = await db.createOffer(owner, m.id, { title: "Expired", offerType: "giveaway", expiresAt: new Date(Date.now() - 86_400_000) });
    const soldOut = await db.createOffer(owner, m.id, { title: "Sold out", offerType: "giveaway", maxTotalUses: 1 });
    for (const o of [live, expired, soldOut]) await db.setOfferStatus(owner, m.id, o.id, "active");
    await sql`update public.offers set total_redeemed = 1 where id = ${soldOut.id}`;

    const offers = await db.getLiveOffersForMerchant(m.id);
    expect(offers.map((o) => o.title)).toEqual(["Live"]);
    expect(offers.map((o) => o.id)).not.toContain(draft.id);

    // Suspending hides the business and its offers immediately.
    await db.adminSetMerchantStatus(admin, m.id, "suspended", true, "test");
    expect(await db.getPublicMerchantById(m.id)).toBeUndefined();
    expect(await db.getLiveOffersForMerchant(m.id)).toEqual([]);
    const [row] = await sql`select is_published from public.merchants where id = ${m.id}`;
    expect(row!.is_published).toBe(false);
  });

  it("offer updates are tenant-scoped", async () => {
    const a = await db.registerMerchant(owner, { businessName: "Tenant A", category: "Retail" }, ["southport"]);
    const b = await db.registerMerchant(owner, { businessName: "Tenant B", category: "Retail" }, ["southport"]);
    const offerA = await db.createOffer(owner, a.id, { title: "A's offer", offerType: "giveaway" });
    expect(await db.setOfferStatus(owner, b.id, offerA.id, "active")).toBeUndefined();
    expect(await db.updateOffer(owner, b.id, offerA.id, { title: "hijacked" })).toBeUndefined();
    const [row] = await sql`select title, status from public.offers where id = ${offerA.id}`;
    expect(row).toEqual({ title: "A's offer", status: "draft" });
  });

  it("consumer registration is idempotent per auth user", async () => {
    const first = await db.createConsumer({ authUserId: shopper, email: "shopper@example.com", fullName: "Shopper", phone: null, termsVersion: "v1" });
    const second = await db.createConsumer({ authUserId: shopper, email: "shopper@example.com", fullName: "Shopper Again", phone: null, termsVersion: "v1" });
    expect(second.id).toBe(first.id);
    expect(first.cardCode).toMatch(/^[0-9a-f]{24}$/);
  });

  it("the points ledger is append-only", async () => {
    const m = await db.registerMerchant(owner, { businessName: "Ledger Shop", category: "Retail" }, ["southport"]);
    const consumer = await db.getConsumerByAuthUserId(shopper);
    const [acct] = await sql`insert into public.loyalty_accounts (consumer_id, merchant_id) values (${consumer!.id}, ${m.id}) returning id`;
    const [entry] = await sql`insert into public.points_ledger (loyalty_account_id, type, points) values (${acct!.id}, 'earn', 10) returning id`;
    await expect(sql`update public.points_ledger set points = 1000 where id = ${entry!.id}`).rejects.toThrow(/append-only/);
    await expect(sql`delete from public.points_ledger where id = ${entry!.id}`).rejects.toThrow(/append-only/);
    await expect(sql`insert into public.loyalty_accounts (consumer_id, merchant_id) values (${consumer!.id}, ${m.id})`).rejects.toThrow(/duplicate key/);
  });

  it("anon and authenticated roles can read nothing directly", async () => {
    for (const role of ["anon", "authenticated"]) {
      await expect(
        sql.begin(async (tx) => {
          await tx.unsafe(`set local role ${role}`);
          return tx`select id from public.consumers limit 1`;
        }),
      ).rejects.toThrow(/permission denied/);
    }
  });
});
