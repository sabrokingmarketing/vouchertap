import { createFileRoute } from "@tanstack/react-router";

/**
 * Daily keep-alive, called by the Vercel cron in vercel.json.
 *
 * The Supabase project is on the free plan, which pauses a project after a
 * stretch of low activity — when that happened (Nov–Dec 2026) the database
 * and login were offline for weeks and nobody could sign in. One tiny
 * request a day keeps it awake.
 *
 * It uses only the public (publishable) key, reads no member data and
 * returns just whether Supabase answered, so it is safe to leave public.
 */
export const Route = createFileRoute("/api/keepalive")({
  server: {
    handlers: {
      GET: async () => {
        const url = (import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
        const key = (
          import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
          process.env.SUPABASE_PUBLISHABLE_KEY ||
          ""
        ).trim();
        if (!url || !key) {
          return Response.json({ ok: false, reason: "not configured" }, { status: 500 });
        }
        try {
          // Auth health + one REST call that reaches Postgres.
          const [auth, rest] = await Promise.all([
            fetch(`${url}/auth/v1/health`, { headers: { apikey: key } }),
            fetch(`${url}/rest/v1/events?select=id&limit=1`, {
              headers: { apikey: key, Authorization: `Bearer ${key}` },
            }),
          ]);
          // 200, or 401/403 for the anonymous key under RLS, both mean the
          // database is up and handled the request.
          const ok = auth.ok && rest.status < 500;
          return Response.json(
            { ok, auth: auth.status, db: rest.status, at: new Date().toISOString() },
            { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
          );
        } catch {
          return Response.json(
            { ok: false, reason: "unreachable" },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
