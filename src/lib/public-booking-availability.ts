import { buildTimeSlots } from "./clinic";

/** Same public availability rule for the calendar, individual slots and automatic selection. */
export function unavailablePublicSlots(
  date: string,
  weekday: number,
  occupied: readonly string[],
  now: Date,
): string[] {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const blocked = new Set(occupied);
  for (const slot of buildTimeSlots(weekday)) {
    if (date !== today) continue;
    const [hours, minutes] = slot.split(":").map(Number);
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
    ).getTime();
    if (start < now.getTime() + 3 * 60 * 60 * 1000) blocked.add(slot);
  }
  return [...blocked];
}
