import { FinalAssessmentValidationError, validateFinalAssessment } from "../credits/final-assessment";
import { nativeSummaryAuthority,hasNativeSummaryContext } from "./native-summary";
import {
  callSummaryPayloadSchema,
  planReviewPayloadSchema,
  sourceSegmentSchema,
  textLanguageSchema,
  transcriptTranslationPayloadSchema
} from "@callassist/contracts";
import { appointmentExtractionSchema, summarySourceContextSchema, type AppointmentExtraction, type CallSummaryPayload } from "@callassist/contracts";
import { composeCalendarSummary } from "./summary-calendar";
import { protectedIdentifiers } from "../brief-compiler/brief-compiler";
import {
  MAX_TEXT_PROCESSING_SOURCE_CHARACTERS,
  TextProcessingError,
  TextValidationError,
  type TextProcessingInput,
  type TextProcessingRunOptions,
  type TextProcessingPayload
} from "./text-processor";

type JsonRecord = Record<string, unknown>;
function record(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid("TEXT_INVALID_SCHEMA", "payload", "expected_object");
  return value as JsonRecord;
}
function invalid(code: TextValidationError["validationCode"] = "TEXT_INVALID_SCHEMA", fieldPath = "payload", reason = "invalid_structure"): never {
  throw new TextValidationError(code, fieldPath, reason);
}
function keys(value: JsonRecord, expected: string[]) {
  if (Object.keys(value).length !== expected.length || expected.some((key) => !(key in value))) invalid("TEXT_INVALID_SCHEMA", "payload", "unexpected_fields");
}
function nonempty(value: unknown, maximum = 24_000): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maximum;
}

export function validateTextProcessingInput(input: TextProcessingInput): void {
  let characterCount = 0;
  if (!textLanguageSchema.safeParse(input.targetLanguage).success) {
    throw new TextProcessingError("TEXT_INPUT_INVALID");
  }
  if (input.kind === "plan_review" || input.kind === "clarification_review") {
    if (!Array.isArray(input.fields) || input.fields.length > 250 ||
      input.fields.some((field) => !nonempty(field.id, 200) || !nonempty(field.text)) ||
      new Set(input.fields.map((field) => field.id)).size !== input.fields.length) {
      throw new TextProcessingError("TEXT_INPUT_INVALID");
    }
    characterCount = input.fields.reduce((sum, field) => sum + field.id.length + field.text.length, 0);
  } else if (input.kind === "transcript_translation" || input.kind === "call_summary") {
    if (!Array.isArray(input.segments) || input.segments.length > 1000 ||
      input.segments.some((segment) => !sourceSegmentSchema.safeParse(segment).success ||
        (segment.startSeconds !== null && segment.endSeconds !== null && segment.endSeconds < segment.startSeconds)) ||
      new Set(input.segments.map((segment) => segment.id)).size !== input.segments.length) {
      throw new TextProcessingError("TEXT_INPUT_INVALID");
    }
    characterCount = input.segments.reduce((sum, segment) => sum + segment.id.length + segment.text.length, 0);
    if (input.kind === "call_summary") {
      if (input.sourceContext && !summarySourceContextSchema.safeParse(input.sourceContext).success) throw new TextProcessingError("TEXT_INPUT_INVALID");
      if (input.nativeFormat !== undefined && !hasNativeSummaryContext(input)) throw new TextProcessingError("TEXT_INPUT_INVALID");
      if (input.nativeTaskSources && !hasNativeSummaryContext(input)) throw new TextProcessingError("TEXT_INPUT_INVALID");
      if (!Array.isArray(input.checks) || input.checks.length > 30 || !input.checks.length ||
        input.checks.some(check => !nonempty(check.id, 160) || !nonempty(check.text, 12000)) ||
        new Set(input.checks.map(check => check.id)).size !== input.checks.length ||
        !input.context || [input.context.objective, input.context.taskType, input.context.recipient, input.context.representedPerson].some(value => !nonempty(value, 12000)) ||
        (input.extraction && !callSummaryPayloadSchema.safeParse(input.extraction).success)) {
        throw new TextProcessingError("TEXT_INPUT_INVALID");
      }
      characterCount += input.checks.reduce((sum, check) => sum + check.id.length + check.text.length, 0) +
        JSON.stringify(input.context).length + (input.extraction ? JSON.stringify(input.extraction).length : 0) +
        (input.sourceContext ? JSON.stringify(input.sourceContext).length : 0) +
        (input.nativeTaskSources ? JSON.stringify(input.nativeTaskSources).length : 0);
    }
  } else {
    throw new TextProcessingError("TEXT_INPUT_INVALID");
  }
  if (characterCount > MAX_TEXT_PROCESSING_SOURCE_CHARACTERS) {
    throw new TextProcessingError("TEXT_INPUT_TOO_LARGE");
  }
}

/** The provider only returns translated text; roles, timing and ordering are local. */
export function validateTextProcessingOutput(
  input: TextProcessingInput,
  value: unknown,
  options: Pick<TextProcessingRunOptions, "legacyReviewValidation" | "trustedStoredOutput"> = {}
): TextProcessingPayload {
  const payload = record(value);
  if (input.kind === "plan_review" || input.kind === "clarification_review") {
    keys(payload, ["fields"]);
    // Review text is a display translation. Validate its structure and binding,
    // not lexical equivalence: natural translation can change compound words and
    // numeric formatting. Execution and assessment keep their own unchanged guards.
    const translated = orderedTranslations(payload.fields, input.fields, options.legacyReviewValidation === true);
    return planReviewPayloadSchema.parse({ fields: translated });
  }
  if (input.kind === "transcript_translation") {
    keys(payload, ["segments"]);
    const translated = orderedTranslations(payload.segments, input.segments, true);
    const segments = input.segments.map((segment, index) => ({ ...segment, text: translated[index]!.text }));
    return transcriptTranslationPayloadSchema.parse({ segments, text: segments.map((segment) => segment.text).join("\n") });
  }
  if (input.kind !== "call_summary") invalid("TEXT_INVALID_SCHEMA", "kind", "unsupported_kind");
  const observed = input.appointmentResultBasis === "observed";
  if (payload.appointmentProjectionIssue !== undefined && !options.trustedStoredOutput) invalid("TEXT_INVALID_SCHEMA", "appointmentProjectionIssue", "server_owned_field");
  // Validate the independently useful report first. v11 calendar extraction is
  // optional presentation; its malformed fields cannot hide valid core evidence.
  const parsed = callSummaryPayloadSchema.safeParse(observed && input.sourceContext
    ? {...payload, appointmentExtraction: {candidates: [], conditions: []}} : payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    invalid("TEXT_INVALID_SCHEMA", issue?.path.join(".") || "payload", issue?.code === "custom" ? "invalid_evidence_structure" : "schema_mismatch");
  }
  if (parsed.data.findings.length !== input.checks.length) invalid("TEXT_INVALID_SCHEMA", "findings", "check_count_mismatch");
  const summary = parsed.data;
  if (summary.appointmentResult) invalid("TEXT_INVALID_SCHEMA", "appointmentResult", "server_owned_field");
  if (input.sourceContext) {
    if (summary.schemaVersion !== 3) invalid("TEXT_INVALID_SCHEMA", "schemaVersion", "unsupported_summary_version");
    if (!summary.appointmentExtraction) invalid("TEXT_INVALID_SCHEMA", "appointmentExtraction", "missing_extraction");
    if (summary.calendar) invalid("TEXT_INVALID_SCHEMA", "calendar", "server_owned_field");
    if (!summary.unresolvedDetails) invalid("TEXT_INVALID_SCHEMA", "unresolvedDetails", "missing_unresolved_details");
    if (summary.unresolved.length) invalid("TEXT_INVALID_SCHEMA", "unresolved", "use_unresolved_details");
    if (!observed) validateAppointmentExtraction(input, summary.appointmentExtraction);
    for (const [index, detail] of summary.unresolvedDetails.entries()) if (!input.checks.some(c => c.id === detail.checkId))
      invalid("TEXT_INVALID_REFERENCES", `unresolvedDetails.${index}.checkId`, "unknown_check");
  } else if (summary.schemaVersion !== 2 || summary.calendar) invalid("TEXT_INVALID_SCHEMA", "schemaVersion", "missing_source_context");
  if (input.assessmentMode) {
    if (!summary.assessment) invalid("TEXT_INVALID_ASSESSMENT", "assessment", "missing_assessment");
    const criteria=input.checks.filter(c=>c.id.startsWith("criterion.")).map(c=>c.id);
    const binding=input.narrativeValidation === "references" ? "source_references" as const : undefined;
    let fixed=input.fixedAssessment;
    try {
      summary.assessment = validateFinalAssessment(summary.assessment,input.segments,criteria,binding);
      if(input.assessmentMode==="preserve"&&binding)fixed=validateFinalAssessment(fixed,input.segments,criteria,binding);
    }
    catch (error) { invalid("TEXT_INVALID_ASSESSMENT", error instanceof FinalAssessmentValidationError ? error.fieldPath : "assessment", error instanceof FinalAssessmentValidationError ? error.reason : "invalid_assessment_structure"); }
    if (input.assessmentMode === "preserve") {
      if(JSON.stringify(summary.assessment)!==JSON.stringify(fixed))invalid("TEXT_INVALID_FIXED_ASSESSMENT", "assessment", "fixed_assessment_changed");
      // Canonicalize only for comparison; an immutable saved excerpt stays intact.
      if(binding)summary.assessment=structuredClone(input.fixedAssessment!);
    }
  } else if (summary.assessment) invalid("TEXT_INVALID_ASSESSMENT", "assessment", "unexpected_assessment");
  if (input.extraction && !input.sourceContext && ["findings", "nextSteps", "unresolved"].some(key =>
    JSON.stringify(summary[key as keyof typeof summary]) !== JSON.stringify(input.extraction![key as keyof typeof summary]))) invalid("TEXT_INVALID_SCHEMA", "extraction", "saved_extraction_changed");
  const sourceIds = new Set(input.segments.map((segment) => segment.id));
  const sourceTexts = new Map(input.segments.map((segment) => [segment.id, segment.text]));
  // Conversation assessment owns prose meaning. Literal digit matching rejects
  // valid translations and formatting without proving that a claim is true.
  // Keep the historical policy for queued summaries from earlier generators.
  const checkNarrativeLiterals = input.narrativeValidation !== "references";
  const evidence = (ids: string[], fieldPath: string) => {
    if (ids.some(id => !sourceIds.has(id))) invalid("TEXT_INVALID_REFERENCES", fieldPath, "unknown_source");
    return ids.map(id => sourceTexts.get(id)!).join("\n");
  };
  for (const [index, finding] of summary.findings.entries()) {
    if (finding.id !== input.checks[index]!.id) invalid("TEXT_INVALID_REFERENCES", `findings.${index}.id`, "check_order_mismatch");
    const cited = evidence(finding.sourceSegmentIds, `findings.${index}.sourceSegmentIds`);
    const unknownContext = finding.certainty === "unknown" ? input.checks[index]!.text : "";
    if (checkNarrativeLiterals) assertGroundedIdentifiers(`${finding.label}\n${finding.text}`, `${cited}\n${unknownContext}`, `findings.${index}`);
  }
  for (const [index, item] of summary.overview.entries()) {
    const findings = summary.findings.filter(finding => item.findingIds.includes(finding.id));
    const cited = evidence([...new Set(findings.flatMap(finding => finding.sourceSegmentIds))], `overview.${index}.findingIds`);
    // A shortened result must retain the same evidence boundary as its detailed findings.
    if (checkNarrativeLiterals) assertGroundedIdentifiers(`${item.label ?? ""}\n${item.text}`, cited, `overview.${index}`);
  }
  for (const [index, step] of summary.nextSteps.entries()) {
    const cited = evidence(step.sourceSegmentIds, `nextSteps.${index}.sourceSegmentIds`);
    if (checkNarrativeLiterals) assertGroundedIdentifiers(step.text, cited, `nextSteps.${index}`);
  }
  if (checkNarrativeLiterals) {
    const fullSource = [...input.checks.map(check => check.text), ...input.segments.map(segment => segment.text)].join("\n");
    for (const item of summary.unresolved) assertGroundedIdentifiers(item, fullSource);
    for (const item of summary.unresolvedDetails ?? []) assertGroundedIdentifiers(item.text, fullSource);
  }
  if (observed && input.sourceContext) {
    if (options.trustedStoredOutput && summary.appointmentProjectionIssue) return summary;
    let typedExtraction: AppointmentExtraction | undefined;
    try {
      const extraction = appointmentExtractionSchema.safeParse(payload.appointmentExtraction);
      if (!extraction.success) invalid("TEXT_INVALID_SCHEMA", `appointmentExtraction${extraction.error.issues[0]?.path.length ? "." + extraction.error.issues[0]!.path.join(".") : ""}`, "schema_mismatch");
      typedExtraction = extraction.data;
      validateAppointmentExtraction(input, extraction.data);
      summary.appointmentExtraction = extraction.data;
    } catch (error) {
      if (!(error instanceof TextValidationError)) throw error;
      retainAppointmentAssessmentLimits(input, summary, typedExtraction, payload.appointmentExtraction);
      summary.appointmentExtraction = {candidates: [], conditions: []};
      summary.appointmentProjectionIssue = {fieldPath: error.fieldPath ?? "appointmentExtraction", reason: error.reason ?? "invalid_projection"};
    }
  }
  return summary;
}

/** Failed presentation cannot erase a known bound violation or certify a mutation
 * whose mechanical checks are unavailable. Reuse the normal projector only for
 * downgrades; unsupported optional citations never establish success. */
function retainAppointmentAssessmentLimits(input: Extract<TextProcessingInput, {kind: "call_summary"}>, summary: CallSummaryPayload,
  extraction: AppointmentExtraction | undefined, raw: unknown) {
  const native = nativeSummaryAuthority(input);
  const authority = native ?? input.sourceContext?.appointmentAuthorization;
  if (!authority || !input.sourceContext) return;
  const rawOutcome = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as JsonRecord).nativeOutcome : undefined;
  const parsedOutcome = appointmentExtractionSchema.shape.nativeOutcome.safeParse(rawOutcome);
  const outcome = parsedOutcome.success ? parsedOutcome.data : undefined;
  const operation = outcome?.operation ?? authority.operation;
  const noAction = outcome?.disposition === "not_required" && outcome.candidateId === null && outcome.previousAppointmentReleased === null;
  const unverifiableMutation = !noAction && operation !== "confirm_existing";
  let limited = unverifiableMutation;
  if (extraction && (!native || (extraction.nativeOutcome && (extraction.nativeOutcome.disposition === "not_required" ||
    extraction.candidates.some(c => c.id === extraction.nativeOutcome!.candidateId))))) {
    // Conditions and presentation references are deliberately not reapplied.
    // The projection's mandatory operation/slot/replacement checks still run.
    const projected = composeCalendarSummary({...summary, appointmentExtraction: {...extraction, conditions: []}}, input.sourceContext, input.targetLanguage, "summary-v11:");
    limited ||= summary.assessment?.goal.status === "achieved" && projected.assessment?.goal.status !== "achieved";
  }
  if (limited && input.assessmentMode !== "preserve" && summary.assessment?.goal.status === "achieved")
    summary.assessment.goal.status = summary.assessment.conversation.status === "confirmed" ? "partial" : "uncertain";
  if (unverifiableMutation || (limited && input.assessmentMode === "preserve")) summary.evaluationCoverage = {
    version: 1, status: "partial", reason: "assessment_unavailable", extractedParts: 1, totalParts: 1
  };
}

function validateAppointmentExtraction(input: Extract<TextProcessingInput, {kind: "call_summary"}>, extraction: AppointmentExtraction) {
  const native = nativeSummaryAuthority(input);
  const authority = native ?? input.sourceContext?.appointmentAuthorization;
  const observed = input.appointmentResultBasis === "observed";
  const fail = (path: string, reason: string): never => invalid("TEXT_INVALID_REFERENCES", `appointmentExtraction.${path}`, reason);
  if (!authority && (extraction.candidates.length || extraction.conditions.length)) fail("candidates", "missing_authority");
  const candidates = new Map(extraction.candidates.map((c, index) => [c.id, { ...c, index }]));
  if (candidates.size !== extraction.candidates.length) fail("candidates", "duplicate_candidate");
  const sources = new Map(input.segments.map((s, index) => [s.id, { ...s, index }]));
  const citations = (ids: string[], path: string, recipient: boolean) => {
    if (new Set(ids).size !== ids.length) fail(path, "duplicate_source");
    if (ids.some(id => !sources.has(id))) fail(path, "unknown_source");
    if (recipient && !ids.some(id => sources.get(id)?.role === "recipient")) fail(path, "missing_recipient_evidence");
  };
  for (const c of candidates.values()) {
    const path = `candidates.${c.index}`;
    citations(c.sourceSegmentIds, `${path}.sourceSegmentIds`, c.status === "reported_confirmed");
    if (new Set(c.supersedes).size !== c.supersedes.length) fail(`${path}.supersedes`, "duplicate_candidate");
    if (c.supersedes.some(id => !candidates.has(id) || candidates.get(id)!.index >= c.index)) fail(`${path}.supersedes`, "invalid_predecessor");
    // v11 keeps a known conflicting zone for the calendar guard to downgrade the
    // task; dropping that observation would conceal a real bound violation.
    if (!observed && c.zoneSource === "approved_plan" && c.timeZone !== authority?.timeZone) fail(`${path}.timeZone`, "approved_zone_mismatch");
    if (c.zoneSource === "unknown" && c.timeZone !== null) fail(`${path}.timeZone`, "unknown_zone_has_value");
  }
  if (new Set(extraction.conditions.map(c => c.checkId)).size !== extraction.conditions.length) fail("conditions", "duplicate_check");
  for (const [index, c] of extraction.conditions.entries()) {
    if (!input.checks.some(check => check.id === c.checkId)) fail(`conditions.${index}.checkId`, "unknown_check");
    if (c.candidateId !== null && !candidates.has(c.candidateId)) fail(`conditions.${index}.candidateId`, "unknown_candidate");
  }
  const outcome = extraction.nativeOutcome;
  if (!native) { if (outcome) fail("nativeOutcome", "missing_native_authority"); return; }
  if (!outcome) return fail("nativeOutcome", "missing_outcome");
  if (!observed && outcome.operation !== native.operation) fail("nativeOutcome.operation", "authority_operation_mismatch");
  citations(outcome.sourceSegmentIds, "nativeOutcome.sourceSegmentIds", outcome.disposition !== "unconfirmed");
  if (outcome.candidateId !== null && !candidates.has(outcome.candidateId)) fail("nativeOutcome.candidateId", "unknown_candidate");
  if (outcome.operation !== "reschedule" && outcome.previousAppointmentReleased !== null) fail("nativeOutcome.previousAppointmentReleased", "release_not_applicable");
  if (outcome.disposition === "confirmed" && (outcome.candidateId === null || candidates.get(outcome.candidateId)?.status !== "reported_confirmed")) fail("nativeOutcome.candidateId", "missing_confirmed_candidate");
  if (outcome.disposition === "not_required") {
    if (outcome.candidateId !== null) fail("nativeOutcome.candidateId", "inactive_operation_has_candidate");
    if (outcome.previousAppointmentReleased !== null) fail("nativeOutcome.previousAppointmentReleased", "inactive_operation_has_release");
    if (extraction.conditions.length > 0) fail("conditions", "inactive_operation_has_conditions");
    if (!observed && extraction.candidates.some(c => c.status === "reported_confirmed")) fail("candidates", "inactive_operation_has_confirmation");
    if (input.assessmentBasis !== "conversation" && (input.sourceContext?.version === 2 || input.sourceContext?.version === 3) && input.sourceContext.nativeAppointmentAction !== null)
      fail("nativeOutcome", "inactive_operation_has_journal");
  }
}

function orderedTranslations(value: unknown, source: Array<{ id: string; text: string }>, checkLiterals: boolean) {
  if (!Array.isArray(value) || value.length !== source.length) invalid("TEXT_INVALID_SCHEMA", "translations", "item_count_mismatch");
  return value.map((entry, index) => {
    const item = record(entry);
    keys(item, ["id", "text"]);
    if (item.id !== source[index]!.id) invalid("TEXT_INVALID_REFERENCES", `translations.${index}.id`, "source_order_mismatch");
    if (!nonempty(item.text)) invalid("TEXT_INVALID_SCHEMA", `translations.${index}.text`, "invalid_text_length");
    if (checkLiterals) {
      const sourceText = source[index]!.text;
      const translatedText = item.text as string;
      if (protectedIdentifiers(sourceText).some((identifier) => !translatedText.includes(identifier)) ||
        protectedIdentifiers(translatedText).some((identifier) => !sourceText.includes(identifier))) invalid("TEXT_INVALID_GROUNDING", `translations.${index}.text`, "identifier_changed");
      assertGroundedIdentifiers(translatedText, sourceText);
      assertGroundedIdentifiers(sourceText, translatedText);
    }
    return { id: source[index]!.id, text: item.text as string };
  });
}

/** A citation is insufficient if the generated amount/date/identifier does not occur in its evidence. */
function assertGroundedIdentifiers(text: string, evidence: string, fieldPath?: string) {
  const numbers = (value: string) => value.match(/\d+(?:[.,:/-]\d+)*/g) ?? [];
  const sourceNumbers = new Set(numbers(evidence));
  if (numbers(text).some((number) => !sourceNumbers.has(number)) ||
    protectedIdentifiers(text).some((identifier) => !evidence.includes(identifier))) throw new TextValidationError("TEXT_INVALID_GROUNDING", fieldPath ?? "narrative", "ungrounded_identifier");
}

const text = { type: "string" };
function object(properties: JsonRecord) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}
const translatedItems = { type: "array", items: object({ id: text, text }) };
export function textOutputJsonSchema(input: TextProcessingInput) {
  if (input.kind === "plan_review" || input.kind === "clarification_review") return object({ fields: translatedItems });
  if (input.kind === "transcript_translation") return object({ segments: translatedItems });
  // Mirror local contract limits in Structured Outputs. Previously the provider
  // could satisfy its schema while returning (for example) >4 overview entries,
  // and the automatic job would repeatedly reject an otherwise useful result.
  const bounded = (maxLength: number) => ({ type: "string", minLength: 1, maxLength });
  // Repeated enum values count towards the API's 1,000-value schema limit.
  // Large compactions retain the same exact local citation validation.
  const enumerateSources = input.segments.length > 0 && input.segments.length <= 120;
  const sourceId = { ...bounded(160), ...(enumerateSources ? { enum: input.segments.map(s => s.id) } : {}) };
  const citations = { type: "array", items: sourceId, maxItems: input.segments.length ? 30 : 0 };
  const checkId = { ...bounded(160), enum: input.checks.map(c => c.id) };
  const criteriaIds = input.checks.filter(c => c.id.startsWith("criterion.")).map(c => c.id);
  const native = nativeSummaryAuthority(input);
  const appointment = native ?? input.sourceContext?.appointmentAuthorization;
  return object({
    schemaVersion: { type: "integer", enum: [input.sourceContext ? 3 : 2] },
    ...(input.sourceContext ? {
      appointmentExtraction: object({
        candidates: { type: "array", maxItems: appointment ? 10 : 0, items: object({
          id: bounded(80), date: { type: ["string", "null"], pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          startTime: { type: ["string", "null"], pattern: "^([01]\\d|2[0-3]):[0-5]\\d$" }, timeZone: { type: ["string", "null"], maxLength: 80 },
          zoneSource: { type: "string", enum: ["approved_plan", "conversation", "unknown"] },
          status: { type: "string", enum: ["offered", "reported_confirmed", "conditional", "corrected", "ambiguous"] },
          supersedes: { type: "array", maxItems: 10, items: bounded(80) }, sourceSegmentIds: { ...citations, minItems: 1 }
        }) },
        conditions: { type: "array", maxItems: appointment ? 30 : 0, items: object({
          checkId, kind: { type: "string", enum: ["calendar_only", "combined"] }, candidateId: { type: ["string", "null"], maxLength: 80 }
        }) },
        ...(native ? { nativeOutcome: object({
          operation: { type: "string", enum: input.appointmentResultBasis === "observed" ? ["book", "confirm_existing", "reschedule", "cancel"] : [native.operation] },
          disposition: { type: "string", enum: ["confirmed", "unconfirmed", "not_required"] },
          candidateId: { type: ["string", "null"], maxLength: 80 },
          previousAppointmentReleased: { type: ["boolean", "null"] }, sourceSegmentIds: citations
        }) } : {})
      }),
      unresolvedDetails: { type: "array", maxItems: 30, items: object({ checkId, reason: { type: "string", enum: ["conversation_evidence"] }, text: bounded(4000) }) }
    } : {}),
    ...(input.assessmentMode ? { assessment: object({
      conversation: object({ status: { type: "string", enum: ["confirmed", "absent", "uncertain"] },
        category: { type: "string", enum: ["task_answer", "cannot_answer", "referral", "message_acknowledged", "none", "uncertain"] },
        questionSegmentId: { type: ["string", "null"], ...(enumerateSources ? { enum: [null, ...input.segments.filter(s => s.role === "assistant").map(s => s.id)] } : {}) },
        answerSegmentId: { type: ["string", "null"], ...(enumerateSources ? { enum: [null, ...input.segments.filter(s => s.role === "recipient").map(s => s.id)] } : {}) }, answerQuote: { type: "string", maxLength: 600 } }),
      goal: object({ status: { type: "string", enum: ["achieved", "partial", "not_achieved", "uncertain"] }, sourceSegmentIds: citations }),
      criteria: { type: "array", minItems: criteriaIds.length, maxItems: criteriaIds.length, items: object({
        id: { ...bounded(160), ...(criteriaIds.length ? { enum: criteriaIds } : {}) },
        status: { type: "string", enum: ["achieved", "partial", "not_achieved", "uncertain"] }, sourceSegmentIds: citations }) }
    }) } : {}),
    overview: { type: "array", maxItems: 4, items: object({ label: { type: ["string", "null"], minLength: 1, maxLength: 160 }, text: bounded(1200),
      findingIds: { type: "array", items: checkId, minItems: 1, maxItems: 30 } }) },
    findings: { type: "array", minItems: input.checks.length, maxItems: input.checks.length, items: object({
      id: checkId, label: bounded(160), text: bounded(4000),
      certainty: { type: "string", enum: ["reported", "conditional", "unknown"] },
      sourceSegmentIds: citations
    }) },
    nextSteps: { type: "array", maxItems: 30, items: object({ text: bounded(2000), sourceSegmentIds: { ...citations, minItems: 1 } }) },
    unresolved: { type: "array", maxItems: input.sourceContext ? 0 : 30, items: bounded(4000) }
  });
}

export function providerTextInput(input: TextProcessingInput) {
  if (input.kind === "call_summary" && input.extraction?.appointmentProjectionIssue) {
    const {appointmentProjectionIssue: _diagnostic, ...extraction} = input.extraction;
    input = {...input, extraction};
  }
  if (input.kind === "call_summary" && input.assessmentBasis === "conversation" && input.sourceContext) {
    const {actionEvidence: _legacy, ...context} = input.sourceContext;
    if ("nativeAppointmentAction" in context) {
      const {nativeAppointmentAction: _native, ...sourceContext} = context;
      return {...input, sourceContext};
    }
    return {...input, sourceContext: context};
  }
  return input;
}
