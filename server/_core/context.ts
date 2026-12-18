import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { AuthError, authenticateRequest, type AuthenticatedUser } from "./auth.js";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: AuthenticatedUser | null;
};

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: AuthenticatedUser | null = null;
  try {
    user = await authenticateRequest(opts.req);
  } catch (error) {
    // Missing/invalid tokens are normal for anonymous visitors. Anything else
    // (database down, Supabase misconfigured) is a backend fault: log it so it
    // isn't silently mistaken for "logged out".
    if (!(error instanceof AuthError)) {
      console.error("[auth] backend error while authenticating request:", error instanceof Error ? error.message : error);
    }
    user = null;
  }
  return { req: opts.req, res: opts.res, user };
}
