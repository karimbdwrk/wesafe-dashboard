import { describe, expect, it } from "vitest";

import { creditScheduleOf } from "./credit-schedule.ts";

const t = (iso: string) => Date.parse(iso) / 1000;
const sub = (over: Record<string, unknown> = {}) => ({
  status: "active",
  billing_cycle_anchor: t("2027-01-15T09:00:00Z"),
  start_date: t("2027-01-15T09:00:00Z"),
  trial_start: null,
  items: { data: [{ current_period_start: t("2027-03-15T09:00:00Z"), current_period_end: t("2027-04-15T09:00:00Z") }] },
  ...over,
});

describe("calendrier des crédits Premium", () => {
  it("mensuel payé : crédits à chaque facture, période de l'abonnement", () => {
    expect(creditScheduleOf(sub(), "monthly")).toEqual({
      creditMode: "invoice",
      anchor: "2027-01-15T09:00:00.000Z",
      currentPeriodStart: "2027-03-15T09:00:00.000Z",
      currentPeriodEnd: "2027-04-15T09:00:00.000Z",
    });
  });

  it("annuel : mois anniversaires depuis le début de l'abonnement", () => {
    expect(creditScheduleOf(sub(), "yearly")).toMatchObject({
      creditMode: "anniversary",
      anchor: "2027-01-15T09:00:00.000Z",
    });
  });

  it("mois offerts (essai) : mois anniversaires depuis le début de l'offre, pas depuis la fin de l'essai", () => {
    const gift = sub({
      status: "trialing",
      trial_start: t("2027-02-01T12:00:00Z"),
      start_date: t("2027-02-01T12:00:00Z"),
      billing_cycle_anchor: t("2027-05-01T12:00:00Z"),
    });
    expect(creditScheduleOf(gift, "monthly")).toMatchObject({
      creditMode: "anniversary",
      anchor: "2027-02-01T12:00:00.000Z",
    });
  });
});
