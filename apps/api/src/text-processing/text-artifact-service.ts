import { PreparationPolicyError } from "../storage/preparation-policy-store";
import { uncertainAssessment } from "../credits/final-assessment";
import {
  TEXT_LANGUAGES, callSummaryPayloadSchema, planReviewPayloadSchema, transcriptTranslationPayloadSchema, isPlanPreparationFailure, supportsSummaryAssessment, supportsSummarySourceReferences,
  type CallCompilation, type CallTextArtifact, type TextArtifactKind, type TextLanguage,
  type PlanReviewPayload, type CallSummaryPayload
} from "@callassist/contracts";
import { CallRepositoryError, type CallRepository } from "../storage/call-repository";
import { BetaControlError } from "../beta/beta-controls";
import { textArtifactMaximumRequests } from "../storage/call-text-repository";
import { DurableJobExecutionError, type DurableJob, type DurableJobLease } from "../jobs/durable-job";
import { planReviewFields } from "./plan-review-fields";
import { textDirectionEnabled, type TextCapabilities } from "./text-capabilities";
import { TEXT_PROCESSOR_VERSION, TextProcessingError, textGeneratorVersion, compatibleTextGeneratorVersion, legacyReviewGenerator, type TextProcessingInput, type TextProcessor, type TextProcessingPayload } from "./text-processor";
import { summaryInput } from "./summary-input";
import { buildSummarySourceContext, assertSummaryContext } from "./summary-source";
import { composeCalendarSummary } from "./summary-calendar";
import { validateTextProcessingInput, validateTextProcessingOutput } from "./text-validation";

export class TextArtifactServiceError extends Error {
  constructor(readonly code: "TEXT_GENERATION_DISABLED" | "TEXT_DIRECTION_UNSUPPORTED") { super(code); }
}

export class TextArtifactService {
  constructor(readonly repository: CallRepository, readonly processor: TextProcessor, readonly capabilities: TextCapabilities) {}

  async requestPlanReview(callId: string, input: { compilationId: string; revision: number; snapshotHash: string; targetLanguage: TextLanguage }) {
    const [snapshot, source] = await Promise.all([this.repository.get(callId), this.repository.getPlanSource(callId)]);
    if (!snapshot?.compilation) throw new CallRepositoryError("CALL_NOT_FOUND");
    if (source.compilationId !== input.compilationId || source.revision !== input.revision || source.snapshotHash !== input.snapshotHash) {
      throw new CallRepositoryError("TEXT_ARTIFACT_STALE");
    }
    const kind = reviewKind(snapshot.compilation);
    const policy=await this.repository.getCompilationPreparationPolicy(callId,source.compilationId);
    const generatorVersion=textGeneratorVersion(policy && this.processor.driver==='openai' ? {generatorVersion:`${TEXT_PROCESSOR_VERSION}:openai:${policy.review.model}`} : this.processor,kind);
    const existing = await this.#find(callId, kind, source.compilationId, null, source.snapshotHash, input.targetLanguage,generatorVersion);
    if (existing) return existing;
    this.#assertDirection(kind, reviewSourceLanguage(snapshot.compilation, snapshot.languageContext?.detectedInputLanguage), input.targetLanguage);
    return this.repository.enqueueTextArtifact({ callId, kind, compilationId: source.compilationId, sourceHash: source.snapshotHash,
      targetLanguage: input.targetLanguage, generatorVersion });
  }

  async requestTranscriptArtifact(callId: string, kind: "transcript_translation" | "call_summary", input: { sourceRevisionId: string; targetLanguage: TextLanguage }) {
    const [snapshot, source] = await Promise.all([this.repository.get(callId), this.repository.getCurrentTranscriptRevision(callId)]);
    if (!snapshot) throw new CallRepositoryError("CALL_NOT_FOUND");
    if (!source || source.id !== input.sourceRevisionId) throw new CallRepositoryError("TEXT_ARTIFACT_STALE");
    const compilationId = kind === "call_summary" && source.callAttemptId ? (await this.repository.getAttempt(callId, source.callAttemptId))?.compilationId ?? null : null;
    if (kind === "call_summary" && !compilationId) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    const existing = await this.#find(callId, kind, compilationId, source.id, source.sourceHash, input.targetLanguage);
    if (existing) return existing;
    this.#assertDirection(kind, "*", input.targetLanguage);
    return this.repository.enqueueTextArtifact({ callId, kind, ...(compilationId ? { compilationId } : {}), transcriptRevisionId: source.id,
      sourceHash: source.sourceHash, targetLanguage: input.targetLanguage, generatorVersion: textGeneratorVersion(this.processor, kind) });
  }

  async ensureAutomaticPlan(callId: string) {
    const snapshot = await this.repository.get(callId);
    if (!snapshot?.compilation || !snapshot.languageContext || snapshot.compilation.approvedAt) return;
    // A failed preparation has no reviewable plan. Do not bill a translation or
    // make its availability a prerequisite for displaying the preparation retry.
    if (isPlanPreparationFailure(snapshot.compilation.policyDecision)) return;
    const targetLanguage = snapshot.languageContext.taskContentLanguage;
    const sourceLanguage = reviewSourceLanguage(snapshot.compilation, snapshot.languageContext.detectedInputLanguage);
    const kind = reviewKind(snapshot.compilation);
    const needsTranslation = snapshot.brief.locale.split("-")[0] !== targetLanguage ||
      (kind === "clarification_review" && sourceLanguage.split("-")[0] !== targetLanguage);
    if (!textDirectionEnabled(this.capabilities, kind, sourceLanguage, targetLanguage) || !needsTranslation) return;
    const source = await this.repository.getPlanSource(callId);
    await this.requestPlanReview(callId, { ...source, targetLanguage }).catch(error => {
      // A newer compilation owns its own automatic review. A superseded snapshot
      // is an expected race and must not fail an already published preparation.
      if (!(error instanceof CallRepositoryError && error.code === "TEXT_ARTIFACT_STALE")) throw error;
    });
  }

  async retry(callId: string, artifactId: string) {
    const artifact = await this.repository.getTextArtifact(callId, artifactId);
    if (!artifact) throw new CallRepositoryError("TEXT_ARTIFACT_NOT_FOUND");
    if (artifact.status === "ready") return artifact;
    // New review validation gets a new identity; preserve the failed old evidence,
    // ready translations and approvals. Never retry an older compilation as current.
    if ((artifact.kind === "plan_review" || artifact.kind === "clarification_review") &&
        artifact.status === "failed" && artifact.generatorVersion.startsWith(`${TEXT_PROCESSOR_VERSION}:`)) {
      const source = await this.repository.getPlanSource(callId);
      if (source.compilationId !== artifact.compilationId || source.snapshotHash !== artifact.sourceHash)
        throw new CallRepositoryError("TEXT_ARTIFACT_STALE");
      return this.requestPlanReview(callId, { ...source, targetLanguage: artifact.targetLanguage });
    }
    // Corrected result semantics get a new artifact; failed historical evidence stays pinned.
    if (artifact.kind === "call_summary" && artifact.status === "failed" && /^summary-v(?:[456789]|10):/.test(artifact.generatorVersion) &&
        textGeneratorVersion(this.processor, "call_summary").startsWith("summary-v11:") && artifact.transcriptRevisionId)
      return this.requestTranscriptArtifact(callId, "call_summary", {sourceRevisionId:artifact.transcriptRevisionId,targetLanguage:artifact.targetLanguage});
    // The new native narrative policy fixes a known v6 generation failure.
    // Create a new artifact; keep failed evidence and queued v6 work immutable.
    if (artifact.kind === "call_summary" && artifact.status === "failed" && /^summary-v[67]:/.test(artifact.generatorVersion) &&
        (artifact.sourceContext?.version === 2 || artifact.sourceContext?.version === 3) &&
        /^summary-v(?:[89]|10|11):/.test(textGeneratorVersion(this.processor, "call_summary")) && artifact.transcriptRevisionId)
      return this.requestTranscriptArtifact(callId, "call_summary", {sourceRevisionId:artifact.transcriptRevisionId,targetLanguage:artifact.targetLanguage});
    const snapshot = await this.repository.get(callId);
    if (!snapshot) throw new CallRepositoryError("CALL_NOT_FOUND");
    const sourceLanguage = snapshot.compilation && ["plan_review", "clarification_review"].includes(artifact.kind)
      ? reviewSourceLanguage(snapshot.compilation, snapshot.languageContext?.detectedInputLanguage) : "*";
    this.#assertDirection(artifact.kind, sourceLanguage, artifact.targetLanguage);
    const policy = (artifact.kind === "plan_review" || artifact.kind === "clarification_review") && artifact.compilationId
      ? await this.repository.getCompilationPreparationPolicy(callId, artifact.compilationId) : null;
    const expectedGenerator = textGeneratorVersion(policy && this.processor.driver === "openai"
      ? {generatorVersion:`${TEXT_PROCESSOR_VERSION}:openai:${policy.review.model}`} : this.processor, artifact.kind);
    if (!compatibleTextGeneratorVersion(artifact.generatorVersion, expectedGenerator, artifact.kind)) throw new CallRepositoryError("TEXT_ARTIFACT_NOT_RETRYABLE");
    return this.repository.retryTextArtifact(callId, artifactId);
  }

  async process(job: DurableJob, baseLease: DurableJobLease) {
    if (!job.textArtifactId) throw new DurableJobExecutionError("DURABLE_JOB_TARGET_INVALID");
    const lease = () => ({ ...baseLease, generation: job.generation, attemptNumber: job.attemptCount, checkedAt: new Date().toISOString() });
    try {
      let artifact = await this.repository.claimTextArtifact(job.textArtifactId, lease());
      if (["ready", "stale", "cancelled"].includes(artifact.status)) return;
      const policy = ["plan_review", "clarification_review"].includes(artifact.kind) && artifact.compilationId
        ? await this.repository.getCompilationPreparationPolicy(artifact.callId,artifact.compilationId) : null;
      const snapshot = await this.repository.get(artifact.callId);
      if (!snapshot) throw new CallRepositoryError("CALL_NOT_FOUND");
      const sourceLanguage = snapshot.compilation && ["plan_review", "clarification_review"].includes(artifact.kind)
        ? reviewSourceLanguage(snapshot.compilation, snapshot.languageContext?.detectedInputLanguage) : "*";
      this.#assertDirection(artifact.kind, sourceLanguage, artifact.targetLanguage);
      const expectedGenerator=textGeneratorVersion(policy && this.processor.driver==='openai' ? {generatorVersion:`${TEXT_PROCESSOR_VERSION}:openai:${policy.review.model}`} : this.processor,artifact.kind);
      if (!compatibleTextGeneratorVersion(artifact.generatorVersion, expectedGenerator, artifact.kind)) throw new DurableJobExecutionError("TEXT_GENERATOR_UNAVAILABLE", { retryable: false });
      if (artifact.kind === "call_summary") {
        artifact = await this.repository.freezeTextArtifactContext(artifact.id,
          artifact.sourceContext ?? await buildSummarySourceContext(this.repository, artifact), lease());
        assertSummaryContext(artifact);
      }
      const inputs = await this.#inputs(artifact);
      // Fail local admission before paying for any part of an invalid assembled task.
      for (const input of inputs) validateTextProcessingInput(input);
      const completed = new Map((await this.repository.getTextArtifactChunks(artifact.id, lease())).map((chunk) => [chunk.index, chunk.payload]));
      const outputs: TextProcessingPayload[] = [];
      const needsCompaction = artifact.kind === "call_summary" && inputs.length > 1;
      // Job attempts bound each generation; this budget bounds all generations together.
      const requestLimit = textArtifactMaximumRequests;
      const runInput = async (input: TextProcessingInput, index: number, maximumRequests: number) => {
        if (completed.has(index)) {
          const cached = parsePayload(input.kind, completed.get(index));
          return input.kind === "call_summary" ? validateTextProcessingOutput(input, cached, {trustedStoredOutput:true}) : cached;
        }
        this.#assertDirection(artifact.kind, sourceLanguage, artifact.targetLanguage);
        const output = await this.processor.process(input, {
          maxProviderRequests: input.kind === "call_summary" && input.narrativeValidation !== "references" && ["native-summary-v2","native-summary-v3"].includes(input.nativeFormat??"") ? 2 : 1,
          signal: baseLease.signal, profile: policy?.review,
          ...(legacyReviewGenerator(artifact.generatorVersion,expectedGenerator,artifact.kind) ? {legacyReviewValidation:true} : {}),
          beforeProviderRequest: (request) => {
            this.#assertDirection(artifact.kind, sourceLanguage, artifact.targetLanguage);
            return this.repository.reserveTextArtifactProviderRequest({
            id: request.clientRequestId, artifactId: artifact.id, provider: request.provider, operationType: request.operationType,
            stage: `${artifact.kind}.${index}${request.repair?".grounding_repair":""}`, requestedModel: request.model, requestedServiceTier: request.requestedServiceTier, pricingVersion: policy?.pricingVersion, reserveUsdMicros: request.reserveUsdMicros, estimatedTokens: request.estimatedTokens, clientRequestId: request.clientRequestId,
            startedAt: request.startedAt, maxRequests: maximumRequests, durableJobGeneration: job.generation
            }, lease());
          },
          afterProviderRequest: (result) => this.repository.completeProviderOperation({
            diagnostics:result.diagnostics,
            actualServiceTier: result.actualServiceTier, retryAfterMs: result.retryAfterMs,
            operationId: result.clientRequestId, outcome: result.outcome, providerRequestId: result.providerRequestId,
            providerResponseId: result.providerResponseId, providerModel: result.providerModel, statusCode: result.statusCode,
            completedAt: result.completedAt, durationMs: result.durationMs, usage: result.usage && policy ? { ...result.usage, pricingVersion: `${policy.pricingVersion}:${result.actualServiceTier === "fast" || result.actualServiceTier === "priority" ? "fast" : result.actualServiceTier === "default" ? "default" : "unknown"}` } : result.usage,
            errorCode: result.outcome === "succeeded" ? null : result.validationCode ?? result.errorCode ?? "TEXT_PROVIDER_REQUEST_FAILED"
          })
        });
        await this.repository.saveTextArtifactChunk(artifact.id, index, output, lease());
        return output;
      };
      for (const [index, input] of inputs.entries()) {
        outputs.push(await runInput(input, index, requestLimit));
      }
      let payload = combinePayloads(artifact.kind, outputs, artifact.targetLanguage,
        supportsSummarySourceReferences(artifact.generatorVersion) ? "references" : undefined);
      if (needsCompaction && inputs[0]?.kind === "call_summary") {
        const extraction = callSummaryPayloadSchema.parse(payload);
        const allSegments = inputs.flatMap(input => input.kind === "call_summary" ? input.segments : []);
        const compactInput = await this.#assessmentInput(artifact, { ...inputs[0], extraction, segments: allSegments });
        try {
          validateTextProcessingInput(compactInput);
          payload = await runInput(compactInput, inputs.length, requestLimit);
        } catch (error) {
          // A compact view is optional. Keep the evidenced current-format details on a bounded provider failure.
          if (!(error instanceof TextProcessingError)) throw error;
          const assessment = compactInput.assessmentMode === "preserve" ? compactInput.fixedAssessment : compactInput.assessmentMode === "evaluate"
            ? {...uncertainAssessment(),criteria:compactInput.checks.filter(c=>c.id.startsWith("criterion.")).map(c=>({id:c.id,status:"uncertain" as const,sourceSegmentIds:[]}))} : undefined;
          payload = {...extraction,...(assessment ? {assessment} : {}), evaluationCoverage: {
            version:1,status:"partial",reason:error.code==="TEXT_INPUT_TOO_LARGE"?"input_limit":"assessment_unavailable",
            extractedParts:outputs.length,totalParts:inputs.length
          }};
          await this.repository.saveTextArtifactChunk(artifact.id, inputs.length, payload, lease());
        }
      }
      if (artifact.kind === "call_summary" && artifact.sourceContext) {
        payload = composeCalendarSummary(callSummaryPayloadSchema.parse(payload), artifact.sourceContext, artifact.targetLanguage, artifact.generatorVersion);
      }
      await this.repository.completeTextArtifact(artifact.id, payload, lease());
    } catch (error) {
      if (error instanceof PreparationPolicyError) throw new DurableJobExecutionError(error.code, { cause: error, defer: true, retryAfterMs: error.retryAfterMs });
      const code = error instanceof TextProcessingError || error instanceof DurableJobExecutionError || error instanceof CallRepositoryError || error instanceof TextArtifactServiceError || error instanceof BetaControlError ? error.code : "TEXT_ARTIFACT_GENERATION_FAILED";
      const retryable = error instanceof TextProcessingError || error instanceof DurableJobExecutionError ? error.retryable :
        !(error instanceof CallRepositoryError) && !(error instanceof TextArtifactServiceError) && !(error instanceof BetaControlError);
      await this.repository.failTextArtifact(job.textArtifactId, code, lease(), !retryable || job.attemptCount >= job.maxAttempts).catch(() => undefined);
      throw new DurableJobExecutionError(code, { cause: error, retryAfterMs: error instanceof TextProcessingError ? error.retryAfterMs : undefined,
        retryable });
    }
  }

  async #inputs(artifact: CallTextArtifact): Promise<TextProcessingInput[]> {
    if (artifact.kind === "plan_review" || artifact.kind === "clarification_review") {
      if (!artifact.compilationId) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
      const compilation = await this.repository.getTextArtifactSourceCompilation(artifact.callId, artifact.compilationId);
      if (!compilation || compilation.snapshotHash !== artifact.sourceHash) throw new CallRepositoryError("TEXT_ARTIFACT_STALE");
      return chunkBySize(planReviewFields(compilation)).map((fields) => ({ kind: artifact.kind as "plan_review" | "clarification_review", targetLanguage: artifact.targetLanguage, fields }));
    }
    if (!artifact.transcriptRevisionId) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    const source = await this.repository.getTranscriptRevision(artifact.callId, artifact.transcriptRevisionId);
    if (!source || source.sourceHash !== artifact.sourceHash) throw new CallRepositoryError("TEXT_ARTIFACT_STALE");
    if (artifact.kind === "transcript_translation") return chunkBySize(source.segments).map((segments) => ({ kind: "transcript_translation", targetLanguage: artifact.targetLanguage, segments }));
    const compilation = artifact.compilationId ? await this.repository.getTextArtifactSourceCompilation(artifact.callId, artifact.compilationId) : null;
    if (!compilation?.compiledBrief) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    if (artifact.sourceContext?.compilationSnapshotHash !== compilation.snapshotHash || artifact.sourceContext?.callAttemptId !== source.callAttemptId)
      throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    // These are committed original segments retrieved from storage, never a claim
    // taken from the brief, recipient speech or a model/tool authorization.
    const makeInput = (segments: typeof source.segments) => ({ ...summaryInput(compilation, segments, artifact.targetLanguage),
      ...(/^summary-v(?:9|10|11):/.test(artifact.generatorVersion) ? {assessmentBasis: "conversation" as const} : {}),
      ...(supportsSummarySourceReferences(artifact.generatorVersion) ? {narrativeValidation: "references" as const} : {}),
      ...(artifact.generatorVersion.startsWith("summary-v11:") ? {appointmentResultBasis: "observed" as const} : {}),
      ...(artifact.sourceContext ? { sourceContext: assertSummaryContext(artifact) } : {}),
      ...(/^summary-v(?:[6789]|10|11):/.test(artifact.generatorVersion) && (artifact.sourceContext?.version === 2 || artifact.sourceContext?.version === 3) && (/^summary-v(?:[89]|10|11):/.test(artifact.generatorVersion)||artifact.sourceContext.nativeAppointmentAuthorization)
        ? { nativeFormat: /^summary-v(?:[89]|10|11):/.test(artifact.generatorVersion)?"native-summary-v3" as const:artifact.generatorVersion.startsWith("summary-v7:") ? "native-summary-v2" as const : "native-summary-v1" as const, nativeTaskSources: {
          objective: compilation.rawBrief.objective, context: compilation.rawBrief.context,
          allowedFacts: compilation.rawBrief.allowedFacts, clarificationAnswers: compilation.rawBrief.clarificationAnswers,
          ...(/^summary-v(?:[89]|10|11):/.test(artifact.generatorVersion)?{deliveryInstruction:compilation.rawBrief.deliveryInstruction}:{})
        } } : {}),
      applicationFacts: { transcriptPersisted: true as const, resultHandling: compilation.compiledBrief!.resultHandling } });
    if (supportsSummarySourceReferences(artifact.generatorVersion) && source.segments.length <= 1000) {
      const whole = makeInput(source.segments);
      try {
        validateTextProcessingInput(whole);
        return [await this.#assessmentInput(artifact, whole)];
      } catch (error) {
        if (!(error instanceof TextProcessingError) || error.code !== "TEXT_INPUT_TOO_LARGE") throw error;
      }
    }
    const inputs = chunkBySize(source.segments).map(makeInput);
    return inputs.length === 1 ? [await this.#assessmentInput(artifact, inputs[0]!)] : inputs;
  }

  async #assessmentInput(artifact: CallTextArtifact, input: Extract<TextProcessingInput,{kind:"call_summary"}>): Promise<Extract<TextProcessingInput,{kind:"call_summary"}>> {
    if (!supportsSummaryAssessment(artifact.generatorVersion) || this.processor.driver !== "openai" || !artifact.transcriptRevisionId) return input;
    const source = await this.repository.getTranscriptRevision(artifact.callId,artifact.transcriptRevisionId);
    if (!source?.callAttemptId) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    const attempt = await this.repository.getAttempt(artifact.callId,source.callAttemptId);
    const saved = await this.repository.getCallAssessment(artifact.callId,source.callAttemptId);
    const priorArtifact = (await this.repository.listTextArtifacts(artifact.callId)).find(a => a.status === "ready" && a.contextHash === artifact.contextHash &&
      a.generatorVersion === artifact.generatorVersion && a.transcriptRevisionId === source.id && a.payload && "assessment" in a.payload && a.payload.assessment);
    if (saved?.decision && saved.sourceHash === source.sourceHash && saved.summary.transcriptRevisionId === source.id &&
        saved.summary.evaluatorVersion?.endsWith(`:${artifact.generatorVersion}`) && saved.contextHash === artifact.contextHash && priorArtifact) {
      return {...input,assessmentMode:"preserve",fixedAssessment:saved.decision};
    }
    const snapshot = await this.repository.get(artifact.callId);
    const language = attempt?.contentLanguage ?? snapshot?.languageContext?.taskContentLanguage;
    if (!language) throw new CallRepositoryError("TEXT_ARTIFACT_INVALID");
    if (language !== artifact.targetLanguage) {
      await this.repository.enqueueTextArtifact({callId:artifact.callId,kind:"call_summary",compilationId:artifact.compilationId!,
        transcriptRevisionId:source.id,sourceHash:source.sourceHash,targetLanguage:language,generatorVersion:artifact.generatorVersion});
      // This language can have its summary while the one canonical assessment is queued.
      // It must not independently grade or settle the call.
      return input;
    }
    return {...input,assessmentMode:"evaluate"};
  }

  async #find(callId: string, kind: TextArtifactKind, compilationId: string | null, transcriptRevisionId: string | null, sourceHash: string, targetLanguage: TextLanguage, generatorVersion=textGeneratorVersion(this.processor,kind)) {
    const matching = (await this.repository.listTextArtifacts(callId)).filter(item => item.kind === kind && item.compilationId === compilationId &&
      item.transcriptRevisionId === transcriptRevisionId && item.sourceHash === sourceHash && item.targetLanguage === targetLanguage && !["stale", "cancelled"].includes(item.status));
    // Successful historical reports and queued jobs remain pinned. Failed native
    // jobs may obtain a new-format artifact without overwriting the original.
    return matching.find(item => item.generatorVersion === generatorVersion) ??
      matching.find(item => compatibleTextGeneratorVersion(item.generatorVersion, generatorVersion, kind) &&
        !(item.status === "failed" && legacyReviewGenerator(item.generatorVersion,generatorVersion,kind)) &&
        !(item.status === "failed" && /^summary-v(?:[456789]|10):/.test(item.generatorVersion) && generatorVersion.startsWith("summary-v11:")) &&
        !((item.sourceContext?.version === 2 || item.sourceContext?.version === 3) && (
          (item.sourceContext.nativeAppointmentAuthorization&&/^summary-v(?:[6789]|10|11):/.test(generatorVersion) && /^summary-v[45]:/.test(item.generatorVersion)) ||
          (/^summary-v(?:[89]|10|11):/.test(generatorVersion) && /^summary-v[67]:/.test(item.generatorVersion) && item.status === "failed"))));
  }
  #assertDirection(kind: TextArtifactKind, sourceLanguage: string, targetLanguage: TextLanguage) {
    if (!this.capabilities.enabled) throw new TextArtifactServiceError("TEXT_GENERATION_DISABLED");
    if (!textDirectionEnabled(this.capabilities, kind, sourceLanguage, targetLanguage)) throw new TextArtifactServiceError("TEXT_DIRECTION_UNSUPPORTED");
  }
}

function reviewKind(compilation: CallCompilation): "plan_review" | "clarification_review" {
  return compilation.compiledBrief && compilation.policyDecision.status === "ready_for_review" ? "plan_review" : "clarification_review";
}

function reviewSourceLanguage(compilation: CallCompilation, detectedInputLanguage?: string | null) {
  return reviewKind(compilation) === "clarification_review"
    ? compilation.compiledBrief?.sourceLanguage ?? detectedInputLanguage ?? "*"
    : compilation.rawBrief.locale;
}

export function chunkBySize<T extends { id: string; text: string }>(items: T[]): T[][] {
  const chunks: T[][] = []; let current: T[] = []; let size = 0;
  for (const item of items) {
    const length = item.id.length + item.text.length;
    if (length > 28_000) throw new TextProcessingError("TEXT_INPUT_TOO_LARGE");
    if (current.length && (size + length > 28_000 || current.length >= 250)) { chunks.push(current); current = []; size = 0; }
    current.push(item); size += length;
  }
  if (current.length || !chunks.length) chunks.push(current);
  if (chunks.length > 8) throw new TextProcessingError("TEXT_INPUT_TOO_LARGE");
  return chunks;
}

function parsePayload(kind: TextArtifactKind, payload: unknown): TextProcessingPayload {
  return kind === "call_summary" ? callSummaryPayloadSchema.parse(payload) : kind === "transcript_translation" ? transcriptTranslationPayloadSchema.parse(payload) : planReviewPayloadSchema.parse(payload);
}

export function combinePayloads(kind: TextArtifactKind, outputs: TextProcessingPayload[], language: TextLanguage, narrativeValidation?: "references"): TextProcessingPayload {
  if (kind === "plan_review" || kind === "clarification_review") return { fields: outputs.flatMap((output) => (output as PlanReviewPayload).fields) };
  if (kind === "transcript_translation") {
    const segments = outputs.flatMap((output) => transcriptTranslationPayloadSchema.parse(output).segments);
    return { segments, text: segments.map((segment) => segment.text).join("\n") };
  }
  const summaries = outputs.map((output) => callSummaryPayloadSchema.parse(output));
  if (!summaries.length || summaries.some(summary => summary.findings.length !== summaries[0]!.findings.length)) throw new TextProcessingError("TEXT_RESPONSE_INVALID");
  if (summaries.length === 1) return summaries[0]!;
  const findings = summaries[0]!.findings.map((first, index) => {
    const candidates = summaries.map(summary => summary.findings[index]);
    if (candidates.some(finding => !finding || finding.id !== first.id)) throw new TextProcessingError("TEXT_RESPONSE_INVALID");
    const present = candidates as CallSummaryPayload["findings"];
    if (narrativeValidation === "references") {
      // Separate partial observations cannot establish a whole-call verdict.
      // Preserve their prose; wording differences are not contradictions.
      return { ...first, text: [...new Set(present.map(finding => finding.text))].join("\n").slice(0, 4000), certainty: "unknown" as const,
        sourceSegmentIds: [...new Set(present.flatMap(finding => finding.sourceSegmentIds))].slice(0, 30) };
    }
    const reported = present.filter(finding => finding.certainty !== "unknown");
    const unique = new Set(reported.map(finding => `${finding.certainty}:${finding.text.trim()}`));
    if (unique.size === 1 && !present.some(finding => finding.certainty === "unknown" && finding.sourceSegmentIds.length)) {
      return { ...reported[0]!, sourceSegmentIds: [...new Set(reported.flatMap((answer) => answer.sourceSegmentIds))].slice(0, 30) };
    }
    if (unique.size === 0) {
      const sourceSegmentIds = [...new Set(present.flatMap(finding => finding.sourceSegmentIds))].slice(0, 30);
      return { ...first, text: sourceSegmentIds.length && new Set(present.map(finding => finding.text)).size > 1 ? uncertaintyText(language, first.text) : first.text, sourceSegmentIds };
    }
    return { ...first, text: uncertaintyText(language, first.text), certainty: "unknown" as const,
      sourceSegmentIds: [...new Set(present.flatMap(finding => finding.sourceSegmentIds))].slice(0, 30) };
  });
  const unresolvedAnswers = narrativeValidation !== "references" && findings.some((finding, index) => finding.certainty === "unknown" && summaries.some(summary => summary.findings[index]?.certainty !== "unknown"));
  const mergedSteps = new Map<string, CallSummaryPayload["nextSteps"][number]>();
  for (const step of summaries.flatMap((summary) => summary.nextSteps)) {
    const prior = mergedSteps.get(step.text.trim());
    mergedSteps.set(step.text.trim(), { text: step.text, sourceSegmentIds: [...new Set([...(prior?.sourceSegmentIds ?? []), ...step.sourceSegmentIds])].slice(0, 30) });
  }
  // Keep cited steps where the chunk answers agree; conflicting evidence stays explicitly unresolved.
  const modern = summaries.every(summary => summary.schemaVersion === 3);
  const native = summaries.find(s => s.appointmentExtraction?.nativeOutcome)?.appointmentExtraction?.nativeOutcome;
  return { schemaVersion: modern ? 3 : 2, overview: [], findings, nextSteps: narrativeValidation === "references" || unresolvedAnswers ? [] : [...mergedSteps.values()].slice(0, 30),
    ...(modern ? { appointmentExtraction: { candidates: [], conditions: [], ...(native ? { nativeOutcome: {
      operation: native.operation, disposition: "unconfirmed" as const, candidateId: null, previousAppointmentReleased: null, sourceSegmentIds: []
    } } : {}) }, unresolvedDetails: narrativeValidation === "references" ? [] : [
      ...summaries.flatMap(s => s.unresolvedDetails ?? []),
      ...(unresolvedAnswers ? [{ checkId: findings[0]!.id, reason: "conversation_evidence" as const, text: uncertaintyText(language, "…") }] : [])
    ].slice(0, 30) } : {}),
    unresolved: modern ? [] : [...new Set([...summaries.flatMap((summary) => summary.unresolved), ...(unresolvedAnswers ? [uncertaintyText(language, summaries[0]!.unresolved[0] ?? summaries[0]!.findings[0]?.text ?? "…")] : [])])].slice(0, 30) } satisfies CallSummaryPayload;
}

function uncertaintyText(language: TextLanguage, fallback: string) {
  return Object.hasOwn(multiPartUncertainty, language) ? multiPartUncertainty[language as keyof typeof multiPartUncertainty] : fallback;
}

const multiPartUncertainty: Record<(typeof TEXT_LANGUAGES)[number], string> = {
  en: "The transcript spans several parts. Review the cited original passages to resolve differences and confirm next steps.",
  de: "Das Transkript umfasst mehrere Teile. Prüfen Sie die zitierten Originalstellen, um Unterschiede zu klären und nächste Schritte zu bestätigen.",
  fr: "La transcription comprend plusieurs parties. Consultez les passages originaux cités pour clarifier les différences et confirmer les prochaines étapes.",
  it: "La trascrizione comprende più parti. Consulta i passaggi originali citati per chiarire le differenze e confermare i prossimi passi.",
  ru: "Расшифровка состоит из нескольких частей. Проверьте приведённые фрагменты оригинала, чтобы уточнить различия и подтвердить следующие шаги.",
  uk: "Розшифровка складається з кількох частин. Перевірте наведені фрагменти оригіналу, щоб уточнити відмінності й підтвердити наступні кроки."
};
