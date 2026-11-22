import { validateFinalAssessment } from "../credits/final-assessment";
import { nativeSummaryAuthority,hasNativeSummaryContext } from "./native-summary";
import {
  callSummaryPayloadSchema,
  planReviewPayloadSchema,
  sourceSegmentSchema,
  textLanguageSchema,
  transcriptTranslationPayloadSchema
} from "@callassist/contracts";
import { summarySourceContextSchema, type AppointmentExtraction } from "@callassist/contracts";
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
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as JsonRecord;
}
function invalid(code: TextValidationError["validationCode"] = "TEXT_INVALID_SCHEMA"): never { throw new TextValidationError(code); }
function keys(value: JsonRecord, expected: string[]) {
  if (Object.keys(value).length !== expected.length || expected.some((key) => !(key in value))) invalid();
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
  options: Pick<TextProcessingRunOptions, "legacyReviewValidation"> = {}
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
  if (input.kind !== "call_summary") invalid();
  const parsed = callSummaryPayloadSchema.safeParse(payload);
  if (!parsed.success || parsed.data.findings.length !== input.checks.length) invalid();
  const summary = parsed.data;
  if (summary.appointmentResult) invalid();
  if (input.sourceContext) {
    if (summary.schemaVersion !== 3 || !summary.appointmentExtraction || summary.calendar || summary.appointmentResult || !summary.unresolvedDetails || summary.unresolved.length) invalid();
    validateAppointmentExtraction(input, summary.appointmentExtraction);
    if (summary.unresolvedDetails.some(d => !input.checks.some(c => c.id === d.checkId))) invalid("TEXT_INVALID_REFERENCES");
  } else if (summary.schemaVersion !== 2 || summary.calendar) invalid();
  if (input.assessmentMode) {
    if (!summary.assessment) invalid();
    const criteria=input.checks.filter(c=>c.id.startsWith("criterion.")).map(c=>c.id);
    const binding=input.narrativeValidation === "references" ? "source_references" as const : undefined;
    let fixed=input.fixedAssessment;
    try {
      summary.assessment = validateFinalAssessment(summary.assessment,input.segments,criteria,binding);
      if(input.assessmentMode==="preserve"&&binding)fixed=validateFinalAssessment(fixed,input.segments,criteria,binding);
    }
    catch { invalid("TEXT_INVALID_ASSESSMENT"); }
    if (input.assessmentMode === "preserve") {
      if(JSON.stringify(summary.assessment)!==JSON.stringify(fixed))invalid("TEXT_INVALID_FIXED_ASSESSMENT");
      // Canonicalize only for comparison; an immutable saved excerpt stays intact.
      if(binding)summary.assessment=structuredClone(input.fixedAssessment!);
    }
  } else if (summary.assessment) invalid();
  if (input.extraction && !input.sourceContext && ["findings", "nextSteps", "unresolved"].some(key =>
    JSON.stringify(summary[key as keyof typeof summary]) !== JSON.stringify(input.extraction![key as keyof typeof summary]))) invalid();
  const sourceIds = new Set(input.segments.map((segment) => segment.id));
  const sourceTexts = new Map(input.segments.map((segment) => [segment.id, segment.text]));
  // Conversation assessment owns prose meaning. Literal digit matching rejects
  // valid translations and formatting without proving that a claim is true.
  // Keep the historical policy for queued summaries from earlier generators.
  const checkNarrativeLiterals = input.narrativeValidation !== "references";
  const evidence = (ids: string[]) => {
    if (ids.some(id => !sourceIds.has(id))) invalid("TEXT_INVALID_REFERENCES");
    return ids.map(id => sourceTexts.get(id)!).join("\n");
  };
  for (const [index, finding] of summary.findings.entries()) {
    if (finding.id !== input.checks[index]!.id) invalid("TEXT_INVALID_REFERENCES");
    const cited = evidence(finding.sourceSegmentIds);
    const unknownContext = finding.certainty === "unknown" ? input.checks[index]!.text : "";
    if (checkNarrativeLiterals) assertGroundedIdentifiers(`${finding.label}\n${finding.text}`, `${cited}\n${unknownContext}`, `findings.${index}`);
  }
  for (const [index, item] of summary.overview.entries()) {
    const findings = summary.findings.filter(finding => item.findingIds.includes(finding.id));
    const cited = evidence([...new Set(findings.flatMap(finding => finding.sourceSegmentIds))]);
    // A shortened result must retain the same evidence boundary as its detailed findings.
    if (checkNarrativeLiterals) assertGroundedIdentifiers(`${item.label ?? ""}\n${item.text}`, cited, `overview.${index}`);
  }
  for (const [index, step] of summary.nextSteps.entries()) {
    const cited = evidence(step.sourceSegmentIds);
    if (checkNarrativeLiterals) assertGroundedIdentifiers(step.text, cited, `nextSteps.${index}`);
  }
  if (checkNarrativeLiterals) {
    const fullSource = [...input.checks.map(check => check.text), ...input.segments.map(segment => segment.text)].join("\n");
    for (const item of summary.unresolved) assertGroundedIdentifiers(item, fullSource);
    for (const item of summary.unresolvedDetails ?? []) assertGroundedIdentifiers(item.text, fullSource);
  }
  return summary;
}

function validateAppointmentExtraction(input: Extract<TextProcessingInput, {kind: "call_summary"}>, extraction: AppointmentExtraction) {
  const native = nativeSummaryAuthority(input);
  const authority = native ?? input.sourceContext?.appointmentAuthorization;
  if (!authority && (extraction.candidates.length || extraction.conditions.length)) invalid("TEXT_INVALID_REFERENCES");
  const candidates = new Map(extraction.candidates.map((c, index) => [c.id, { ...c, index }]));
  if (candidates.size !== extraction.candidates.length) invalid("TEXT_INVALID_REFERENCES");
  const sources = new Map(input.segments.map((s, index) => [s.id, { ...s, index }]));
  for (const c of candidates.values()) {
    if (new Set(c.sourceSegmentIds).size !== c.sourceSegmentIds.length || c.sourceSegmentIds.some(id => !sources.has(id)) ||
        new Set(c.supersedes).size !== c.supersedes.length || c.supersedes.some(id => !candidates.has(id) || candidates.get(id)!.index >= c.index) ||
        (c.zoneSource === "approved_plan" && c.timeZone !== authority?.timeZone) ||
        (c.zoneSource === "unknown" && c.timeZone !== null) ||
        (c.status === "reported_confirmed" && !c.sourceSegmentIds.some(id => sources.get(id)?.role === "recipient"))) invalid("TEXT_INVALID_REFERENCES");
  }
  if (new Set(extraction.conditions.map(c => c.checkId)).size !== extraction.conditions.length) invalid("TEXT_INVALID_REFERENCES");
  for (const c of extraction.conditions) if (!input.checks.some(check => check.id === c.checkId) ||
    (c.candidateId !== null && !candidates.has(c.candidateId))) invalid("TEXT_INVALID_REFERENCES");
  const outcome = extraction.nativeOutcome;
  if (!native) { if (outcome) invalid("TEXT_INVALID_REFERENCES"); return; }
  if (!outcome || outcome.operation !== native.operation ||
    new Set(outcome.sourceSegmentIds).size !== outcome.sourceSegmentIds.length || outcome.sourceSegmentIds.some(id => !sources.has(id)) ||
    (outcome.candidateId !== null && !candidates.has(outcome.candidateId)) ||
    (outcome.disposition !== "unconfirmed" && !outcome.sourceSegmentIds.some(id => sources.get(id)?.role === "recipient"))) invalid("TEXT_INVALID_REFERENCES");
  if (outcome.operation !== "reschedule" && outcome.previousAppointmentReleased !== null) invalid("TEXT_INVALID_REFERENCES");
  if (outcome.disposition === "confirmed" && (outcome.candidateId === null || candidates.get(outcome.candidateId)?.status !== "reported_confirmed")) invalid("TEXT_INVALID_REFERENCES");
  if (outcome.disposition === "not_required" && (outcome.candidateId !== null || outcome.previousAppointmentReleased !== null ||
    extraction.conditions.length > 0 || extraction.candidates.some(c => c.status === "reported_confirmed") ||
    (input.assessmentBasis !== "conversation" && (input.sourceContext?.version === 2 || input.sourceContext?.version === 3) && input.sourceContext.nativeAppointmentAction !== null))) invalid("TEXT_INVALID_REFERENCES");
}

function orderedTranslations(value: unknown, source: Array<{ id: string; text: string }>, checkLiterals: boolean) {
  if (!Array.isArray(value) || value.length !== source.length) invalid();
  return value.map((entry, index) => {
    const item = record(entry);
    keys(item, ["id", "text"]);
    if (item.id !== source[index]!.id || !nonempty(item.text)) invalid();
    if (checkLiterals) {
      const sourceText = source[index]!.text;
      const translatedText = item.text as string;
      if (protectedIdentifiers(sourceText).some((identifier) => !translatedText.includes(identifier)) ||
        protectedIdentifiers(translatedText).some((identifier) => !sourceText.includes(identifier))) invalid();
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
    protectedIdentifiers(text).some((identifier) => !evidence.includes(identifier))) throw new TextValidationError("TEXT_INVALID_GROUNDING", fieldPath);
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
          operation: { type: "string", enum: [native.operation] },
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
