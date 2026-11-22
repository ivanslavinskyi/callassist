import { describe, expect, it } from "vitest";
import type { LiveAppointmentCandidate, NativeAppointmentExecutionAuthorization } from "@callassist/contracts";
import { nativeAuthority, nativeProposal } from "../test-helpers/native-appointment";
import { toNativeAppointmentProposal, validateLiveAppointment } from "./live-appointment-authorization";

const now = new Date("2099-08-01T00:00:00Z");
const candidate: LiveAppointmentCandidate = {
  operation: "book", alternativeId: "preferred", date: nativeProposal.date,
  startTime: nativeProposal.startTime, timeZone: "Europe/Zurich", existingAppointment: null,
  totalPrice: { kind: "unknown" }, durationMinutes: null, requiresUnapprovedTerms: false,
};
const check = (authority: NativeAppointmentExecutionAuthorization = nativeAuthority, input: unknown = candidate, at = now) =>
  validateLiveAppointment(authority, input, at);
const broadAuthority = (): NativeAppointmentExecutionAuthorization => ({ ...structuredClone(nativeAuthority), alternatives: [{
  id: "preferred", selection: "first_matching", requirements: [], rules: [{
    startDate: "2025-01-01", endDate: null, weekdays: [], excludedWeekdays: [], excludedDates: [], startTime: "00:00", endTime: "23:59",
  }],
}] });

describe("Live mechanical appointment permission", () => {
  it("binds a future candidate and trusted validation time without fabricating price or evidence", () => {
    expect(check()).toMatchObject({ ok: true, startsAt: "2099-09-16T13:00:00.000Z",
      validatedAt: now.toISOString(), candidate: { totalPrice: { kind: "unknown" } },
      proposal: { totalPrice: null, termsQuote: null, requirements: [], selectionEvidence: null } });
  });

  it("does not rejudge semantic requirements, alternative order or earliest meaning through quotations", () => {
    const authority = structuredClone(nativeAuthority);
    authority.requirements = [{ id: "practitioner", description: "With the named practitioner", sourceText: "With the named practitioner" }];
    authority.alternatives.push({ ...structuredClone(authority.alternatives[0]!), id: "fallback", selection: "earliest_available",
      requirements: [{ id: "access", description: "Only if accessible", sourceText: "Only if accessible" }] });
    expect(check(authority, { ...candidate, alternativeId: "fallback" }).ok).toBe(true);
    // This is permission under mechanical bounds, not a claim that Live's
    // interpretation of these still-visible approved prerequisites is correct.
  });

  it.each([
    [{ operation: "cancel" }, "operation_mismatch"],
    [{ timeZone: "Europe/London" }, "time_zone_mismatch"],
    [{ requiresUnapprovedTerms: true }, "unapproved_terms"],
    [{ startTime: "18:00" }, "outside_authorized_window"],
    [{ alternativeId: "made_up" }, "invalid_alternative_id"],
    [{ existingAppointment: { date: candidate.date, startTime: candidate.startTime, reference: null } }, "existing_appointment_mismatch"],
  ])("rejects changed approved bounds %j", (patch, reason) => {
    expect(check(nativeAuthority, { ...candidate, ...patch })).toMatchObject({ ok: false, reason });
  });

  it("preserves calendar exclusions and open ranges", () => {
    const authority = broadAuthority();
    expect(check(authority, { ...candidate, date: "2101-09-16" }).ok).toBe(true);
    authority.alternatives[0]!.rules[0]!.excludedDates = [candidate.date];
    expect(check(authority)).toMatchObject({ ok: false, reason: "outside_authorized_window" });
    authority.alternatives[0]!.rules[0]!.excludedDates = [];
    authority.alternatives[0]!.rules[0]!.excludedWeekdays = [new Date(candidate.date).getUTCDay() || 7];
    expect(check(authority)).toMatchObject({ ok: false, reason: "outside_authorized_window" });
  });

  it("requires known total and approved currency when there is a price ceiling", () => {
    const authority = { ...nativeAuthority, limits: { finishBy: null, maxTotalPrice: { amount: 100, currency: "CHF" } } };
    expect(check(authority)).toMatchObject({ ok: false, reason: "price_required" });
    expect(check(authority, { ...candidate, totalPrice: { kind: "free" } }).ok).toBe(true);
    expect(check(authority, { ...candidate, totalPrice: { kind: "amount", amount: 100, currency: "CHF" } }).ok).toBe(true);
    expect(check(authority, { ...candidate, totalPrice: { kind: "amount", amount: 100.01, currency: "CHF" } }))
      .toMatchObject({ ok: false, reason: "price_limit_exceeded" });
    expect(check(authority, { ...candidate, totalPrice: { kind: "amount", amount: 50, currency: "EUR" } }))
      .toMatchObject({ ok: false, reason: "currency_mismatch" });
  });

  it("does not authorize a payment when the plan contains no price allowance", () => {
    expect(check(nativeAuthority, { ...candidate, totalPrice: { kind: "amount", amount: 1, currency: "CHF" } }))
      .toMatchObject({ ok: false, reason: "price_not_authorized" });
    expect(check(nativeAuthority, { ...candidate, totalPrice: { kind: "free" } }).ok).toBe(true);
    expect(check(nativeAuthority, { ...candidate, totalPrice: { kind: "amount", amount: 0, currency: "CHF" } }).ok).toBe(true);
  });

  it.each([
    { kind: "unknown", amount: 50, currency: "CHF" },
    { kind: "free", currency: "CHF" },
    { kind: "amount", amount: "about 50", currency: "CHF" },
    { kind: "amount", amount: 50, currency: "CHF", perHour: true },
    { kind: "amount", amount: Infinity, currency: "CHF" },
    { kind: "amount", amount: -1, currency: "CHF" },
  ])("does not invent normalized terms from incomplete or non-exact data %j", totalPrice => {
    expect(check(nativeAuthority, { ...candidate, totalPrice })).toMatchObject({ ok: false, reason: "invalid_arguments" });
  });

  it("keeps unknown and explicitly free distinct despite historical compatibility projection", () => {
    const free = { ...candidate, totalPrice: { kind: "free" as const } };
    expect(toNativeAppointmentProposal(candidate).totalPrice).toBeNull();
    expect(toNativeAppointmentProposal(free).totalPrice).toBeNull();
    expect(check(nativeAuthority, free)).toMatchObject({ ok: true, candidate: { totalPrice: { kind: "free" } } });
    expect(check()).toMatchObject({ ok: true, candidate: { totalPrice: { kind: "unknown" } } });
  });

  it.each(["confirm_existing", "cancel", "reschedule"] as const)("binds %s to the exact existing date, time and reference", operation => {
    const existingAppointment = { date: candidate.date, startTime: candidate.startTime, reference: "REF-0042" };
    const authority = { ...nativeAuthority, operation, existingAppointment,
      alternatives: operation === "reschedule" ? nativeAuthority.alternatives : [] };
    const input = { ...candidate, operation, existingAppointment,
      alternativeId: operation === "reschedule" ? candidate.alternativeId : null };
    expect(check(authority, input).ok).toBe(true);
    for (const replacement of [null, { ...existingAppointment, reference: "REF-42" },
      { ...existingAppointment, startTime: "16:00" }, { ...existingAppointment, date: "2099-09-17" }]) {
      expect(check(authority, { ...input, existingAppointment: replacement })).toMatchObject({ ok: false, reason: "existing_appointment_mismatch" });
    }
    if (operation !== "reschedule") {
      expect(check(authority, { ...input, startTime: "16:00" })).toMatchObject({ ok: false, reason: "existing_appointment_mismatch" });
    }
  });

  it("validates current trusted time again when the same candidate becomes past", () => {
    const at = new Date("2099-09-16T12:59:59.999Z");
    expect(check(nativeAuthority, candidate, at).ok).toBe(true);
    expect(check(nativeAuthority, candidate, new Date("2099-09-16T13:00:00.000Z")))
      .toMatchObject({ ok: false, reason: "past_time" });
    expect(check(nativeAuthority, candidate, new Date(NaN))).toMatchObject({ ok: false, reason: "invalid_reference_time" });
  });

  it("records historical observations without granting new past-time permission or dropping other bounds", () => {
    const later = new Date("2099-09-17T13:00:00Z");
    expect(validateLiveAppointment(nativeAuthority, candidate, later, "observation").ok).toBe(true);
    expect(validateLiveAppointment(nativeAuthority, candidate, later)).toMatchObject({ ok: false, reason: "past_time" });
    expect(validateLiveAppointment(nativeAuthority, { ...candidate, startTime: "20:00" }, later, "observation"))
      .toMatchObject({ ok: false, reason: "outside_authorized_window" });
    const bounded = { ...nativeAuthority, limits: { finishBy: null, maxTotalPrice: { amount: 100, currency: "CHF" } } };
    expect(validateLiveAppointment(bounded, { ...candidate, totalPrice: { kind: "amount", amount: 120, currency: "CHF" } }, later, "observation"))
      .toMatchObject({ ok: false, reason: "price_limit_exceeded" });
    expect(validateLiveAppointment(broadAuthority(), { ...candidate, date: "2026-10-25", startTime: "02:30" }, later, "observation"))
      .toMatchObject({ ok: false, reason: "ambiguous_local_time" });
  });

  it.each([
    ["2026-03-29", "02:30", "nonexistent_local_time"],
    ["2026-10-25", "02:30", "ambiguous_local_time"],
    ["2025-09-01", "12:00", "past_time"],
    ["2026-02-30", "12:00", "invalid_arguments"],
  ])("rejects invalid/past/DST candidates %s %s", (date, startTime, reason) => {
    expect(check(broadAuthority(), { ...candidate, date, startTime }, new Date("2026-01-01T00:00:00Z")))
      .toMatchObject({ ok: false, reason });
  });

  it("checks finish duration arithmetically with inclusive and exclusive bounds", () => {
    const authority = { ...nativeAuthority, limits: { maxTotalPrice: null,
      finishBy: { time: "16:00", dayOffset: 0, inclusive: true } } };
    expect(check(authority)).toMatchObject({ ok: false, reason: "duration_required" });
    expect(check(authority, { ...candidate, durationMinutes: 60 }).ok).toBe(true);
    expect(check(authority, { ...candidate, durationMinutes: 61 })).toMatchObject({ ok: false, reason: "finish_deadline_exceeded" });
    authority.limits.finishBy.inclusive = false;
    expect(check(authority, { ...candidate, durationMinutes: 60 })).toMatchObject({ ok: false, reason: "finish_deadline_exceeded" });
    expect(check(authority, { ...candidate, durationMinutes: 59 }).ok).toBe(true);
  });

  it("uses elapsed duration across DST and rejects an ambiguous finish deadline", () => {
    const authority = broadAuthority();
    authority.limits.finishBy = { time: "03:30", dayOffset: 0, inclusive: true };
    const input = { ...candidate, date: "2026-03-29", startTime: "01:30", durationMinutes: 60 };
    const at = new Date("2026-01-01T00:00:00Z");
    expect(check(authority, input, at).ok).toBe(true);
    expect(check(authority, { ...input, durationMinutes: 61 }, at)).toMatchObject({ ok: false, reason: "finish_deadline_exceeded" });
    authority.limits.finishBy.time = "02:30";
    expect(check(authority, { ...input, date: "2026-10-25" }, at))
      .toMatchObject({ ok: false, reason: "finish_deadline_ambiguous_or_invalid" });
  });
});
