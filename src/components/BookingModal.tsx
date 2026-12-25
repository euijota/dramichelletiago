import React, { useState, useEffect, useRef, useCallback } from "react";
import { getOccupiedSlots } from "@/lib/ical-server";
import { saveAppointmentAndNotify } from "@/lib/notify-server";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Calendar as CalendarIcon,
  Send,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
} from "lucide-react";
import { CLINIC, INSURANCE_PLANS, buildTimeSlots, buildGoogleCalendarUrl } from "@/lib/clinic";
import { downloadPatientAppointmentIcs } from "@/lib/patient-ics";
import { formatPhoneInput } from "@/lib/phone-input";
import { holidayFor, type Holiday } from "@/lib/holidays";
import { getRecesses } from "@/lib/recesses-server";
import { recessFor, type RecessPeriod } from "@/lib/recess";
import { Logo } from "@/components/Logo";
import { toast } from "sonner";
import {
  PRIVACY_NOTICE_VERSION,
  generateBookingProtocol,
  isValidBirthDate,
  normalizePatientEmail,
} from "@/lib/booking";
import { isMinorPatient } from "@/lib/patient-guardians";
import { PatientAnamnesisForm } from "@/components/clinical/PatientAnamnesisForm";

interface BookingModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultService?: string;
  inline?: boolean;
}
interface DayItem {
  dateString: string;
  dayName: string;
  dayNumber: string;
  monthName: string;
  fullMonthName: string;
  monthYear: string;
  fullFormatted: string;
  weekday: number;
  /** Feriado (nacional/estadual/municipal/facultativo) — dia bloqueado. */
  holiday?: Holiday;
}

// Rolagem pedida por script ignora o CSS de movimento reduzido; por isso é decidida aqui.
function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

export function BookingModal({
  open,
  onOpenChange,
  defaultService,
  inline = false,
}: BookingModalProps) {
  const [bookingMode, setBookingMode] = useState<"interactive" | "iframe">("interactive");
  const [days, setDays] = useState<DayItem[]>([]);
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [selectedDay, setSelectedDay] = useState<DayItem | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);

  const carouselRef = useRef<HTMLDivElement>(null);
  // Indica se há mais abas de mês fora da área visível (para o degradê de affordance)
  const monthTabsRef = useRef<HTMLDivElement>(null);
  const [monthTabsOverflow, setMonthTabsOverflow] = useState({ left: false, right: false });
  const updateMonthTabsOverflow = useCallback(() => {
    const el = monthTabsRef.current;
    if (!el) return;
    setMonthTabsOverflow({
      left: el.scrollLeft > 4,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    updateMonthTabsOverflow();
    const el = monthTabsRef.current;
    if (!el) return;
    el.addEventListener("scroll", updateMonthTabsOverflow, { passive: true });
    window.addEventListener("resize", updateMonthTabsOverflow);
    return () => {
      el.removeEventListener("scroll", updateMonthTabsOverflow);
      window.removeEventListener("resize", updateMonthTabsOverflow);
    };
  }, [availableMonths, updateMonthTabsOverflow]);

  // Após a busca automática (ou troca manual de mês), mantenha a aba ativa visível.
  useEffect(() => {
    const container = monthTabsRef.current;
    const active = container?.querySelector<HTMLElement>('button[aria-pressed="true"]');
    if (!container || !active) return;
    const containerRect = container.getBoundingClientRect();
    const buttonRect = active.getBoundingClientRect();
    if (buttonRect.left >= containerRect.left && buttonRect.right <= containerRect.right) return;
    container.scrollTo({
      left:
        container.scrollLeft +
        buttonRect.left -
        containerRect.left -
        (container.clientWidth - active.clientWidth) / 2,
      behavior: scrollBehavior(),
    });
  }, [selectedMonth, availableMonths]);

  // Form State
  const [patientName, setPatientName] = useState("");
  const [patientPhone, setPatientPhone] = useState("");
  const [patientEmail, setPatientEmail] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const isMinor = isMinorPatient(birthDate);
  const [attendanceType, setAttendanceType] = useState<"particular" | "convenio">("particular");
  const [healthPlan, setHealthPlan] = useState<string>(INSURANCE_PLANS[0]);
  const [notes, setNotes] = useState("");
  const [lgpdConsent, setLgpdConsent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    protocol: string;
    dateFormatted: string;
    time: string;
    name: string;
    phone: string;
    patientId?: string | null;
    appointmentId?: string | null;
    calendarUid?: string | null;
    serviceName?: string;
    token?: string | null;
  } | null>(null);
  const [showAnamnesisForm, setShowAnamnesisForm] = useState(false);

  // Generates 60 available days (skipping Sundays)
  useEffect(() => {
    const nextDays: DayItem[] = [];
    const monthsSet = new Set<string>();
    const today = new Date();
    const curr = new Date(today);

    const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
    const monthNamesShort = [
      "Jan",
      "Fev",
      "Mar",
      "Abr",
      "Mai",
      "Jun",
      "Jul",
      "Ago",
      "Set",
      "Out",
      "Nov",
      "Dez",
    ];
    const monthNamesFull = [
      "Janeiro",
      "Fevereiro",
      "Março",
      "Abril",
      "Maio",
      "Junho",
      "Julho",
      "Agosto",
      "Setembro",
      "Outubro",
      "Novembro",
      "Dezembro",
    ];

    while (nextDays.length < 60) {
      const weekday = curr.getDay();
      if (weekday !== 0) {
        // Skip Sunday
        const year = curr.getFullYear();
        const monthNum = curr.getMonth();
        const monthStr = String(monthNum + 1).padStart(2, "0");
        const dateNum = String(curr.getDate()).padStart(2, "0");
        const dateString = `${year}-${monthStr}-${dateNum}`;
        const monthYear = `${monthNamesFull[monthNum]} ${year}`;

        monthsSet.add(monthYear);

        nextDays.push({
          dateString,
          dayName: dayNames[weekday],
          dayNumber: dateNum,
          monthName: monthNamesShort[monthNum],
          fullMonthName: monthNamesFull[monthNum],
          monthYear,
          fullFormatted: `${dayNames[weekday]}, ${dateNum} de ${monthNamesFull[monthNum]}`,
          weekday,
          holiday: holidayFor(dateString),
        });
      }
      curr.setDate(curr.getDate() + 1);
    }

    const monthsArr = Array.from(monthsSet);
    setDays(nextDays);
    setAvailableMonths(monthsArr);

    if (monthsArr.length > 0) {
      setSelectedMonth(monthsArr[0]);
    }
    const firstOpenDay = nextDays.find((d) => !d.holiday);
    if (firstOpenDay) {
      setSelectedDay(firstOpenDay);
    } else if (nextDays.length > 0) {
      setSelectedDay(nextDays[0]);
    }
  }, []);

  const filteredDays = days.filter((d) => d.monthYear === selectedMonth);

  // Fetch booked slots from Supabase + iCal, auto-select first available time slot
  // Cache of occupied events by date: { "2026-08-10": ["15:00", "16:00", "17:00"] }
  const [occupiedMap, setOccupiedMap] = useState<Record<string, string[]>>({});
  const [recesses, setRecesses] = useState<RecessPeriod[]>([]);
  const [isFeedLoaded, setIsFeedLoaded] = useState(false);
  const [firstAvailableSuggestion, setFirstAvailableSuggestion] = useState<{
    day: DayItem;
    slot: string;
  } | null>(null);

  // 1. Fetch iCal Feed & Supabase appointments ONCE when modal opens or in inline mode
  useEffect(() => {
    if (!inline && !open) return;

    let isMounted = true;
    setIsLoadingSlots(true);

    async function loadAllOccupied() {
      try {
        const map: Record<string, string[]> = {};

        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const [slots, recessList] = await Promise.all([
          getOccupiedSlots(),
          getRecesses().catch(() => [] as RecessPeriod[]),
        ]);
        if (isMounted) setRecesses(recessList);
        for (const slot of slots) {
          (map[slot.date] ??= []).push(slot.time);
        }

        if (!isMounted) return;

        // Deduplicate slots per date
        const cleanMap: Record<string, string[]> = {};
        Object.keys(map).forEach((dateKey) => {
          cleanMap[dateKey] = Array.from(new Set(map[dateKey]));
        });

        setOccupiedMap(cleanMap);
        setIsFeedLoaded(true);

        // Auto-find the absolute FIRST day & slot available in the entire calendar
        let firstAvailableDay: DayItem | null = null;
        let firstAvailableSlot: string | null = null;

        for (const day of days) {
          const occupiedForDay = cleanMap[day.dateString] || [];
          const isRecess = Boolean(recessFor(day.dateString, recessList));
          const allSlots = day.holiday || isRecess ? [] : buildTimeSlots(day.weekday);
          const isToday = day.dateString === todayIso;

          const avail = allSlots.filter((slot) => {
            if (occupiedForDay.includes(slot)) return false;
            if (isToday) {
              const [slotH, slotM] = slot.split(":").map(Number);
              const slotTime = new Date(
                now.getFullYear(),
                now.getMonth(),
                now.getDate(),
                slotH,
                slotM || 0,
              ).getTime();
              // Regra oficial Clinicorp: Antecedência mínima de 3 horas
              const minNotice = now.getTime() + 3 * 60 * 60 * 1000;
              if (slotTime < minNotice) return false;
            }
            return true;
          });

          if (avail.length > 0) {
            firstAvailableDay = day;
            firstAvailableSlot = avail[0];
            break;
          }
        }

        if (firstAvailableDay && firstAvailableSlot) {
          setFirstAvailableSuggestion({ day: firstAvailableDay, slot: firstAvailableSlot });
          setSelectedMonth(firstAvailableDay.monthYear);
          setSelectedDay(firstAvailableDay);
          setSelectedSlot(firstAvailableSlot);
        }
      } catch (err) {
        console.error("Erro ao carregar agenda:", err);
      } finally {
        if (isMounted) setIsLoadingSlots(false);
      }
    }

    loadAllOccupied();

    return () => {
      isMounted = false;
    };
  }, [open, inline, days]);

  // Auto-scroll day carousel to the active day card when selectedDay changes
  useEffect(() => {
    if (!selectedDay || !carouselRef.current) return;
    const timer = setTimeout(() => {
      const activeBtn = carouselRef.current?.querySelector<HTMLElement>('[data-day-active="true"]');
      if (activeBtn && carouselRef.current) {
        const container = carouselRef.current;
        const scrollLeft =
          activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.clientWidth / 2;
        container.scrollTo({ left: Math.max(0, scrollLeft), behavior: scrollBehavior() });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [selectedDay, selectedMonth]);

  // 2. When feed loads or selectedDay changes, calculate available slots INSTANTLY
  useEffect(() => {
    if (!selectedDay || !isFeedLoaded) return;

    const dateKey = selectedDay.dateString;
    const occupiedForDay = occupiedMap[dateKey] || [];

    // Feriado ou recesso: dia inteiro bloqueado, sem horários disponíveis.
    const allSlots =
      selectedDay.holiday || recessFor(dateKey, recesses)
        ? []
        : buildTimeSlots(selectedDay.weekday);
    const now = new Date();
    const year = now.getFullYear();
    const monthStr = String(now.getMonth() + 1).padStart(2, "0");
    const dateNum = String(now.getDate()).padStart(2, "0");
    const todayIso = `${year}-${monthStr}-${dateNum}`;
    const isToday = selectedDay.dateString === todayIso;
    const minNotice = now.getTime() + 3 * 60 * 60 * 1000;

    const blockedSet = new Set(occupiedForDay);
    const availableSlots = allSlots.filter((slot) => {
      if (blockedSet.has(slot)) return false;
      if (isToday) {
        const [slotH, slotM] = slot.split(":").map(Number);
        const slotTime = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          slotH,
          slotM || 0,
        ).getTime();
        if (slotTime < minNotice) {
          blockedSet.add(slot);
          return false;
        }
      }
      return true;
    });

    setBookedSlots(Array.from(blockedSet));

    if (availableSlots.length > 0) {
      setSelectedSlot(availableSlots[0]);
    } else {
      setSelectedSlot(null);
    }
  }, [selectedDay, isFeedLoaded, occupiedMap, recesses]);

  const availableTimeSlots = selectedDay
    ? selectedDay.holiday || recessFor(selectedDay.dateString, recesses)
      ? []
      : buildTimeSlots(selectedDay.weekday)
    : [];

  function scrollCarousel(direction: "left" | "right") {
    if (carouselRef.current) {
      const scrollAmount = direction === "left" ? -240 : 240;
      carouselRef.current.scrollBy({ left: scrollAmount, behavior: scrollBehavior() });
    }
  }

  function handlePhoneChange(e: React.ChangeEvent<HTMLInputElement>) {
    setPatientPhone(formatPhoneInput(e.target.value));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!selectedDay || !selectedSlot) {
      toast.error("Por favor, selecione a data e o horário desejado.");
      return;
    }
    if (!patientName.trim() || !patientPhone.trim()) {
      toast.error("Por favor, preencha seu nome e telefone de contato.");
      return;
    }
    if (!isValidBirthDate(birthDate)) {
      toast.error("Confira a data de nascimento do paciente.");
      return;
    }
    if (isMinor && guardianName.trim().length < 3) {
      toast.error("Para menor de 18 anos, informe o nome do responsável legal.");
      return;
    }
    if (!lgpdConsent) {
      toast.error("Confirme que leu a Política de Privacidade para continuar.");
      return;
    }

    setIsSubmitting(true);
    const protocol = generateBookingProtocol();
    const trimmedPlan = healthPlan.trim();
    const serviceName =
      defaultService ||
      (attendanceType === "convenio"
        ? trimmedPlan
          ? `Plano: ${trimmedPlan}`
          : "Consulta Odontológica (Convênio)"
        : "Consulta Odontológica (Particular)");

    const formattedTime = selectedSlot.length === 5 ? `${selectedSlot}:00` : selectedSlot;
    const notesText = notes.trim() ? `[${protocol}] ${notes.trim()}` : `[${protocol}]`;

    try {
      // Server function: tenta salvar no banco e envia e-mail de notificação
      const result = await saveAppointmentAndNotify({
        data: {
          protocol,
          appointmentDate: selectedDay.dateString,
          appointmentTime: formattedTime,
          patientName: patientName.trim(),
          patientBirthDate: birthDate,
          guardianName: isMinor ? guardianName.trim() : null,
          patientPhone: patientPhone.trim(),
          patientEmail: normalizePatientEmail(patientEmail),
          serviceName,
          notes: notesText,
          privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        },
      });

      if (!result.success) {
        throw new Error("Falha ao processar agendamento");
      }

      const confirmed = {
        protocol,
        dateFormatted: selectedDay.fullFormatted,
        time: selectedSlot,
        name: patientName.trim(),
        phone: patientPhone.trim(),
        patientId: (result as any).patientId || null,
        appointmentId: (result as any).appointmentId || null,
        calendarUid: (result as any).calendarUid || null,
        serviceName,
        token: (result as any).anamnesisToken || null,
      };
      setConfirmedBooking(confirmed);
      toast.success("Solicitação de agendamento realizada com sucesso!");
      setIsSubmitting(false);
      // Nota: o popup automático wa.me foi removido — navegadores mobile
      // bloqueiam window.open após await (fora do gesto direto do usuário).
      // A recepção é notificada pelo Google Calendar + e-mail clínico
      // (server-side) e o paciente tem o botão "Enviar Confirmação pelo
      // WhatsApp" na tela seguinte.
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro desconhecido";
      console.error("Booking error:", msg);
      toast.error(
        msg.includes("horário") ? msg : "Erro ao agendar. Tente novamente ou use o WhatsApp.",
      );
      setIsSubmitting(false);
    }
  }

  function handleReset() {
    setConfirmedBooking(null);
    setShowAnamnesisForm(false);
    setSelectedSlot(null);
    setPatientName("");
    setPatientPhone("");
    setPatientEmail("");
    setBirthDate("");
    setGuardianName("");
    setNotes("");
    setLgpdConsent(false);
    if (onOpenChange) onOpenChange(false);
  }

  const waMessage = confirmedBooking
    ? encodeURIComponent(
        `Olá Drª Michelle, gostaria de confirmar minha solicitação de agendamento:\n\n` +
          `📌 Protocolo: ${confirmedBooking.protocol}\n` +
          `📅 Data/Hora: ${confirmedBooking.dateFormatted} às ${confirmedBooking.time}\n` +
          `👤 Paciente: ${confirmedBooking.name}\n` +
          (isMinor ? `👤 Responsável: ${guardianName.trim()}\n` : "") +
          `📞 Telefone: ${confirmedBooking.phone}\n` +
          `💳 Atendimento: ${attendanceType === "convenio" ? healthPlan : "Particular"}\n` +
          `📋 Ficha Pré-Atendimento: ${
            confirmedBooking.token
              ? `https://dramichelletiago.com.br/anamnese?token=${confirmedBooking.token}&protocolo=${confirmedBooking.protocol}`
              : `https://dramichelletiago.com.br/anamnese?protocolo=${confirmedBooking.protocol}`
          }`,
      )
    : "";

  const cardContent = (
    <>
      {/* No /agendar a página já traz logo, CRO e endereço; o banner fica só no modal. */}
      {inline ? (
        <h2 className="sr-only">Agendamento Dra. Michelle Barbosa Tiago</h2>
      ) : (
        <div className="flex flex-col items-center justify-center bg-primary px-6 py-6 text-center">
          <Logo onWine className="h-11 w-auto max-w-[320px]" />
          <DialogTitle className="sr-only">Agendamento Dra. Michelle Barbosa Tiago</DialogTitle>
          <DialogDescription className="mt-2 text-xs text-primary-foreground/80">
            CRO-AP 596 · Macapá
          </DialogDescription>
        </div>
      )}

      {/* Confirmation Screen */}
      {confirmedBooking ? (
        showAnamnesisForm ? (
          <div className={`p-6 space-y-4 ${inline ? "" : "max-h-[78vh] overflow-y-auto"}`}>
            <div className="flex items-center justify-between pb-3 border-b border-border">
              <div className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5 text-primary" />
                <h3 className="font-display text-lg font-bold text-foreground">
                  Ficha de Pré-Atendimento Online
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAnamnesisForm(false)}
                className="text-xs text-muted-foreground cursor-pointer"
              >
                Voltar
              </Button>
            </div>
            <PatientAnamnesisForm
              token={confirmedBooking.token}
              patientId={confirmedBooking.patientId}
              appointmentId={confirmedBooking.appointmentId}
              protocol={confirmedBooking.protocol}
              patientName={confirmedBooking.name}
              patientPhone={confirmedBooking.phone}
              onCancel={() => setShowAnamnesisForm(false)}
              inline={true}
            />
          </div>
        ) : (
          <div className="p-8 text-center space-y-6">
            <div className="mx-auto w-16 h-16 bg-accent text-primary rounded-full flex items-center justify-center text-3xl">
              <CheckCircle2 className="w-10 h-10 text-primary" />
            </div>

            <div>
              <h3 className="font-display text-2xl text-foreground font-medium">
                Sua solicitação foi registrada
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                Guarde o seu código de protocolo:
              </p>
              <div className="inline-block bg-muted text-foreground font-mono font-bold text-lg px-4 py-2 rounded-lg mt-3 border border-border">
                {confirmedBooking.protocol}
              </div>
            </div>

            <div className="bg-accent/40 p-4 rounded-lg border border-border text-sm text-foreground space-y-1">
              <p className="font-semibold text-primary">Consulta marcada para:</p>
              <p className="text-base font-medium">
                {confirmedBooking.dateFormatted} às {confirmedBooking.time}
              </p>
            </div>

            {/* Card Destaque: Ficha de Pré-Atendimento (Anamnese) */}
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-5 text-left space-y-3">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <ClipboardList className="h-4 w-4" />
                <span>Ficha de Saúde Pré-Atendimento (Anamnese)</span>
              </div>
              <p className="text-xs text-foreground/80 leading-relaxed">
                Adiantar suas respostas economiza tempo na sua consulta e permite que a Dra.
                Michelle planeje o atendimento ideal com base no seu histórico médico.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <Button
                  onClick={() => setShowAnamnesisForm(true)}
                  className="flex-1 bg-primary hover:bg-primary-deep text-white rounded-full py-5 text-xs font-bold gap-2 cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4" /> Preencher Ficha Agora (2 min)
                </Button>
                <a
                  href={
                    confirmedBooking.token
                      ? `https://dramichelletiago.com.br/anamnese?token=${confirmedBooking.token}&protocolo=${confirmedBooking.protocol}`
                      : `https://dramichelletiago.com.br/anamnese?protocolo=${confirmedBooking.protocol}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center rounded-full border border-border bg-background px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted text-center"
                >
                  Abrir link direto
                </a>
              </div>
            </div>

            <Button
              onClick={() =>
                window.open(`https://wa.me/${CLINIC.whatsapp}?text=${waMessage}`, "_blank")
              }
              className="w-full bg-primary hover:bg-primary-deep text-primary-foreground rounded-full py-6 text-base font-bold transition-silk gap-2"
            >
              <Send className="w-5 h-5" /> Enviar Confirmação pelo WhatsApp
            </Button>

            {selectedDay && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const gUrl = buildGoogleCalendarUrl(
                      `Consulta Odontológica - Dra. Michelle Tiago (${confirmedBooking.name})`,
                      selectedDay.dateString,
                      confirmedBooking.time,
                      `Agendamento para ${confirmedBooking.name} (${confirmedBooking.phone}). Protocolo: ${confirmedBooking.protocol}`,
                    );
                    window.open(gUrl, "_blank");
                  }}
                  className="w-full min-h-11 rounded-full py-5 text-xs sm:text-sm font-semibold gap-2 border-border"
                >
                  <CalendarIcon className="w-4 h-4 text-primary" /> Google Agenda
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    downloadPatientAppointmentIcs({
                      calendarUid: confirmedBooking.calendarUid,
                      date: selectedDay.dateString,
                      time: confirmedBooking.time,
                      serviceName: confirmedBooking.serviceName,
                      protocol: confirmedBooking.protocol,
                      status: "TENTATIVE",
                      sequence: 0,
                    });
                    toast.success("Convite de calendário (.ics) baixado.");
                  }}
                  className="w-full min-h-11 rounded-full py-5 text-xs sm:text-sm font-semibold gap-2 border-border"
                >
                  <Download className="w-4 h-4 text-primary" /> Baixar convite (.ics)
                </Button>
              </div>
            )}

            <Button variant="outline" onClick={handleReset} className="rounded-full w-full">
              Concluir
            </Button>
          </div>
        )
      ) : (
        /* Main Step: Interactive Calendar */
        <div className={`p-6 space-y-5 ${inline ? "" : "max-h-[78vh] overflow-y-auto"}`}>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Primeiro horário livre da agenda. O espaço fica reservado durante a busca. */}
            {!firstAvailableSuggestion &&
              !isFeedLoaded &&
              (isLoadingSlots || days.length === 0) && (
                <p className="min-h-[3.8rem] border-b border-border pb-4 text-sm text-muted-foreground sm:min-h-[2.6rem]">
                  Procurando o primeiro horário livre...
                </p>
              )}
            {firstAvailableSuggestion && (
              <div className="flex min-h-[3.8rem] flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-4 text-sm sm:min-h-[2.6rem]">
                <p className="text-foreground">
                  Primeiro horário livre:{" "}
                  <strong className="font-semibold">
                    {firstAvailableSuggestion.day.fullFormatted} às {firstAvailableSuggestion.slot}
                  </strong>
                </p>
                {(selectedDay?.dateString !== firstAvailableSuggestion.day.dateString ||
                  selectedSlot !== firstAvailableSuggestion.slot) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMonth(firstAvailableSuggestion.day.monthYear);
                      setSelectedDay(firstAvailableSuggestion.day);
                      setSelectedSlot(firstAvailableSuggestion.slot);
                    }}
                    className="min-h-11 cursor-pointer font-semibold text-primary underline underline-offset-4 hover:text-primary-deep"
                  >
                    Voltar para esse horário
                  </button>
                )}
              </div>
            )}

            {/* Month Tabs & Day Carousel */}
            <div className="space-y-3">
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h3 className="shrink-0 font-display text-lg text-foreground">
                  1. Data da consulta
                </h3>
                <div className="relative min-w-0 max-w-full">
                  {monthTabsOverflow.left && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 rounded-l-lg bg-gradient-to-r from-background to-transparent"
                    />
                  )}
                  {monthTabsOverflow.right && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 rounded-r-lg bg-gradient-to-l from-background to-transparent"
                    />
                  )}
                  <div
                    ref={monthTabsRef}
                    className="flex min-h-11 gap-1.5 bg-muted/60 p-1 rounded-lg border border-border overflow-x-auto scrollbar-none max-w-full"
                  >
                    {availableMonths.map((month) => {
                      const isSelected = selectedMonth === month;
                      return (
                        <button
                          key={month}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            setSelectedMonth(month);
                            const firstDayOfMonth =
                              days.find(
                                (d) =>
                                  d.monthYear === month &&
                                  !d.holiday &&
                                  !recessFor(d.dateString, recesses),
                              ) ?? days.find((d) => d.monthYear === month);
                            if (firstDayOfMonth) {
                              setSelectedDay(firstDayOfMonth);
                            }
                          }}
                          className={`flex-none min-h-11 min-w-11 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                            isSelected
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {month}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Setas ao lado das datas (computador) ou abaixo (celular), nunca sobre os cartões. */}
              <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-1">
                <button
                  type="button"
                  onClick={() => scrollCarousel("left")}
                  className="group flex h-11 w-11 cursor-pointer items-center justify-center"
                  aria-label="Datas anteriores"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm transition-all group-hover:bg-accent">
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>

                <div
                  ref={carouselRef}
                  className="relative order-first col-span-3 flex min-h-28 min-w-0 gap-2.5 overflow-x-auto px-1 py-1 scrollbar-none scroll-smooth motion-reduce:scroll-auto sm:order-none sm:col-span-1"
                >
                  {filteredDays.map((day) => {
                    const isActive = selectedDay?.dateString === day.dateString;
                    const recess = recessFor(day.dateString, recesses);
                    const isHoliday = Boolean(day.holiday);
                    const isBlockedDay = isHoliday || Boolean(recess);
                    return (
                      <button
                        key={day.dateString}
                        type="button"
                        data-day-active={isActive ? "true" : "false"}
                        data-date={day.dateString}
                        aria-pressed={isActive}
                        disabled={isBlockedDay}
                        title={
                          recess
                            ? `${recess.name} (recesso): dia sem atendimento`
                            : day.holiday
                              ? `${day.holiday.name}: dia sem atendimento`
                              : day.fullFormatted
                        }
                        onClick={() => {
                          setSelectedDay(day);
                          setSelectedSlot(null);
                        }}
                        className={`flex-none w-20 py-3 px-2 rounded-lg text-center border transition-silk ${
                          isBlockedDay
                            ? "bg-muted/60 border-dashed border-border text-muted-foreground cursor-not-allowed line-through opacity-70"
                            : isActive
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card hover:bg-accent border-border text-foreground"
                        }`}
                      >
                        <div className="text-[11px] font-bold uppercase opacity-80">
                          {day.dayName}
                        </div>
                        <div className="text-xl font-extrabold my-0.5">{day.dayNumber}</div>
                        <div className="text-[11px] opacity-80">
                          {recess ? "Recesso" : isHoliday ? "Feriado" : day.monthName}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="text-center text-[11px] text-muted-foreground sm:hidden">
                  Arraste para ver mais datas
                </p>

                <button
                  type="button"
                  onClick={() => scrollCarousel("right")}
                  className="group flex h-11 w-11 cursor-pointer items-center justify-center"
                  aria-label="Próximas datas"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm transition-all group-hover:bg-accent">
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </div>

            {/* Time Slots */}
            <div>
              <h3 className="mb-3 font-display text-lg text-foreground">
                2. Horário{selectedDay ? ` · ${selectedDay.fullFormatted}` : ""}
              </h3>

              <p role="status" className="sr-only">
                {isLoadingSlots ? "Verificando disponibilidade de horários..." : ""}
              </p>

              {isLoadingSlots ? (
                <div className="flex min-h-12 items-center justify-center text-center text-xs text-muted-foreground animate-pulse">
                  Verificando disponibilidade de horários...
                </div>
              ) : availableTimeSlots.length === 0 ? (
                <div className="flex min-h-12 items-center justify-center text-center text-xs text-muted-foreground">
                  Nenhum horário disponível para este dia.
                </div>
              ) : (
                <div className="grid min-h-12 grid-cols-4 items-start gap-2.5">
                  {availableTimeSlots.map((time) => {
                    const isBooked = bookedSlots.includes(time);
                    const isSelected = selectedSlot === time;
                    return (
                      <button
                        key={time}
                        type="button"
                        disabled={isBooked}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedSlot(time)}
                        className={`min-h-11 py-2.5 px-2 rounded-lg text-sm font-bold border text-center transition-silk ${
                          isBooked
                            ? "bg-muted text-muted-foreground border-border line-through opacity-40 cursor-not-allowed"
                            : isSelected
                              ? "bg-primary text-primary-foreground border-primary"
                              : "bg-card hover:bg-accent border-primary/40 text-primary"
                        }`}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Patient Form Fields */}
            <div className="space-y-4 pt-6 border-t border-border">
              <h3 className="font-display text-lg text-foreground">3. Dados do paciente</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="type" className="text-xs font-semibold">
                    Tipo de Atendimento
                  </Label>
                  <Select
                    value={attendanceType}
                    onValueChange={(v: "particular" | "convenio") => setAttendanceType(v)}
                  >
                    <SelectTrigger id="type" className="min-h-11 rounded-lg">
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="particular" className="min-h-11">
                        Particular
                      </SelectItem>
                      <SelectItem value="convenio" className="min-h-11">
                        Plano de Saúde (Convênio)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {attendanceType === "convenio" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="plan" className="text-xs font-semibold">
                      Convênio
                    </Label>
                    <Select value={healthPlan} onValueChange={setHealthPlan}>
                      <SelectTrigger id="plan" className="min-h-11 rounded-lg">
                        <SelectValue placeholder="Selecione o plano" />
                      </SelectTrigger>
                      <SelectContent>
                        {INSURANCE_PLANS.map((p) => (
                          <SelectItem key={p} value={p} className="min-h-11">
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-xs font-semibold">
                    Nome completo do paciente *
                  </Label>
                  <Input
                    id="name"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Quem vai ser atendido"
                    maxLength={120}
                    className="rounded-lg"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="birthDate" className="text-xs font-semibold">
                    Data de nascimento do paciente *
                  </Label>
                  <Input
                    id="birthDate"
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    min="1900-01-01"
                    max={new Date().toLocaleDateString("en-CA")}
                    className="rounded-lg"
                    required
                  />
                </div>
              </div>

              {isMinor && (
                <div className="space-y-1.5">
                  <Label htmlFor="guardianName" className="text-xs font-semibold">
                    Nome completo do responsável legal *
                  </Label>
                  <Input
                    id="guardianName"
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Mãe, pai ou responsável legal"
                    autoComplete="name"
                    aria-describedby="guardian-hint"
                    minLength={3}
                    maxLength={120}
                    className="rounded-lg"
                    required
                  />
                  <p id="guardian-hint" className="text-[11px] text-muted-foreground">
                    Paciente menor de 18 anos: o agendamento é feito pelo responsável legal. Informe
                    abaixo os contatos do responsável.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="phone" className="text-xs font-semibold">
                    {isMinor ? "Celular / WhatsApp do responsável *" : "Celular / WhatsApp *"}
                  </Label>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={patientPhone}
                    onChange={handlePhoneChange}
                    placeholder="(00) 00000-0000"
                    className="rounded-lg"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-semibold">
                    {isMinor ? "E-mail do responsável (opcional)" : "E-mail (opcional)"}
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    value={patientEmail}
                    onChange={(e) => setPatientEmail(e.target.value)}
                    placeholder="seu@email.com"
                    className="rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-semibold">
                  Observações (opcional)
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: avaliação inicial, prefiro horário pela manhã..."
                  aria-describedby="notes-hint"
                  className="rounded-lg resize-none"
                  rows={2}
                />
                <p id="notes-hint" className="text-[11px] text-muted-foreground">
                  Não informe dados de saúde aqui (doenças, medicamentos, sintomas). Eles são
                  tratados com a Dra. na consulta.
                </p>
              </div>

              {/* LGPD Consent */}
              <div className="space-y-1.5">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="lgpdConsent"
                    checked={lgpdConsent}
                    onChange={(e) => setLgpdConsent(e.target.checked)}
                    required
                    className="mt-1 h-4 w-4 rounded border-primary text-primary focus:ring-primary focus:ring-2"
                  />
                  <Label
                    htmlFor="lgpdConsent"
                    className="text-xs text-foreground/80 leading-relaxed cursor-pointer"
                  >
                    Li e estou ciente de como os dados informados (nome, data de nascimento,
                    telefone, e-mail e, para menores, o nome do responsável) serão usados para o
                    agendamento, os lembretes e o contato por WhatsApp/e-mail, conforme a{" "}
                    <a
                      href="/privacidade"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-primary"
                    >
                      Política de Privacidade
                    </a>
                    .*
                  </Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  * Obrigatório. Seus dados não serão compartilhados com terceiros além dos
                  necessários para o agendamento.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-border flex justify-end gap-3">
              {!inline && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange?.(false)}
                  className="rounded-full"
                >
                  Cancelar
                </Button>
              )}
              <Button
                type="submit"
                disabled={isSubmitting || !selectedSlot}
                className={`bg-primary hover:bg-primary-deep text-primary-foreground rounded-full px-6 py-6 text-base font-bold transition-silk gap-2 ${
                  inline ? "w-full" : ""
                }`}
              >
                {isSubmitting ? "Confirmando Agendamento..." : "Confirmar Agendamento"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );

  if (inline) {
    return <div className="form-card w-full overflow-hidden">{cardContent}</div>;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl rounded-lg p-0 bg-background border border-primary/20 shadow-lg">
        {cardContent}
      </DialogContent>
    </Dialog>
  );
}
