import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { homePath } from "@/lib/practice-access";

// Convite da equipe: o link do e-mail abre esta página já com a sessão (no endereço);
// a pessoa cria a senha e segue para Rotinas e Boas Práticas.
export const Route = createFileRoute("/convite")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Criar senha — Rotinas e Boas Práticas" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Invite,
});

const fieldClass =
  "w-full rounded-lg border border-input bg-card px-4 py-3.5 text-sm text-foreground outline-none transition-silk focus:border-primary focus:ring-2 focus:ring-ring/25";

function Invite() {
  const navigate = useNavigate();
  const [state, setState] = useState<"checking" | "ready" | "invalid">("checking");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // O cliente lê o token do endereço sozinho; espera o evento antes de decidir.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) {
        setName(
          String(
            session.user.app_metadata?.full_name ?? session.user.user_metadata?.full_name ?? "",
          ),
        );
        setState("ready");
      }
    });
    const timer = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setState(data.session ? "ready" : "invalid");
      if (data.session)
        setName(
          String(
            data.session.user.app_metadata?.full_name ??
              data.session.user.user_metadata?.full_name ??
              "",
          ),
        );
    }, 1500);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const weak = password.length < 10 || !/[a-zA-Z]/.test(password) || !/\d/.test(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (weak || password !== confirm) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Não foi possível criar a senha. Peça um novo convite à Dra. Michelle.");
      return;
    }
    toast.success("Senha criada.");
    navigate({ to: await homePath(), replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-blush px-6 py-10">
      <div className="w-full max-w-md rounded-3xl bg-card p-8 sm:p-10 shadow-bloom border border-border/60">
        <Logo className="mb-6 w-[180px] sm:w-[220px]" />
        <h1 className="font-display text-3xl text-foreground">Criar senha</h1>
        {state === "checking" ? (
          <p className="mt-4 text-sm text-muted-foreground">Conferindo o convite…</p>
        ) : state === "invalid" ? (
          <div className="mt-4 space-y-4 text-sm text-muted-foreground">
            <p role="alert">
              Este link de convite expirou ou já foi usado. Peça um novo convite à Dra. Michelle.
            </p>
            <Link to="/auth" className="font-semibold text-primary underline">
              Já tenho senha: entrar
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              {name ? `Olá, ${name}. ` : ""}Crie a senha para lançar os registros de Rotinas e Boas
              Práticas do consultório.
            </p>
            <label className="block space-y-1 text-sm font-semibold text-foreground">
              Senha
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="senha-regra"
                className={fieldClass}
              />
            </label>
            <p id="senha-regra" className="text-xs text-muted-foreground">
              No mínimo 10 caracteres, com letras e números.
            </p>
            <label className="block space-y-1 text-sm font-semibold text-foreground">
              Repita a senha
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={fieldClass}
              />
            </label>
            {confirm && confirm !== password && (
              <p role="alert" className="text-xs text-rose-700">
                As senhas não são iguais.
              </p>
            )}
            <button
              type="submit"
              disabled={busy || weak || password !== confirm}
              className="w-full min-h-12 rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-50 cursor-pointer"
            >
              {busy ? "Salvando…" : "Criar senha e entrar"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
