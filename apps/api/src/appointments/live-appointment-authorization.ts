import {
  liveAppointmentCandidateSchema,
  nativeAppointmentRuleContains,
  type LiveAppointmentCandidate,
  type NativeAppointmentExecutionAuthorization,
  type NativeAppointmentProposal,
} from "@callassist/contracts";
import { evaluateAppointmentCalendar } from "./appointment-calendar";
import type { NativeProposalFailure } from "./native-appointment-authorization";

export type LiveAppointmentCheck = {
  ok: true;
  candidate: LiveAppointmentCandidate;
  proposal: NativeAppointmentProposal;
  startsAt: string;
  validatedAt: string;
} | NativeProposalFailure;

/** Compatibility projection only. The candidate retains unknown/free/amount;
 * null in the historical proposal must never be read as proof that a service is free.
 * Semantic matching belongs to Live, not to independent boolean/quotation gates. */
export function toNativeAppointmentProposal(candidate: LiveAppointmentCandidate): NativeAppointmentProposal {
  return {
    operation: candidate.operation,
    alternativeId: candidate.alternativeId,
    date: candidate.date,
    startTime: candidate.startTime,
    timeZone: candidate.timeZone,
    serviceMatches: true,
    recipientMatches: true,
    requiresUnapprovedTerms: candidate.requiresUnapprovedTerms,
    totalPrice: candidate.totalPrice.kind === "amount"
      ? { amount: candidate.totalPrice.amount, currency: candidate.totalPrice.currency } : null,
    durationMinutes: candidate.durationMinutes,
    termsQuote: null,
    requirements: [],
    unavailableAlternatives: [],
    selectionEvidence: null,
  };
}

/** Checks normalized facts against immutable approved limits. This neither checks
 * availability nor independently verifies Live's interpretation of the conversation.
 * `now` and purpose come from the host, never tool arguments. Recording a historical
 * observation does not require its slot to remain in the future at storage time,
 * and does not grant retroactive permission to make a commitment. */
export function validateLiveAppointment(
  authority: NativeAppointmentExecutionAuthorization,
  input: unknown,
  now: Date,
  purpose: "permission" | "observation" = "permission",
): LiveAppointmentCheck {
  const no = (reason: string, field: string, category: "arguments" | "authority" = "authority"): NativeProposalFailure => ({
    ok: false,
    reason,
    validation: { category, field },
    instruction: category === "arguments"
      ? "Correct the structured candidate from known facts. This is an internal argument problem, not missing recipient confirmation."
      : "This candidate does not establish the approved mechanical limits. Do not make a dependent commitment outside those limits. Preserve any observed result separately.",
  });
  const parsed = liveAppointmentCandidateSchema.safeParse(input);
  if (!parsed.success) return no("invalid_arguments", "candidate", "arguments");
  if (!Number.isFinite(now.getTime())) return no("invalid_reference_time", "referenceAt");
  const candidate = parsed.data;
  if (candidate.operation !== authority.operation) return no("operation_mismatch", "operation");
  if (candidate.timeZone !== authority.timeZone) return no("time_zone_mismatch", "timeZone");
  if (candidate.requiresUnapprovedTerms) return no("unapproved_terms", "requiresUnapprovedTerms");

  const existing = authority.existingAppointment;
  const suppliedExisting = candidate.existingAppointment;
  if (authority.operation === "book") {
    if (suppliedExisting !== null) return no("existing_appointment_mismatch", "existingAppointment");
  } else if (!existing || !suppliedExisting || existing.date !== suppliedExisting.date ||
      existing.startTime !== suppliedExisting.startTime || existing.reference !== suppliedExisting.reference) {
    return no("existing_appointment_mismatch", "existingAppointment");
  }

  if (authority.operation === "book" || authority.operation === "reschedule") {
    const alternative = authority.alternatives.find(item => item.id === candidate.alternativeId);
    if (!alternative) return no("invalid_alternative_id", "alternativeId", "arguments");
    if (!alternative.rules.some(rule => nativeAppointmentRuleContains(rule, candidate.date, candidate.startTime))) {
      return no("outside_authorized_window", "date/startTime");
    }
  } else if (candidate.alternativeId !== null || !existing ||
      candidate.date !== existing.date || candidate.startTime !== existing.startTime) {
    return no("existing_appointment_mismatch", "date/startTime");
  }

  const price = candidate.totalPrice;
  const ceiling = authority.limits.maxTotalPrice;
  if (ceiling) {
    if (price.kind === "unknown") return no("price_required", "totalPrice");
    if (price.kind === "amount" && price.currency !== ceiling.currency) return no("currency_mismatch", "totalPrice.currency");
    if (price.kind === "amount" && price.amount > ceiling.amount) return no("price_limit_exceeded", "totalPrice.amount");
  } else if (price.kind === "amount" && price.amount > 0) {
    return no("price_not_authorized", "totalPrice");
  }
  // Unknown price remains unknown. In a task without a price limit it does not
  // invent a fee or require a cost question; new financial terms remain forbidden.
  const calendar = evaluateAppointmentCalendar({
    authorization: {
      operation: "book", serviceDescription: authority.serviceDescription,
      providerScope: "called_recipient", timeZone: authority.timeZone,
      windows: [{ date: candidate.date, startTime: candidate.startTime, endTime: candidate.startTime }],
      selection: "first_matching", maxAppointments: 1, financialPolicy: "no_new_financial_terms",
    },
    candidate,
    referenceAt: now.toISOString(),
  });
  if (!calendar.startsAt || purpose === "permission" && calendar.pastAtReference !== false) {
    return no(calendar.pastAtReference ? "past_time" : calendar.reason, "date/startTime");
  }

  const finishBy = authority.limits.finishBy;
  if (finishBy) {
    if (candidate.durationMinutes === null) return no("duration_required", "durationMinutes");
    const deadlineDate = new Date(Date.parse(`${candidate.date}T00:00:00Z`) + finishBy.dayOffset * 86_400_000)
      .toISOString().slice(0, 10);
    const deadline = evaluateAppointmentCalendar({
      authorization: {
        operation: "book", serviceDescription: authority.serviceDescription,
        providerScope: "called_recipient", timeZone: authority.timeZone,
        windows: [{ date: deadlineDate, startTime: finishBy.time, endTime: finishBy.time }],
        selection: "first_matching", maxAppointments: 1, financialPolicy: "no_new_financial_terms",
      },
      candidate: { date: deadlineDate, startTime: finishBy.time, timeZone: authority.timeZone },
      referenceAt: now.toISOString(),
    });
    if (!deadline.startsAt) return no("finish_deadline_ambiguous_or_invalid", "finishBy");
    const endsAt = Date.parse(calendar.startsAt) + candidate.durationMinutes * 60_000;
    const boundary = Date.parse(deadline.startsAt);
    if (finishBy.inclusive ? endsAt > boundary : endsAt >= boundary) {
      return no("finish_deadline_exceeded", "durationMinutes");
    }
  }
  return { ok: true, candidate, proposal: toNativeAppointmentProposal(candidate),
    startsAt: calendar.startsAt, validatedAt: now.toISOString() };
}
