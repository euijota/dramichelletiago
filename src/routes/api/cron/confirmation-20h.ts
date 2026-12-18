import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { executeConfirmationReminders } from "@/lib/cron-reminders";

export const Route = createFileRoute("/api/cron/confirmation-20h")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        // Validação de segurança com CRON_SECRET (fail-closed: sem segredo, recusa qualquer chamada)
        const cronSecret = process.env.CRON_SECRET;
        const actual = Buffer.from(request.headers.get("authorization") || "");
        const expected = Buffer.from(`Bearer ${cronSecret}`);
        if (
          !cronSecret ||
          actual.length !== expected.length ||
          !timingSafeEqual(actual, expected)
        ) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        try {
          const result = await executeConfirmationReminders();
          return new Response(JSON.stringify(result), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        } catch (error) {
          console.error("[api/cron/confirmation-20h] Erro ao executar confirmações:", error);
          return new Response(
            JSON.stringify({
              error: error instanceof Error ? error.message : "Internal Server Error",
            }),
            {
              status: 500,
              headers: { "Content-Type": "application/json" },
            },
          );
        }
      },
    },
  },
});
