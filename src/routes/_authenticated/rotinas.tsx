import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { PracticeArea } from "@/components/clinical/PracticeArea";
import { loadPracticeAccess } from "@/lib/practice-access";

// Entrada da equipe (perfil "staff"): só Rotinas e Boas Práticas. A Dra. usa a aba do painel.
export const Route = createFileRoute("/_authenticated/rotinas")({
  head: () => ({
    meta: [{ title: "Rotinas e Boas Práticas" }, { name: "robots", content: "noindex" }],
  }),
  component: Rotinas,
});

function Rotinas() {
  const navigate = useNavigate();
  const { user } = Route.useRouteContext();
  const access = useQuery({ queryKey: ["practice-access"], queryFn: loadPracticeAccess });
  const userName = String(user.app_metadata?.full_name ?? user.email ?? "");

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="clinic-panel-header sticky top-0 z-40 text-white border-b border-white/15">
        <div className="mx-auto flex min-h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 py-2">
          <Logo onWine showName={false} className="h-9" />
          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:inline text-white/85">{userName}</span>
            {access.data?.isAdmin && (
              <Link
                to="/painel"
                className="min-h-10 px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 font-semibold"
              >
                Painel
              </Link>
            )}
            <button
              type="button"
              onClick={signOut}
              aria-label="Sair"
              className="h-10 w-10 grid place-items-center rounded-full hover:bg-white/15 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6 space-y-5">
        <div>
          <h1 className="font-display text-2xl text-foreground">Rotinas e Boas Práticas</h1>
          <p className="text-sm text-muted-foreground">
            Registros e documentos da RDC Anvisa 1.002/2025 para a vigilância sanitária.
          </p>
        </div>
        {access.isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : access.data?.isAdmin || access.data?.isStaff ? (
          <PracticeArea isAdmin={access.data.isAdmin} userName={userName} />
        ) : (
          <p role="alert" className="text-sm text-rose-700">
            Sua conta não tem acesso a esta área. Fale com a Dra. Michelle.
          </p>
        )}
      </main>
    </div>
  );
}
