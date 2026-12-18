import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("./_core/supabaseAdmin.js", () => ({ getSupabaseAdmin: () => ({ auth: { getUser } }) }));
vi.mock("./db.js", () => ({
  getConsumerByAuthUserId: vi.fn().mockResolvedValue(undefined),
  getMerchantMembershipsForUser: vi.fn().mockResolvedValue([]),
  isPlatformAdmin: vi.fn().mockResolvedValue(false),
}));

import * as db from "./db.js";
import { AuthError, authenticateRequest } from "./_core/auth.js";

const req = (authorization?: string) => ({ headers: authorization ? { authorization } : {} }) as never;

beforeEach(() => vi.clearAllMocks());

describe("authenticateRequest", () => {
  it("rejects a missing token without calling Supabase", async () => {
    await expect(authenticateRequest(req())).rejects.toBeInstanceOf(AuthError);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("rejects an invalid token", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error("bad jwt") });
    await expect(authenticateRequest(req("Bearer nope"))).rejects.toMatchObject({ kind: "invalid" });
  });

  it("resolves an unregistered user and never grants admin as a side effect", async () => {
    process.env.OWNER_EMAIL = "owner@example.com";
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "owner@example.com", user_metadata: {} } }, error: null });
    const user = await authenticateRequest(req("Bearer ok"));
    expect(user).toMatchObject({ authId: "u1", role: "unregistered", isAdmin: false, consumer: null, merchants: [] });
    expect(Object.keys(db)).not.toContain("grantPlatformAdmin");
  });

  it("derives merchant role from memberships, not user metadata", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2", email: "m@example.com", user_metadata: { role: "admin" } } }, error: null });
    vi.mocked(db.getMerchantMembershipsForUser).mockResolvedValueOnce([
      { merchantId: "m1", role: "owner", businessName: "B", slug: "b", status: "pending_review", isPublished: false },
    ]);
    const user = await authenticateRequest(req("Bearer ok"));
    expect(user.role).toBe("merchant");
    expect(user.isAdmin).toBe(false);
  });
});
