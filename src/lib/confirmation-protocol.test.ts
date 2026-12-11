import { describe, expect, it } from "vitest";
import {
  CLINIC_MAPS_URL,
  nextAvailableSlot,
  noShowMessage,
  rescheduleMessage,
  touch24hConfirmedMessage,
  touch24hMissedCallMessage,
  touch24hNoReplyMessage,
  touch48hMessage,
  touchDayMessage,
  touchFor,
} from "./confirmation-protocol";

const appt = {
  patient_name: "Maria da Silva",
  appointment_date: "2026-12-14", // segunda
  appointment_time: "15:00:00",
  status: "pending",
  duration_minutes: 60,
};

describe("protocolo de confirmação em 3 toques", () => {
  it("toque 1 é pergunta, com primeiro nome, dia e hora, e o link", () => {
    const m = touch48hMessage(appt, "https://x/confirmar/abc");
    expect(m).toMatch(/^Oi, Maria! Aqui é da equipe da Dra\. Michelle Barbosa Tiago\./);
    expect(m).toContain("segunda-feira, 14/12, às 15:00");
    expect(m).toContain("Posso confirmar sua presença?");
    expect(m).toContain("https://x/confirmar/abc");
    expect(m).not.toMatch(/lembr/i); // o protocolo proíbe "lembrando"
  });

  it("toque 2 muda conforme a resposta", () => {
    expect(touch24hConfirmedMessage(appt)).toContain("dura em torno de 1 hora");
    expect(touch24hConfirmedMessage(appt)).toContain("até amanhã ao meio-dia");
    expect(touch24hConfirmedMessage({ ...appt, appointment_time: "09:00" })).toContain(
      "ainda hoje",
    );
    expect(touch24hNoReplyMessage(appt)).toContain("ficamos preocupados de não ter chegado");
    expect(touch24hMissedCallMessage(appt)).toContain("Tentamos te ligar agora");
  });

  it("toque 3 cumprimenta conforme a hora e manda a localização", () => {
    const morning = new Date(2026, 11, 14, 10, 0);
    const afternoon = new Date(2026, 11, 14, 13, 0);
    expect(touchDayMessage(appt, morning)).toMatch(/^Bom dia, Maria!/);
    expect(touchDayMessage(appt, afternoon)).toMatch(/^Boa tarde, Maria!/);
    expect(touchDayMessage(appt, morning)).toContain(CLINIC_MAPS_URL);
  });

  it("desmarcação oferece o próximo horário; falta acolhe", () => {
    expect(rescheduleMessage("Ana Paula", { date: "2026-12-15", time: "15:00" })).toBe(
      "Oi, Ana! Entendo, imprevistos acontecem. O primeiro horário disponível seria terça-feira, 15/12, às 15:00. Fica bom para você?",
    );
    expect(noShowMessage("Ana", "2026-12-10", "2026-12-11")).toContain("Sentimos sua falta ontem");
    expect(noShowMessage("Ana", "2026-12-01", "2026-12-11")).toContain(
      "na consulta de terça-feira, 01/12",
    );
  });

  it("próximo horário livre pula ocupados, domingo, feriado e recesso", () => {
    // sábado 12/12 → domingo fechado → segunda 14/12 15h ocupada → 16h
    const occupied = new Set(["2026-12-14 15:00"]);
    expect(nextAvailableSlot("2026-12-12", occupied)).toEqual({
      date: "2026-12-14",
      time: "16:00",
    });
    expect(
      nextAvailableSlot("2026-12-12", occupied, [
        { start_date: "2026-12-14", end_date: "2026-12-15" },
      ]),
    ).toEqual({ date: "2026-12-16", time: "09:00" });
    // 24/12 quinta → 25/12 Natal pulado → sábado 26/12 9h
    expect(nextAvailableSlot("2026-12-24", new Set())).toEqual({
      date: "2026-12-26",
      time: "09:00",
    });
  });

  it("toque certo pela distância até a consulta", () => {
    expect(touchFor("2026-12-13", "2026-12-11")).toBe("48h");
    expect(touchFor("2026-12-12", "2026-12-11")).toBe("24h");
    expect(touchFor("2026-12-11", "2026-12-11")).toBe("dia");
    expect(touchFor("2026-12-20", "2026-12-11")).toBeNull();
  });
});
