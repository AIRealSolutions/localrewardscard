import type { Request } from "express";
import type { Consumer } from "../../drizzle/schema.js";
import * as db from "../db.js";
import { getSupabaseAdmin } from "./supabaseAdmin.js";

/**
 * Identity is local to LocalRewardsCard: a Supabase Auth user in LRC's own
 * project, plus (optionally) a local consumer profile and/or merchant staff
 * memberships. Nothing is resolved from MagicFishbowl.
 *
 * Authentication has no side effects — in particular it never grants admin.
 * Admins are provisioned explicitly (see docs/SEPARATION.md).
 */
export type AuthenticatedUser = {
  authId: string;
  email: string | null;
  name: string | null;
  /** Primary role, used for default navigation. A user may hold several. */
  role: "admin" | "merchant" | "consumer" | "unregistered";
  isAdmin: boolean;
  consumer: Consumer | null;
  merchants: db.MerchantMembershipSummary[];
};

export class AuthError extends Error {
  constructor(
    message: string,
    readonly kind: "missing" | "invalid",
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    return header.slice(7);
  }
  return null;
}

export async function authenticateRequest(req: Request): Promise<AuthenticatedUser> {
  const token = getBearerToken(req);
  if (!token) throw new AuthError("Missing session token", "missing");

  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new AuthError("Invalid or expired session", "invalid");

  const authId = data.user.id;
  const email = data.user.email ?? null;
  const name = (data.user.user_metadata?.full_name as string | undefined) ?? email?.split("@")[0] ?? null;

  const [consumer, merchants, isAdmin] = await Promise.all([
    db.getConsumerByAuthUserId(authId),
    db.getMerchantMembershipsForUser(authId),
    db.isPlatformAdmin(authId),
  ]);

  const role: AuthenticatedUser["role"] = isAdmin
    ? "admin"
    : merchants.length > 0
      ? "merchant"
      : consumer
        ? "consumer"
        : "unregistered";

  return { authId, email, name, role, isAdmin, consumer: consumer ?? null, merchants };
}
