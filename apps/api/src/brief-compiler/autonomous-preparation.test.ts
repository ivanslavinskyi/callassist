import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AUTONOMOUS_PREPARATION_POLICY, RELIABLE_PREPARATION_POLICY, createApprovedExecutionSnapshot,
  createPlanOnlyTaskContext, holisticCompiledCallBriefSchema, normalizeCreateCallBriefInput, type PreparationDiagnosticInput } from "@callassist/contracts";
import { OpenAIBriefCompiler, type BriefCompilerRunOptions } from "./brief-compiler";
import { holisticCandidate, holisticInput, holisticPolicy } from "../test-helpers/holistic-candidate";
import { meetingCandidate, reliabilityInput, reliabilityReferenceTime } from "../test-helpers/preparation-reliability";
import { InMemoryCallRepository } from "../storage/in-memory-call-repository";
import { originalPlanReview } from "../test-helpers/original-plan-review";
import { hasValidCompilationSnapshotHash } from "./compilation-integrity";
import { validateLiveAppointment } from "../appointments/live-appointment-authorization";
import { holisticPreparationContract } from "./material-preparation-contract";
import { holisticCandidateSchema } from "./holistic-contract";

const policy={...holisticPolicy,promptVersion:AUTONOMOUS_PREPARATION_POLICY};
function provider(candidates:unknown[], options:{now?:Date;inputFlagged?:boolean;outputFlagged?:boolean}={}) {
  let generation=0,moderation=0,audit=0;
  const bodies:Array<Record<string,any>>=[];
  const fetchImplementation=vi.fn<typeof fetch>(async(url,init)=>{
    const body=JSON.parse(String(init?.body));bodies.push(body);
    if(String(url).endsWith("moderations"))return Response.json({results:[{flagged:moderation++===0?!!options.inputFlagged:!!options.outputFlagged}]});
    if(body.text.format.name==="callassist_holistic_review") {audit++;return Response.json({status:"completed",output_text:JSON.stringify({verdict:"accept",message:""})});}
    const value=candidates[Math.min(generation++,candidates.length-1)];
    if(value instanceof Response)return value.clone();
    return Response.json({status:"completed",output_text:typeof value==="string"?value:JSON.stringify(value)});
  });
  const run=(input=holisticInput,runOptions:BriefCompilerRunOptions={})=>new OpenAIBriefCompiler({apiKey:"test",fetchImplementation,
    now:()=>options.now??reliabilityReferenceTime}).compile(input,1,{policy,...runOptions});
  return {run,bodies,count:()=>({generation,moderation,audit})};
}

describe("autonomous preparation",()=>{
  it("publishes the complete reviewed context after one generation without a semantic auditor",async()=>{
    const candidate=await meetingCandidate(),p=provider([candidate]),events:PreparationDiagnosticInput[]=[];
    const stages:string[]=[];
    const compilation=await p.run(reliabilityInput,{diagnostic:async event=>{events.push(event);},
      beforeProviderRequest:async request=>{stages.push(request.stage);return true;}});
    expect(stages).toEqual(["input_moderation","compilation","output_moderation"]);
    expect(p.count()).toEqual({generation:1,moderation:2,audit:0});
    expect(compilation).toMatchObject({compilerVersion:"brief-compiler-17",compiledBrief:{schemaVersion:"11"},policyDecision:{status:"ready_for_review"}});
    expect(hasValidCompilationSnapshotHash(compilation)).toBe(true);
    const request=JSON.parse(p.bodies.find(body=>body.text?.format.name==="callassist_holistic_candidate")!.input);
    expect(request.sources.objective).toBe(reliabilityInput.objective);
    expect(request.trusted.representedPerson).toBe(reliabilityInput.representedPerson);
    expect(events.every(event=>event.metadata.auditAttempt===0)).toBe(true);
    expect(events.some(event=>event.metadata.code==="PREPARATION_READY")).toBe(true);
    const repository=new InMemoryCallRepository(),brief=await repository.create(reliabilityInput,compilation);
    await repository.approveCompilation(brief.id,await originalPlanReview(repository,brief.id));
    const approval=createApprovedExecutionSnapshot((await repository.get(brief.id))!);
    expect(approval.version).toBe(10);
    if(approval.version!==10)throw new Error("Expected approval10");
    expect(createPlanOnlyTaskContext(compilation.compiledBrief!,compilation.rawBrief,reliabilityInput.voiceGender))
      .toEqual({plan:approval.plan,spokenIdentities:approval.runtime.spokenIdentities,nativeOpening:approval.nativeOpening,contextAppendix:approval.contextAppendix});
    expect(approval.plan.conditionalFollowUps).toEqual(candidate.conditionalFollowUps);
    expect(approval.plan.nativeAppointmentAuthorization?.alternatives).toHaveLength(2);
  });

  it("keeps the stable policy's mandatory audit and its exact generation contract",async()=>{
    const p=provider([await holisticCandidate()]);
    await p.run(holisticInput,{policy:{...policy,promptVersion:RELIABLE_PREPARATION_POLICY}});
    expect(p.count()).toEqual({generation:1,moderation:2,audit:1});
    const stable=holisticPreparationContract(RELIABLE_PREPARATION_POLICY,"ru-RU");
    const current=holisticPreparationContract(AUTONOMOUS_PREPARATION_POLICY,"ru-RU");
    expect(stable.generation).toContain("The runtime ENFORCES this earlier-unavailability evidence");
    expect(current.generation).not.toContain("The runtime ENFORCES");
    expect(current.generation).toContain("Live interprets whether those conditions are satisfied");
    expect(current.generation).toContain("All execution text, starting with localizedObjective, uses Russian (ru-RU)");
  });

  it("describes complete executable fallback scope only for the new policy, preserving the baseline contract",()=>{
    const stable=holisticPreparationContract(RELIABLE_PREPARATION_POLICY,"ru-RU");
    const current=holisticPreparationContract(AUTONOMOUS_PREPARATION_POLICY,"ru-RU");
    const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
    expect(hash(stable.generation)).toBe("d92c459ff891a7d7a0f571a7a839c22002fdd47db0571c881f8c2fec790d2958");
    expect(hash(stable.audit)).toBe("b3a8b98c2a11452cce653ad0a55035020f0438e76e90fc540e725b69b1843857");
    expect(hash(z.toJSONSchema(stable.candidateSchema))).toBe("3b7eb903887ca7a499ec7b2b54ff60640daa3d56f18173ee28868e6181b40c6c");
    const schema=JSON.stringify(z.toJSONSchema(current.candidateSchema));
    expect(schema).toContain("Encode that fallback as a separate alternative with its own rules and branch conditions");
    expect(schema).toContain("Collect-only suggestions do not create a booking alternative");
    const shape=(value:unknown)=>JSON.parse(JSON.stringify(value,(key,item)=>key==="description"?undefined:item));
    expect(shape(z.toJSONSchema(current.candidateSchema))).toEqual(shape(z.toJSONSchema(stable.candidateSchema)));
  });

  it.each([{},'{broken',Response.json({status:"incomplete",output_text:'{"unfinished":'})])("repairs unusable output once without auditing: %j",async bad=>{
    const p=provider([bad,await holisticCandidate()]),metadata:Array<{repairKind:string;repairNumber:number}>=[];
    expect((await p.run(holisticInput,{beforeProviderRequest:async request=>{if(request.requestMetadata)metadata.push(request.requestMetadata);return true;}})).policyDecision.status).toBe("ready_for_review");
    expect(p.count()).toEqual({generation:2,moderation:2,audit:0});
    expect(metadata.some(item=>item.repairKind==="schema"&&item.repairNumber===1)).toBe(true);
  });

  it("does not turn persistent malformed output into a semantic repair loop",async()=>{
    const p=provider([{},{}]);
    await expect(p.run()).rejects.toMatchObject({validationCode:"OUTPUT_SCHEMA_INVALID"});
    expect(p.count()).toEqual({generation:2,moderation:1,audit:0});
  });

  it.each([" RU-ru ","Russisch",""])("normalizes advisory input-language metadata without regenerating the task: %j",async sourceLanguage=>{
    const p=provider([{...await holisticCandidate(),sourceLanguage}]);
    const compilation=await p.run();
    expect(compilation.compiledBrief?.sourceLanguage).toBe(sourceLanguage.trim()==="RU-ru"?"ru-RU":"und");
    expect(compilation.compiledBrief?.callLocale).toBe(holisticInput.locale);
    expect(p.count().generation).toBe(1);
  });

  it("retains expired options and the future fallback unchanged while runtime still rejects a past commitment",async()=>{
    const candidate=await meetingCandidate(),now=new Date("2026-11-26T12:00:00Z"),p=provider([candidate],{now});
    const compilation=await p.run(reliabilityInput),authority=holisticCompiledCallBriefSchema.parse(compilation.compiledBrief).nativeAppointmentAuthorization!;
    expect(compilation.policyDecision.status).toBe("ready_for_review");
    expect(authority.alternatives[0]!.rules.map(rule=>rule.startDate)).toEqual(["2026-11-24","2026-11-25"]);
    expect(authority.alternatives[1]!.rules[0]).toMatchObject({startDate:"2026-11-13",endDate:null});
    const proposal={operation:"book",alternativeId:"alternative_2",date:"2026-11-27",startTime:"10:00",timeZone:"Europe/Zurich",
      existingAppointment:null,totalPrice:{kind:"unknown"},durationMinutes:15,requiresUnapprovedTerms:false};
    expect(validateLiveAppointment(authority,proposal,now).ok).toBe(true);
    expect(validateLiveAppointment(authority,{...proposal,alternativeId:"alternative_1",date:"2026-11-25"},now)).toMatchObject({ok:false,reason:"past_time"});
    const old=provider([candidate],{now});
    await expect(old.run(reliabilityInput,{policy:{...policy,promptVersion:RELIABLE_PREPARATION_POLICY}})).rejects.toMatchObject({validationCode:"NATIVE_AUTHORITY_INVALID"});
  });

  it("preserves a conditional no-action outcome, explicit numeric bounds and scoped requirements",async()=>{
    const candidate=holisticCandidateSchema.parse(await meetingCandidate());
    candidate.appointmentProposal!.limits={finishBy:{time:"16:00",dayOffset:0,inclusive:true},maxTotalPrice:{amount:100,currency:"CHF"}};
    candidate.appointmentProposal!.requirements=[{description:"Book only if the recipient offers the requested service."}];
    candidate.successCriteria=["If the price exceeds CHF 100, report the price without arranging a meeting."];
    const p=provider([candidate]),compilation=await p.run(reliabilityInput);
    const compiled=holisticCompiledCallBriefSchema.parse(compilation.compiledBrief);
    expect(compiled.successCriteria).toEqual(candidate.successCriteria);
    expect(compiled.nativeAppointmentAuthorization).toMatchObject({limits:candidate.appointmentProposal!.limits,
      requirements:[{description:"Book only if the recipient offers the requested service."}]});
    expect(p.count().generation).toBe(1);
  });

  it("publishes genuine missing existing-appointment clarification without inventing authority or auditing it",async()=>{
    const input=normalizeCreateCallBriefInput({...reliabilityInput,objective:"Cancel my appointment; I have not supplied its date or time."});
    const candidate={...await meetingCandidate(),appointmentProposal:null,blockingIssues:[{code:"missing_required_reference",question:"What are the appointment date and time?"}]};
    const p=provider([candidate]),compilation=await p.run(input);
    expect(compilation.policyDecision).toMatchObject({status:"needs_clarification",clarificationQuestions:[candidate.blockingIssues[0]!.question]});
    expect(compilation.compiledBrief).toMatchObject({nativeAppointmentAuthorization:null});
    expect(p.count()).toEqual({generation:1,moderation:2,audit:0});
  });

  it("retains model policy decisions and both moderation boundaries",async()=>{
    const good=await holisticCandidate();
    expect((await provider([{...good,riskCategories:["prompt_injection"]}]).run()).policyDecision.status).toBe("blocked");
    const input=provider([good],{inputFlagged:true});
    expect((await input.run()).policyDecision.status).toBe("blocked");expect(input.count().generation).toBe(0);
    const output=provider([good],{outputFlagged:true});
    expect((await output.run()).policyDecision.status).toBe("blocked");expect(output.count().moderation).toBe(2);
    const refusal=provider([Response.json({status:"completed",output:[{content:[{type:"refusal",refusal:"Cannot comply"}]}]})]);
    expect((await refusal.run()).policyDecision.reasonCodes).toEqual(["model_refusal"]);expect(refusal.count().generation).toBe(1);
  });

  it("keeps the deadline, paid reservation and cancellation ahead of generation",async()=>{
    const good=await holisticCandidate(),budget=provider([good]);
    await expect(budget.run(holisticInput,{beforeProviderRequest:async request=>request.operationType!=="brief_compilation"})).rejects.toMatchObject({code:"OPENAI_REQUEST_BUDGET_EXHAUSTED"});
    expect(budget.count().generation).toBe(0);
    const controller=new AbortController();controller.abort();const cancelled=provider([good]);
    await expect(cancelled.run(holisticInput,{signal:controller.signal})).rejects.toThrow();expect(cancelled.bodies).toHaveLength(0);
    const expired=provider([good]);
    await expect(expired.run(holisticInput,{deadlineAtMs:Date.now()-1})).rejects.toThrow();expect(expired.bodies).toHaveLength(0);
  });
});
