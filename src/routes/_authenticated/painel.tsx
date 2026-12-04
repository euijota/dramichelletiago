import { NotificationBell } from "@/components/clinical/NotificationBell";
import { BirthdaysCard } from "@/components/clinical/BirthdaysCard";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useSession";
import { Logo } from "@/components/Logo";
import { ExportModal } from "@/components/ExportModal";
import { NewAppointmentModal } from "@/components/clinical/NewAppointmentModal";
import {
  CLINIC,
  NO_SHOW_REASON,
  appointmentStatusLabel,
  addDays,
  buildTimeSlots,
  formatLongDate,
  formatShortDate,
  startOfWeek,
  weekdayOf,
  toISODate,
  trimSeconds,
} from "@/lib/clinic";
import { buildWhatsAppReminderUrl } from "@/lib/reminders";
import { getSingleAppointmentTokens } from "@/lib/cancellation";
import { holidayFor, HOLIDAY_KIND_LABELS } from "@/lib/holidays";
import { recessFor, type RecessPeriod } from "@/lib/recess";
import { cn } from "@/lib/utils";
import type { AppointmentExport } from "@/lib/export";
import { archiveClinical } from "@/lib/clinical-archive";
import { AgendaReport } from "@/components/clinical/AgendaReport";
import {
  listMessageTemplates,
  createMessageTemplate,
  updateMessageTemplate,
  deleteMessageTemplate,
  initializeDefaultTemplates,
} from "@/lib/message-templates-server";
import type { MessageTemplate, TemplateType } from "@/lib/message-templates";
import {
  MessageSquare,
  Plus,
  Edit,
  Trash2,
  Check,
  X,
  Eye,
  Copy,
  Settings,
  Send,
  Bell,
  MessageCircle,
  RotateCcw,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Globe,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Users,
  FileText,
  Ban,
  Link2,
  Menu,
  Search,
  ArrowLeft,
  ArrowRight,
  DollarSign,
  Gift,
  HeartHandshake,
  Package,
  CalendarOff,
  BarChart3,
} from "lucide-react";
import { PatientsManager, type Patient } from "@/components/clinical/PatientsManager";
import { InventoryManager } from "@/components/clinical/InventoryManager";
import { CRCManager } from "@/components/clinical/CRCManager";
import { RecessManager } from "@/components/clinical/RecessManager";
import { buildWhatsAppUniversalUrl } from "@/lib/crc";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel da agenda — Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Painel interno de gestão da agenda, pacientes e confirmações do consultório da Dra. Michelle Barbosa Tiago.",
      },
      { property: "og:title", content: "Painel da agenda — Dra. Michelle Tiago" },
      {
        property: "og:description",
        content: "Painel interno de gestão da agenda e confirmações.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Painel,
});

type Appointment = {
  id: string;
  patient_id: string | null;
  patient_name: string;
  patient_email: string | null;
  patient_phone: string;
  service_name: string;
  appointment_date: string;
  appointment_time: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  notes: string | null;
  reminder_sent_at: string | null;
  cancellation_reason?: string | null;
};

const APPOINTMENT_FIELDS =
  "id, patient_id, patient_name, patient_email, patient_phone, service_name, appointment_date, appointment_time, status, notes, reminder_sent_at, cancellation_reason";

const DAY_NAMES = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const statusTone: Record<Appointment["status"], string> = {
  pending:
    "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200 hover:border-amber-500/70 hover:bg-amber-500/15 shadow-sm",
  confirmed:
    "border-emerald-600/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 hover:border-emerald-600/70 hover:bg-emerald-500/15 shadow-sm",
  cancelled: "border-border/60 bg-muted/40 text-muted-foreground opacity-75 hover:opacity-100",
  completed:
    "border-primary/35 bg-primary/10 text-primary dark:text-primary-soft hover:border-primary/60 hover:bg-primary/15 shadow-sm",
};

function Painel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, isAdmin, loading } = useSession();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [selected, setSelected] = useState<Appointment | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showNewAppointmentModal, setShowNewAppointmentModal] = useState(false);
  const [showRecessManager, setShowRecessManager] = useState(false);
  const [recesses, setRecesses] = useState<RecessPeriod[]>([]);
  const [recessRefresh, setRecessRefresh] = useState(0);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    supabase
      .from("clinic_recesses")
      .select("id, name, start_date, end_date")
      .order("start_date", { ascending: true })
      .then(({ data }) => {
        if (alive) setRecesses((data ?? []) as RecessPeriod[]);
      });
    return () => {
      alive = false;
    };
  }, [session, recessRefresh]);
  const [newAppointmentDate, setNewAppointmentDate] = useState<string | undefined>(undefined);
  const [newAppointmentMode, setNewAppointmentMode] = useState<"existing" | "new" | "block">(
    "existing",
  );
  const [mainTab, setMainTab] = useState<
    "agenda" | "pacientes" | "crc" | "financeiro" | "estoque" | "relatorios"
  >("agenda");
  const [selectedPatientIdForChart, setSelectedPatientIdForChart] = useState<string | null>(null);
  const [activeChartPatient, setActiveChartPatient] = useState<Patient | null>(null);
  const [globalSmartSearch, setGlobalSmartSearch] = useState("");
  const [showHamburgerMenu, setShowHamburgerMenu] = useState(false);
  const [selectedPatientForNewAppt, setSelectedPatientForNewAppt] = useState<{
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    cpf: string | null;
    insurance: string | null;
    record_number: number;
  } | null>(null);
  const [crcSubTab, setCrcSubTab] = useState<
    "confirmacoes" | "retornos" | "orcamentos" | "aniversariantes"
  >("confirmacoes");
  const [agendaPendingDayFilter, setAgendaPendingDayFilter] = useState<"amanha" | "hoje">(() => {
    const hour = new Date().getHours();
    return hour >= 14 ? "amanha" : "hoje";
  });

  // Smartbar global ("Encontre pacientes ou funções do sistema")
  const { data: globalSmartPatients = [] } = useQuery({
    queryKey: ["global_smartbar_patients", globalSmartSearch],
    enabled: !!session && globalSmartSearch.trim().length >= 2,
    queryFn: async () => {
      const term = globalSmartSearch.trim();
      const num = parseInt(term.replace("#", ""), 10);
      let q = supabase.from("patients").select("*");
      if (!isNaN(num) && num > 0) {
        q = q.or(
          `name.ilike.%${term}%,cpf.ilike.%${term}%,phone.ilike.%${term}%,record_number.eq.${num}`,
        );
      } else {
        q = q.or(`name.ilike.%${term}%,cpf.ilike.%${term}%,phone.ilike.%${term}%`);
      }
      const { data } = await q.order("name").limit(8);
      return (data || []) as Patient[];
    },
  });

  // Dados para o módulo CRC (Alertas de Retorno e Aniversariantes)
  const { data: returnAlertPatients = [] } = useQuery({
    queryKey: ["crc_return_alerts"],
    enabled: !!session && (mainTab === "crc" || mainTab === "agenda"),
    queryFn: async () => {
      const { data } = await supabase
        .from("patients")
        .select("*")
        .not("return_alert_date", "is", null)
        .order("return_alert_date", { ascending: true })
        .limit(50);
      return (data || []) as Patient[];
    },
  });

  const { data: birthdayPatients = [] } = useQuery({
    queryKey: ["crc_birthdays"],
    enabled: !!session && mainTab === "crc",
    queryFn: async () => {
      const { data } = await supabase
        .from("patients")
        .select("*")
        .not("birth_date", "is", null)
        .order("name", { ascending: true })
        .limit(300);
      const currentMonth = new Date().getMonth() + 1;
      return ((data || []) as Patient[]).filter((p) => {
        if (!p.birth_date) return false;
        const m = parseInt(p.birth_date.split("-")[1] || "0", 10);
        return m === currentMonth;
      });
    },
  });

  // Dados para Financeiro e Orçamentos da Clínica
  const { data: clinicFinancialRecords = [] } = useQuery({
    queryKey: ["clinic_financial_records"],
    enabled: !!session && (mainTab === "financeiro" || mainTab === "crc"),
    queryFn: async () => {
      const { data } = await supabase
        .from("clinical_records")
        .select(
          "id, patient_id, record_type, record_date, title, content, patients(id, name, phone, record_number)",
        )
        .in("record_type", ["pagamento", "orcamento"])
        .order("record_date", { ascending: false })
        .limit(100);
      return (data || []) as Array<{
        id: string;
        patient_id: string;
        record_type: string;
        record_date: string;
        title: string | null;
        content: string;
        patients?: { id: string; name: string; phone: string | null; record_number: number } | null;
      }>;
    },
  });

  const weekDays = useMemo(
    () => Array.from({ length: 6 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );
  const rangeStart = toISODate(weekDays[0]);
  const rangeEnd = toISODate(weekDays[5]);

  const { data: weekAppointments } = useQuery({
    queryKey: ["appointments", rangeStart, rangeEnd],
    enabled: !!session,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(APPOINTMENT_FIELDS)
        .gte("appointment_date", rangeStart)
        .lte("appointment_date", rangeEnd)
        .order("appointment_time");
      if (error) throw error;
      return data as Appointment[];
    },
  });

  const { data: pending } = useQuery({
    queryKey: ["appointments", "pending"],
    enabled: !!session,
    refetchInterval: 10_000,
    queryFn: async () => {
      const todayISO = toISODate(new Date());
      const { data, error } = await supabase
        .from("appointments")
        .select(APPOINTMENT_FIELDS)
        .eq("status", "pending")
        .gte("appointment_date", todayISO)
        .order("appointment_date")
        .order("appointment_time")
        .limit(100);
      if (error) throw error;
      return data as Appointment[];
    },
  });

  const tomorrowISO = toISODate(addDays(new Date(), 1));

  const { data: reminders } = useQuery({
    queryKey: ["appointments", "reminders", tomorrowISO],
    enabled: isAdmin,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(APPOINTMENT_FIELDS)
        .eq("appointment_date", tomorrowISO)
        .in("status", ["pending", "confirmed"])
        .order("appointment_time");
      if (error) throw error;
      return data as Appointment[];
    },
  });

  const { data: allAppointments } = useQuery({
    queryKey: ["appointments", "all"],
    enabled: isAdmin,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(`${APPOINTMENT_FIELDS}, created_at`)
        .order("appointment_date", { ascending: false });
      if (error) throw error;
      return data as AppointmentExport[];
    },
  });

  // A emissão acontece no clique; consultas do painel não revogam links enviados.
  const signedTokens: Record<string, { confirmToken: string }> = {};

  // Alerta em tempo real no painel quando um agendamento chega ou é confirmado/cancelado
  useEffect(() => {
    if (!session) return;

    const channel = supabase
      .channel("painel-realtime-appointments")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "appointments" },
        (payload) => {
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          queryClient.invalidateQueries({ queryKey: ["patients"] });

          if (payload.eventType === "INSERT") {
            const novo = payload.new as Partial<Appointment>;
            if (novo?.patient_name) {
              const dataBr = novo.appointment_date
                ? novo.appointment_date.split("-").reverse().join("/")
                : "";
              const horaBr = (novo.appointment_time || "").slice(0, 5);
              toast.success(`🦷 Novo agendamento online: ${novo.patient_name}`, {
                description: `${dataBr} às ${horaBr} · ${novo.service_name || "Consulta"}`,
                duration: 10000,
              });
            }
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Partial<Appointment>;
            const old = payload.old as Partial<Appointment>;
            if (updated?.status === "confirmed" && old?.status !== "confirmed") {
              const dataBr = updated.appointment_date
                ? updated.appointment_date.split("-").reverse().join("/")
                : "";
              const horaBr = (updated.appointment_time || "").slice(0, 5);
              toast.success(`✅ Consulta confirmada pelo paciente: ${updated.patient_name}`, {
                description: `${dataBr} às ${horaBr} · Confirmada no link de presença!`,
                duration: 10000,
              });
            } else if (updated?.status === "cancelled" && old?.status !== "cancelled") {
              toast.error(`❌ Consulta cancelada pelo paciente: ${updated.patient_name}`, {
                description: `O horário foi liberado na agenda.`,
                duration: 10000,
              });
            }
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session, queryClient]);

  async function markReminderSent(appointment: Appointment) {
    const { error } = await supabase
      .from("appointments")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", appointment.id);
    if (error) {
      toast.error("Não foi possível registrar o lembrete.");
      return;
    }
    toast.success(`Lembrete registrado para ${appointment.patient_name}.`);
    queryClient.invalidateQueries({ queryKey: ["appointments"] });
  }

  async function updateAppointment(
    id: string,
    patch: Partial<Appointment>,
    notifyAppointment?: Appointment,
  ) {
    const { error } = await supabase.from("appointments").update(patch).eq("id", id);
    if (error) {
      if (error.code === "23505") {
        toast.error("Este horário já está ocupado por outro paciente na agenda!");
        return;
      }
      toast.error("Não foi possível salvar a alteração.");
      return;
    }

    if (
      patch.status === "confirmed" &&
      notifyAppointment &&
      notifyAppointment.service_name !== "Bloqueio de Agenda" &&
      notifyAppointment.patient_phone &&
      notifyAppointment.patient_phone !== "Não informado"
    ) {
      const updatedAppt: Appointment = {
        ...notifyAppointment,
        ...patch,
      };
      window.open(buildWhatsAppLink(updatedAppt), "_blank", "noopener,noreferrer");
      toast.success(
        `Consulta confirmada! Abrindo WhatsApp para enviar a confirmação para ${updatedAppt.patient_name}.`,
      );
    } else {
      toast.success("Agenda atualizada.");
    }

    setSelected(null);
    queryClient.invalidateQueries({ queryKey: ["appointments"] });
    queryClient.invalidateQueries({ queryKey: ["crc_all_pending_appointments"] });
  }

  async function handleOpenReminderWhatsApp(
    e: React.MouseEvent<HTMLAnchorElement>,
    appointment: Appointment,
  ) {
    const currentToken = signedTokens[appointment.id]?.confirmToken;
    if (!currentToken) {
      e.preventDefault();
      try {
        const res = await getSingleAppointmentTokens({
          data: { appointmentId: appointment.id },
        });
        const targetUrl = buildReminderLink(
          { ...appointment, ...res.snapshot, patient_phone: res.snapshot.patient_phone || "" },
          res.confirmToken,
        );
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      } catch {
        toast.error("Não foi possível gerar o link seguro de confirmação. Tente novamente.");
        return;
      }
    }

    if (!appointment.reminder_sent_at) {
      toast.info(`WhatsApp aberto para ${appointment.patient_name}`, {
        description: "Após enviar a mensagem no WhatsApp, confirme o registro do envio:",
        action: {
          label: "Marcar como Enviado",
          onClick: () => markReminderSent(appointment),
        },
        duration: 10000,
      });
    }
  }

  async function deleteAppointment(id: string) {
    // LGPD: não apaga; cancela (libera o horário) e arquiva (some da agenda e dos índices).
    try {
      await archiveClinical("appointment", id);
    } catch {
      toast.error("Não foi possível remover o agendamento.");
      return;
    }
    toast.success("Agendamento removido da agenda.");
    setSelected(null);
    queryClient.invalidateQueries({ queryKey: ["appointments"] });
  }

  const [openingChartApptId, setOpeningChartApptId] = useState<string | null>(null);

  async function handleOpenPatientChart(appointment: Appointment) {
    if (appointment.service_name === "Bloqueio de Agenda") return;

    // 1. Se já tem vínculo com prontuário, abre diretamente
    if (appointment.patient_id) {
      setSelected(null);
      setSelectedPatientIdForChart(appointment.patient_id);
      setMainTab("pacientes");
      return;
    }

    // 2. Se não tem patient_id vinculado, busca por telefone ou nome na tabela patients
    setOpeningChartApptId(appointment.id);
    try {
      const cleanPhone = (appointment.patient_phone || "").replace(/\D/g, "");
      let targetPatient: { id: string; name: string } | null = null;

      if (cleanPhone.length >= 8) {
        const { data: byPhone } = await supabase
          .from("patients")
          .select("id, name, phone")
          .ilike("phone", `%${cleanPhone.slice(-8)}%`)
          .limit(1);
        if (byPhone && byPhone.length > 0) {
          targetPatient = byPhone[0];
        }
      }

      if (!targetPatient && appointment.patient_name?.trim()) {
        const { data: byName } = await supabase
          .from("patients")
          .select("id, name, phone")
          .ilike("name", appointment.patient_name.trim())
          .limit(1);
        if (byName && byName.length > 0) {
          targetPatient = byName[0];
        }
      }

      // Se ainda não existir no cadastro de pacientes, cria um novo automaticamente
      if (!targetPatient) {
        const { data: created, error: createErr } = await supabase
          .from("patients")
          .insert({
            name: appointment.patient_name.trim(),
            phone: appointment.patient_phone?.trim() || null,
            email: appointment.patient_email?.trim() || null,
            origin: "Agendamento",
            insurance: "PARTICULAR",
          })
          .select("id, name")
          .single();

        if (createErr) throw createErr;
        if (created) {
          targetPatient = created;
          toast.success(`Prontuário criado e vinculado para ${created.name}`);
        }
      } else {
        toast.success(`Prontuário vinculado para ${targetPatient.name}`);
      }

      if (targetPatient?.id) {
        await supabase
          .from("appointments")
          .update({ patient_id: targetPatient.id })
          .eq("id", appointment.id);

        queryClient.invalidateQueries({ queryKey: ["appointments"] });
        queryClient.invalidateQueries({ queryKey: ["patients"] });

        setSelected(null);
        setSelectedPatientIdForChart(targetPatient.id);
        setMainTab("pacientes");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      console.error("Erro ao abrir prontuário:", err);
      toast.error(`Não foi possível abrir o prontuário: ${msg}`);
    } finally {
      setOpeningChartApptId(null);
    }
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const todayISO = toISODate(new Date());
  const todayCount =
    weekAppointments?.filter((a) => a.appointment_date === todayISO && a.status !== "cancelled")
      .length ?? 0;

  const confirmedCount = weekAppointments?.filter((a) => a.status === "confirmed").length ?? 0;

  const pendingTodayCount = pending?.filter((a) => a.appointment_date === todayISO).length ?? 0;
  const pendingTomorrowCount =
    pending?.filter((a) => a.appointment_date === tomorrowISO).length ?? 0;
  const targetPendingDateISO = agendaPendingDayFilter === "hoje" ? todayISO : tomorrowISO;
  const agendaPendingList = useMemo(() => {
    return (pending ?? []).filter((a) => a.appointment_date === targetPendingDateISO);
  }, [pending, targetPendingDateISO]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <p className="text-kicker text-muted-foreground">Carregando…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="grid min-h-screen place-items-center bg-gradient-blush px-6">
        <div className="max-w-md rounded-3xl bg-card p-10 text-center shadow-bloom">
          <h1 className="font-display text-3xl text-foreground">Acesso não autorizado</h1>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
            Sua conta não tem permissão para ver a agenda do consultório. Fale com a Dra. Michelle
            para liberar o acesso.
          </p>
          <button
            onClick={handleSignOut}
            className="mt-9 rounded-full border border-border px-8 py-3.5 text-kicker text-foreground transition-silk hover:bg-accent"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* BARRA SUPERIOR GLOBAL — APPLE HIG TRANSLUCENT WINE CHROME + LOGO DRA. MICHELLE */}
      <header className="sticky top-0 z-40 apple-glass-header text-white border-b border-white/15">
        <div className="mx-auto flex min-h-16 flex-wrap max-w-[1600px] items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-6 py-2">
          {/* Lado Esquerdo: Menu Hambúrguer (≡) + Logomarca Oficial + Voltar ou Módulos */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative">
              <button
                onClick={() => setShowHamburgerMenu((prev) => !prev)}
                aria-label="Abrir menu de módulos do sistema"
                aria-expanded={showHamburgerMenu}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white/90 hover:bg-white/12 hover:text-white transition-all cursor-pointer"
                title="Menu de módulos do sistema"
              >
                <Menu className="h-5 w-5" />
              </button>
              {showHamburgerMenu && (
                <div className="absolute left-0 top-full mt-2 w-72 rounded-2xl bg-card text-foreground border border-border shadow-bloom p-2.5 z-50 space-y-1">
                  <div className="px-3 py-2 border-b border-border/60 mb-1 flex items-center justify-between">
                    <Logo className="h-9" />
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                      Sistema Clínico
                    </span>
                  </div>
                  {[
                    {
                      id: "agenda" as const,
                      label: "Agenda",
                      desc: "Consultas, confirmações e bloqueios",
                      icon: <Calendar className="h-4 w-4 text-primary" />,
                    },
                    {
                      id: "pacientes" as const,
                      label: "Pacientes",
                      desc: "Prontuário completo, Odontograma e Fichas",
                      icon: <Users className="h-4 w-4 text-primary" />,
                    },
                    {
                      id: "crc" as const,
                      label: "CRC — Relacionamento",
                      desc: "Retornos, confirmações e aniversariantes",
                      icon: <HeartHandshake className="h-4 w-4 text-primary" />,
                    },
                    {
                      id: "financeiro" as const,
                      label: "Financeiro",
                      desc: "Fluxo de caixa, orçamentos e recibos",
                      icon: <DollarSign className="h-4 w-4 text-primary" />,
                    },
                    {
                      id: "estoque" as const,
                      label: "Estoque",
                      desc: "Materiais, compras, validades e reposição",
                      icon: <Package className="h-4 w-4 text-primary" />,
                    },
                    {
                      id: "relatorios" as const,
                      label: "Relatórios",
                      desc: "Faltas, desmarcações, confirmações e ocupação",
                      icon: <BarChart3 className="h-4 w-4 text-primary" />,
                    },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setMainTab(m.id);
                        if (m.id !== "pacientes") setActiveChartPatient(null);
                        setShowHamburgerMenu(false);
                      }}
                      className={cn(
                        "w-full min-h-11 flex items-start gap-3 p-3 rounded-xl text-left transition-colors cursor-pointer",
                        mainTab === m.id
                          ? "bg-primary/12 text-primary"
                          : "hover:bg-accent/60 text-foreground",
                      )}
                    >
                      <div className="mt-0.5">{m.icon}</div>
                      <div>
                        <div className="text-xs font-bold text-foreground">{m.label}</div>
                        <div className="text-xs text-muted-foreground">{m.desc}</div>
                      </div>
                    </button>
                  ))}
                  <div className="border-t border-border pt-1.5 mt-1.5">
                    <Link
                      to="/"
                      className="w-full min-h-11 flex items-center gap-2.5 p-3 rounded-xl text-xs font-semibold text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    >
                      <Globe className="h-4 w-4 text-primary" />
                      <span>Abrir site institucional</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Logomarca Oficial sempre presente na barra do sistema */}
            <button
              type="button"
              onClick={() => {
                setMainTab("agenda");
                setActiveChartPatient(null);
              }}
              className="flex items-center gap-2.5 pr-2 border-r border-white/15 cursor-pointer"
              title="Início do Sistema — Dra. Michelle Barbosa Tiago"
            >
              <Logo onWine className="h-7 sm:h-11 max-w-[130px] sm:max-w-[190px]" />
            </button>

            {mainTab === "pacientes" && activeChartPatient ? (
              <button
                onClick={() => {
                  setSelectedPatientIdForChart("__close__");
                  setActiveChartPatient(null);
                }}
                className="min-h-11 px-3 rounded-xl inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white/95 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Voltar para Pacientes</span>
              </button>
            ) : (
              <nav
                className="hidden lg:flex items-center gap-1 rounded-full bg-black/15 p-1 border border-white/10"
                aria-label="Módulos do sistema"
              >
                {[
                  {
                    id: "agenda" as const,
                    label: "Agenda",
                    icon: <Calendar className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "pacientes" as const,
                    label: "Pacientes",
                    icon: <Users className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "crc" as const,
                    label: "CRC",
                    icon: <HeartHandshake className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "financeiro" as const,
                    label: "Financeiro",
                    icon: <DollarSign className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "estoque" as const,
                    label: "Estoque",
                    icon: <Package className="h-3.5 w-3.5" />,
                  },
                  {
                    id: "relatorios" as const,
                    label: "Relatórios",
                    icon: <BarChart3 className="h-3.5 w-3.5" />,
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setMainTab(item.id)}
                    className={cn(
                      "min-h-9 px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer",
                      mainTab === item.id
                        ? "bg-white text-primary shadow-sm"
                        : "text-white/85 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>

          {/* Centro: Smartbar Global ("Encontre pacientes ou funções do sistema").
              No mobile vira linha própria (order-3 + w-full) para não estourar
              a largura da tela — sem isso o corpo da página fica rolável na
              horizontal e o header "flutua" deslocado ao dar pinça. */}
          <div className="relative order-3 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1 sm:max-w-xl">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={globalSmartSearch}
              onChange={(e) => setGlobalSmartSearch(e.target.value)}
              placeholder="Encontre pacientes ou funções do sistema"
              aria-label="Encontre pacientes ou funções do sistema"
              className="w-full min-h-11 rounded-full bg-card text-foreground pl-10 pr-9 py-2 text-xs sm:text-sm font-medium placeholder:text-muted-foreground/80 shadow-inner focus:outline-none focus:ring-2 focus:ring-white/60"
            />
            {globalSmartSearch && (
              <button
                onClick={() => setGlobalSmartSearch("")}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {globalSmartSearch.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl bg-card text-foreground border border-border shadow-bloom overflow-hidden">
                <div className="px-4 py-2.5 bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border">
                  Pacientes encontrados ({globalSmartPatients.length})
                </div>
                {globalSmartPatients.length === 0 ? (
                  <div className="p-4 text-xs text-muted-foreground text-center">
                    Nenhum paciente encontrado com "{globalSmartSearch}".
                  </div>
                ) : (
                  <div className="divide-y divide-border max-h-72 overflow-y-auto">
                    {globalSmartPatients.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setSelectedPatientIdForChart(p.id);
                          setMainTab("pacientes");
                          setGlobalSmartSearch("");
                        }}
                        className="w-full min-h-11 px-4 py-2.5 text-left hover:bg-accent/60 flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div>
                          <span className="font-mono font-bold text-primary">
                            #{p.record_number}
                          </span>{" "}
                          — <span className="font-semibold text-foreground">{p.name}</span>
                        </div>
                        <span className="text-muted-foreground">{p.phone || p.cpf || ""}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="px-4 py-2 bg-muted/60 text-[11px] font-bold uppercase tracking-wider text-muted-foreground border-y border-border">
                  Atalhos do Sistema
                </div>
                <div className="p-2.5 flex flex-wrap gap-1.5">
                  {[
                    {
                      label: "Abrir Agenda da Semana",
                      action: () => {
                        setMainTab("agenda");
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Ver Lista de Pacientes",
                      action: () => {
                        setSelectedPatientIdForChart("__close__");
                        setMainTab("pacientes");
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Consultar Alertas de Retorno",
                      action: () => {
                        setMainTab("crc");
                        setCrcSubTab("retornos");
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Acessar Financeiro",
                      action: () => {
                        setMainTab("financeiro");
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Controle de Estoque",
                      action: () => {
                        setMainTab("estoque");
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Agendar Consulta",
                      action: () => {
                        setShowNewAppointmentModal(true);
                        setGlobalSmartSearch("");
                      },
                    },
                    {
                      label: "Recessos e Férias",
                      action: () => {
                        setShowRecessManager(true);
                        setGlobalSmartSearch("");
                      },
                    },
                  ].map((s) => (
                    <button
                      key={s.label}
                      onClick={s.action}
                      className="min-h-9 px-3 py-1.5 rounded-full bg-muted hover:bg-primary hover:text-primary-foreground text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Lado Direito: Ações Rápidas + Notificações + Perfil Dra. Michelle */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              onClick={() => {
                setNewAppointmentDate(undefined);
                setNewAppointmentMode("existing");
                setShowNewAppointmentModal(true);
              }}
              className="min-h-11 inline-flex items-center gap-1.5 rounded-full bg-white text-primary hover:bg-white/90 px-4 py-2 text-xs font-bold shadow-sm transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Agendar Consulta</span>
            </button>

            <button
              onClick={() => {
                setNewAppointmentDate(undefined);
                setNewAppointmentMode("block");
                setShowNewAppointmentModal(true);
              }}
              title="Bloquear horário na agenda"
              className="hidden md:inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/18 px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5 text-amber-300" />
              <span>Bloquear Horário</span>
            </button>

            <button
              onClick={() => setShowRecessManager(true)}
              title="Cadastrar recesso, férias ou viagem (bloqueia a agenda toda)"
              className="hidden md:inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/18 px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <CalendarOff className="h-3.5 w-3.5 text-sky-300" />
              <span>Recesso</span>
            </button>

            <button
              onClick={() => {
                const publicUrl = `${window.location.origin}/agendar`;
                navigator.clipboard.writeText(publicUrl);
                toast.success(`Link de agendamento copiado: ${publicUrl}`);
              }}
              title="Copiar link público de agendamento online"
              className="hidden xl:inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/18 px-3.5 py-2 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5 text-emerald-300" />
              <span>Copiar Link</span>
            </button>

            <NotificationBell
              enabled={!!session}
              onSelect={(apt) => {
                setMainTab("agenda");
                setSelected(apt);
              }}
            />

            {/* Perfil Dra. Michelle */}
            <div className="hidden sm:flex items-center gap-2.5 rounded-full bg-white/10 border border-white/20 pl-1.5 pr-3.5 py-1">
              <div className="h-8 w-8 rounded-full bg-white text-primary text-xs font-bold flex items-center justify-center shadow-sm">
                MT
              </div>
              <div className="leading-tight">
                <div className="text-xs font-semibold text-white">Dra. Michelle Tiago</div>
                <div className="text-[11px] text-white/75">Cirurgiã-Dentista</div>
              </div>
            </div>

            <button
              onClick={handleSignOut}
              aria-label="Sair do sistema"
              title="Sair do sistema"
              className="h-11 w-11 flex items-center justify-center rounded-full text-white/80 hover:bg-white/12 hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-barra mobile para alternar entre Agenda, Pacientes, CRC e Financeiro */}
        <div className="flex lg:hidden items-center gap-1.5 px-4 pb-3 overflow-x-auto">
          {[
            { id: "agenda" as const, label: "Agenda" },
            { id: "pacientes" as const, label: "Pacientes" },
            { id: "crc" as const, label: "CRC" },
            { id: "financeiro" as const, label: "Financeiro" },
            { id: "estoque" as const, label: "Estoque" },
            { id: "relatorios" as const, label: "Relatórios" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setMainTab(item.id)}
              className={cn(
                "min-h-10 px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-all",
                mainTab === item.id
                  ? "bg-white text-primary shadow-sm"
                  : "bg-white/10 text-white/90 hover:bg-white/15",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 sm:px-6 py-6">
        {mainTab === "pacientes" ? (
          <PatientsManager
            initialPatientId={selectedPatientIdForChart}
            onPatientLoaded={() => setSelectedPatientIdForChart(null)}
            hideTopBar={true}
            onSelectedPatientChange={setActiveChartPatient}
          />
        ) : mainTab === "crc" ? (
          <CRCManager
            initialSubTab={crcSubTab}
            onOpenPatientChart={(patientId) => {
              setSelectedPatientIdForChart(patientId);
              setMainTab("pacientes");
            }}
            onScheduleAppointment={(patient) => {
              setSelectedPatientForNewAppt(patient);
              setShowNewAppointmentModal(true);
            }}
          />
        ) : mainTab === "financeiro" ? (
          /* ====================================================================
             MÓDULO FINANCEIRO DA CLÍNICA
             ==================================================================== */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border rounded-3xl p-6 shadow-petal">
              <div>
                <h1 className="font-display text-2xl font-normal text-foreground flex items-center gap-2.5">
                  <DollarSign className="h-5 w-5 text-primary" />
                  <span>Gestão Financeira e Faturamento da Clínica</span>
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Controle centralizado de pagamentos recebidos, orçamentos emitidos e exportação de
                  relatórios.
                </p>
              </div>
              <button
                onClick={() => setShowExportModal(true)}
                className="min-h-11 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-deep text-primary-foreground text-xs font-semibold flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Exportar Relatório</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
                <span className="text-xs font-semibold text-muted-foreground">
                  Pagamentos / Recibos Registrados
                </span>
                <div className="font-display text-4xl font-light text-emerald-600 mt-2">
                  {clinicFinancialRecords.filter((r) => r.record_type === "pagamento").length}
                </div>
              </div>
              <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
                <span className="text-xs font-semibold text-muted-foreground">
                  Orçamentos e Planos Emitidos
                </span>
                <div className="font-display text-4xl font-light text-primary mt-2">
                  {clinicFinancialRecords.filter((r) => r.record_type === "orcamento").length}
                </div>
              </div>
              <div className="rounded-3xl bg-card border border-border p-6 shadow-petal">
                <span className="text-xs font-semibold text-muted-foreground">
                  Total de Lançamentos Financeiros
                </span>
                <div className="font-display text-4xl font-light text-foreground mt-2">
                  {clinicFinancialRecords.length}
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-border bg-card shadow-petal divide-y divide-border overflow-hidden">
              <div className="p-4 px-6 bg-muted/30 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Últimas Movimentações Financeiras e Orçamentos
              </div>
              {clinicFinancialRecords.length === 0 ? (
                <div className="p-10 text-center text-sm text-muted-foreground">
                  Nenhum lançamento financeiro encontrado. Lance pagamentos ou orçamentos dentro do
                  prontuário do paciente.
                </div>
              ) : (
                clinicFinancialRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="p-5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase",
                            rec.record_type === "pagamento"
                              ? "bg-emerald-500/15 text-emerald-700"
                              : "bg-primary/12 text-primary",
                          )}
                        >
                          {rec.record_type === "pagamento" ? "Recebimento" : "Orçamento"}
                        </span>
                        <span className="font-bold text-foreground">
                          {rec.patients?.name || "Paciente"} — {rec.title}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-1 whitespace-pre-line">
                        {rec.content}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-muted-foreground">
                        {new Date(rec.record_date).toLocaleDateString("pt-BR")}
                      </span>
                      <button
                        onClick={() => {
                          setSelectedPatientIdForChart(rec.patient_id);
                          setMainTab("pacientes");
                        }}
                        className="min-h-10 px-4 py-2 rounded-full border border-primary/25 bg-primary/8 hover:bg-primary/15 font-semibold text-primary cursor-pointer"
                      >
                        Abrir Prontuário
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : mainTab === "estoque" ? (
          /* ====================================================================
             MÓDULO DE CONTROLE DE ESTOQUE E MATERIAIS CLÍNICOS
             ==================================================================== */
          <InventoryManager />
        ) : mainTab === "relatorios" ? (
          <AgendaReport />
        ) : (
          <>
            {/* Stats with Uiverse-inspired glassmorphic cards */}
            <div className="mt-2 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
              {/* Card 1: Hoje */}
              <button
                type="button"
                onClick={() => {
                  setWeekStart(startOfWeek(new Date()));
                  document
                    .getElementById("agenda-calendar")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="group relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card to-primary/[0.04] p-7 text-left shadow-soft transition-all duration-500 hover:-translate-y-1 hover:border-primary/40 hover:shadow-raised cursor-pointer"
              >
                <div className="absolute top-0 right-0 h-28 w-28 rounded-bl-full bg-primary/5 transition-transform duration-500 group-hover:scale-125 pointer-events-none" />
                <div className="flex items-center justify-between">
                  <span className="text-kicker text-muted-foreground">Consultas hoje</span>
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary shadow-inner transition-transform duration-300 group-hover:scale-110">
                    <CalendarDays className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-5 flex items-baseline gap-3">
                  <span className="font-display text-5xl font-light tracking-tight text-foreground transition-colors duration-300 group-hover:text-primary">
                    {todayCount}
                  </span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {todayCount === 1 ? "agendamento" : "agendamentos"}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                    <span>{formatLongDate(todayISO)}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-primary group-hover:underline">
                    Ver na agenda →
                  </span>
                </div>
              </button>

              {/* Card 2: Confirmadas */}
              <button
                type="button"
                onClick={() => {
                  setWeekStart(startOfWeek(new Date()));
                  document
                    .getElementById("agenda-calendar")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="group relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card to-emerald-500/[0.04] p-7 text-left shadow-soft transition-all duration-500 hover:-translate-y-1 hover:border-emerald-500/40 hover:shadow-raised cursor-pointer"
              >
                <div className="absolute top-0 right-0 h-28 w-28 rounded-bl-full bg-emerald-500/5 transition-transform duration-500 group-hover:scale-125 pointer-events-none" />
                <div className="flex items-center justify-between">
                  <span className="text-kicker text-muted-foreground">Confirmadas na semana</span>
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shadow-inner transition-transform duration-300 group-hover:scale-110">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-5 flex items-baseline gap-3">
                  <span className="font-display text-5xl font-light tracking-tight text-foreground transition-colors duration-300 group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                    {confirmedCount}
                  </span>
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    consultas ativas
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                    <span>
                      {formatShortDate(rangeStart)} a {formatShortDate(rangeEnd)}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-600 group-hover:underline">
                    Ver semana →
                  </span>
                </div>
              </button>

              {/* Card 3: Pendentes de amanhã (envio das confirmações às 16h) */}
              <button
                type="button"
                onClick={() => {
                  setAgendaPendingDayFilter("amanha");
                  document
                    .getElementById("fila-confirmacoes")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="group relative overflow-hidden rounded-3xl border border-border/80 bg-gradient-to-br from-card via-card to-amber-500/[0.04] p-7 text-left shadow-soft transition-all duration-500 hover:-translate-y-1 hover:border-amber-500/40 hover:shadow-raised cursor-pointer"
              >
                <div className="absolute top-0 right-0 h-28 w-28 rounded-bl-full bg-amber-500/5 transition-transform duration-500 group-hover:scale-125 pointer-events-none" />
                <div className="flex items-center justify-between">
                  <span className="text-kicker text-muted-foreground">Confirmar amanhã</span>
                  <div
                    className={cn(
                      "flex h-11 w-11 items-center justify-center rounded-2xl shadow-inner transition-transform duration-300 group-hover:scale-110",
                      pendingTomorrowCount > 0
                        ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <Clock className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-5 flex items-baseline gap-3">
                  <span className="font-display text-5xl font-light tracking-tight text-foreground transition-colors duration-300 group-hover:text-amber-600 dark:group-hover:text-amber-400">
                    {pendingTomorrowCount}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-medium",
                      pendingTomorrowCount > 0
                        ? "font-semibold text-amber-700 dark:text-amber-400"
                        : "text-muted-foreground",
                    )}
                  >
                    {pendingTomorrowCount === 0 ? "fila em dia" : "requer atenção"}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-block h-2 w-2 rounded-full",
                        pendingTomorrowCount > 0
                          ? "bg-amber-500 animate-pulse"
                          : "bg-muted-foreground/40",
                      )}
                    />
                    <span>
                      {pendingTomorrowCount > 0
                        ? `${pendingTomorrowCount} aguardando`
                        : "Todas confirmadas"}
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-amber-600 group-hover:underline">
                    Ver fila de envio →
                  </span>
                </div>
              </button>
              {/* Card 4: Aniversariantes do dia e da semana */}
              <BirthdaysCard
                onOpenCRC={() => {
                  setMainTab("crc");
                  setCrcSubTab("aniversariantes");
                }}
              />
            </div>

            {/* Week navigation with Segmented Controls */}
            <div
              id="agenda-calendar"
              className="mt-16 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <span className="text-kicker text-muted-foreground">Período selecionado</span>
                <h2 className="mt-1 font-display text-3xl text-foreground">
                  {formatShortDate(rangeStart)} – {formatShortDate(rangeEnd)}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  onClick={() => {
                    setNewAppointmentDate(todayISO);
                    setShowNewAppointmentModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold uppercase tracking-wider text-primary-foreground shadow-sm transition-all duration-200 hover:bg-primary-deep active:scale-95 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Agendar Consulta</span>
                </button>
                <button
                  onClick={() => setShowRecessManager(true)}
                  title="Cadastrar recesso, férias ou feriado personalizado"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card/80 px-4 py-2 text-xs font-semibold text-foreground shadow-sm transition-all duration-200 hover:bg-accent active:scale-95 cursor-pointer"
                >
                  <CalendarOff className="h-3.5 w-3.5 text-sky-600" />
                  <span>Recessos</span>
                </button>
                <div className="flex items-center gap-1.5 rounded-full border border-border/80 bg-card/80 p-1.5 shadow-sm backdrop-blur-md">
                  <button
                    onClick={() => setWeekStart(addDays(weekStart, -7))}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-foreground transition-all duration-200 hover:bg-accent active:scale-95"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Anterior</span>
                  </button>
                  <button
                    onClick={() => setWeekStart(startOfWeek(new Date()))}
                    className="inline-flex items-center rounded-full bg-primary/10 px-4 py-2 text-xs font-semibold text-primary transition-all duration-200 hover:bg-primary/20 active:scale-95"
                  >
                    Hoje
                  </button>
                  <button
                    onClick={() => setWeekStart(addDays(weekStart, 7))}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-foreground transition-all duration-200 hover:bg-accent active:scale-95"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Weekly calendar with tactile cards */}
            <div className="mt-8 overflow-x-auto rounded-3xl border border-border/80 bg-card/90 shadow-petal backdrop-blur-md">
              <div className="grid min-w-[880px] grid-cols-6 divide-x divide-border/60">
                {weekDays.map((day, index) => {
                  const iso = toISODate(day);
                  const isToday = iso === todayISO;
                  const holiday = holidayFor(iso);
                  const recess = recessFor(iso, recesses);
                  const supaAppointments =
                    weekAppointments?.filter((a) => a.appointment_date === iso) ?? [];

                  const combined = supaAppointments
                    .map((a) => ({
                      id: a.id,
                      time: trimSeconds(a.appointment_time),
                      title: a.patient_name,
                      subtitle: a.service_name,
                      status: a.status,
                      rawSupa: a,
                    }))
                    .sort((a, b) => a.time.localeCompare(b.time));

                  return (
                    <div
                      key={iso}
                      className={cn(
                        "min-h-[420px] p-4 transition-colors",
                        isToday && "bg-primary/[0.02]",
                        holiday && "bg-rose-50/50",
                        recess && !holiday && "bg-sky-50/60",
                      )}
                    >
                      <div
                        className={cn(
                          "flex items-baseline justify-between border-b border-border/50 pb-3 mb-3",
                          isToday && "text-primary font-semibold",
                        )}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="text-kicker">{DAY_NAMES[index]}</span>
                          {isToday && (
                            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
                          )}
                          {holiday && (
                            <span
                              title={`${HOLIDAY_KIND_LABELS[holiday.kind]}: ${holiday.name}`}
                              className="inline-flex items-center rounded-full border border-rose-200 bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-700"
                            >
                              Feriado
                            </span>
                          )}
                          {recess && (
                            <span
                              title={`Recesso: ${recess.name}`}
                              className="inline-flex items-center rounded-full border border-sky-200 bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-sky-700"
                            >
                              Recesso
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setNewAppointmentDate(iso);
                              setShowNewAppointmentModal(true);
                            }}
                            title={`Agendar consulta para ${DAY_NAMES[index]}`}
                            className="p-1 rounded-full text-muted-foreground/60 hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <span
                            className={cn(
                              "font-display text-2xl transition-all",
                              isToday
                                ? "flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground shadow-sm"
                                : "text-foreground",
                            )}
                          >
                            {String(day.getDate()).padStart(2, "0")}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {combined.length === 0 && (
                          <div className="flex h-40 flex-col items-center justify-center gap-1 text-center">
                            {holiday ? (
                              <>
                                <span className="text-[10px] font-bold tracking-wide text-rose-600 uppercase">
                                  Feriado
                                </span>
                                <span className="text-[11px] text-muted-foreground/80">
                                  {holiday.name}
                                </span>
                              </>
                            ) : recess ? (
                              <>
                                <span className="text-[10px] font-bold tracking-wide text-sky-600 uppercase">
                                  Recesso
                                </span>
                                <span className="text-[11px] text-muted-foreground/80">
                                  {recess.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-xs text-muted-foreground/50">
                                Sem consultas
                              </span>
                            )}
                          </div>
                        )}
                        {combined.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => setSelected(item.rawSupa)}
                            className={cn(
                              "group relative w-full rounded-2xl border p-3.5 text-left transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 cursor-pointer backdrop-blur-sm",
                              statusTone[item.status],
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold tracking-tight flex items-center gap-1.5 text-foreground">
                                <Clock className="h-3 w-3 text-muted-foreground" />
                                <span>{item.time}</span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                {item.rawSupa.service_name !== "Bloqueio de Agenda" && (
                                  <span
                                    role="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenPatientChart(item.rawSupa);
                                    }}
                                    title="Abrir prontuário diretamente"
                                    className="p-1 rounded-md text-muted-foreground/60 hover:text-primary hover:bg-primary/10 transition-colors"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border flex items-center gap-1",
                                    item.status === "pending"
                                      ? "text-amber-800 dark:text-amber-300 bg-amber-500/15 border-amber-500/30"
                                      : item.status === "confirmed"
                                        ? "text-emerald-800 dark:text-emerald-300 bg-emerald-500/15 border-emerald-600/30"
                                        : item.status === "completed"
                                          ? "text-primary bg-primary/10 border-primary/25"
                                          : "text-muted-foreground bg-muted border-border",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full",
                                      item.status === "pending"
                                        ? "bg-amber-500 animate-pulse"
                                        : item.status === "confirmed"
                                          ? "bg-emerald-500"
                                          : item.status === "completed"
                                            ? "bg-primary"
                                            : "bg-muted-foreground",
                                    )}
                                  />
                                  {appointmentStatusLabel(item.rawSupa)}
                                </span>
                              </div>
                            </div>
                            <span className="mt-2 block truncate text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                              {item.subtitle}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Reminders for tomorrow */}
            <section className="mt-20">
              <h2 className="font-display text-3xl text-foreground">Lembretes de amanhã</h2>
              <p className="mt-3 text-sm text-muted-foreground">
                {formatLongDate(tomorrowISO)} · a mensagem já vai pronta pelo WhatsApp e o envio
                fica registrado aqui.
              </p>

              <div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-card shadow-petal">
                {(reminders?.length ?? 0) === 0 && (
                  <p className="p-10 text-center text-sm text-muted-foreground">
                    Nenhuma consulta marcada para amanhã.
                  </p>
                )}
                {reminders?.map((appointment) => (
                  <div
                    key={appointment.id}
                    className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setSelected(appointment)}
                        className="text-left group cursor-pointer"
                      >
                        <p className="font-display text-2xl text-foreground group-hover:text-primary transition-colors">
                          {appointment.patient_name}
                        </p>
                      </button>
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        {appointment.service_name} às {trimSeconds(appointment.appointment_time)} ·{" "}
                        {appointmentStatusLabel(appointment)}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground/80">
                        {appointment.reminder_sent_at ? "Lembrete já enviado" : "Lembrete pendente"}{" "}
                        · {appointment.patient_phone}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenPatientChart(appointment)}
                        disabled={openingChartApptId === appointment.id}
                        title="Abrir prontuário clínico do paciente"
                        className="group inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 hover:bg-primary hover:text-primary-foreground px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary transition-all duration-300 active:scale-95 shadow-sm cursor-pointer"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>Prontuário</span>
                      </button>
                      <a
                        href={buildReminderLink(
                          appointment,
                          signedTokens[appointment.id]?.confirmToken,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => handleOpenReminderWhatsApp(e, appointment)}
                        className={cn(
                          "group inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all duration-300 active:scale-95 shadow-sm",
                          appointment.reminder_sent_at
                            ? "border border-border bg-card text-foreground hover:bg-accent hover:border-foreground/30"
                            : "bg-primary text-primary-foreground hover:bg-primary-deep hover:shadow-md hover:shadow-primary/20",
                        )}
                      >
                        <MessageCircle className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                        <span>
                          {appointment.reminder_sent_at ? "Abrir WhatsApp" : "Enviar lembrete"}
                        </span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Pending queue */}

            <section id="fila-confirmacoes" className="mt-20">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="font-display text-3xl text-foreground">
                    Consultas Agendadas (Aguardando confirmação)
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Envie o link de confirmação pelo WhatsApp para que o paciente confirme ou
                    remarque com 1 clique.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setAgendaPendingDayFilter("amanha")}
                    className={cn(
                      "min-h-9 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5",
                      agendaPendingDayFilter === "amanha"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    <CalendarDays className="h-3.5 w-3.5" />
                    <span>Amanhã ({pendingTomorrowCount})</span>
                  </button>
                  <button
                    onClick={() => setAgendaPendingDayFilter("hoje")}
                    className={cn(
                      "min-h-9 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5",
                      agendaPendingDayFilter === "hoje"
                        ? "bg-primary text-primary-foreground shadow-sm"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Hoje ({pendingTodayCount})</span>
                  </button>
                  <button
                    onClick={() => {
                      setMainTab("crc");
                      setCrcSubTab("confirmacoes");
                    }}
                    className="min-h-9 px-3.5 py-1.5 rounded-full border border-border bg-background text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-all cursor-pointer flex items-center gap-1"
                  >
                    <span>Ver no CRC</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card shadow-petal">
                {agendaPendingList.length === 0 ? (
                  <p className="p-10 text-center text-sm text-muted-foreground">
                    Nenhuma consulta aguardando confirmação para{" "}
                    {agendaPendingDayFilter === "hoje" ? "hoje" : "amanhã"}. Tudo em dia.
                  </p>
                ) : (
                  agendaPendingList.map((appointment) => (
                    <div
                      key={appointment.id}
                      className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => setSelected(appointment)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-display text-2xl text-foreground group-hover:text-primary transition-colors">
                            {appointment.patient_name}
                          </p>
                        </button>
                        <p className="mt-1.5 text-sm text-muted-foreground">
                          {appointment.service_name} ·{" "}
                          {formatLongDate(appointment.appointment_date)} às{" "}
                          {trimSeconds(appointment.appointment_time)}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground/80">
                          {appointment.patient_phone} ·{" "}
                          {appointment.patient_email ?? "E-mail não informado"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleOpenPatientChart(appointment)}
                          disabled={openingChartApptId === appointment.id}
                          title="Abrir prontuário clínico do paciente"
                          className="group inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 hover:bg-primary hover:text-primary-foreground px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary transition-all duration-300 active:scale-95 shadow-sm cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Prontuário</span>
                        </button>
                        <a
                          href={buildReminderLink(
                            appointment,
                            signedTokens[appointment.id]?.confirmToken,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => handleOpenReminderWhatsApp(e, appointment)}
                          className={cn(
                            "group inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold uppercase tracking-wider transition-all duration-300 active:scale-95 shadow-sm cursor-pointer",
                            appointment.reminder_sent_at
                              ? "border border-border bg-card text-foreground hover:bg-accent hover:border-foreground/30"
                              : "bg-primary text-primary-foreground hover:bg-primary-deep hover:shadow-md hover:shadow-primary/20",
                          )}
                        >
                          <Send className="h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-110" />
                          <span>
                            {appointment.reminder_sent_at
                              ? "Abrir no WhatsApp"
                              : "Enviar Link de Confirmação"}
                          </span>
                        </a>

                        {appointment.reminder_sent_at ? (
                          <span
                            title={`Enviado em ${new Date(appointment.reminder_sent_at).toLocaleString("pt-BR")}`}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Enviado</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => markReminderSent(appointment)}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3.5 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer transition-colors"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Marcar Enviado</span>
                          </button>
                        )}

                        <button
                          onClick={() => updateAppointment(appointment.id, { status: "confirmed" })}
                          className="group inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-sm transition-all duration-300 hover:bg-emerald-700 active:scale-95 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-125" />
                          <span>Confirmar</span>
                        </button>
                        <a
                          href={buildWhatsAppLink(appointment)}
                          target="_blank"
                          rel="noreferrer"
                          className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-foreground shadow-sm transition-all duration-300 hover:border-foreground/30 hover:bg-accent active:scale-95"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-600 transition-transform duration-300 group-hover:scale-110" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          onClick={() => updateAppointment(appointment.id, { status: "cancelled" })}
                          className="group inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition-all duration-300 hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive active:scale-95 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-90" />
                          <span>Desmarcou</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Message Templates */}
            <section className="mt-20">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-3xl text-foreground">Templates de Mensagens</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Gerencie mensagens automáticas enviadas aos pacientes via WhatsApp.
                  </p>
                </div>
                <button
                  onClick={() => {
                    initializeDefaultTemplates({}).then(() => {
                      toast.success("Templates padrão inicializados");
                      queryClient.invalidateQueries({ queryKey: ["message-templates"] });
                    });
                  }}
                  className="rounded-full border border-border px-5 py-2.5 text-kicker text-foreground transition-silk hover:bg-accent flex items-center gap-2"
                >
                  <RotateCcw className="h-4 w-4" />
                  Restaurar padrões
                </button>
              </div>

              <MessageTemplates queryClient={queryClient} />
            </section>
          </>
        )}

        {selected && (
          <AppointmentSheet
            appointment={selected}
            confirmToken={signedTokens[selected.id]?.confirmToken}
            onClose={() => setSelected(null)}
            onSave={updateAppointment}
            onDelete={deleteAppointment}
            onOpenChart={handleOpenPatientChart}
          />
        )}

        {showExportModal && allAppointments && (
          <ExportModal appointments={allAppointments} onClose={() => setShowExportModal(false)} />
        )}

        <NewAppointmentModal
          open={showNewAppointmentModal}
          onOpenChange={(open) => {
            setShowNewAppointmentModal(open);
            if (!open) setSelectedPatientForNewAppt(null);
          }}
          defaultDate={newAppointmentDate}
          defaultMode={newAppointmentMode}
          defaultPatient={selectedPatientForNewAppt}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["appointments"] });
          }}
        />

        <RecessManager
          open={showRecessManager}
          onOpenChange={setShowRecessManager}
          onChanged={() => setRecessRefresh((n) => n + 1)}
        />
      </main>
    </div>
  );
}

function MessageTemplates({ queryClient }: { queryClient: ReturnType<typeof useQueryClient> }) {
  const { data: templates, isLoading } = useQuery({
    queryKey: ["message-templates"],
    queryFn: async () => {
      const res = await listMessageTemplates({});
      return res as MessageTemplate[];
    },
  });

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<MessageTemplate> & { body: string }>({
    name: "",
    channel: "whatsapp",
    subject: "",
    body: "",
    is_active: true,
  });

  const createMutation = useMutation({
    mutationFn: (data: Omit<MessageTemplate, "id" | "created_at" | "updated_at">) =>
      createMessageTemplate({ data }),
    onSuccess: () => {
      toast.success("Template criado");
      queryClient.invalidateQueries({ queryKey: ["message-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string } & Partial<MessageTemplate>) =>
      updateMessageTemplate({ data }),
    onSuccess: () => {
      toast.success("Template atualizado");
      setEditingId(null);
      queryClient.invalidateQueries({ queryKey: ["message-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteMessageTemplate({ data: { id } }),
    onSuccess: () => {
      toast.success("Template removido");
      queryClient.invalidateQueries({ queryKey: ["message-templates"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const typeLabels: Record<TemplateType, string> = {
    booking_confirmation: "Confirmação de agendamento",
    booking_confirmed: "Agendamento confirmado",
    booking_cancelled: "Agendamento cancelado",
    reminder_24h: "Lembrete 24h",
    reminder_1h: "Lembrete 1h",
    post_appointment: "Pós-consulta",
    custom: "Personalizado",
  };

  const typeIcons: Record<TemplateType, React.ReactNode> = {
    booking_confirmation: <MessageSquare className="h-4 w-4" />,
    booking_confirmed: <Check className="h-4 w-4" />,
    booking_cancelled: <X className="h-4 w-4" />,
    reminder_24h: <Bell className="h-4 w-4" />,
    reminder_1h: <Bell className="h-4 w-4" />,
    post_appointment: <MessageCircle className="h-4 w-4" />,
    custom: <Send className="h-4 w-4" />,
  };

  if (isLoading) {
    return (
      <div className="mt-8 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="animate-pulse rounded-xl border border-border bg-muted/50 h-24" />
        ))}
      </div>
    );
  }

  const templatesByType = templates?.reduce(
    (acc, t) => {
      if (!acc[t.type]) acc[t.type] = [];
      acc[t.type].push(t);
      return acc;
    },
    {} as Record<TemplateType, MessageTemplate[]>,
  );

  return (
    <div className="mt-8 space-y-6">
      {Object.entries(typeLabels).map(([type, label]) => {
        const typeTemplates = templatesByType?.[type as TemplateType] ?? [];
        const hasActive = typeTemplates.some((t) => t.is_active);

        return (
          <div
            key={type}
            className="rounded-2xl border border-border bg-card shadow-petal overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  {typeIcons[type as TemplateType]}
                </div>
                <div>
                  <h3 className="font-display text-xl text-foreground">{label}</h3>
                  <p className="text-xs text-muted-foreground">
                    {typeTemplates.length} template{typeTemplates.length !== 1 ? "s" : ""}
                    {hasActive ? " · Ativo" : " · Inativo"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setEditForm({
                    name: `Novo ${label}`,
                    type: type as TemplateType,
                    channel: "whatsapp",
                    subject: "",
                    body: "",
                    is_active: true,
                  });
                  setEditingId("new");
                }}
                className="rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-kicker text-primary text-sm transition-silk hover:bg-primary/20 flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                Adicionar
              </button>
            </div>

            <div className="divide-y divide-border p-4">
              {typeTemplates.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-8">
                  Nenhum template. Clique em "Adicionar" para criar.
                </p>
              ) : (
                typeTemplates.map((template) => (
                  <div
                    key={template.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            template.is_active
                              ? "bg-success/10 text-success"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {template.is_default ? "Padrão" : "Custom"}
                        </span>
                        <span className="text-xs text-muted-foreground uppercase tracking-wide">
                          {template.channel}
                        </span>
                        {template.is_default && (
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold">
                            DEFAULT
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                        {template.body}
                      </p>
                      {template.subject && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Assunto: {template.subject}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {editingId === template.id ? (
                        <>
                          <button
                            onClick={() => {
                              updateMutation.mutate({ id: template.id, ...editForm });
                            }}
                            disabled={updateMutation.isPending}
                            className="rounded-full bg-primary px-4 py-2 text-kicker text-primary-foreground text-sm transition-silk hover:bg-primary-deep"
                          >
                            {updateMutation.isPending ? "Salvando..." : "Salvar"}
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="rounded-full border border-border px-4 py-2 text-kicker text-muted-foreground text-sm transition-silk hover:bg-accent"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setEditForm({
                                name: template.name,
                                channel: template.channel,
                                subject: template.subject || "",
                                body: template.body,
                                is_active: template.is_active,
                              });
                              setEditingId(template.id);
                            }}
                            className="rounded-full border border-border px-3 py-2 text-muted-foreground hover:bg-accent transition-silk"
                            aria-label="Editar"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          {!template.is_default && (
                            <button
                              onClick={() => {
                                if (confirm("Remover este template?")) {
                                  deleteMutation.mutate(template.id);
                                }
                              }}
                              disabled={deleteMutation.isPending}
                              className="rounded-full border border-border px-3 py-2 text-muted-foreground hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300 transition-silk"
                              aria-label="Excluir"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}

              {editingId && (
                <div className="mt-6 p-4 rounded-xl bg-muted/50 border border-border space-y-4">
                  <h4 className="font-display text-lg text-foreground">
                    {editingId === "new" ? "Novo Template" : "Editando Template"}
                  </h4>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold">Nome</label>
                      <input
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                        placeholder="Nome do template"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold">Canal</label>
                      <select
                        value={editForm.channel}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            channel: e.target.value as "whatsapp" | "email" | "both",
                          })
                        }
                        className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="email">E-mail</option>
                        <option value="both">Ambos</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">Assunto (para e-mail)</label>
                    <input
                      value={editForm.subject || ""}
                      onChange={(e) => setEditForm({ ...editForm, subject: e.target.value })}
                      className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                      placeholder="Assunto do e-mail"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold">Corpo da mensagem</label>
                    <textarea
                      value={editForm.body}
                      onChange={(e) => setEditForm({ ...editForm, body: e.target.value })}
                      rows={6}
                      className="w-full rounded-lg border border-input bg-background px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary font-mono text-xs"
                      placeholder="Use variáveis: {{patient_name}}, {{appointment_date_formatted}}, {{appointment_time}}, {{service_name}}, {{protocol}}, {{confirmation_link}}, {{cancellation_link}}, {{clinic_name}}, {{clinic_short_name}}, {{clinic_address}}, {{clinic_phone}}, {{clinic_whatsapp}}, {{notes}}"
                    />
                    <p className="text-xs text-muted-foreground">
                      {
                        "Variáveis: {{patient_name}}, {{appointment_date_formatted}}, {{appointment_time}}, {{service_name}}, {{protocol}}, {{confirmation_link}}, {{cancellation_link}}, {{clinic_name}}, {{clinic_short_name}}, {{clinic_address}}, {{clinic_phone}}, {{clinic_whatsapp}}, {{notes}}"
                      }
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={editForm.is_active}
                        onChange={(e) => setEditForm({ ...editForm, is_active: e.target.checked })}
                        className="rounded border-border text-primary focus:ring-primary"
                      />
                      Ativo
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 11 ? digits : `55${digits}`;
}

function buildWhatsAppWebUrl(phone: string, message?: string) {
  return buildWhatsAppUniversalUrl(phone, message);
}

function buildReminderLink(appointment: Appointment, token?: string) {
  return buildWhatsAppReminderUrl(appointment.patient_phone, {
    patientName: appointment.patient_name,
    appointmentDate: appointment.appointment_date,
    appointmentTime: trimSeconds(appointment.appointment_time),
    serviceName: appointment.service_name,
    appointmentId: appointment.id,
    confirmationToken: token,
  });
}

function buildWhatsAppLink(appointment: Appointment) {
  const message = `Olá, ${appointment.patient_name}! Aqui é do consultório da ${CLINIC.shortName}. Sua consulta de ${appointment.service_name} está agendada para ${formatLongDate(appointment.appointment_date)} às ${trimSeconds(appointment.appointment_time)}. Nosso endereço: ${CLINIC.address}. Até lá!`;
  return buildWhatsAppWebUrl(appointment.patient_phone, message);
}

const CONSULTORIO_ME_QUICK_TEMPLATES = [
  {
    id: "lembrete_adulto",
    label: "Lembrete Adulto",
    build: (name: string, dateStr: string, timeStr: string) =>
      `Olá *${name}*, passando para lembrar da sua consulta, ${dateStr} às ${timeStr}.\n\n*OBSERVAÇÕES IMPORTANTES*\n• É importante que vocês cheguem no seu horário agendado.⏰\n• Caso não puder comparecer avisar com pelo menos 3h de antecedência.\n\nNosso endereço: ${CLINIC.name} — ${CLINIC.addressLine}, ${CLINIC.cityState}.`,
  },
  {
    id: "lembrete_kids",
    label: "Lembrete Kids",
    build: (name: string, dateStr: string, timeStr: string) =>
      `Olá, passando para lembrar da consulta do(a) *${name}*, ${dateStr} às ${timeStr}.\n\n*OBSERVAÇÕES IMPORTANTES*\n• É importante que vocês cheguem no seu horário agendado.⏰\n• Caso não puder comparecer avisar com pelo menos 3h de antecedência.\n\nNosso endereço: ${CLINIC.name} — ${CLINIC.addressLine}, ${CLINIC.cityState}.`,
  },
  {
    id: "consulta_okay",
    label: "Consulta Okay",
    build: (name: string, dateStr: string, timeStr: string) =>
      `Olá, a consulta do(a) *${name}* foi agendada com sucesso, será no *${dateStr} às ${timeStr}* !!\n\nNão se esqueça de chegar com _*alguns minutos de antecedência do horário agendado*_\n\nCaso não puder comparecer ou precisar reagendar a consulta, por favor entre em contato o mais breve possível.\n\nDesde já agradecemos por sua confiança no nosso serviço!!\n\n*${CLINIC.shortName}*`,
  },
  {
    id: "retorno",
    label: "Retorno",
    build: (name: string, dateStr: string, timeStr: string) =>
      `Olá, a consulta do(a) *${name}* foi agendada com sucesso, será *${dateStr}* às *${timeStr}* !!\n\nCaso não puder comparecer ou precisar reagendar a consulta, por favor entre em contato o mais breve possível.\n\nDesde já agradecemos por sua confiança no nosso serviço!!\n\n*${CLINIC.shortName}*`,
  },
  {
    id: "remarcar_18",
    label: "Remarcar pós 18h",
    build: (name: string, dateStr: string, timeStr: string) =>
      `Olá, tudo bem?☺️\n\nPassando para informá-lo(a) que a nossa clínica precisou alterar os protocolos referente ao seu horário de funcionamento. Por questões de segurança as atividades estarão sendo encerradas às 18h00.\n\nEntão diante do informado a consulta do(a) *${name}* será remarcada para *${dateStr}* às *${timeStr}*.\n\nAguardaremos a sua confirmação.😉✅\n\nObrigado pela sua compreensão.`,
  },
  {
    id: "cancelamento_manutencao",
    label: "Cancelamento (Manutenção)",
    build: (name: string) =>
      `Olá, a consulta do(a) *${name}* infelizmente será desmarcada, a clínica irá fazer manutenção dos equipamentos externos (compressores, bombas de sucção e troca de mangueiras de ar).\n\nEntraremos em contato em breve informando a nova data da consulta.\n\nDesde já agradecemos por sua compreensão.\n\n*${CLINIC.shortName}*`,
  },
];

function AppointmentSheet({
  appointment,
  confirmToken,
  onClose,
  onSave,
  onDelete,
  onOpenChart,
}: {
  appointment: Appointment;
  confirmToken?: string;
  onClose: () => void;
  onSave: (id: string, patch: Partial<Appointment>, notifyAppointment?: Appointment) => void;
  onDelete: (id: string) => void;
  onOpenChart: (appointment: Appointment) => void;
}) {
  const [date, setDate] = useState(appointment.appointment_date);
  const [time, setTime] = useState(trimSeconds(appointment.appointment_time));
  const [phone, setPhone] = useState(appointment.patient_phone);
  const phoneChanged = phone.trim() !== appointment.patient_phone;
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const slots = buildTimeSlots(weekdayOf(date));
  const isBlock = appointment.service_name === "Bloqueio de Agenda";

  function save(extra: Partial<Appointment> = {}) {
    const digits = phone.replace(/\D/g, "");
    if (phoneChanged && (digits.length < 10 || digits.length > 13)) {
      toast.error("Informe o telefone com DDD.");
      return;
    }
    onSave(appointment.id, {
      appointment_date: date,
      appointment_time: time,
      ...(phoneChanged && !isBlock ? { patient_phone: phone.trim() } : {}),
      ...extra,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-primary-deep/40 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-card p-9 shadow-bloom sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-kicker text-primary-soft">
            {isBlock ? "Horário Bloqueado" : appointmentStatusLabel(appointment)}
          </p>
          {!isBlock && (
            <button
              type="button"
              onClick={() => onOpenChart(appointment)}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Abrir Prontuário</span>
            </button>
          )}
        </div>
        <h2 className="mt-4 font-display text-3xl text-foreground">{appointment.patient_name}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{appointment.service_name}</p>

        {!isBlock && (
          <button
            type="button"
            onClick={() => onOpenChart(appointment)}
            className="w-full mt-4 flex items-center justify-center gap-2 rounded-2xl border border-primary/25 bg-primary/10 hover:bg-primary hover:text-primary-foreground text-primary py-2.5 px-4 text-xs font-semibold uppercase tracking-wider transition-all shadow-sm cursor-pointer"
          >
            <FileText className="h-4 w-4" />
            <span>Acessar Prontuário Clínico do Paciente</span>
          </button>
        )}

        <dl className="mt-8 space-y-3 border-y border-border py-7 text-sm">
          {!isBlock && (
            <>
              <div className="flex justify-between gap-6">
                <dt className="self-center text-muted-foreground">
                  <label htmlFor="appointment-phone">Telefone</label>
                </dt>
                <dd>
                  <input
                    id="appointment-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-lg border border-input bg-background px-4 py-2 text-right text-sm text-foreground outline-none focus:border-primary focus-visible:ring-2 focus-visible:ring-primary"
                  />
                </dd>
              </div>
              <div className="flex justify-between gap-6">
                <dt className="text-muted-foreground">E-mail</dt>
                <dd className="truncate text-foreground">
                  {appointment.patient_email ?? "Não informado"}
                </dd>
              </div>
            </>
          )}
          {appointment.notes && (
            <div className="pt-2">
              <dt className="text-muted-foreground">Observações</dt>
              <dd className="mt-2 leading-relaxed text-foreground">{appointment.notes}</dd>
            </div>
          )}
        </dl>

        <div className="mt-8 space-y-4">
          <p className="text-kicker text-primary-soft">Remarcar Data / Horário</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="Nova data"
              className="w-full rounded-lg border border-input bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-primary"
            />
            <select
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Novo horário"
              className="w-full rounded-lg border border-input bg-background px-4 py-3 text-sm text-foreground outline-none focus:border-primary"
            >
              {slots.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!isBlock && appointment.patient_phone && appointment.patient_phone !== "Não informado" && (
          <div className="mt-6 space-y-3">
            <a
              href={buildReminderLink(
                {
                  ...appointment,
                  appointment_date: date,
                  appointment_time: time,
                },
                confirmToken,
              )}
              target="_blank"
              rel="noreferrer"
              onClick={async (e) => {
                e.preventDefault();
                if (
                  date !== appointment.appointment_date ||
                  time !== trimSeconds(appointment.appointment_time) ||
                  phoneChanged
                ) {
                  toast.error("Salve as alterações antes de enviar o link.");
                  return;
                }
                try {
                  const res = await getSingleAppointmentTokens({
                    data: { appointmentId: appointment.id },
                  });
                  window.open(
                    buildReminderLink(
                      {
                        ...appointment,
                        ...res.snapshot,
                        patient_phone: res.snapshot.patient_phone || "",
                      },
                      res.confirmToken,
                    ),
                    "_blank",
                    "noopener,noreferrer",
                  );
                } catch {
                  toast.error("Não foi possível emitir o link. Tente novamente.");
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3.5 text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-sm hover:bg-primary-deep transition-all cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Enviar Link de Confirmação / Cancelar / Reagendar</span>
            </a>

            <p className="text-kicker text-primary-soft pt-1">Mensagens Rápidas WhatsApp</p>
            <div className="flex flex-wrap gap-2">
              {CONSULTORIO_ME_QUICK_TEMPLATES.map((tpl) => {
                const dateFormatted = new Date(date + "T12:00:00").toLocaleDateString("pt-BR");
                const msg = tpl.build(appointment.patient_name, dateFormatted, time);
                const url = buildWhatsAppWebUrl(phone, msg);
                return (
                  <a
                    key={tpl.id}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>{tpl.label}</span>
                  </a>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-9 flex flex-wrap gap-2.5">
          <button
            onClick={() => save()}
            className="rounded-full bg-primary px-6 py-3 text-kicker text-primary-foreground transition-silk hover:bg-primary-deep cursor-pointer"
          >
            Salvar alterações
          </button>
          {!isBlock && appointment.status !== "confirmed" && (
            <button
              onClick={() => save({ status: "confirmed" })}
              className="rounded-full bg-emerald-600 px-6 py-3 text-kicker text-white transition-silk hover:bg-emerald-700 cursor-pointer"
            >
              Marcar como Confirmado
            </button>
          )}
          {!isBlock && appointment.status === "confirmed" && (
            <button
              onClick={() =>
                onSave(appointment.id, {
                  status: "pending",
                })
              }
              className="rounded-full border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-kicker text-amber-800 dark:text-amber-300 transition-silk hover:bg-amber-500/20 cursor-pointer"
            >
              Voltar p/ Agendado
            </button>
          )}
          {!isBlock && (
            <a
              href={buildWhatsAppLink({
                ...appointment,
                patient_phone: phone,
                appointment_date: date,
                appointment_time: time,
              })}
              target="_blank"
              rel="noreferrer"
              className="rounded-full border border-border px-6 py-3 text-kicker text-foreground transition-silk hover:bg-accent"
            >
              WhatsApp
            </a>
          )}
          {!isBlock && (
            <button
              onClick={() => onSave(appointment.id, { status: "completed" })}
              className="rounded-full border border-border px-6 py-3 text-kicker text-foreground transition-silk hover:bg-accent cursor-pointer"
            >
              Concluída
            </button>
          )}
          {!isBlock && (
            <button
              onClick={() =>
                onSave(appointment.id, { status: "cancelled", cancellation_reason: NO_SHOW_REASON })
              }
              className="rounded-full border border-border px-6 py-3 text-kicker text-muted-foreground transition-silk hover:text-destructive cursor-pointer"
            >
              Faltou
            </button>
          )}
          {!isBlock && (
            <button
              onClick={() =>
                onSave(appointment.id, {
                  status: "cancelled",
                  // Desfaz uma falta marcada por engano; outro motivo (ex.: do paciente) fica.
                  ...(appointment.cancellation_reason === NO_SHOW_REASON
                    ? { cancellation_reason: null }
                    : {}),
                })
              }
              className="rounded-full border border-border px-6 py-3 text-kicker text-muted-foreground transition-silk hover:text-destructive cursor-pointer"
            >
              Desmarcou
            </button>
          )}
          {confirmingDelete ? (
            <div className="flex items-center gap-2 rounded-full border border-rose-500/40 bg-rose-500/10 px-4 py-2">
              <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                Remover da agenda?
              </span>
              <button
                onClick={() => onDelete(appointment.id)}
                className="rounded-full bg-rose-600 px-3.5 py-1 text-xs font-bold text-white hover:bg-rose-700 transition-colors cursor-pointer"
              >
                Sim, remover
              </button>
              <button
                onClick={() => setConfirmingDelete(false)}
                className="rounded-full border border-border bg-card px-3 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                Não
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                if (isBlock) {
                  onDelete(appointment.id);
                } else {
                  setConfirmingDelete(true);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-5 py-3 text-kicker text-rose-700 dark:text-rose-300 transition-silk hover:bg-rose-600 hover:text-white cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isBlock ? "Liberar Bloqueio" : "Remover da Agenda"}</span>
            </button>
          )}
        </div>

        <button
          onClick={onClose}
          className="mt-7 w-full text-center text-sm text-muted-foreground transition-silk hover:text-primary cursor-pointer"
        >
          Fechar
        </button>
      </div>
    </div>
  );
}
