import { describe, expect, it } from "vitest";

import { capitalizeFirst, capitalizeSentences, formatName } from "./text-case";

describe("mise en forme des champs", () => {
  it("noms : majuscule à chaque mot, caractères interdits retirés", () => {
    expect(formatName("jean-PIERRE d'arc")).toBe("Jean-Pierre D'Arc");
    expect(formatName("élodie 2 martin")).toBe("Élodie  Martin");
  });
  it("nom d'entreprise : seulement la première lettre", () => {
    expect(capitalizeFirst("gSF sécurité")).toBe("GSF sécurité");
    expect(capitalizeFirst("  académie")).toBe("  Académie");
  });
  it("présentation : début de texte, de ligne et de phrase", () => {
    expect(capitalizeSentences("nous sommes à paris. depuis 2010 ! êtes-vous prêt ? oui… merci\nencore")).toBe(
      "Nous sommes à paris. Depuis 2010 ! Êtes-vous prêt ? Oui… Merci\nEncore",
    );
    expect(capitalizeSentences("site web.fr et 3.5 ans")).toBe("Site web.fr et 3.5 ans");
  });
});
