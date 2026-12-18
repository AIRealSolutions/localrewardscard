import { z } from "zod";
import { ENV } from "./env.js";
import { publicProcedure, router } from "./trpc.js";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z.object({
        timestamp: z.number().min(0, "timestamp cannot be negative"),
      })
    )
    .query(() => ({
      ok: true,
      // Presence only (never values) so deploy misconfiguration is diagnosable.
      config: {
        databaseUrl: Boolean(ENV.databaseUrl),
        supabaseUrl: Boolean(ENV.supabaseUrl),
        supabaseServiceRoleKey: Boolean(ENV.supabaseServiceRoleKey),
      },
    })),
});
