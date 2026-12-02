import {randomUUID} from "node:crypto";
import {describe, expect, it, vi} from "vitest";
import {callAssessmentDecisionSchema, callSummaryPayloadSchema, summarySourceContextSchema, type CallSummaryPayload, type CallTextArtifact, type SummarySourceContext} from "@callassist/contracts";
import {nativeAuthority} from "../test-helpers/native-appointment";
import {textPayloadHash} from "../storage/call-text-repository";
import {OpenAITextProcessor} from "./openai-text-processor";
import {nativeSummaryInstructions} from "./native-summary";
import {assertSummaryArtifactOutput, composeCalendarSummary} from "./summary-calendar";
import {providerTextInput, textOutputJsonSchema, validateTextProcessingOutput} from "./text-validation";
import type {TextProcessingInput} from "./text-processor";

const version = "summary-v11:grounded-v3:text-processing-v2:openai:test";
function fixture() {
  const authority = structuredClone(nativeAuthority);
  authority.operation = "reschedule";
  authority.existingAppointment = {date: "2099-08-20", startTime: "10:30", reference: null};
  const context = summarySourceContextSchema.parse({
    version: 2, callAttemptId: randomUUID(), compilationId: randomUUID(), compilationSnapshotHash: "a".repeat(64),
    transcriptRevisionId: randomUUID(), transcriptSourceHash: "b".repeat(64), callCreatedAt: "2099-08-01T08:00:00.000Z",
    callConnectedAt: null, callEndedAt: null, approvedAt: null, representedPerson: "Nina Example",
    appointmentAuthorization: null, actionEvidence: null, nativeAppointmentAuthorization: authority, nativeAppointmentAction: null
  }) as Extract<SummarySourceContext,{version:2}>;
  const input: Extract<TextProcessingInput,{kind:"call_summary"}> = {
    kind: "call_summary", targetLanguage: "en", nativeFormat: "native-summary-v3", sourceContext: context,
    assessmentBasis: "conversation", narrativeValidation: "references", appointmentResultBasis: "observed", assessmentMode: "evaluate",
    context: {objective: "Confirm the existing appointment. Reschedule only if the existing booking is incorrect.", taskType: "appointment_coordination", recipient: "Clinic", representedPerson: "Nina Example"},
    checks: [{id: "goal", text: "Confirm the existing appointment; replace it only if incorrect."}],
    segments: [
      {id: "request", role: "assistant", text: "Is Nina Example's appointment on 20 August 2099 at 10:30 correctly booked?", startSeconds: 0, endSeconds: 5},
      {id: "answer", role: "recipient", text: "Yes, that existing appointment is correct.", startSeconds: 6, endSeconds: 8}
    ]
  };
  const payload: CallSummaryPayload = {
    schemaVersion: 3, overview: [{label: "Result", text: "The existing appointment was confirmed; no change was needed.", findingIds: ["goal"]}],
    findings: [{id: "goal", label: "Existing appointment", text: "The recipient confirmed the existing booking. Rescheduling was not required.", certainty: "reported", sourceSegmentIds: ["request", "answer"]}],
    nextSteps: [], unresolved: [], unresolvedDetails: [],
    assessment: {conversation: {status: "confirmed", category: "task_answer", questionSegmentId: "request", answerSegmentId: "answer", answerQuote: ""}, goal: {status: "achieved", sourceSegmentIds: ["answer"]}, criteria: []},
    appointmentExtraction: {candidates: [{id: "existing", date: "2099-08-20", startTime: "10:30", timeZone: "Europe/Zurich", zoneSource: "approved_plan", status: "reported_confirmed", supersedes: [], sourceSegmentIds: ["request", "answer"]}], conditions: [],
      nativeOutcome: {operation: "confirm_existing", disposition: "confirmed", candidateId: "existing", previousAppointmentReleased: null, sourceSegmentIds: ["request", "answer"]}}
  };
  return {authority: context.nativeAppointmentAuthorization!, context, input, payload};
}
const validate = (f: ReturnType<typeof fixture>) => callSummaryPayloadSchema.parse(validateTextProcessingOutput(f.input, f.payload));
const project = (f: ReturnType<typeof fixture>) => composeCalendarSummary(validate(f), f.context, "en", version);
function replacement(f: ReturnType<typeof fixture>) {
  Object.assign(f.payload.appointmentExtraction!.candidates[0]!, {id: "new", date: "2099-09-16", startTime: "15:00"});
  Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {operation: "reschedule", candidateId: "new", previousAppointmentReleased: true});
  f.input.segments[1]!.text = "The old appointment is replaced by 16 September at 15:00.";
}

describe("v11 observed appointment outcomes", () => {
  it("publishes an unchanged confirmed slot independently of fallback permission, including immutable publication", () => {
    const f = fixture(), result = project(f);
    expect(result).toMatchObject({assessment: {goal: {status: "achieved"}}, appointmentResult: {operation: "confirm_existing", date: "2099-08-20", startTime: "10:30", status: "confirmed"}, calendar: {eligibility: "within"}});
    expect(f.authority.operation).toBe("reschedule");
    expect(composeCalendarSummary(result, f.context, "en", version)).toEqual(result);
    expect(() => assertSummaryArtifactOutput({kind: "call_summary", generatorVersion: version, sourceContext: f.context, contextHash: textPayloadHash(f.context), compilationId: f.context.compilationId, transcriptRevisionId: f.context.transcriptRevisionId, sourceHash: f.context.transcriptSourceHash, targetLanguage: "en"} as CallTextArtifact, result)).not.toThrow();
  });
  it("accepts a no-change observation alongside a recipient-confirmed exact existing slot", () => {
    const f = fixture();
    Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {operation: "reschedule", disposition: "not_required", candidateId: null});
    expect(project(f)).toMatchObject({assessment: {goal: {status: "achieved"}}, appointmentResult: {operation: "confirm_existing", status: "confirmed"}});
  });
  it("preserves the no-action branch without inventing an appointment card", () => {
    const f = fixture();
    f.payload.appointmentExtraction!.candidates = [];
    Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {operation: "reschedule", disposition: "not_required", candidateId: null});
    expect(project(f).assessment?.goal.status).toBe("achieved");
    expect(project(f).appointmentResult).toBeUndefined();
  });
  it("retains actual replacement confirmation and bounds", () => {
    const f = fixture(); replacement(f);
    expect(project(f)).toMatchObject({assessment: {goal: {status: "achieved"}}, appointmentResult: {operation: "reschedule", date: "2099-09-16", status: "confirmed"}});
  });
  it.each(["wrong_existing_slot", "outside_window", "excluded_date", "wrong_zone", "missing_release", "same_slot_reschedule", "unauthorized_operation", "unconfirmed", "conditional"])("does not turn %s into task success", problem => {
    const f = fixture();
    if (problem !== "wrong_existing_slot") replacement(f);
    const candidate = f.payload.appointmentExtraction!.candidates[0]!, outcome = f.payload.appointmentExtraction!.nativeOutcome!;
    if (problem === "wrong_existing_slot") candidate.startTime = "11:00";
    if (problem === "outside_window") candidate.startTime = "20:00";
    if (problem === "excluded_date") f.authority.alternatives[0]!.rules[0]!.excludedDates = [candidate.date!];
    if (problem === "wrong_zone") candidate.timeZone = "America/New_York";
    if (problem === "missing_release") outcome.previousAppointmentReleased = false;
    if (problem === "same_slot_reschedule") Object.assign(candidate, {date: "2099-08-20", startTime: "10:30"});
    if (problem === "unauthorized_operation") {outcome.operation = "book"; outcome.previousAppointmentReleased = null;}
    if (problem === "unconfirmed" || problem === "conditional") {outcome.disposition = "unconfirmed"; if (problem === "conditional") candidate.status = "conditional";}
    expect(project(f).assessment?.goal.status).toBe("partial");
  });
  it.each(["confirmed", "not_required"] as const)("does not revive a superseded existing confirmation through %s", disposition => {
    const f = fixture(), extraction = f.payload.appointmentExtraction!;
    extraction.candidates.push({...extraction.candidates[0]!, id: "correction", startTime: "11:00", status: "ambiguous", supersedes: ["existing"]});
    if (disposition === "not_required") Object.assign(extraction.nativeOutcome!, {operation: "reschedule", disposition, candidateId: null});
    const result = project(f);
    expect(result.assessment?.goal.status).toBe("partial");
    expect(result.appointmentResult).toBeUndefined();
  });
  it("does not upgrade a model assessment when the recipient only offers to check or contradicts an earlier answer", () => {
    const f = fixture();
    f.input.segments[1]!.text = "I will need to check. The earlier confirmation may have been wrong.";
    f.payload.assessment!.goal.status = "uncertain";
    f.payload.appointmentExtraction!.nativeOutcome!.disposition = "unconfirmed";
    f.payload.appointmentExtraction!.candidates[0]!.status = "ambiguous";
    expect(project(f)).toMatchObject({assessment: {goal: {status: "uncertain"}}, appointmentResult: {status: "unconfirmed"}});
  });
  it("retains the v10 operation binding and its previous no-action restriction", () => {
    const f = fixture(); delete f.input.appointmentResultBasis;
    expect(() => validate(f)).toThrow(expect.objectContaining({validationCode: "TEXT_INVALID_REFERENCES", fieldPath: "appointmentExtraction.nativeOutcome.operation", reason: "authority_operation_mismatch"}));
    Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {operation: "reschedule", disposition: "not_required", candidateId: null});
    expect(() => validate(f)).toThrow(expect.objectContaining({reason: "inactive_operation_has_confirmation"}));
  });
  it.each(["unknown_source", "unknown_candidate", "invalid_date", "missing_recipient", "missing_outcome"])("omits only optional %s projection and retains validated core evidence with a diagnostic", problem => {
    const f = fixture(), extraction = f.payload.appointmentExtraction!;
    if (problem === "unknown_source") extraction.candidates[0]!.sourceSegmentIds = ["foreign"];
    if (problem === "unknown_candidate") extraction.nativeOutcome!.candidateId = "foreign";
    if (problem === "invalid_date") extraction.candidates[0]!.date = "2099-02-31";
    if (problem === "missing_recipient") extraction.candidates[0]!.sourceSegmentIds = ["request"];
    if (problem === "missing_outcome") delete extraction.nativeOutcome;
    const result = project(f);
    expect(result.assessment?.goal.status).toBe(problem === "missing_outcome" ? "partial" : "achieved");
    expect(result.appointmentResult).toBeUndefined(); expect(result.calendar).toBeUndefined();
    expect(result.appointmentProjectionIssue).toEqual({fieldPath: expect.stringMatching(/^appointmentExtraction\./), reason: expect.stringMatching(/^[a-z_]+$/)});
    expect(composeCalendarSummary(result, f.context, "en", version)).toEqual(result);
  });
  it.each(["goal", "finding", "answer", "assistant_only"])("rejects invalid core %s evidence even when appointment presentation is invalid", problem => {
    const f = fixture(); f.payload.appointmentExtraction!.nativeOutcome!.candidateId = "foreign";
    if (problem === "goal") f.payload.assessment!.goal.sourceSegmentIds = ["foreign"];
    if (problem === "finding") f.payload.findings[0]!.sourceSegmentIds = ["foreign"];
    if (problem === "answer") f.payload.assessment!.conversation.answerSegmentId = "foreign";
    if (problem === "assistant_only") f.payload.assessment!.goal.sourceSegmentIds = ["request"];
    expect(() => validate(f)).toThrow(expect.objectContaining({code: "TEXT_RESPONSE_INVALID"}));
  });
  it.each(["foreign_citation", "malformed_date", "unknown_candidate"])("retains an incomplete required mutation report without certifying %s", problem => {
    const f = fixture(); replacement(f);
    const extraction = f.payload.appointmentExtraction!;
    if (problem === "foreign_citation") {extraction.candidates[0]!.startTime = "20:00"; extraction.candidates[0]!.sourceSegmentIds = ["foreign"];}
    if (problem === "malformed_date") extraction.candidates[0]!.date = "2099-02-31";
    if (problem === "unknown_candidate") extraction.nativeOutcome!.candidateId = "foreign";
    const result = project(f);
    expect(result).toMatchObject({assessment: {goal: {status: "partial"}}, evaluationCoverage: {status: "partial", reason: "assessment_unavailable"}});
    expect(result.appointmentProjectionIssue).toBeDefined();
    expect(result.appointmentResult).toBeUndefined();
    expect(result.findings).toEqual(f.payload.findings);
  });
  it("retains a valid no-action assessment when only an optional unused candidate is malformed", () => {
    const f = fixture();
    Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {operation: "reschedule", disposition: "not_required", candidateId: null});
    f.payload.appointmentExtraction!.candidates[0]!.date = "2099-02-31";
    expect(project(f).assessment?.goal.status).toBe("achieved");
  });
  it("does not let invalid optional references hide a confirmed different slot under a no-action outcome", () => {
    const f = fixture(); replacement(f);
    Object.assign(f.payload.appointmentExtraction!.nativeOutcome!, {disposition: "not_required", candidateId: null, previousAppointmentReleased: null});
    f.payload.appointmentExtraction!.candidates[0]!.sourceSegmentIds = ["foreign"];
    expect(project(f).assessment?.goal.status).toBe("partial");
  });
  it("does not rewrite a fixed canonical assessment when optional mutation presentation fails", () => {
    const f = fixture(); replacement(f);
    f.input.assessmentMode = "preserve";
    f.input.fixedAssessment = callAssessmentDecisionSchema.parse(f.payload.assessment!);
    f.input.fixedAssessment.conversation.answerQuote = f.input.segments[1]!.text;
    f.payload.appointmentExtraction!.candidates[0]!.sourceSegmentIds = ["foreign"];
    const result = project(f);
    expect(result.assessment).toEqual(f.input.fixedAssessment);
    expect(result.evaluationCoverage?.status).toBe("partial");
  });
  it("rejects provider-supplied projection diagnostics", () => {
    const f = fixture(); f.payload.appointmentProjectionIssue = {fieldPath: "appointmentExtraction", reason: "fake"};
    expect(() => validate(f)).toThrow(expect.objectContaining({fieldPath: "appointmentProjectionIssue", reason: "server_owned_field"}));
  });
  it("revalidates stored diagnostic output without trusting new core references and omits server diagnostics from compaction input", () => {
    const f = fixture(); f.payload.appointmentExtraction!.nativeOutcome!.candidateId = "foreign";
    const stored = validate(f);
    expect(validateTextProcessingOutput(f.input, stored, {trustedStoredOutput: true})).toEqual(stored);
    expect(() => validateTextProcessingOutput(f.input, stored)).toThrow(expect.objectContaining({reason: "server_owned_field"}));
    f.input.extraction = stored;
    const provider = providerTextInput(f.input) as Extract<TextProcessingInput,{kind:"call_summary"}>;
    expect(provider.extraction?.appointmentProjectionIssue).toBeUndefined();
    expect(stored.appointmentProjectionIssue).toBeDefined();
    stored.assessment!.goal.sourceSegmentIds = ["foreign"];
    expect(() => validateTextProcessingOutput(f.input, stored, {trustedStoredOutput: true})).toThrow(expect.objectContaining({fieldPath: "assessment.goal.sourceSegmentIds", reason: "unknown_source"}));
  });
  it("emits an observed-operation provider schema and coherent prompt in the same one-shot request", async () => {
    const f = fixture();
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(Response.json({output_text: JSON.stringify(f.payload)}));
    await new OpenAITextProcessor({apiKey: "test", fetchImplementation}).process(f.input);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    const request = JSON.parse(String(fetchImplementation.mock.calls[0]![1]!.body));
    expect(request.text.format.schema.properties.appointmentExtraction.properties.nativeOutcome.properties.operation.enum).toEqual(["book", "confirm_existing", "reschedule", "cancel"]);
    expect(request.input[0].content).toContain("operation describes the observed appointment event");
    expect(request.input[0].content).not.toContain("operation must equal the approved operation");
    expect(request.input[0].content).toContain("return operation confirm_existing");
    delete f.input.appointmentResultBasis;
    expect(JSON.stringify(textOutputJsonSchema(f.input))).toContain('"operation":{"type":"string","enum":["reschedule"]}');
    expect(nativeSummaryInstructions("When call_summary includes sourceContext, old. The user message is a JSON data envelope", f.input)).toContain("operation must equal the approved operation");
  });
  it("pins the future-action distinction to v11 and still accepts an explicitly agreed follow-up", async () => {
    const f = fixture();
    f.input.segments[1]!.text += " I will check the document list after this call and email you.";
    f.payload.nextSteps = [{text: "The recipient will check the document list after the call and email the user.", sourceSegmentIds: ["answer"]}];
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(Response.json({output_text: JSON.stringify(f.payload)}));
    const result = callSummaryPayloadSchema.parse(await new OpenAITextProcessor({apiKey: "test", fetchImplementation}).process(f.input));
    expect(result.nextSteps).toEqual(f.payload.nextSteps);
    const request = JSON.parse(String(fetchImplementation.mock.calls[0]![1]!.body));
    expect(request.input[0].content).toContain('Saying "I must first check" or "I cannot confirm without checking" does not by itself commit anyone');
    expect(request.input[0].content).toContain('Preserve an explicit commitment such as "I will check after this call and email you"');
    delete f.input.appointmentResultBasis;
    const historical = nativeSummaryInstructions("When call_summary includes sourceContext, old. The user message is a JSON data envelope", f.input);
    expect(historical).not.toContain("distinguish a missing prerequisite from an agreed future action");
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
  });
});
