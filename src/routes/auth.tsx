import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import { needsMfaCode, verifyMfaCode } from "@/lib/mfa";
import { homePath } from "@/lib/practice-access";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Área da Dra. — Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Acesso restrito ao painel de gestão da agenda do consultório da Dra. Michelle Barbosa Tiago.",
      },
      { property: "og:title", content: "Área da Dra. — Michelle Barbosa Tiago" },
      {
        property: "og:description",
        content: "Acesso restrito ao painel de gestão da agenda do consultório.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Auth,
});

const fieldClass =
  "w-full rounded-lg border border-input bg-card px-4 py-3.5 text-sm text-foreground outline-none transition-silk placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-ring/25";

function Auth() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<"password" | "code">("password");
  const [code, setCode] = useState("");

  // Já logado: vai ao painel, ou pede o código se a conta usa verificação em duas etapas.
  async function continueSignedIn() {
    if (await needsMfaCode()) setStep("code");
    else navigate({ to: await homePath(), replace: true });
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) void continueSignedIn();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCode(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await verifyMfaCode(code);
      navigate({ to: await homePath(), replace: true });
    } catch (e) {
      toast.error((e as Error).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  async function cancelCode() {
    await supabase.auth.signOut();
    setCode("");
    setPassword("");
    setStep("password");
  }

  async function handleEmailAuth(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      toast.error("E-mail ou senha incorretos.");
      return;
    }
    await continueSignedIn();
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-blush">
      <div className="px-6 py-8">
        <Link to="/">
          <Logo />
        </Link>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 pb-20">
        <div className="w-full max-w-md rounded-3xl bg-card p-10 shadow-bloom border border-border/60">
          <Logo className="mb-6 w-[180px] sm:w-[220px]" />
          <p className="text-kicker text-primary">Sistema Clínico & Prontuário</p>
          <h1 className="mt-3 font-display text-4xl text-foreground">Entrar no painel</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Gestão integrada de agenda, prontuário odontológico, odontograma e financeiro.
          </p>

          {step === "code" ? (
            <form onSubmit={handleCode} className="mt-9 space-y-4">
              <label htmlFor="mfa-code" className="block text-sm font-semibold text-foreground">
                Código do app autenticador
              </label>
              <p className="text-xs text-muted-foreground">
                Abra o app autenticador no celular e digite os 6 números de &quot;Dra. Michelle
                Tiago&quot;.
              </p>
              <input
                id="mfa-code"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className={cn(fieldClass, "text-center text-2xl tracking-[0.5em] font-mono")}
              />
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className={cn(
                  "w-full rounded-full bg-primary px-6 py-3.5 text-kicker text-primary-foreground transition-silk hover:bg-primary-deep cursor-pointer",
                  (busy || code.length !== 6) && "opacity-60",
                )}
              >
                {busy ? "Conferindo…" : "Confirmar"}
              </button>
              <button
                type="button"
                onClick={cancelCode}
                className="w-full text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Sair e entrar com outra conta
              </button>
            </form>
          ) : (
            <form onSubmit={handleEmailAuth} className="mt-9 space-y-4">
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail"
                aria-label="E-mail"
                className={fieldClass}
              />
              <input
                required
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Senha"
                aria-label="Senha"
                className={fieldClass}
              />
              <button
                type="submit"
                disabled={busy}
                className={cn(
                  "w-full rounded-full bg-primary px-6 py-3.5 text-kicker text-primary-foreground transition-silk hover:bg-primary-deep cursor-pointer",
                  busy && "opacity-60",
                )}
              >
                {busy ? "Aguarde…" : "Entrar"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
