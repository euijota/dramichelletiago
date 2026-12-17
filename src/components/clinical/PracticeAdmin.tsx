import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { PracticeProfile } from "@/lib/practice-records";
import { inviteStaff, listStaff, renewStaffLink, revokeStaff } from "@/lib/staff-accounts";
import { cn } from "@/lib/utils";
import {
  SETTINGS_KEY,
  cardClass,
  ghostBtn,
  inputClass,
  labelClass,
  loadProfile,
  primaryBtn,
} from "./PracticeRecords";

/** Só da Dra.: equipe com acesso e rotinas do consultório. */
export function PracticeAdmin() {
  return (
    <div className="space-y-5">
      <StaffManager />
      <ProfileForm />
    </div>
  );
}

function inviteMessage(name: string, link: string) {
  return `Olá, ${name}! Este é o seu acesso a Rotinas e Boas Práticas do consultório da Dra. Michelle. Abra o link para criar sua senha: ${link}`;
}

/** Link gerado para enviar à pessoa: WhatsApp (sem número fixo) ou copiar. */
function InviteLink({ name, link, onClose }: { name: string; link: string; onClose: () => void }) {
  const text = inviteMessage(name, link);
  return (
    <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-3 text-xs">
      <p className="font-semibold text-sm">Convite pronto para {name}</p>
      <p className="text-muted-foreground">
        Envie o link só para essa pessoa: ele dá acesso à conta. Ele expira; se vencer, gere outro.
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className="min-h-10 px-4 py-2.5 rounded-full bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
        >
          Enviar pelo WhatsApp
        </a>
        <button
          type="button"
          className={ghostBtn}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              toast.success("Mensagem com o link copiada.");
            } catch {
              toast.error("Não foi possível copiar. Use o botão do WhatsApp.");
            }
          }}
        >
          Copiar mensagem
        </button>
        <button type="button" className={ghostBtn} onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}

function StaffManager() {
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ["practice-staff"], queryFn: () => listStaff() });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState<{ name: string; link: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["practice-staff"] });

  const invite = useMutation({
    mutationFn: () => inviteStaff({ data: { name, email, origin: window.location.origin } }),
    onSuccess: ({ link }) => {
      setReady({ name: name.trim(), link });
      setName("");
      setEmail("");
      return refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const renew = useMutation({
    mutationFn: (m: { userId: string; name: string }) =>
      renewStaffLink({ data: { userId: m.userId, origin: window.location.origin } }).then((r) => ({
        ...r,
        name: m.name,
      })),
    onSuccess: ({ link, name: who }) => setReady({ name: who, link }),
    onError: (e: Error) => toast.error(e.message),
  });
  const revoke = useMutation({
    mutationFn: (userId: string) => revokeStaff({ data: { userId } }),
    onSuccess: () => {
      toast.success("Acesso desativado. Os registros lançados continuam com o nome da pessoa.");
      setConfirming(null);
      return refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className={cn(cardClass, "space-y-4")}>
      <div>
        <h3 className="text-sm font-bold text-foreground">Equipe com acesso</h3>
        <p className="text-xs text-muted-foreground">
          A equipe só vê Rotinas e Boas Práticas: lança cargas, livros e logs e lê os documentos
          aprovados (menos Recursos Humanos). Anular, aprovar e configurar ficam com você.
        </p>
      </div>
      {staff.isLoading ? (
        <p className="text-xs text-muted-foreground">Carregando…</p>
      ) : staff.error ? (
        <p role="alert" className="text-xs text-rose-700">
          Não foi possível listar a equipe: {(staff.error as Error).message}
        </p>
      ) : (staff.data ?? []).length === 0 ? (
        <p className="text-xs text-muted-foreground">Ninguém da equipe tem acesso ainda.</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {staff.data!.map((m) => (
            <li
              key={m.userId}
              className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="text-sm font-semibold">{m.name || m.email}</p>
                <p className="text-muted-foreground">
                  {m.email} ·{" "}
                  {m.lastSignIn
                    ? `último acesso ${new Date(m.lastSignIn).toLocaleDateString("pt-BR")}`
                    : "ainda não criou a senha"}
                </p>
              </div>
              {confirming === m.userId ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(m.userId)}
                    className={cn(ghostBtn, "text-rose-700 border-rose-300")}
                  >
                    Confirmar desativação
                  </button>
                  <button type="button" onClick={() => setConfirming(null)} className={ghostBtn}>
                    Cancelar
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {!m.lastSignIn && (
                    <button
                      type="button"
                      disabled={renew.isPending}
                      onClick={() => renew.mutate({ userId: m.userId, name: m.name || m.email })}
                      className={ghostBtn}
                    >
                      Gerar novo link
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirming(m.userId)}
                    className={ghostBtn}
                  >
                    Desativar acesso
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {ready && <InviteLink name={ready.name} link={ready.link} onClose={() => setReady(null)} />}
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate();
        }}
      >
        <label className={labelClass}>
          Nome da pessoa
          <input
            required
            minLength={3}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          E-mail (será o login)
          <input
            required
            type="email"
            maxLength={200}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={invite.isPending} className={primaryBtn}>
          {invite.isPending ? "Gerando…" : "Gerar convite"}
        </button>
      </form>
    </section>
  );
}

type Choice = {
  key: keyof PracticeProfile;
  label: string;
  options: [string, string][];
  def: string;
};
const yesNo: [string, string][] = [
  ["sim", "Sim"],
  ["nao", "Não"],
];
const CHOICES: Choice[] = [
  {
    key: "vacuo",
    label: "A autoclave tem bomba de vácuo (Bowie & Dick diário)?",
    options: yesNo,
    def: "nao",
  },
  { key: "imersao", label: "Faz desinfecção química por imersão?", options: yesNo, def: "nao" },
  { key: "tecido", label: "Usa embalagem de tecido?", options: yesNo, def: "nao" },
  { key: "raiox", label: "Tem equipamento de raio-X?", options: yesNo, def: "sim" },
  {
    key: "processamento",
    label: "Processamento dos instrumentais",
    options: [
      ["interno", "Interno (no consultório)"],
      ["terceirizado", "Terceirizado"],
    ],
    def: "interno",
  },
  { key: "compartilhado", label: "Divide o espaço com outro serviço?", options: yesNo, def: "nao" },
  {
    key: "anterior",
    label: "O consultório já funcionava em 16/12/2025? (liminar do Capítulo III)",
    options: yesNo,
    def: "nao",
  },
];
const NUMBERS: { key: keyof PracticeProfile; label: string }[] = [
  { key: "consultorios", label: "Número de consultórios" },
  { key: "dentistas", label: "Número de cirurgiões-dentistas" },
];
const IDENTITY: { key: keyof PracticeProfile; label: string; wide?: boolean }[] = [
  { key: "nome", label: "Nome do serviço", wide: true },
  { key: "doc", label: "CNPJ ou CPF" },
  { key: "licenca", label: "Nº da licença sanitária" },
  { key: "endereco", label: "Endereço", wide: true },
  { key: "rl", label: "Responsável legal" },
  { key: "rt", label: "Responsável técnico (RT)" },
  { key: "rtCro", label: "CRO do RT" },
  { key: "sub", label: "RT substituto (se houver)" },
  { key: "subCro", label: "CRO do substituto" },
];

function ProfileForm() {
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: SETTINGS_KEY, queryFn: loadProfile });
  const [draft, setDraft] = useState<PracticeProfile | null>(null);
  const value = draft ?? profile.data ?? {};
  const set = (k: keyof PracticeProfile, v: string) => setDraft({ ...value, [k]: v });
  const save = useMutation({
    mutationFn: async () => {
      const clean = Object.fromEntries(
        Object.entries(value).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
      );
      const { error } = await supabase
        .from("practice_settings")
        .upsert({ id: 1, profile: clean, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Perfil salvo.");
      setDraft(null);
      return qc.invalidateQueries({ queryKey: SETTINGS_KEY });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className={cn(cardClass, "space-y-5")}>
      <div>
        <h3 className="text-sm font-bold text-foreground">Perfil do consultório</h3>
        <p className="text-xs text-muted-foreground">
          As rotinas mudam o que aparece nos registros e marcam como "não se aplica" os itens do
          checklist que não valem para o consultório. A identificação sai no cabeçalho do relatório
          para a vigilância.
        </p>
      </div>
      <fieldset className="space-y-3">
        <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Rotinas e estrutura
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {CHOICES.map((f) => (
            <label key={f.key} className={labelClass}>
              {f.label}
              <select
                value={String(value[f.key] ?? f.def)}
                onChange={(e) => set(f.key, e.target.value)}
                className={inputClass}
              >
                {f.options.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {NUMBERS.map((f) => (
            <label key={f.key} className={labelClass}>
              {f.label}
              <input
                type="number"
                min={1}
                max={50}
                inputMode="numeric"
                value={String(value[f.key] ?? "1")}
                onChange={(e) => set(f.key, e.target.value)}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          Identificação (relatório)
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {IDENTITY.map((f) => (
            <label key={f.key} className={cn(labelClass, f.wide && "sm:col-span-2")}>
              {f.label}
              <input
                value={String(value[f.key] ?? "")}
                maxLength={200}
                onChange={(e) => set(f.key, e.target.value)}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        disabled={!draft || save.isPending}
        onClick={() => save.mutate()}
        className={primaryBtn}
      >
        Salvar perfil
      </button>
    </section>
  );
}
