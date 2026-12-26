import { describe, expect, it } from "vitest";

import { euros, ht, htTtc, ttcOf } from "./format";

describe("affichage des prix", () => {
  it("écrit les montants à la française", () => {
    expect(euros(39)).toBe("39\u00a0€");
    expect(euros(11.99).replace(/\s/g, " ")).toBe("11,99 €");
    expect(euros(1200).replace(/\s/g, " ")).toBe("1 200 €");
  });

  it("met le HT en avant et calcule le TTC", () => {
    expect(ht(6)).toBe("6\u00a0€ HT");
    expect(ttcOf(39).replace(/\s/g, " ")).toBe("46,80 € TTC");
    expect(htTtc(9.99).replace(/\s/g, " ")).toBe("9,99 € HT (11,99 € TTC)");
  });
});
