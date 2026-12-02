import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { DurableJobWorker } from "../jobs/durable-job-worker";
import { normalizeCreateCallBriefInput, supportsConversationSummary, type CallAssessmentDecision, type CallSummaryPayload, type TerminalDecision } from "@callassist/contracts";
import { DeterministicBriefCompiler } from "../brief-compiler/brief-compiler";
import { originalPlanReview } from "../test-helpers/original-plan-review";
import type { CallRepository } from "./call-repository";
import { buildSummarySourceContext } from "../text-processing/summary-source";
import { composeCalendarSummary } from "../text-processing/summary-calendar";

export function finalAssessmentSuite(make:()=>Promise<{repository:CallRepository;owner:string;reopen?:()=>Promise<CallRepository>}>) {
  async function fixture(consent: boolean | "declarative_local"=true) {
    const {repository:r,owner,reopen}=await make();
    await r.grantSignupCredits(owner);
    const input=normalizeCreateCallBriefInput({recipientName:"Office",phoneNumber:"+41523686688",objective:"Ask what they want for dinner",
      assistantProfileId:"sebastian",representedPersonFirstName:"Nina",representedPersonLastName:"Example",locale:"en-GB",allowLanguageSwitch:false,allowedFacts:[]});
    const c=await new DeterministicBriefCompiler().compile(input), brief=await r.create(input,c,owner);
    await r.approveCompilation(brief.id,await originalPlanReview(r,brief.id));
    const {attempt}=await r.startAttempt(brief.id,{userId:owner,provider:"twilio"});
    await r.attachProviderCall(attempt.id,`CA-${attempt.id}`,"in-progress");
    if (!consent) return {r,owner,brief,attempt,c,recording:null,reopen};
    let recording;
    if (consent === "declarative_local") {
      await r.nativeLive.reserve(brief.id,attempt.id);
      await r.nativeLive.bind(attempt.id,`CA-${attempt.id}`);
      recording=(await r.get(brief.id))!.recording!;
    } else ({recording}=await r.beginRecording(brief.id));
    await r.attachProviderRecording(recording.id,`RE-${recording.id}`,"in-progress");
    // The provisional ASR misses the task answer. It must not decide billing.
    await r.addTranscript(brief.id,"assistant","What would you like for dinner?","en-GB");
    await r.addTranscript(brief.id,"recipient","I speak","en-GB");
    return {r,owner,brief,attempt,c,recording,reopen};
  }
  async function final(f:Awaited<ReturnType<typeof fixture>>, category:CallAssessmentDecision["conversation"]["category"]="task_answer", generatorVersion="summary-v3:test:openai:fixture") {
    const {r,brief,recording,c}=f;
    await r.applyRecordingStatus({callBriefId:brief.id,recordingId:recording!.id,providerCallId:`CA-${f.attempt.id}`,providerRecordingId:`RE-${recording!.id}`,
      providerStatus:"completed",durationSeconds:35,channels:2});
    await r.claimFinalTranscript(recording!.id,"test-transcriber");
    const answer=category==="cannot_answer"?"I do not know.":category==="referral"?"Ask the kitchen.":"Pizza, please.";
    await r.completeFinalTranscript(recording!.id,`What would you like for dinner? ${answer}`,[
      {role:"assistant",text:"What would you like for dinner?",startSeconds:1,endSeconds:3},
      {role:"recipient",text:answer,startSeconds:4,endSeconds:6}
    ]);
    const revision=(await r.getCurrentTranscriptRevision(brief.id))!;
    const goal=category==="task_answer"?"achieved" as const:"not_achieved" as const;
    const decision:CallAssessmentDecision={conversation:{status:"confirmed",category,questionSegmentId:revision.segments[0]!.id,
      answerSegmentId:revision.segments[1]!.id,answerQuote:answer},goal:{status:goal,sourceSegmentIds:[revision.segments[1]!.id]},
      criteria:c.compiledBrief!.successCriteria.map((_,i)=>({id:`criterion.${i}`,status:goal,sourceSegmentIds:[revision.segments[1]!.id]}))};
    let payload:CallSummaryPayload={schemaVersion:2,overview:[],findings:[],nextSteps:[],unresolved:[],assessment:decision};
    const artifact=await r.enqueueTextArtifact({callId:brief.id,kind:"call_summary",compilationId:f.attempt.compilationId!,transcriptRevisionId:revision.id,
      sourceHash:revision.sourceHash,targetLanguage:f.attempt.contentLanguage??"en",generatorVersion});
    const job=(await r.claimDueDurableJob({types:["text_artifact_generation"],workerId:randomUUID(),now:new Date().toISOString(),leaseExpiresAt:new Date(Date.now()+60000).toISOString()}))!;
    expect(job.textArtifactId).toBe(artifact.id);
    const lease={jobId:job.id,workerId:job.leaseOwner!,checkedAt:new Date().toISOString(),generation:job.generation,attemptNumber:job.attemptCount};
    await r.claimTextArtifact(artifact.id,lease);
    if (supportsConversationSummary(generatorVersion)) {
      const context=await buildSummarySourceContext(r,artifact);
      await r.freezeTextArtifactContext(artifact.id,context,lease);
      payload=composeCalendarSummary({...payload,schemaVersion:3,appointmentExtraction:{candidates:[],conditions:[]},unresolvedDetails:[]},context,artifact.targetLanguage,generatorVersion);
    }
    return {artifact,revision,decision,payload,lease};
  }
  it("processes a declared native recording without fabricating an affirmative consent receipt",async()=>{
    const f=await fixture("declarative_local");
    expect(f.recording).toMatchObject({consentGrantedAt:null,recordingBasis:"declarative_local"});
    await f.r.updateStatus(f.brief.id,"completed");
    expect((await f.r.get(f.brief.id))?.brief.lifecycle?.result).toBe("assessment_pending");
    const v=await final(f);await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"conversation_completed",assessment:{status:"ready"}});
    expect((await f.r.listCallTelemetryEvents(f.brief.id)).some(e=>e.payload.name==="consent.granted")).toBe(false);
  });
  it("retains delayed terminal audit after completion without changing lifecycle or ledger and keeps privacy fences",async()=>{
    const f=await fixture("declarative_local");await f.r.updateStatus(f.brief.id,"completed");
    const decision:TerminalDecision={version:3,callBriefId:f.brief.id,callAttemptId:f.attempt.id,snapshotHash:f.attempt.compilationSnapshotHash!,
      revision:1,reason:"objective_resolved",evidence:["fragment-1"],observations:[{id:"fragment-1",text:"Yes."}],actionState:null,locale:"en-GB"};
    const before=await f.r.get(f.brief.id),credits=await f.r.getCreditUsage(f.owner);
    expect((await f.r.getLatestAttempt(f.brief.id))?.endedAt).not.toBeNull();
    await f.r.recordTerminalDecision(decision);await f.r.recordTerminalDecision(decision);
    expect((await f.r.exportCallTextData(f.brief.id)).terminalDecisions).toEqual([decision]);
    expect(await f.r.get(f.brief.id)).toEqual(before);expect(await f.r.getCreditUsage(f.owner)).toEqual(credits);
    await expect(f.r.recordTerminalDecision({...decision,snapshotHash:"f".repeat(64)})).rejects.toMatchObject({code:"TEXT_ARTIFACT_STALE"});
    await expect(f.r.recordTerminalDecision({...decision,callAttemptId:randomUUID()})).rejects.toMatchObject({code:"TEXT_ARTIFACT_STALE"});
    await f.r.nativeLive.discard(f.attempt.id,"conversation_refused");
    await expect(f.r.recordTerminalDecision({...decision,revision:2})).rejects.toThrow();
    expect((await f.r.exportCallTextData(f.brief.id)).terminalDecisions).toEqual([]);
  });
  it.each(["task_answer","cannot_answer","referral"] as const)("settles %s from final evidence exactly once, independently of goal success",async category=>{
    const f=await fixture();
    await f.r.updateStatus(f.brief.id,"completed");
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_refund")).toHaveLength(0);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle?.result).toBe("assessment_pending");
    const v=await final(f,category);
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    const usage=await f.r.getCreditUsage(f.owner);
    expect(usage.balance).toBe(2);
    expect(usage.transactions.filter(t=>t.type==="call_charge")).toHaveLength(1);
    const snapshot=await f.r.get(f.brief.id);
    expect(snapshot?.brief.lifecycle).toMatchObject({result:"conversation_completed",credit:"used",assessment:{status:"ready",goal:v.decision.goal.status}});
    expect((await f.r.getAdminCallInspector(f.brief.id)).summary.lifecycle).toEqual(snapshot?.brief.lifecycle);
    expect((await f.r.list({userId:f.owner,limit:20})).items[0]?.lifecycle).toEqual(snapshot?.brief.lifecycle);
    const facts=await f.r.getAdminOperationsFacts("2000-01-01T00:00:00.000Z","2099-01-01T00:00:00.000Z",f.brief.id);
    expect(facts.lifecycle?.conversations).toBe(1);
    expect(facts.lifecycle?.goals?.[category==="task_answer"?"achieved":"notAchieved"]).toBe(1);
    expect(facts.userGoalFeedback).toEqual({yes:0,partly:0,no:0,notProvided:1});
  });
  it.each(["summary-v4", "summary-v5", "summary-v6", "summary-v7", "summary-v8", "summary-v9", "summary-v10", "summary-v11"])("freezes a %s context and publishes an immutable assessment revision without rebilling", async version => {
    const f = await fixture(); await f.r.updateStatus(f.brief.id,"completed");
    const old = await final(f); await f.r.completeTextArtifact(old.artifact.id,old.payload,old.lease);
    await f.r.completeDurableJob(old.lease.jobId,old.lease.workerId,new Date().toISOString());
    const artifact = await f.r.enqueueTextArtifact({ callId:f.brief.id,kind:"call_summary",compilationId:f.attempt.compilationId!,
      transcriptRevisionId:old.revision.id,sourceHash:old.revision.sourceHash,targetLanguage:f.attempt.contentLanguage??"en",generatorVersion:`${version}:grounded-v3:openai:fixture` });
    const job = (await f.r.claimDueDurableJob({types:["text_artifact_generation"],workerId:randomUUID(),now:new Date().toISOString(),leaseExpiresAt:new Date(Date.now()+60000).toISOString()}))!;
    const lease = {jobId:job.id,workerId:job.leaseOwner!,checkedAt:new Date().toISOString(),generation:job.generation,attemptNumber:job.attemptCount};
    await f.r.claimTextArtifact(artifact.id,lease);
    const context = await buildSummarySourceContext(f.r,artifact);
    expect(context.callAttemptId).toBe(f.attempt.id);
    expect(context.compilationSnapshotHash).toBe(f.attempt.compilationSnapshotHash);
    await expect(f.r.freezeTextArtifactContext(artifact.id,{...context,callAttemptId:randomUUID()},lease)).rejects.toMatchObject({code:"TEXT_ARTIFACT_INVALID"});
    const frozen = await f.r.freezeTextArtifactContext(artifact.id,context,lease);
    expect((await f.r.freezeTextArtifactContext(artifact.id,{...context,callEndedAt:"2099-01-01T00:00:00Z"},lease)).contextHash).toBe(frozen.contextHash);
    const payload = composeCalendarSummary({...old.payload,schemaVersion:3,appointmentExtraction:{candidates:[],conditions:[]},unresolvedDetails:[],
      assessment:{...old.decision,goal:{...old.decision.goal,status:"partial"}}},context,f.attempt.contentLanguage??"en",artifact.generatorVersion);
    await f.r.completeTextArtifact(artifact.id,payload,lease);
    await f.r.completeTextArtifact(artifact.id,payload,lease);
    const display = await f.r.getCallAssessment(f.brief.id,f.attempt.id);
    expect(display).toMatchObject({artifactId:artifact.id,contextHash:frozen.contextHash,summary:{goal:"partial"}});
    expect((await f.r.get(f.brief.id))!.brief.lifecycle?.assessment?.goal).toBe("partial");
    const data = await f.r.exportCallTextData(f.brief.id);
    expect(data.assessments![0]!.decision!.goal.status).toBe("achieved");
    expect(data.assessmentRevisions).toHaveLength(1);
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>["call_charge","call_refund"].includes(t.type))).toHaveLength(1);
  });
  it("expires the reservation after restart and permits a late outcome without a retroactive charge",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");
    if (f.reopen) f.r=await f.reopen();
    await f.r.claimDueDurableJob({types:[],workerId:"deadline",now:new Date(Date.now()+360000).toISOString(),leaseExpiresAt:new Date(Date.now()+400000).toISOString()});
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"assessment_unavailable",credit:"returned"});
    const v=await final(f);await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"conversation_completed",credit:"returned"});
    expect((await f.r.getCreditUsage(f.owner)).balance).toBe(3);
  });
  it("returns credit for absent or uncertain evidence instead of inferring success",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    v.payload.assessment={conversation:{status:"uncertain",category:"uncertain",questionSegmentId:null,answerSegmentId:null,answerQuote:""},
      goal:{status:"uncertain",sourceSegmentIds:[]},criteria:v.decision.criteria.map(c=>({...c,status:"uncertain",sourceSegmentIds:[]}))};
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"assessment_unavailable",credit:"returned"});
  });
  it("does not wait for an assessment without consent",async()=>{
    const f=await fixture(false);await f.r.updateStatus(f.brief.id,"completed");
    expect((await f.r.getCreditUsage(f.owner)).balance).toBe(3);
    expect(await f.r.getCallAssessment(f.brief.id,f.attempt.id)).toBeNull();
  });
  it("rejects nonexistent, wrong-speaker and fabricated answer evidence without publishing or charging",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    for(const change of [{answerSegmentId:"other-revision:0"},{answerSegmentId:v.revision.segments[0]!.id},{answerQuote:"Invented answer"}]) {
      const bad={...v.payload,assessment:{...v.decision,conversation:{...v.decision.conversation,...change}}};
      await expect(f.r.completeTextArtifact(v.artifact.id,bad,v.lease)).rejects.toMatchObject({code:"TEXT_ARTIFACT_INVALID"});
    }
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_charge")).toHaveLength(0);
    expect((await f.r.getTextArtifact(f.brief.id,v.artifact.id))?.status).toBe("processing");
  });
  it.each(["summary-v9","summary-v10","summary-v11"])("preserves source binding and canonical quotes when publishing %s",async version=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");
    const v=await final(f,"task_answer",`${version}:grounded-v3:openai:fixture`);
    for(const answerSegmentId of ["foreign-segment",v.revision.segments[0]!.id]) {
      const bad={...v.payload,assessment:{...v.decision,conversation:{...v.decision.conversation,answerSegmentId}}};
      await expect(f.r.completeTextArtifact(v.artifact.id,bad,v.lease)).rejects.toMatchObject({code:"TEXT_ARTIFACT_INVALID"});
    }
    v.payload.assessment!.conversation.answerQuote="The recipient would like pizza.";
    if(version==="summary-v9") {
      await expect(f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease)).rejects.toMatchObject({code:"TEXT_ARTIFACT_INVALID"});
      expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_charge")).toHaveLength(0);
    } else {
      await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
      await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
      expect((await f.r.getCallAssessment(f.brief.id,f.attempt.id))?.decision?.conversation.answerQuote).toBe(v.revision.segments[1]!.text);
      expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_charge")).toHaveLength(1);
    }
  });
  it("waits for terminal status even when the summary arrives first",async()=>{
    const f=await fixture(),v=await final(f);
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_charge")).toHaveLength(0);
    await f.r.applyProviderStatus(`CA-${f.attempt.id}`,"completed","completed",f.brief.id);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"conversation_completed",credit:"used"});
  });
  it("serializes simultaneous provider callbacks and summary publication",async()=>{
    const f=await fixture(),v=await final(f);
    await Promise.all([
      f.r.applyProviderStatus(`CA-${f.attempt.id}`,"completed","completed",f.brief.id),
      f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease),
      f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease)
    ]);
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>["call_charge","call_refund"].includes(t.type))).toHaveLength(1);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"conversation_completed",credit:"used"});
  });
  it("refunds on an explicit absent answer without treating it as a generation failure",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    v.payload.assessment={conversation:{status:"absent",category:"none",questionSegmentId:null,answerSegmentId:null,answerQuote:""},
      goal:{status:"uncertain",sourceSegmentIds:[]},criteria:v.decision.criteria.map(c=>({...c,status:"uncertain",sourceSegmentIds:[]}))};
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"no_substantive_answer",credit:"returned",assessment:{status:"ready"}});
  });
  it("keeps a transient failure reserved but refunds a terminal assessment failure",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    await f.r.failTextArtifact(v.artifact.id,"TEXT_PROVIDER_UNAVAILABLE",v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"assessment_pending",credit:"reserved"});
    await f.r.failTextArtifact(v.artifact.id,"TEXT_PROVIDER_UNAVAILABLE",v.lease,true);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"assessment_unavailable",credit:"returned",assessment:{reason:"generation_failed"}});
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"conversation_completed",credit:"returned"});
  });
  it("counts latest user feedback independently of the model and exports both evidence and decision",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    for(const goalResult of ["yes","partly","no"] as const) await f.r.submitOwnerCallFeedback(f.brief.id,f.owner,{idempotencyKey:randomUUID(),goalResult,transcriptQuality:null,comment:null});
    const facts=await f.r.getAdminOperationsFacts("2000-01-01T00:00:00.000Z","2099-01-01T00:00:00.000Z",f.brief.id);
    expect(facts.lifecycle?.goals?.achieved).toBe(1);
    expect(facts.userGoalFeedback).toEqual({yes:0,partly:0,no:1,notProvided:0});
    const data=await f.r.exportCallTextData(f.brief.id);
    expect(data.assessments?.[0]).toMatchObject({callAttemptId:f.attempt.id,compilationId:f.attempt.compilationId,sourceHash:v.revision.sourceHash,decision:v.decision});
  });
  it("isolates a previous attempt assessment and callback from a new attempt",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    await f.r.updateStatus(f.brief.id,"ready");
    const next=await f.r.startAttempt(f.brief.id,{userId:f.owner,provider:"twilio"});
    await f.r.attachProviderCall(next.attempt.id,`CA-${next.attempt.id}`,"ringing");
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    await f.r.applyProviderStatus(`CA-${f.attempt.id}`,"completed","completed",f.brief.id);
    const snapshot=await f.r.get(f.brief.id);
    expect(snapshot?.brief.status).toBe("dialing");
    expect(snapshot?.brief.lifecycle).toMatchObject({result:null,credit:"reserved",substantiveAnswerConfirmed:false});
    expect(snapshot?.brief.lifecycle?.assessment).toBeUndefined();
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_charge").map(t=>t.callAttemptId)).toEqual([f.attempt.id]);
    await f.r.applyProviderStatus(`CA-${next.attempt.id}`,"no-answer","failed",f.brief.id);
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"no_answer",credit:"returned"});
  });

  it("preserves an earlier attempt's written result when a new native attempt refuses recording",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    await f.r.completeTextArtifact(v.artifact.id,v.payload,v.lease);
    await f.r.completeDurableJob(v.lease.jobId,v.lease.workerId,new Date().toISOString());
    await f.r.updateStatus(f.brief.id,"ready");
    const next=await f.r.startAttempt(f.brief.id,{userId:f.owner,provider:"twilio"});
    await f.r.attachProviderCall(next.attempt.id,`CA-${next.attempt.id}`,"in-progress");
    await f.r.nativeLive.reserve(f.brief.id,next.attempt.id);
    // Reserve a later attempt; the application disallows a second recording
    // on this card. Its cleanup must still preserve older retained artifacts.
    await f.r.addTranscript(f.brief.id,"recipient","Do not record this attempt.","en-GB");
    await f.r.nativeLive.discard(next.attempt.id,"recording_refused");
    expect((await f.r.getTextArtifact(f.brief.id,v.artifact.id))?.payload).toEqual(v.payload);
    expect((await f.r.getTranscriptRevision(f.brief.id,v.revision.id))?.sourceHash).toBe(v.revision.sourceHash);
    expect((await f.r.get(f.brief.id))?.transcript.some(s=>s.callAttemptId===next.attempt.id)).toBe(false);
    await expect(f.r.addTranscript(f.brief.id,"recipient","Late private answer","en-GB")).rejects.toThrow("LIVE_CONVERSATION_DISCARDED");
  });

  it("expires reservations even while another durable handler is blocked",async()=>{
    const f=await fixture();await f.r.updateStatus(f.brief.id,"completed");const v=await final(f);
    // Release the fixture lease so the real worker can claim this summary job.
    await f.r.failDurableJob(v.lease.jobId,v.lease.workerId,"retry_fixture",new Date().toISOString(),new Date().toISOString(),true);
    let release!:()=>void,started!:()=>void;
    const running=new Promise<void>(resolve=>{started=resolve;});
    const gate=new Promise<void>(resolve=>{release=resolve;});
    let clock=Date.now();
    const worker=new DurableJobWorker(f.r,{text_artifact_generation:async()=>{started();await gate;}},()=>undefined,
      {pollIntervalMs:20,now:()=>new Date(clock)});
    try {
      worker.start();await running;
      clock+=360000;
      await expect.poll(async()=>(await f.r.get(f.brief.id))?.brief.lifecycle?.credit,{timeout:3000}).toBe("returned");
      expect((await f.r.get(f.brief.id))?.brief.lifecycle?.assessment?.reason).toBe("deadline");
    } finally {release();await worker.close();}
  });
  it("remembers a failed canonical assessment that precedes the terminal callback",async()=>{
    const f=await fixture(),v=await final(f);
    await f.r.failTextArtifact(v.artifact.id,"TEXT_REQUEST_REJECTED",v.lease,true);
    expect((await f.r.getCreditUsage(f.owner)).transactions.filter(t=>t.type==="call_refund")).toHaveLength(0);
    await f.r.updateStatus(f.brief.id,"completed");
    expect((await f.r.get(f.brief.id))?.brief.lifecycle).toMatchObject({result:"assessment_unavailable",credit:"returned"});
  });

}
