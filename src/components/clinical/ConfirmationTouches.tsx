import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, MessageCircle, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { addDays, toISODate, trimSeconds } from "@/lib/clinic";
import { buildWhatsAppUniversalUrl } from "@/lib/crc";
import { getSingleAppointmentTokens } from "@/lib/cancellation";
import { cn } from "@/lib/utils";
import {
  type Touch,
  rescheduleMessage,
  shortDate,
  touch24hConfirmedMessage,
  touch24hMissedCallMessage,
  touch24hNoReplyMessage,
  touch48hMessage,
  touchDayMessage,
} from "@/lib/confirmation-protocol";
import { loadNextAvailableSlot } from "@/lib/next-slot-data";

type Row = {
  id: string;
  patient_id: string | null;
  patient_name: string;
  patient_phone: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  status: string;
  duration_minutes: number | null;
  reminder_sent_at: string | null;
  touch_48h_at: string | null;
  touch_day_at: string | null;
};

const TOUCH_COLUMN: Record<Touch, "touch_48h_at" | "reminder_sent_at" | "touch_day_at"> = {
  "48h": "touch_48h_at",
  "24h": "reminder_sent_at",
  dia: "touch_day_at",
};
const TABS: { id: Touch; label: string; hint: string }[] = [
  {
    id: "48h",
    label: "Toque 1 · 48h",
    hint: "Consultas de depois de amanhã: perguntar se confirma.",
  },
  {
    id: "24h",
    label: "Toque 2 · Véspera",
    hint: "Consultas de amanhã: detalhes para quem confirmou; ligar para quem não respondeu.",
  },
  {
    id: "dia",
    label: "Toque 3 · Hoje",
    hint: "Consultas de hoje: algumas horas antes, mandar a localização.",
  },
];
const QUERY_KEY = ["crc_confirmation_touches"];

/** Aba de confirmações do CRC no formato do protocolo de 3 toques (48h, véspera e no dia). */
export function ConfirmationTouches({
  onOpenPatientChart,
}: {
  onOpenPatientChart: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const today = toISODate(new Date());
  const [tab, setTab] = useState<Touch>(() => (new Date().getHours() >= 15 ? "48h" : "dia"));

  const { data = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(
          "id, patient_id, patient_name, patient_phone, service_name, appointment_date, appointment_time, status, duration_minutes, reminder_sent_at, touch_48h_at, touch_day_at",
        )
        .in("status", ["pending", "confirmed"])
        .neq("service_name", "Bloqueio de Agenda")
        .gte("appointment_date", today)
        .lte("appointment_date", toISODate(addDays(new Date(), 2)))
        .order("appointment_date")
        .order("appointment_time");
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  const dateFor: Record<Touch, string> = {
    "48h": toISODate(addDays(new Date(), 2)),
    "24h": toISODate(addDays(new Date(), 1)),
    dia: today,
  };
  const rows = useMemo(() => data.filter((r) => r.appointment_date === dateFor[tab]), [data, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const pendingTouch = (t: Touch) =>
    data.filter(
      (r) =>
        r.appointment_date === dateFor[t] &&
        !r[TOUCH_COLUMN[t]] &&
        !(t === "48h" && r.status === "confirmed"),
    ).length;

  const refresh = () => {
    for (const key of [QUERY_KEY, ["crc_all_pending_appointments"], ["appointments"]]) {
      queryClient.invalidateQueries({ queryKey: key });
    }
  };
  const markTouch = useMutation({
    mutationFn: async ({ row, touch }: { row: Row; touch: Touch }) => {
      const { error } = await supabase
        .from("appointments")
        .update({ [TOUCH_COLUMN[touch]]: new Date().toISOString() } as Record<
          (typeof TOUCH_COLUMN)[Touch],
          string
        >)
        .eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error(`Não foi possível registrar: ${e.message}`),
  });
  const setStatus = useMutation({
    mutationFn: async ({ row, status }: { row: Row; status: "confirmed" | "cancelled" }) => {
      const { error } = await supabase.from("appointments").update({ status }).eq("id", row.id);
      if (error) throw error;
    },
    onSuccess: async (_, { row, status }) => {
      refresh();
      if (status === "confirmed") {
        toast.success(`${row.patient_name}: presença confirmada.`);
        return;
      }
      // Protocolo: nunca só "ok, cancelado" — já oferece o próximo horário.
      const slot = await loadNextAvailableSlot().catch(() => null);
      toast.success(`${row.patient_name}: consulta desmarcada.`, {
        description: slot
          ? `Próximo horário livre: ${shortDate(slot.date)}, às ${slot.time}.`
          : undefined,
        duration: 15000,
        action: {
          label: "Oferecer novo horário",
          onClick: () =>
            window.open(
              buildWhatsAppUniversalUrl(
                row.patient_phone,
                rescheduleMessage(row.patient_name, slot),
              ),
              "_blank",
              "noopener,noreferrer",
            ),
        },
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  /** Abre o WhatsApp; mensagens com link de confirmação pedem o link seguro ao servidor antes. */
  async function openWhatsApp(
    row: Row,
    build: (confirmUrl?: string) => string,
    needsLink: boolean,
    touch: Touch,
  ) {
    // A janela abre no clique (antes do await), senão o bloqueador de pop-up barra.
    const win = window.open("", "_blank");
    try {
      let url: string | undefined;
      if (needsLink) {
        const res = await getSingleAppointmentTokens({ data: { appointmentId: row.id } });
        url = res.confirmToken
          ? `https://dramichelletiago.com.br/confirmar/${res.confirmToken}`
          : undefined;
      }
      const href = buildWhatsAppUniversalUrl(row.patient_phone, build(url));
      if (win) win.location.href = href;
      else window.open(href, "_blank", "noopener,noreferrer");
      if (!row[TOUCH_COLUMN[touch]]) markTouch.mutate({ row, touch });
    } catch {
      win?.close();
      toast.error("Não foi possível gerar o link de confirmação. Tente novamente.");
    }
  }

  const button =
    "min-h-10 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Toques de confirmação">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "min-h-10 px-4 py-1.5 rounded-full text-xs font-semibold border cursor-pointer",
              tab === t.id
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-foreground border-border hover:bg-accent/60",
            )}
          >
            {t.label} ({pendingTouch(t.id)})
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {TABS.find((t) => t.id === tab)!.hint} Mensagem é pergunta, não lembrete: o paciente precisa
        responder. O número entre parênteses mostra quantos toques ainda faltam.
      </p>

      <div className="rounded-3xl border border-border bg-card shadow-petal divide-y divide-border overflow-hidden">
        {isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Carregando…</p>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground space-y-2">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" aria-hidden />
            <p>Nenhuma consulta para este toque.</p>
          </div>
        ) : (
          rows.map((row) => {
            const done = row[TOUCH_COLUMN[tab]];
            const confirmed = row.status === "confirmed";
            return (
              <div
                key={row.id}
                className="p-4 px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-foreground">{row.patient_name}</span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full text-[10px] font-bold border",
                        confirmed
                          ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                          : "bg-amber-100 text-amber-900 border-amber-300",
                      )}
                    >
                      {confirmed ? "Confirmou" : "Ainda não confirmou"}
                    </span>
                    {done && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                        Toque feito às{" "}
                        {new Date(done).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {shortDate(row.appointment_date)}, às {trimSeconds(row.appointment_time)} ·{" "}
                    {row.service_name} · {row.patient_phone || "sem telefone"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {tab === "48h" && !confirmed && (
                    <button
                      type="button"
                      onClick={() => openWhatsApp(row, (u) => touch48hMessage(row, u), true, "48h")}
                      className={cn(button, "bg-emerald-600 text-white hover:bg-emerald-700")}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                      Perguntar se confirma
                    </button>
                  )}
                  {tab === "24h" && confirmed && (
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsApp(row, () => touch24hConfirmedMessage(row), false, "24h")
                      }
                      className={cn(button, "bg-emerald-600 text-white hover:bg-emerald-700")}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                      Enviar detalhes
                    </button>
                  )}
                  {tab === "24h" && !confirmed && (
                    <>
                      <a
                        href={`tel:${row.patient_phone.replace(/\D/g, "")}`}
                        className={cn(
                          button,
                          "bg-primary text-primary-foreground hover:bg-primary-deep",
                        )}
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        Ligar
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsApp(row, () => touch24hMissedCallMessage(row), false, "24h")
                        }
                        className={cn(button, "bg-emerald-600 text-white hover:bg-emerald-700")}
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        Não atendeu
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsApp(row, (u) => touch24hNoReplyMessage(row, u), true, "24h")
                        }
                        className={cn(
                          button,
                          "border border-border bg-background hover:bg-accent/60",
                        )}
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                        Só mensagem
                      </button>
                    </>
                  )}
                  {tab === "dia" && (
                    <button
                      type="button"
                      onClick={() => openWhatsApp(row, () => touchDayMessage(row), false, "dia")}
                      className={cn(button, "bg-emerald-600 text-white hover:bg-emerald-700")}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden />
                      Estamos te esperando
                    </button>
                  )}
                  {!done && !(tab === "48h" && confirmed) && (
                    <button
                      type="button"
                      onClick={() => markTouch.mutate({ row, touch: tab })}
                      title="Registrar que o toque foi feito (ex.: por ligação)"
                      className={cn(
                        button,
                        "border border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      Toque feito
                    </button>
                  )}
                  {!confirmed && (
                    <button
                      type="button"
                      onClick={() => setStatus.mutate({ row, status: "confirmed" })}
                      className={cn(
                        button,
                        "border border-emerald-300 text-emerald-700 hover:bg-emerald-50",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      Confirmou
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Desmarcar a consulta de ${row.patient_name}?`)) {
                        setStatus.mutate({ row, status: "cancelled" });
                      }
                    }}
                    title="Desmarcou"
                    aria-label={`Desmarcar a consulta de ${row.patient_name}`}
                    className={cn(
                      button,
                      "border border-border text-muted-foreground hover:text-destructive",
                    )}
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  {row.patient_id && (
                    <button
                      type="button"
                      onClick={() => onOpenPatientChart(row.patient_id!)}
                      className={cn(
                        button,
                        "border border-primary/25 bg-primary/5 text-primary hover:bg-primary/10",
                      )}
                    >
                      Prontuário
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
