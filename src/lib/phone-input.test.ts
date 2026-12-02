import { describe, expect, it } from "vitest";
import { formatPhoneInput } from "./phone-input";

describe("formatPhoneInput", () => {
  it.each([
    ["+55 96 98102-2317", "(96) 98102-2317"], // autopreenchimento do celular
    ["5596981022317", "(96) 98102-2317"],
    ["96981022317", "(96) 98102-2317"],
    ["(55) 99123-4567", "(55) 99123-4567"], // DDD 55 (RS) sem DDI
    ["+55 55 99123-4567", "(55) 99123-4567"],
    ["969810223179", "(96) 98102-2317"],
    ["969", "(96) 9"],
    ["9", "(9"],
    ["", ""],
  ])("%s vira %s", (input, expected) => {
    expect(formatPhoneInput(input)).toBe(expected);
  });

  it("aceita o DDI digitado tecla a tecla", () => {
    let value = "";
    for (const key of "+5596981022317") value = formatPhoneInput(value + key);
    expect(value).toBe("(96) 98102-2317");
  });
});
