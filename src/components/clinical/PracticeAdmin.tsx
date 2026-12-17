import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { importV13Backup, type PracticeProfile, type V13Import } from "@/lib/practice-records";
import { inviteStaff, listStaff, renewStaffLink, revokeStaff } from "@/lib/staff-accounts";
import { cn } from "@/lib/utils";
import {
  DEADLINES_KEY,
  RECORDS_KEY,
  SETTINGS_KEY,
  cardClass,
  ghostBtn,
  inputClass,
  labelClass,
  loadProfile,
  primaryBtn,
} from "./PracticeRecords";

/** Só da Dra.: equipe com acesso, perfil do consultório e importação do Kit RDC v13. */
export function PracticeAdmin() {
  return (
    <div className="space-y-5">
      <StaffManager />
      <ProfileForm />
      <ImportV13 />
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
          Nome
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

const PROFILE_FIELDS: { key: keyof PracticeProfile; label: string }[] = [
  { key: "vacuo", label: "A autoclave tem bomba de vácuo (Bowie & Dick diário)?" },
  { key: "imersao", label: "Faz desinfecção química por imersão?" },
  { key: "tecido", label: "Usa embalagem de tecido?" },
  { key: "raiox", label: "Tem equipamento de raio-X?" },
];

function ProfileForm() {
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: SETTINGS_KEY, queryFn: loadProfile });
  const [draft, setDraft] = useState<PracticeProfile | null>(null);
  const value = draft ?? profile.data ?? {};
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("practice_settings")
        .upsert({ id: 1, profile: value, updated_at: new Date().toISOString() });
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
    <section className={cn(cardClass, "space-y-4")}>
      <div>
        <h3 className="text-sm font-bold text-foreground">Rotinas do consultório</h3>
        <p className="text-xs text-muted-foreground">
          Define o que aparece nos registros: Bowie & Dick na carga e os livros de imersão e de
          embalagem de tecido.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {PROFILE_FIELDS.map((f) => (
          <label key={f.key} className={labelClass}>
            {f.label}
            <select
              value={value[f.key] ?? (f.key === "raiox" ? "sim" : "nao")}
              onChange={(e) => setDraft({ ...value, [f.key]: e.target.value as "sim" | "nao" })}
              className={inputClass}
            >
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={!draft || save.isPending}
        onClick={() => save.mutate()}
        className={primaryBtn}
      >
        Salvar rotinas
      </button>
    </section>
  );
}

function ImportV13() {
  const qc = useQueryClient();
  const [preview, setPreview] = useState<{ file: string; data: V13Import } | null>(null);
  const run = useMutation({
    mutationFn: async (imp: V13Import) => {
      const { count, error: e0 } = await supabase
        .from("practice_records")
        .select("id", { count: "exact", head: true })
        .not("imported_from", "is", null);
      if (e0) throw new Error(e0.message);
      if (count)
        throw new Error(
          "O backup do Kit RDC já foi importado antes. Importar de novo duplicaria os registros.",
        );
      // Um único INSERT: ou entra o backup inteiro, ou nada (um lote repetido barra tudo).
      // ponytail: um pedido só; se o backup passar de alguns MB (arquivos de ciclo), dividir.
      if (imp.rows.length) {
        const { error } = await supabase.from("practice_records").insert(imp.rows as never);
        if (error)
          throw new Error(
            error.code === "23505"
              ? "Um lote do backup já existe no sistema. Nada foi importado."
              : `Nada foi importado: ${error.message}`,
          );
      }
      if (imp.deadlines.length) {
        const { error } = await supabase.from("practice_deadlines").insert(imp.deadlines);
        if (error) throw new Error(error.message);
      }
      const { error } = await supabase
        .from("practice_settings")
        .upsert({ id: 1, profile: imp.profile, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Backup importado.");
      setPreview(null);
      return Promise.all(
        [RECORDS_KEY, DEADLINES_KEY, SETTINGS_KEY].map((queryKey) =>
          qc.invalidateQueries({ queryKey }),
        ),
      );
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const count = (k: string) => preview?.data.rows.filter((r) => r.kind === k).length ?? 0;

  return (
    <section className={cn(cardClass, "space-y-4")}>
      <div>
        <h3 className="text-sm font-bold text-foreground">Importar o backup do Kit RDC v13</h3>
        <p className="text-xs text-muted-foreground">
          No Kit RDC, use "Exportar backup" e escolha aqui o arquivo .json. Cargas, livros, logs,
          validades e rotinas vêm com as anulações. Depois disso, lance tudo só aqui.
        </p>
      </div>
      <input
        type="file"
        accept=".json,application/json"
        aria-label="Arquivo de backup do Kit RDC"
        className="block text-xs"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const data = importV13Backup(JSON.parse(await f.text()));
            if (!data) throw new Error();
            setPreview({ file: f.name, data });
          } catch {
            toast.error("Este arquivo não é um backup do Kit RDC.");
          }
        }}
      />
      {preview && (
        <div className="rounded-2xl border border-border bg-muted/40 p-4 text-xs space-y-2">
          <p className="font-semibold text-sm">{preview.file}</p>
          <p>
            {count("carga")} carga(s), {count("livro")} registro(s) de livro, {count("log")} log(s)
            e {preview.data.deadlines.length} validade(s).
          </p>
          {preview.data.skipped.length > 0 && (
            <div>
              <p className="font-semibold text-amber-800 dark:text-amber-300">
                {preview.data.skipped.length} item(ns) não serão importados:
              </p>
              <ul className="list-disc pl-5">
                {preview.data.skipped.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={run.isPending}
              onClick={() => run.mutate(preview.data)}
              className={primaryBtn}
            >
              {run.isPending ? "Importando…" : "Importar"}
            </button>
            <button type="button" onClick={() => setPreview(null)} className={ghostBtn}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
