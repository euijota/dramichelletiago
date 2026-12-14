import { useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getAppointmentByToken,
  confirmAppointmentByToken,
  cancelAppointmentByToken,
} from "@/lib/cancellation";
import { CLINIC } from "@/lib/clinic";
import {
  confirmationCardDetails,
  confirmationPatientActions,
} from "@/lib/appointment-confirmation";
import { GOOGLE_PROFILE_URL } from "@/lib/site-content";
import { downloadPatientAppointmentIcs } from "@/lib/patient-ics";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import {
  AlertCircle,
  CheckCircle2,
  Calendar,
  CalendarPlus,
  CreditCard,
  Timer,
  Clock,
  User,
  XCircle,
  MapPin,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/confirmar/$token")({
  head: () => ({
    meta: [
      {
        title: "Confirmar Agendamento - Dra. Michelle Barbosa Tiago",
      },
      {
        name: "description",
        content: "Confirmar agendamento de consulta odontológica",
      },
      {
        name: "robots",
        content: "noindex, nofollow",
      },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ConfirmAppointment,
});

function ConfirmAppointment() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [justConfirmedToken, setJustConfirmedToken] = useState<string | null>(null);
  const [rescheduleRequestedToken, setRescheduleRequestedToken] = useState<string | null>(null);

  const {
    data: appointment,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["appointment", token],
    queryFn: () => getAppointmentByToken({ data: token }),
    retry: false,
  });

  const confirmMutation = useMutation({
    mutationFn: () => confirmAppointmentByToken({ data: { token } }),
    onSuccess: () => {
      toast.success("Agendamento confirmado com sucesso!");
      setJustConfirmedToken(token);
      queryClient.invalidateQueries({ queryKey: ["appointment", token] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao confirmar agendamento");
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: async () => {
      const cancelTok = appointment?.cancellationToken ?? token;
      return cancelAppointmentByToken({
        data: {
          token: cancelTok,
          reason: "Paciente solicitou reagendamento pelo link de confirmação",
        },
      });
    },
    onSuccess: () => {
      toast.success("Horário anterior liberado! Escolha agora sua nova data e horário.");
      navigate({ to: "/agendar" });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Não foi possível reagendar");
    },
  });

  const handleDownloadIcs = () => {
    if (!appointment) return;
    downloadPatientAppointmentIcs({
      calendarUid: appointment.calendar_uid ?? null,
      date: appointment.appointment_date,
      time: appointment.appointment_time,
      durationMinutes: confirmationCardDetails(appointment).durationMinutes,
      serviceName: appointment.service_name,
      status: "CONFIRMED",
      sequence: Math.max(1, (appointment.calendar_revision ?? 0) + 1),
    });
    toast.success("Convite de calendário baixado.");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="container mx-auto px-6 py-20 text-center">
          <div className="animate-pulse">
            <div className="mx-auto h-12 w-12 rounded-full bg-muted" />
            <p className="mt-4 text-muted-foreground">Carregando agendamento...</p>
          </div>
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (!appointment) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="container mx-auto max-w-2xl px-6 py-20">
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
            <XCircle className="mx-auto h-16 w-16 text-rose-600" />
            <h1 className="mt-6 font-display text-2xl text-foreground">
              {error ? "Não foi possível abrir o link" : "Agendamento não encontrado"}
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              {error?.message.startsWith("Muitas tentativas.")
                ? error.message
                : error
                  ? "Tente novamente em instantes."
                  : "O link pode estar inválido ou expirado. Solicite um novo link ao consultório."}
            </p>
            <Button
              onClick={() => navigate({ to: "/" })}
              className="mt-6 rounded-full bg-primary px-8 py-3"
            >
              Voltar para o site
            </Button>
          </div>
        </div>
        <SiteFooter />
      </div>
    );
  }

  if (appointment.status === "cancelled") {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <div className="container mx-auto max-w-2xl px-6 py-20">
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center">
            <AlertCircle className="mx-auto h-16 w-16 text-amber-600" />
            <h1 className="mt-6 font-display text-2xl text-foreground">Agendamento cancelado</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Este agendamento foi cancelado e não pode ser confirmado.
            </p>
            <Button
              onClick={() => navigate({ to: "/agendar" })}
              className="mt-6 rounded-full bg-primary px-8 py-3"
            >
              Escolher novo horário na Agenda
            </Button>
          </div>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const isConfirmed =
    appointment.status === "confirmed" ||
    (appointment.status === "pending" && justConfirmedToken === token);
  const isCompleted = appointment.status === "completed";
  const details = confirmationCardDetails(appointment);
  const { canConfirm, canRescheduleOrCancel } = confirmationPatientActions(
    isConfirmed ? "confirmed" : appointment.status,
    appointment.allowed_actions,
  );
  const isMutating = confirmMutation.isPending || rescheduleMutation.isPending;
  const confirmReschedule = rescheduleRequestedToken === token;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="container mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-14">
        <div
          className={
            isConfirmed
              ? "rounded-3xl border border-primary/20 bg-gradient-blush p-5 shadow-petal sm:p-8"
              : "rounded-3xl border border-border bg-card p-5 shadow-petal sm:p-8"
          }
        >
          <div className="text-center">
            <span
              aria-hidden="true"
              className="mx-auto inline-flex size-9 items-center justify-center rounded-full bg-secondary text-[var(--wine-700)]"
            >
              <CheckCircle2 className="size-5" />
            </span>
            <h1 className="mt-2 font-display text-3xl text-foreground">
              {isConfirmed
                ? "Consulta confirmada!"
                : isCompleted
                  ? "Consulta concluída"
                  : "Confirmar agendamento"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {isConfirmed
                ? "Sua confirmação foi registrada na agenda do consultório."
                : isCompleted
                  ? "Este atendimento já foi concluído."
                  : "Confira os dados e confirme sua presença."}
            </p>
          </div>

          <dl
            aria-label="Detalhes da consulta"
            className="mt-5 grid gap-4 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2 sm:gap-x-6"
          >
            <AppointmentDetail
              icon={<User />}
              label="Paciente"
              value={<span className="break-words font-semibold">{appointment.patient_name}</span>}
              wide
            />
            <AppointmentDetail
              icon={<Calendar />}
              label="Data"
              value={<time dateTime={appointment.appointment_date}>{details.date}</time>}
            />
            <AppointmentDetail
              icon={<Clock />}
              label="Horário"
              value={<time dateTime={details.time}>{details.time}</time>}
            />
            <AppointmentDetail
              icon={<CreditCard />}
              label="Plano ou convênio"
              value={details.plan}
            />
            <AppointmentDetail icon={<Timer />} label="Duração estimada" value={details.duration} />
            <AppointmentDetail
              icon={<MapPin />}
              label="Endereço do consultório"
              value={
                <>
                  {CLINIC.address}{" "}
                  <a
                    href={GOOGLE_PROFILE_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block font-semibold text-primary underline underline-offset-2 hover:text-primary-deep"
                  >
                    Ver no mapa
                  </a>
                </>
              }
              wide
            />
          </dl>

          {!isCompleted && (
            <p className="mt-4 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
              Chegue alguns minutos antes e traga um documento e a carteirinha do convênio, se
              tiver.
            </p>
          )}

          {canConfirm && (
            <Button
              onClick={() => confirmMutation.mutate()}
              disabled={isMutating}
              className="mt-5 min-h-11 w-full gap-2 rounded-full bg-[var(--wine-700)] py-3 font-bold text-white hover:bg-primary-deep"
            >
              <CheckCircle2 className="h-4 w-4" />
              {confirmMutation.isPending ? "Confirmando presença..." : "Confirmar minha consulta"}
            </Button>
          )}

          {isConfirmed && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDownloadIcs}
              className="mt-5 min-h-11 w-full gap-2 rounded-full bg-card px-6 py-3"
            >
              <CalendarPlus className="h-4 w-4 text-primary" />
              Adicionar ao calendário
            </Button>
          )}

          {canRescheduleOrCancel && (
            <section
              aria-labelledby="consultation-changes"
              className="mt-5 border-t border-border pt-4"
            >
              <h2 id="consultation-changes" className="text-center font-sans text-sm font-semibold">
                Precisa remarcar ou cancelar?
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isMutating}
                  onClick={() => setRescheduleRequestedToken(confirmReschedule ? null : token)}
                  aria-expanded={confirmReschedule}
                  aria-controls="confirm-reschedule"
                  className="min-h-11 gap-2 rounded-full border-primary/30 bg-card font-semibold text-primary hover:bg-accent"
                >
                  <RotateCcw className="h-4 w-4" />
                  Escolher outro horário
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isMutating}
                  onClick={() =>
                    navigate({
                      to: "/cancelar/$token",
                      params: { token: appointment.cancellationToken },
                    })
                  }
                  className="min-h-11 gap-2 rounded-full border-destructive/30 bg-card font-semibold text-destructive hover:bg-accent"
                >
                  <XCircle className="h-4 w-4" />
                  Cancelar consulta
                </Button>
              </div>
              <div id="confirm-reschedule" hidden={!confirmReschedule}>
                {confirmReschedule && (
                  <div className="mt-3 rounded-xl border border-primary/20 bg-secondary p-3">
                    <p role="status" className="text-sm text-secondary-foreground">
                      Para escolher um novo horário pela agenda online, você vai liberar o horário
                      atual primeiro.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        type="button"
                        onClick={() => rescheduleMutation.mutate()}
                        disabled={isMutating}
                        className="min-h-11 rounded-full"
                      >
                        {rescheduleMutation.isPending
                          ? "Abrindo agenda..."
                          : "Liberar horário e abrir agenda"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setRescheduleRequestedToken(null)}
                        disabled={isMutating}
                        className="min-h-11 rounded-full"
                      >
                        Manter minha consulta
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          <p className="mt-5 text-center text-xs text-muted-foreground">
            Dúvidas?{" "}
            <a
              href={`https://wa.me/${CLINIC.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline"
            >
              Falar com o consultório pelo WhatsApp
            </a>
          </p>

          {(isConfirmed || isCompleted) && (
            <p className="mt-3 text-center text-xs">
              <Link to="/" className="font-medium text-primary underline underline-offset-2">
                Voltar para o site
              </Link>
            </p>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function AppointmentDetail({
  icon,
  label,
  value,
  wide,
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "flex items-start gap-3 sm:col-span-2" : "flex items-start gap-3"}>
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-primary [&>svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-foreground">{value}</dd>
      </div>
    </div>
  );
}
