import { randomUUID } from "node:crypto";
import { normalizeCreateCallBriefInput, callSummaryPayloadSchema, defaultPreparationRuntimePolicy, type SourceSegment } from "@callassist/contracts";
import { describe, expect, it, vi } from "vitest";
import { DeterministicBriefCompiler } from "../brief-compiler/brief-compiler";
import { InMemoryCallRepository } from "../storage/in-memory-call-repository";
import { MockTextProcessor } from "./mock-text-processor";
import { TextArtifactService } from "./text-artifact-service";
import { summaryInput } from "./summary-input";
import { buildSummarySourceContext } from "./summary-source";
import { textGeneratorVersion, compatibleTextGeneratorVersion, TextProcessingError, type TextProcessingInput, type TextProcessor } from "./text-processor";
import { allTextDirections } from "./text-capabilities";
import { nativeAuthority } from "../test-helpers/native-appointment";
import { createCompilationSnapshotHash } from "../brief-compiler/compilation-integrity";
import { OpenAITextProcessor } from "./openai-text-processor";

const raw = normalizeCreateCallBriefInput({ recipientName: "Office", phoneNumber: "+41710000001", objective: "Ask about office hours",
  assistantProfileId: "sebastian", representedPersonFirstName: "Anna", representedPersonLastName: "Example", locale: "en-GB",
  audioRetentionDays: 0, allowLanguageSwitch: false, allowedFacts: [] });

async function setup(long: boolean|"over_limit"|"many_segments" = false, failCompaction = false, override?: TextProcessor, automatic = false, legacy: boolean | "v4" | "v5" | "v6" | "v7" | "v8" | "v9" | "v10" = false, native: boolean|"general"|"holistic" = false) {
  const repository = new InMemoryCallRepository();
  const taskRaw=native===true?{...raw,objective:"Ask the price; book only if it costs at most CHF 100."}:raw;
  const compilation = await new DeterministicBriefCompiler().compile(taskRaw,1,native==="holistic"?{policy:{...defaultPreparationRuntimePolicy,promptVersion:"preparation-live-holistic-2026-11-11"}}:native==="general"?{policy:{...defaultPreparationRuntimePolicy,promptVersion:"preparation-live-native-integrity-2026-11-08"}}:{});
  if (native===true) {
    if(!compilation.compiledBrief || compilation.compiledBrief.schemaVersion==="11")throw new Error("Expected historical fixture");
    compilation.compilerVersion = "brief-compiler-12";
    compilation.compiledBrief = { ...compilation.compiledBrief!, schemaVersion: "9", contextAppendix: [], appointmentAuthorization: null,
      nativeAppointmentAuthorization: {...nativeAuthority,limits:{finishBy:null,maxTotalPrice:{amount:100,currency:"CHF"}}}, localizedObjective: taskRaw.objective,
      successCriteria: ["Learn the price; book only if it costs at most CHF 100."],
      orderedQuestions: [{...compilation.compiledBrief!.orderedQuestions[0]!,text:"What is the total price?"}] };
    compilation.snapshotHash = createCompilationSnapshotHash(compilation);
  }
  const brief = await repository.create(taskRaw, compilation);
  await repository.approveCompilation(brief.id, { revision: compilation.revision, snapshotHash: compilation.snapshotHash,
    review: { mode: "original", language: "en-GB", selectionRevision: 1 } });
  const { attempt } = await repository.startAttempt(brief.id, { provider: "twilio" });
  await repository.attachProviderCall(attempt.id, "CA-test", "in-progress");
  const { recording } = await repository.beginRecording(brief.id);
  await repository.attachProviderRecording(recording.id, "RE-test", "in-progress");
  await repository.applyRecordingStatus({ callBriefId: brief.id, recordingId: recording.id, providerCallId: "CA-test", providerRecordingId: "RE-test", providerStatus: "completed", durationSeconds: 60, channels: 2 });
  await repository.claimFinalTranscript(recording.id, "test-model");
  const segments = native===true ? [{role:"assistant" as const,text:"What is the total price?",startSeconds:0,endSeconds:1},
    {role:"recipient" as const,text:"It costs CHF 150.",startSeconds:2,endSeconds:3}] :
    (long==="many_segments"?Array.from({length:1001},(_,i)=>i):long==="over_limit"?[0,1,2,3]:long ? [0, 1, 2] : [0]).map(index => ({ role: "recipient" as const, text: long && long!=="many_segments" ? "Open on weekdays. ".repeat(900) : "Open on weekdays.", startSeconds: index * 10, endSeconds: index * 10 + 9 }));
  const mock = new MockTextProcessor();
  const process = vi.fn(async (input: TextProcessingInput) => {
    if (failCompaction && input.kind === "call_summary" && input.extraction) throw new TextProcessingError("TEXT_REQUEST_FAILED");
    return mock.process(input);
  });
  const processor: TextProcessor = override ?? { ...mock, driver: "mock", model: mock.model, generatorVersion: mock.generatorVersion, process };
  await repository.completeFinalTranscript(recording.id, segments.map(s => s.text).join("\n"), segments, undefined,
    automatic ? { summaryGeneratorVersion: legacy ? textGeneratorVersion(processor, "call_summary").replace(/^summary-v\d+:/, typeof legacy === "string" ? `summary-${legacy}:` : "summary-v4:") : textGeneratorVersion(processor, "call_summary") } : undefined);
  const service = new TextArtifactService(repository, processor, { enabled: true, directions: allTextDirections() });
  const revision = (await repository.getCurrentTranscriptRevision(brief.id))!;
  const artifact = automatic ? (await repository.listTextArtifacts(brief.id)).find(a => a.kind === "call_summary")!
    : await service.requestTranscriptArtifact(brief.id, "call_summary", { sourceRevisionId: revision.id, targetLanguage: "en" });
  const job = (await repository.claimDueDurableJob({ types: ["text_artifact_generation"], workerId: randomUUID(), now: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() }))!;
  const lease = { jobId: job.id, workerId: job.leaseOwner!, checkedAt: new Date().toISOString(), generation: job.generation, attemptNumber: job.attemptCount };
  return { repository, service, job, lease, artifact, process, compilation, revision };
}

describe("summary execution", () => {
  it("builds and evaluates the new source-free native summary context without changing historical readers",async()=>{
    const h=await setup(false,false,undefined,false,false,"holistic");await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).toMatchObject({nativeFormat:"native-summary-v3",assessmentBasis:"conversation",narrativeValidation:"references",appointmentResultBasis:"observed",sourceContext:{version:3,representedPerson:raw.representedPerson}});
    expect((await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id))?.status).toBe("ready");
  });
  it("pins original task sources for the general profile as well as appointments",async()=>{
    const h=await setup(false,false,undefined,false,false,"general");await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).toMatchObject({nativeFormat:"native-summary-v3",nativeTaskSources:{objective:raw.objective,context:raw.context,allowedFacts:raw.allowedFacts}});
  });
  it("pins queued v8 work and never silently reevaluates its saved assessment",async()=>{
    const h=await setup(false,false,undefined,true,"v8","holistic");
    await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).not.toHaveProperty("assessmentBasis");
    const saved=await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id);
    expect(saved?.generatorVersion).toMatch(/^summary-v8:/);
    expect((await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).id).toBe(h.artifact.id);
    expect(h.process).toHaveBeenCalledTimes(1);
  });
  it("pins queued v6 native instructions and reuses its successful report",async()=>{
    const h=await setup(false,false,undefined,true,"v6",true);
    expect((await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).id).toBe(h.artifact.id);
    await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).toMatchObject({nativeFormat:"native-summary-v1"});
    expect((await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).id).toBe(h.artifact.id);
  });
  it("preserves queued and ready v9 inputs without applying the v10 narrative policy",async()=>{
    const h=await setup(false,false,undefined,true,"v9","holistic");
    expect((await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).id).toBe(h.artifact.id);
    await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).toMatchObject({nativeFormat:"native-summary-v3",assessmentBasis:"conversation",sourceContext:{version:3,representedPerson:raw.representedPerson}});
    expect(h.process.mock.calls[0]![0]).not.toHaveProperty("narrativeValidation");
    const saved=await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id);
    expect(saved).toMatchObject({status:"ready",generatorVersion:expect.stringMatching(/^summary-v9:/)});
    expect(await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).toEqual(saved);
    expect(await h.service.retry(h.artifact.callId,h.artifact.id)).toEqual(saved);
    expect(h.process).toHaveBeenCalledTimes(1);
  });
  it("keeps queued and ready v10 results pinned without the observed-operation policy",async()=>{
    const h=await setup(false,false,undefined,true,"v10","holistic");
    await h.service.process(h.job,h.lease);
    expect(h.process.mock.calls[0]![0]).toMatchObject({nativeFormat:"native-summary-v3",assessmentBasis:"conversation",narrativeValidation:"references"});
    expect(h.process.mock.calls[0]![0]).not.toHaveProperty("appointmentResultBasis");
    const saved=await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id);
    expect(saved).toMatchObject({status:"ready",generatorVersion:expect.stringMatching(/^summary-v10:/)});
    expect(await h.service.requestTranscriptArtifact(h.artifact.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:"en"})).toEqual(saved);
    expect(await h.service.retry(h.artifact.callId,h.artifact.id)).toEqual(saved);
    expect(h.process).toHaveBeenCalledTimes(1);
  });
  it.each(["v4","v5","v6","v7","v8","v9","v10"] as const)("retries a failed native %s report as a new v11 artifact without rewriting the failed evidence",async version=>{
    const h=await setup(false,false,new MockTextProcessor({fixture:()=>({})}),true,version,true);
    await expect(h.service.process(h.job,h.lease)).rejects.toMatchObject({code:"TEXT_RESPONSE_INVALID"});
    await h.repository.failDurableJob(h.job.id,h.lease.workerId,"TEXT_RESPONSE_INVALID",new Date().toISOString(),new Date().toISOString(),false);
    const old=await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id);
    expect(old).toMatchObject({status:"failed",sourceContext:{version:2}});
    const next=await h.service.retry(h.artifact.callId,h.artifact.id);
    expect(next).toMatchObject({status:"queued",generatorVersion:expect.stringMatching(/^summary-v11:/),
      sourceHash:old!.sourceHash,transcriptRevisionId:old!.transcriptRevisionId,compilationId:old!.compilationId});
    expect(next.id).not.toBe(h.artifact.id);
    expect(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id)).toEqual(old);
    expect(await h.service.retry(h.artifact.callId,h.artifact.id)).toEqual({...next,updatedAt:expect.any(String)});
  });
  it("creates a separate native v11 report, reevaluates an old partial and reuses the new immutable result", async () => {
    const seen: TextProcessingInput[] = [];
    const processor = new OpenAITextProcessor({apiKey:"fixture",fetchImplementation:async (_url, init) => {
      const input=JSON.parse(JSON.parse(String(init!.body)).input[1].content);seen.push(input);
      return Response.json({output_text:JSON.stringify({schemaVersion:3,overview:[],nextSteps:[],unresolved:[],unresolvedDetails:[],
        findings:input.checks.map((check:{id:string})=>({id:check.id,label:"Price",text:"CHF 150, above the approved limit.",certainty:"reported",sourceSegmentIds:[input.segments[1].id]})),
        appointmentExtraction:{candidates:[],conditions:[],...(input.nativeFormat?{nativeOutcome:{operation:"book",disposition:"not_required",candidateId:null,previousAppointmentReleased:null,sourceSegmentIds:[input.segments[0].id,input.segments[1].id]}}:{})},
        assessment:{conversation:{status:"confirmed",category:"task_answer",questionSegmentId:input.segments[0].id,answerSegmentId:input.segments[1].id,answerQuote:input.segments[1].text},goal:{status:"achieved",sourceSegmentIds:[input.segments[1].id]},
          criteria:input.checks.filter((c:{id:string})=>c.id.startsWith("criterion.")).map((c:{id:string})=>({id:c.id,status:"achieved",sourceSegmentIds:[input.segments[1].id]}))}})});
    }});
    const h=await setup(false,false,processor,true,"v5",true);
    await h.service.process(h.job,h.lease);
    const old=(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id))!;
    expect(callSummaryPayloadSchema.parse(old.payload).assessment?.goal.status).toBe("partial");
    const before=await h.repository.exportCallTextData(old.callId);
    await h.repository.completeDurableJob(h.job.id,h.lease.workerId,new Date().toISOString());
    const fresh=await h.service.requestTranscriptArtifact(old.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:old.targetLanguage});
    expect(fresh.id).not.toBe(old.id);expect(fresh.generatorVersion).toMatch(/^summary-v11:/);
    const job=(await h.repository.claimDueDurableJob({types:["text_artifact_generation"],workerId:randomUUID(),now:new Date().toISOString(),leaseExpiresAt:new Date(Date.now()+60000).toISOString()}))!;
    await h.service.process(job,{jobId:job.id,workerId:job.leaseOwner!,generation:job.generation,attemptNumber:job.attemptCount,checkedAt:new Date().toISOString()});
    const saved=(await h.repository.getTextArtifact(old.callId,fresh.id))!;
    expect(saved.status).toBe("ready");expect(callSummaryPayloadSchema.parse(saved.payload).assessment?.goal.status).toBe("achieved");
    expect(seen.map(i=>i.kind==="call_summary"?[i.nativeFormat,i.assessmentMode]:null)).toEqual([[undefined,"evaluate"],["native-summary-v3","evaluate"]]);
    expect(seen[0]).not.toHaveProperty("nativeTaskSources");
    expect(seen[1]).toMatchObject({nativeTaskSources:{objective:h.compilation.rawBrief.objective,context:raw.context,allowedFacts:raw.allowedFacts,clarificationAnswers:raw.clarificationAnswers}});
    expect((await h.repository.get(old.callId))!.brief.lifecycle?.assessment?.goal).toBe("achieved");
    expect(await h.repository.getTextArtifact(old.callId,old.id)).toEqual(old);
    expect((await h.repository.exportCallTextData(old.callId)).assessments).toEqual(before.assessments);
    expect(await h.service.requestTranscriptArtifact(old.callId,"call_summary",{sourceRevisionId:h.revision.id,targetLanguage:old.targetLanguage})).toEqual(saved);
    expect(seen).toHaveLength(2);
  });
  it("finishes a queued v4 job with the original version and reuses its ready result", async () => {
    const h = await setup(false, false, undefined, true, true);
    expect(h.artifact.generatorVersion).toContain("summary-v4:");
    expect((await h.service.requestTranscriptArtifact(h.artifact.callId, "call_summary", {
      sourceRevisionId: h.revision.id, targetLanguage: "en"
    })).id).toBe(h.artifact.id);
    await h.service.process(h.job, h.lease);
    const saved = (await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id))!;
    expect(saved.status).toBe("ready");
    expect(saved.generatorVersion).toBe(h.artifact.generatorVersion);
    expect(await h.service.requestTranscriptArtifact(h.artifact.callId, "call_summary", {
      sourceRevisionId: h.revision.id, targetLanguage: "en"
    })).toEqual(saved);
    expect(await h.service.retry(h.artifact.callId, h.artifact.id)).toEqual(saved);
    expect(h.process).toHaveBeenCalledTimes(1);
  });
  it("resumes an automatically retried v4 job without changing its generator or cached extraction", async () => {
    const h = await setup(false, false, undefined, true, true);
    await h.repository.claimTextArtifact(h.artifact.id, h.lease);
    const sourceContext = await buildSummarySourceContext(h.repository, h.artifact);
    await h.repository.freezeTextArtifactContext(h.artifact.id, sourceContext, h.lease);
    const cached = await new MockTextProcessor().process({ ...summaryInput(h.compilation, h.revision.segments, "en"), sourceContext });
    await h.repository.saveTextArtifactChunk(h.artifact.id, 0, cached, h.lease);
    await h.repository.failDurableJob(h.job.id, h.job.leaseOwner!, "TEXT_RESPONSE_INVALID", new Date().toISOString(), new Date().toISOString(), true);
    const job = (await h.repository.claimDueDurableJob({ types: ["text_artifact_generation"], workerId: h.lease.workerId,
      now: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() }))!;
    await h.service.process(job, { ...h.lease, generation: job.generation, attemptNumber: job.attemptCount });
    expect(await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id)).toMatchObject({
      status: "ready", generatorVersion: h.artifact.generatorVersion
    });
    expect(h.process).not.toHaveBeenCalled();
  });
  it("does not treat different providers or extraction versions as compatible", () => {
    const expected = "summary-v5:grounded-v3:openai:model-a";
    expect(compatibleTextGeneratorVersion("summary-v4:grounded-v3:openai:model-a", expected, "call_summary")).toBe(true);
    for (const actual of ["summary-v4:grounded-v3:openai:model-b", "summary-v4:grounded-v2:openai:model-a", "summary-v3:grounded-v3:openai:model-a"])
      expect(compatibleTextGeneratorVersion(actual, expected, "call_summary")).toBe(false);
    expect(compatibleTextGeneratorVersion("summary-v4:grounded-v3:openai:model-a", expected, "transcript_translation")).toBe(false);
  });
  it.each([false,true])("resumes a saved projection diagnostic while rechecking core evidence (invalid core: %s)",async invalidCore=>{
    const h=await setup(false,false,undefined,true,false,"holistic");
    await h.repository.claimTextArtifact(h.artifact.id,h.lease);
    const sourceContext=await buildSummarySourceContext(h.repository,h.artifact);
    await h.repository.freezeTextArtifactContext(h.artifact.id,sourceContext,h.lease);
    const cached=callSummaryPayloadSchema.parse(await new MockTextProcessor().process({
      ...summaryInput(h.compilation,h.revision.segments,"en"),sourceContext,nativeFormat:"native-summary-v3",
      assessmentBasis:"conversation",narrativeValidation:"references",appointmentResultBasis:"observed"
    }));
    cached.appointmentProjectionIssue={fieldPath:"appointmentExtraction.candidates.0.sourceSegmentIds",reason:"unknown_source"};
    if(invalidCore)cached.findings[0]!.sourceSegmentIds=["foreign-source"];
    await h.repository.saveTextArtifactChunk(h.artifact.id,0,cached,h.lease);
    await h.repository.failDurableJob(h.job.id,h.job.leaseOwner!,"TEXT_REQUEST_FAILED",new Date().toISOString(),new Date().toISOString(),false);
    await h.service.retry(h.artifact.callId,h.artifact.id);
    const job=(await h.repository.claimDueDurableJob({types:["text_artifact_generation"],workerId:h.lease.workerId,
      now:new Date().toISOString(),leaseExpiresAt:new Date(Date.now()+60000).toISOString()}))!;
    const run=h.service.process(job,{...h.lease,generation:job.generation,attemptNumber:job.attemptCount});
    if(invalidCore)await expect(run).rejects.toMatchObject({code:"TEXT_RESPONSE_INVALID"});
    else {
      await run;
      expect(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id)).toMatchObject({status:"ready",payload:{appointmentProjectionIssue:cached.appointmentProjectionIssue}});
    }
    expect(h.process).not.toHaveBeenCalled();
  });
  it("automatically queues the stored transcript, retries invalid output and publishes without a user request", async () => {
    let count = 0;
    const processor = new OpenAITextProcessor({ apiKey: "test", fetchImplementation: async (_url, init) => {
      const input = JSON.parse(JSON.parse(String(init!.body)).input[1].content);
      expect(input.applicationFacts).toEqual({ transcriptPersisted: true, resultHandling: "capture_in_callassist" });
      count++;
      const valid = { schemaVersion: 3, appointmentExtraction: { candidates: [], conditions: [] }, unresolvedDetails: [], overview: [], findings: input.checks.map((check: {id:string}) => ({
        id: check.id, label: "Opening hours", text: "Open on weekdays.", certainty: "reported", sourceSegmentIds: [input.segments[0].id]
      })), nextSteps: [], unresolved: [], assessment: {
        conversation: { status: "uncertain", category: "uncertain", questionSegmentId: null, answerSegmentId: null, answerQuote: "" },
        goal: { status: "uncertain", sourceSegmentIds: [] },
        criteria: input.checks.filter((c:{id:string}) => c.id.startsWith("criterion.")).map((c:{id:string}) => ({ id:c.id,status:"uncertain",sourceSegmentIds:[] }))
      } };
      return Response.json({ output_text: JSON.stringify(count === 1 ? { ...valid, findings: [] } : valid) });
    } });
    const h = await setup(false, false, processor, true);
    expect(h.artifact).toBeDefined();
    await expect(h.service.process(h.job, h.lease)).rejects.toMatchObject({ code: "TEXT_RESPONSE_INVALID", retryable: true });
    await h.repository.failDurableJob(h.job.id, h.job.leaseOwner!, "TEXT_RESPONSE_INVALID", new Date().toISOString(), new Date().toISOString(), true);
    const next = (await h.repository.claimDueDurableJob({ types: ["text_artifact_generation"], workerId: h.lease.workerId,
      now: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() }))!;
    await h.service.process(next, { ...h.lease, generation: next.generation, attemptNumber: next.attemptCount });
    expect(await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id)).toMatchObject({ status: "ready" });
    expect(count).toBe(2);
  });
  it("recovers an information result after 503, timeouts and a manual retry without resetting accounting", async () => {
    let requests = 0;
    const fetchImplementation = vi.fn<typeof fetch>(async (_url, init) => {
      requests++;
      if (requests === 1) return new Response("Unavailable", { status: 503 });
      if (requests <= 2) return new Promise((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason), { once: true });
      });
      const input = JSON.parse(JSON.parse(String(init!.body)).input[1].content);
      return Response.json({ output_text: JSON.stringify({ schemaVersion: 3, appointmentExtraction: { candidates: [], conditions: [] }, unresolvedDetails: [], overview: [],
        findings: input.checks.map((check: {id:string}) => ({ id: check.id, label: "Office hours", text: "Open on weekdays.", certainty: "reported", sourceSegmentIds: [input.segments[0].id] })),
        nextSteps: [], unresolved: [], assessment: { conversation: { status: "uncertain", category: "uncertain", questionSegmentId: null, answerSegmentId: null, answerQuote: "" }, goal: { status: "uncertain", sourceSegmentIds: [] }, criteria: input.checks.filter((c:{id:string})=>c.id.startsWith("criterion.")).map((c:{id:string})=>({id:c.id,status:"uncertain",sourceSegmentIds:[]})) } }) });
    });
    const h = await setup(false, false, new OpenAITextProcessor({ apiKey: "fixture", summaryTimeoutMs: 10, fetchImplementation }));
    let job = h.job;
    for (const code of ["TEXT_PROVIDER_UNAVAILABLE", "TEXT_REQUEST_TIMEOUT"]) {
      const lease = { ...h.lease, generation: job.generation, attemptNumber: job.attemptCount, workerId: job.leaseOwner! };
      await expect(h.service.process(job, lease)).rejects.toMatchObject({ code, retryable: true });
      expect(await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id)).toMatchObject({ status: "processing", retryable: false });
      await h.repository.failDurableJob(job.id, job.leaseOwner!, code, new Date().toISOString(), new Date().toISOString(), true);
      const projected = await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id);
      expect(projected).toMatchObject(job.attemptCount < 2 ? { status: "queued", failureCode: null, retryable: false } : { status: "failed", retryable: true });
      if (job.attemptCount < 2) job = (await h.repository.claimDueDurableJob({ types: ["text_artifact_generation"], workerId: h.lease.workerId,
        now: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() }))!;
    }
    await h.service.retry(h.artifact.callId, h.artifact.id);
    job = (await h.repository.claimDueDurableJob({ types: ["text_artifact_generation"], workerId: h.lease.workerId,
      now: new Date().toISOString(), leaseExpiresAt: new Date(Date.now() + 60_000).toISOString() }))!;
    expect(job.generation).toBe(2);
    await h.service.process(job, { ...h.lease, generation: job.generation, attemptNumber: job.attemptCount });
    expect(await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id)).toMatchObject({ status: "ready", retryable: false });
    expect(requests).toBe(3);
    expect(await h.repository.getTranscriptRevision(h.artifact.callId, h.revision.id)).toEqual(h.revision);
  });
  it("checks the goal even without a spoken question and keeps text and voice versions independent", async () => {
    const compilation = await new DeterministicBriefCompiler().compile(raw);
    compilation.compiledBrief!.orderedQuestions = [];
    compilation.compiledBrief!.successCriteria = [];
    const input = summaryInput(compilation, [] as SourceSegment[], "ru");
    expect(input.checks).toEqual([{ id: "goal", text: compilation.compiledBrief!.localizedObjective }]);
    expect(input.context).toMatchObject({ recipient: "Office", representedPerson: "Anna Example" });
    const processor = new MockTextProcessor();
    expect(textGeneratorVersion(processor, "plan_review")).toBe(`review-translation-v1:${processor.generatorVersion}`);
    expect(textGeneratorVersion(processor, "transcript_translation")).toBe(processor.generatorVersion);
    expect(textGeneratorVersion(processor, "call_summary")).toBe(`summary-v11:grounded-v3:${processor.generatorVersion}`);
  });

  it("uses one request for an ordinary transcript, persists new format and never regenerates a ready result", async () => {
    const h = await setup();
    await h.service.process(h.job, h.lease);
    const saved = (await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id))!;
    expect(saved.status).toBe("ready");
    expect(callSummaryPayloadSchema.parse(saved.payload).findings[0]?.id).toBe("goal");
    expect(h.process).toHaveBeenCalledTimes(1);
    expect(h.process.mock.calls[0]![0]).toMatchObject({ applicationFacts: { transcriptPersisted: true, resultHandling: "capture_in_callassist" } });
    expect(await h.service.requestTranscriptArtifact(h.artifact.callId, "call_summary", { sourceRevisionId: h.revision.id, targetLanguage: "en" })).toEqual(saved);
  });

  it("uses the complete current transcript in one request when the assembled context fits the existing limit",async()=>{
    const h=await setup(true);
    await h.service.process(h.job,h.lease);
    expect(h.process).toHaveBeenCalledTimes(1);
    expect(h.process.mock.calls[0]![0]).toMatchObject({segments:h.revision.segments,narrativeValidation:"references"});
    expect(h.process.mock.calls[0]![0]).not.toHaveProperty("extraction");
    const saved=(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id))!;
    expect(saved.status).toBe("ready");
    expect(callSummaryPayloadSchema.parse(saved.payload)).not.toHaveProperty("evaluationCoverage");
  });
  it("routes more than 1000 short segments through the existing chunks instead of rejecting the transcript",async()=>{
    const h=await setup("many_segments");await h.service.process(h.job,h.lease);
    const inputs=h.process.mock.calls.map(([input])=>input).filter(input=>input.kind==="call_summary");
    expect(inputs).toHaveLength(5);expect(inputs.every(input=>input.segments.length<=250)).toBe(true);
    expect(inputs.flatMap(input=>input.segments)).toEqual(h.revision.segments);
    expect(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id)).toMatchObject({status:"ready",
      payload:{evaluationCoverage:{status:"partial",extractedParts:5,totalParts:5}}});
  });
  it.each([false, true])("preserves queued v9 multipart compaction and its fallback (provider failure: %s)", async fail => {
    const h = await setup(true, fail,undefined,true,"v9");
    await h.service.process(h.job, h.lease);
    expect(h.process).toHaveBeenCalledTimes(4);
    const lastInput = h.process.mock.calls.at(-1)![0];
    expect(lastInput.kind === "call_summary" && lastInput.extraction?.schemaVersion).toBe(3);
    const saved = (await h.repository.getTextArtifact(h.artifact.callId, h.artifact.id))!;
    expect(saved.status).toBe("ready");
    if(fail)expect(callSummaryPayloadSchema.parse(saved.payload).evaluationCoverage).toMatchObject({status:"partial",reason:"assessment_unavailable",totalParts:3});
    expect(callSummaryPayloadSchema.parse(saved.payload).overview).toEqual([]);
    expect((await h.repository.getTextArtifactChunks(h.artifact.id, h.lease)).map(chunk => chunk.index)).toEqual([0, 1, 2, 3]);
  });
  it("does not pay for an oversized final assessment or hide the incomplete coverage",async()=>{
    const mock=new MockTextProcessor(),process=vi.fn(mock.process.bind(mock));
    const h=await setup("over_limit",false,{driver:"openai",model:mock.model,generatorVersion:mock.generatorVersion,process},false,false,"general");await h.service.process(h.job,h.lease);
    expect(process).toHaveBeenCalledTimes(4);
    const saved=(await h.repository.getTextArtifact(h.artifact.callId,h.artifact.id))!;
    expect(callSummaryPayloadSchema.parse(saved.payload)).toMatchObject({evaluationCoverage:{status:"partial",reason:"input_limit",extractedParts:4,totalParts:4},assessment:{goal:{status:"uncertain"}}});
  });
});
