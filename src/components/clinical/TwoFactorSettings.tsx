import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type Enrollment = { factorId: string; qrCode: string; secret: string };

const FACTORS_KEY = ["mfa_factors"];

/** Botão do cabeçalho + janela para ativar a verificação em duas etapas (app autenticador). */
export function TwoFactorSettings() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: verified } = useQuery({
    queryKey: FACTORS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw new Error(error.message);
      return data.totp[0] ?? null; // `totp` só traz os já confirmados
    },
  });
  const enabled = Boolean(verified);

  async function start() {
    setBusy(true);
    try {
      // Cadastro anterior não concluído trava um novo com o mesmo nome: remove antes.
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? []) {
        if (f.factor_type === "totp" && f.status !== "verified") {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
      }
      const { data: enrolled, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Dra. Michelle Tiago",
        issuer: "Dra. Michelle Tiago",
      });
      if (error) throw new Error(error.message);
      setEnrollment({
        factorId: enrolled.id,
        qrCode: enrolled.totp.qr_code,
        secret: enrolled.totp.secret,
      });
    } catch (e) {
      toast.error(`Não foi possível iniciar: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: React.FormEvent) {
    event.preventDefault();
    if (!enrollment) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrollment.factorId,
      code: code.trim(),
    });
    setBusy(false);
    if (error) {
      toast.error("Código incorreto. Confira o app e digite o código atual.");
      setCode("");
      return;
    }
    toast.success("Verificação em duas etapas ativada.");
    setEnrollment(null);
    setCode("");
    queryClient.invalidateQueries({ queryKey: FACTORS_KEY });
  }

  async function disable() {
    if (!verified) return;
    if (
      !window.confirm(
        "Desativar a verificação em duas etapas? A conta volta a entrar só com a senha.",
      )
    )
      return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: verified.id });
    setBusy(false);
    if (error) {
      toast.error(`Não foi possível desativar: ${error.message}`);
      return;
    }
    toast.success("Verificação em duas etapas desativada.");
    queryClient.invalidateQueries({ queryKey: FACTORS_KEY });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={
          enabled ? "Verificação em duas etapas ativa" : "Ativar verificação em duas etapas"
        }
        title={enabled ? "Verificação em duas etapas ativa" : "Ativar verificação em duas etapas"}
        className="relative h-11 w-11 flex items-center justify-center rounded-full text-white/80 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
      >
        {enabled ? (
          <ShieldCheck className="h-4 w-4" />
        ) : (
          <>
            <ShieldAlert className="h-4 w-4" />
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-amber-400" />
          </>
        )}
      </button>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) {
            setEnrollment(null);
            setCode("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Verificação em duas etapas</DialogTitle>
            <DialogDescription>
              Além da senha, o login pede um código de 6 números do app autenticador no celular.
              Mesmo que a senha vaze, ninguém entra sem o celular.
            </DialogDescription>
          </DialogHeader>

          {enabled && !enrollment ? (
            <div className="space-y-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-emerald-700">
                <ShieldCheck className="h-4 w-4" aria-hidden /> Ativa nesta conta.
              </p>
              <p className="text-xs text-muted-foreground">
                Perdeu o celular? O suporte técnico remove a verificação pelo Supabase, e você
                cadastra de novo.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={disable}
                className="min-h-10 px-4 rounded-full border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
              >
                Desativar
              </button>
            </div>
          ) : enrollment ? (
            <form onSubmit={confirm} className="space-y-4 text-sm">
              <ol className="list-decimal pl-5 space-y-1 text-xs text-muted-foreground">
                <li>
                  Abra um app autenticador no celular (Google Authenticator, Microsoft Authenticator
                  ou o app Senhas do iPhone).
                </li>
                <li>Escaneie o QR code abaixo.</li>
                <li>Digite o código de 6 números que aparecer.</li>
              </ol>
              <img
                src={enrollment.qrCode}
                alt="QR code para cadastrar no app autenticador"
                className="mx-auto h-48 w-48 rounded-xl bg-white p-2"
              />
              <p className="text-center text-[11px] text-muted-foreground">
                Sem câmera? Digite esta chave no app:{" "}
                <code className="select-all break-all font-mono text-foreground">
                  {enrollment.secret}
                </code>
              </p>
              <label htmlFor="mfa-enroll-code" className="sr-only">
                Código de 6 números
              </label>
              <input
                id="mfa-enroll-code"
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="000000"
                className="w-full rounded-lg border border-input bg-card px-4 py-3 text-center text-2xl font-mono tracking-[0.5em]"
              />
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className={cn(
                  "w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-deep cursor-pointer",
                  (busy || code.length !== 6) && "opacity-60",
                )}
              >
                {busy ? "Conferindo…" : "Ativar"}
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-sm">
              <p className="flex items-center gap-2 font-semibold text-amber-700">
                <ShieldAlert className="h-4 w-4" aria-hidden /> Ainda não ativada nesta conta.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={start}
                className="w-full rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary-deep disabled:opacity-60 cursor-pointer"
              >
                {busy ? "Preparando…" : "Ativar agora"}
              </button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
