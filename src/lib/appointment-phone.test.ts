import { describe, expect, it, vi } from "vitest";
import { syncUpcomingAppointmentPhone } from "./appointment-phone";

function fakeClient(error: Error | null = null) {
  const calls: unknown[][] = [];
  const builder: Record<string, unknown> = {};
  for (const method of ["update", "eq", "in", "gte"]) {
    builder[method] = vi.fn((...args: unknown[]) => {
      calls.push([method, ...args]);
      return method === "gte" ? Promise.resolve({ error }) : builder;
    });
  }
  const from = vi.fn(() => builder);
  return { client: { from } as never, from, calls };
}

describe("syncUpcomingAppointmentPhone", () => {
  it("leva o telefone novo só às consultas abertas e futuras do paciente", async () => {
    const { client, from, calls } = fakeClient();
    await syncUpcomingAppointmentPhone(client, "p1", "96981110000", "96981112222", "2026-12-02");
    expect(from).toHaveBeenCalledWith("appointments");
    expect(calls).toEqual([
      ["update", { patient_phone: "96981112222" }],
      ["eq", "patient_id", "p1"],
      ["in", "status", ["pending", "confirmed"]],
      ["gte", "appointment_date", "2026-12-02"],
    ]);
  });

  it.each([
    ["96981110000", "96981110000"],
    ["96981110000", null],
    ["96981110000", ""],
  ])("não mexe na agenda de %s para %s", async (previous, next) => {
    const { client, from } = fakeClient();
    await syncUpcomingAppointmentPhone(client, "p1", previous, next, "2026-12-02");
    expect(from).not.toHaveBeenCalled();
  });

  it("propaga o erro do banco", async () => {
    const { client } = fakeClient(new Error("sem permissão"));
    await expect(
      syncUpcomingAppointmentPhone(client, "p1", null, "96981112222", "2026-12-02"),
    ).rejects.toThrow("sem permissão");
  });
});
