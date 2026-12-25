import { describe, expect, it } from "vitest";
import { unavailablePublicSlots } from "./public-booking-availability";

describe("public booking availability", () => {
  const now = new Date(2026, 11, 25, 10, 0);

  it("marks all public slots when the date is fully booked", () => {
    expect(unavailablePublicSlots("2026-12-28", 1, ["15:00", "16:00", "17:00"], now)).toEqual([
      "15:00",
      "16:00",
      "17:00",
    ]);
  });

  it("leaves remaining slots available on a partly booked date", () => {
    expect(unavailablePublicSlots("2026-12-28", 1, ["15:00"], now)).toEqual(["15:00"]);
  });

  it("preserves the three-hour notice rule on the current date", () => {
    const monday = new Date(2026, 11, 28, 13, 0);
    expect(unavailablePublicSlots("2026-12-28", 1, [], monday)).toEqual(["15:00"]);
    expect(unavailablePublicSlots("2026-12-29", 2, [], monday)).toEqual([]);
  });
});
