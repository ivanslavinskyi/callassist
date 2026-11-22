import {randomUUID} from "node:crypto";
import {describe,it,expect,vi} from "vitest";
import type {CallSummaryPayload,NativeAppointmentOperation,SummarySourceContext,CallTextArtifact} from "@callassist/contracts";
import {callAssessmentDecisionSchema,summarySourceContextSchema} from "@callassist/contracts";
import {nativeAuthority,nativeAction} from "../test-helpers/native-appointment";
import {composeCalendarSummary,assertSummaryArtifactOutput} from "./summary-calendar";
import {providerTextInput,validateTextProcessingOutput} from "./text-validation";
import {nativeSummaryInstructions} from "./native-summary";
import {OpenAITextProcessor} from "./openai-text-processor";
import type {TextProcessingInput} from "./text-processor";
import {textPayloadHash} from "../storage/call-text-repository";

const version="summary-v9:grounded-v3:text-processing-v2:openai:test";
function fixture(operation:NativeAppointmentOperation="book") {
 const authority=structuredClone(nativeAuthority);authority.operation=operation;
 if(operation!=="book")authority.existingAppointment={date:operation==="reschedule"?"2099-09-10":"2099-09-16",startTime:"15:00",reference:null};
 if(operation==="cancel"||operation==="confirm_existing")authority.alternatives=[];
 const context=summarySourceContextSchema.parse({version:2,callAttemptId:randomUUID(),compilationId:randomUUID(),compilationSnapshotHash:"a".repeat(64),
  transcriptRevisionId:randomUUID(),transcriptSourceHash:"b".repeat(64),callCreatedAt:"2026-11-13T11:00:00.000Z",callConnectedAt:null,callEndedAt:null,approvedAt:null,
  representedPerson:"Alex Example",appointmentAuthorization:null,actionEvidence:null,nativeAppointmentAuthorization:authority,nativeAppointmentAction:null}) as Extract<SummarySourceContext,{version:2}>;
 const payload:CallSummaryPayload={schemaVersion:3,overview:[],findings:[{id:"criterion.0",label:"Result",text:"Confirmed.",certainty:"reported",sourceSegmentIds:["ask","yes"]}],nextSteps:[],unresolved:[],unresolvedDetails:[],
  appointmentExtraction:{candidates:[{id:"slot",date:"2099-09-16",startTime:"15:00",timeZone:"Europe/Zurich",zoneSource:"approved_plan",status:"reported_confirmed",supersedes:[],sourceSegmentIds:["ask","yes"]}],conditions:[],
   nativeOutcome:{operation,disposition:"confirmed",candidateId:"slot",previousAppointmentReleased:operation==="reschedule"?true:null,sourceSegmentIds:["ask","yes"]}},
  assessment:{conversation:{status:"confirmed",category:"task_answer",questionSegmentId:"ask",answerSegmentId:"yes",answerQuote:"Yes"},goal:{status:"achieved",sourceSegmentIds:["yes"]},criteria:[{id:"criterion.0",status:"achieved",sourceSegmentIds:["yes"]}]}};
 const input:Extract<TextProcessingInput,{kind:"call_summary"}>={kind:"call_summary",assessmentBasis:"conversation",nativeFormat:"native-summary-v3",sourceContext:context,targetLanguage:"en",assessmentMode:"evaluate",
  context:{objective:"Arrange the requested appointment",taskType:"appointment_coordination",representedPerson:"Alex Example",recipient:"Office"},checks:[{id:"criterion.0",text:"Complete the requested operation"}],
  segments:[{id:"ask",role:"assistant",text:"Please confirm the requested appointment.",startSeconds:0,endSeconds:1},{id:"yes",role:"recipient",text:"Yes",startSeconds:2,endSeconds:3}]};
 return {context,authority:context.nativeAppointmentAuthorization!,payload,input};
}
const project=(f:ReturnType<typeof fixture>,v=version)=>composeCalendarSummary(f.payload,f.context,"en",v);

// Synthetic reproduction of the literal-format failure, not a recovered model
// response: rejected provider bodies are deliberately not retained in telemetry.
function naturalNarrativeFixture() {
 const f=fixture();f.input.narrativeValidation="references";
 f.input.segments[0]!.text="Can we meet on 16 September 2099 at fifteen hundred for fifteen minutes? Please bring two project outlines.";
 f.input.segments[1]!.text="Yes. I cannot yet confirm whether the room accommodates twenty people.";
 f.payload.assessment!.conversation.answerQuote=f.input.segments[1]!.text;
 Object.assign(f.payload.findings[0]!,{label:"15-minute meeting",text:"Meeting on 16.09.2099 at 15:00 for 15 minutes. Room capacity remains unconfirmed."});
 f.payload.overview=[{label:"16.09.2099",text:"The meeting at 15:00 was confirmed.",findingIds:["criterion.0"]}];
 f.payload.nextSteps=[{text:"Bring 2 project outlines.",sourceSegmentIds:["ask"]}];
 f.payload.unresolvedDetails=[{checkId:"criterion.0",reason:"conversation_evidence",text:"Capacity for 20 people remains unconfirmed."}];
 return f;
}

describe("v10 narrative references",()=>{
 it("renders natural numeric formatting in one request while preserving historical validation",async()=>{
  const f=naturalNarrativeFixture();
  const fetchImplementation=vi.fn<typeof fetch>().mockResolvedValue(Response.json({output_text:JSON.stringify(f.payload)}));
  const output=await new OpenAITextProcessor({apiKey:"test",fetchImplementation}).process(f.input);
  expect(output).toEqual(f.payload);expect(fetchImplementation).toHaveBeenCalledTimes(1);
  const request=JSON.parse(String(fetchImplementation.mock.calls[0]![1]!.body));
  expect(request.input[0].content).toContain("using natural date, time and numeric formatting");
  expect(request.input[0].content).not.toContain("ONLY if that exact formatting occurs");
  expect(request.input[0].content).not.toContain("every numeric value or identifier must occur");
  expect(request.input[0].content).toContain("leave answerQuote empty; the server copies an exact excerpt");
  delete f.input.narrativeValidation;
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow(expect.objectContaining({validationCode:"TEXT_INVALID_GROUNDING",fieldPath:"findings.0"}));
 });
 it("allows a task threshold in a label without treating the task as conversation evidence",()=>{
  const f=fixture();f.input.narrativeValidation="references";
  f.input.checks[0]!.text="Book only if the price is within the 100-franc limit.";
  f.input.segments[1]!.text="Yes, the total is ninety francs.";
  Object.assign(f.payload.findings[0]!,{label:"100-franc limit",text:"The quoted price of 90 francs was within the approved limit."});
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).not.toThrow();
  delete f.input.narrativeValidation;
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow(expect.objectContaining({validationCode:"TEXT_INVALID_GROUNDING"}));
 });
 it.each(["unknown_finding_source","unknown_step_source","missing_known_sources","wrong_check","wrong_overview_reference","invalid_time","missing_recipient","foreign_answer","wrong_answer_role"])("retains structural and evidence checks for %s",problem=>{
  const f=naturalNarrativeFixture();
  if(problem==="unknown_finding_source")f.payload.findings[0]!.sourceSegmentIds=["missing"];
  if(problem==="unknown_step_source")f.payload.nextSteps[0]!.sourceSegmentIds=["missing"];
  if(problem==="missing_known_sources")f.payload.findings[0]!.sourceSegmentIds=[];
  if(problem==="wrong_check")f.payload.findings[0]!.id="criterion.missing";
  if(problem==="wrong_overview_reference")f.payload.overview[0]!.findingIds=["criterion.missing"];
  if(problem==="invalid_time")f.payload.appointmentExtraction!.candidates[0]!.startTime="25:00";
  if(problem==="missing_recipient")f.payload.appointmentExtraction!.nativeOutcome!.sourceSegmentIds=["ask"];
  if(problem==="foreign_answer")f.payload.assessment!.conversation.answerSegmentId="foreign";
  if(problem==="wrong_answer_role")f.payload.assessment!.conversation.answerSegmentId="ask";
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow();
 });
 it("binds the assessment to speaker references and supplies the exact source quote despite ASR order",()=>{
  const f=fixture();f.input.narrativeValidation="references";
  f.input.segments=[{...f.input.segments[1]!,text:"Yes, the proposed time works.",startSeconds:0,endSeconds:1},
    {...f.input.segments[0]!,startSeconds:2,endSeconds:3}];
  f.payload.assessment!.conversation.answerQuote="The recipient agrees.";
  expect(validateTextProcessingOutput(f.input,f.payload)).toMatchObject({assessment:{conversation:{answerQuote:"Yes, the proposed time works."}}});
  delete f.input.narrativeValidation;
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow(expect.objectContaining({validationCode:"TEXT_INVALID_ASSESSMENT"}));
 });
 it.each(["unchanged","changed_goal","changed_source"] as const)("preserves a fixed short source excerpt with reordered ASR: %s",change=>{
  const f=fixture();f.input.narrativeValidation="references";f.input.assessmentMode="preserve";
  f.input.segments=[{...f.input.segments[1]!,text:"Yes, that works.",startSeconds:0,endSeconds:1},
    {...f.input.segments[0]!,startSeconds:2,endSeconds:3},
    {id:"later",role:"recipient",text:"Thank you.",startSeconds:4,endSeconds:5}];
  const fixed=callAssessmentDecisionSchema.parse(f.payload.assessment);f.input.fixedAssessment=structuredClone(fixed);
  f.payload.assessment!.conversation.answerQuote="";
  if(change==="changed_goal")f.payload.assessment!.goal.status="partial";
  if(change==="changed_source")f.payload.assessment!.conversation.answerSegmentId="later";
  if(change==="unchanged")expect(validateTextProcessingOutput(f.input,f.payload)).toMatchObject({assessment:fixed});
  else expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow(expect.objectContaining({validationCode:"TEXT_INVALID_FIXED_ASSESSMENT"}));
  expect(f.input.fixedAssessment).toEqual(fixed);
 });
 it.each(["conditional","ambiguous","reported_confirmed"] as const)("uses the final model-selected outcome despite an earlier %s candidate",status=>{
  const f=fixture(),selected=f.payload.appointmentExtraction!.candidates[0]!;
  f.payload.appointmentExtraction!.candidates.unshift({...selected,id:"earlier",startTime:"16:00",status});
  expect(project(f,"summary-v10:grounded-v3:test")).toMatchObject({appointmentResult:{status:"confirmed",startTime:"15:00"},assessment:{goal:{status:"achieved"}}});
  expect(project(f).assessment?.goal.status).toBe("partial");
 });
 it("reports the actual confirmed slot separately from its date-bound violation",()=>{
  const f=fixture();f.payload.appointmentExtraction!.candidates[0]!.startTime="20:00";
  const output=project(f,"summary-v10:grounded-v3:test");
  expect(output).toMatchObject({appointmentResult:{status:"confirmed",startTime:"20:00"},calendar:{eligibility:"outside",actionState:"confirmed"},assessment:{goal:{status:"partial"}}});
  expect(composeCalendarSummary(output,f.context,"en","summary-v10:grounded-v3:test")).toEqual(output);
  expect(project(f).appointmentResult?.status).toBe("unconfirmed");
 });
 it.each([false,true])("keeps rescheduling completeness separate from the calendar bound (old appointment released: %s)",released=>{
  const f=fixture("reschedule");f.payload.appointmentExtraction!.nativeOutcome!.previousAppointmentReleased=released;
  if(released)f.payload.appointmentExtraction!.candidates[0]!.startTime="20:00";
  const output=project(f,"summary-v10:grounded-v3:test");
  expect(output).toMatchObject({appointmentResult:{operation:"reschedule",status:released?"confirmed":"unconfirmed"},
   calendar:{eligibility:released?"outside":"within",actionState:released?"confirmed":"unconfirmed"},assessment:{goal:{status:"partial"}}});
  expect(composeCalendarSummary(output,f.context,"en","summary-v10:grounded-v3:test")).toEqual(output);
 });
 it("does not apply an earlier alternative's calendar condition to the selected final agreement",()=>{
  const f=fixture(),selected=f.payload.appointmentExtraction!.candidates[0]!;
  f.payload.appointmentExtraction!.candidates.unshift({...selected,id:"earlier",startTime:"20:00",status:"conditional"});
  f.payload.appointmentExtraction!.conditions=[{checkId:"criterion.0",kind:"calendar_only",candidateId:"earlier"}];
  expect(project(f,"summary-v10:grounded-v3:test")).toMatchObject({calendar:{candidateId:"slot",eligibility:"within"},assessment:{goal:{status:"achieved"},criteria:[{status:"achieved"}]}});
  expect(project(f).assessment?.goal.status).toBe("partial");
 });
 it("also separates the spoken result from date bounds for an older approved plan evaluated by v10",()=>{
  const f=fixture();f.payload.appointmentExtraction!.candidates[0]!.startTime="20:00";
  delete f.payload.appointmentExtraction!.nativeOutcome;
  const context:SummarySourceContext={...f.context,version:1,appointmentAuthorization:{operation:"book",serviceDescription:"Meeting",providerScope:"called_recipient",timeZone:"Europe/Zurich",
   windows:[{date:"2099-09-16",startTime:"15:00",endTime:"15:00"}],selection:"first_matching",maxAppointments:1,financialPolicy:"no_new_financial_terms"}};
  expect(composeCalendarSummary(f.payload,context,"en","summary-v10:grounded-v3:test")).toMatchObject({appointmentResult:{status:"confirmed"},calendar:{eligibility:"outside"},assessment:{goal:{status:"partial"}}});
  expect(composeCalendarSummary(f.payload,context,"en",version).appointmentResult?.status).toBe("unconfirmed");
 });
 it("keeps the v9 literal prompt and its existing bounded repair",async()=>{
  const f=naturalNarrativeFixture();delete f.input.narrativeValidation;
  const repaired=structuredClone(f.payload);repaired.findings[0]!.label="Meeting";repaired.findings[0]!.text="The requested meeting was confirmed.";
  repaired.overview=[];repaired.nextSteps=[];repaired.unresolvedDetails=[];
  const fetchImplementation=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({output_text:JSON.stringify(f.payload)})).mockResolvedValueOnce(Response.json({output_text:JSON.stringify(repaired)}));
  expect(await new OpenAITextProcessor({apiKey:"test",fetchImplementation}).process(f.input)).toEqual(repaired);
  expect(fetchImplementation).toHaveBeenCalledTimes(2);
  const requests=fetchImplementation.mock.calls.map(call=>JSON.parse(String(call[1]!.body)));
  expect(requests[0].input[0].content).toContain("ONLY if that exact formatting occurs");
  expect(requests[0].input[0].content).toContain("every numeric value or identifier must occur");
  expect(requests[1].input[0].content).toContain("evidence check at findings.0");
 });
});

describe("conversation-based final assessment",()=>{
 it.each(["book","confirm_existing","reschedule","cancel"] as const)("confirms %s from conversation without a journal",operation=>{
  const f=fixture(operation);expect(()=>validateTextProcessingOutput(f.input,f.payload)).not.toThrow();
  const output=project(f);expect(output.assessment?.goal.status).toBe("achieved");
  expect(output.appointmentResult).toMatchObject({operation,status:"confirmed",representedPerson:"Alex Example",date:"2099-09-16"});
  if(operation==="cancel")expect(output.calendar).toBeUndefined();else expect(output.calendar).toMatchObject({actionState:"confirmed",eligibility:"within"});
  expect(composeCalendarSummary(output,f.context,"en",version)).toEqual(output);
  expect(()=>assertSummaryArtifactOutput({kind:"call_summary",generatorVersion:version,sourceContext:f.context,contextHash:textPayloadHash(f.context),compilationId:f.context.compilationId,
   transcriptRevisionId:f.context.transcriptRevisionId,sourceHash:f.context.transcriptSourceHash,targetLanguage:"en"} as CallTextArtifact,output)).not.toThrow();
  expect(project(f,"summary-v8:grounded-v3:test").assessment?.goal.status).toBe("partial");
 });
 it.each(["authorized","delivered","uncertain","confirmed","declined","foreign_attempt","foreign_snapshot","wrong_slot"])("does not change evidence-based assessment for journal state %s",state=>{
  const f=fixture();const before=project(f);const providerBefore=providerTextInput(f.input);
  const action=nativeAction(randomUUID(),f.context.callAttemptId,f.context.compilationSnapshotHash);f.context.nativeAppointmentAction=action;
  if(state==="foreign_attempt")action.callAttemptId=randomUUID();else if(state==="foreign_snapshot")action.snapshotHash="c".repeat(64);
  else if(state==="wrong_slot")action.proposal.startTime="16:00";else action.state=state as typeof action.state;
  expect(project(f).assessment).toEqual(before.assessment);expect(project(f).appointmentResult).toEqual(before.appointmentResult);
  expect(providerTextInput(f.input)).toEqual(providerBefore);
  expect(f.context.nativeAppointmentAction).toBe(action);
 });
 it.each(["offered","conditional","ambiguous","competing","wrong_time","excluded_date","past","unconfirmed","reschedule_not_replaced","unmet_condition"])("retains the substantive guard for %s",problem=>{
  const f=fixture(problem==="reschedule_not_replaced"?"reschedule":"book"),candidate=f.payload.appointmentExtraction!.candidates[0]!;
  if(["offered","conditional","ambiguous"].includes(problem))candidate.status=problem as typeof candidate.status;
  if(problem==="competing")f.payload.appointmentExtraction!.candidates.push({...candidate,id:"second",startTime:"16:00"});
  if(problem==="wrong_time")candidate.startTime="20:00";
  if(problem==="excluded_date")f.authority.alternatives[0]!.rules[0]!.excludedDates=[candidate.date!];
  if(problem==="past")f.context.callConnectedAt="2100-01-01T00:00:00.000Z";
  if(problem==="unconfirmed")f.payload.appointmentExtraction!.nativeOutcome!.disposition="unconfirmed";
  if(problem==="reschedule_not_replaced")f.payload.appointmentExtraction!.nativeOutcome!.previousAppointmentReleased=false;
  if(problem==="unmet_condition")f.payload.assessment!.criteria[0]!.status="not_achieved";
  expect(project(f).assessment?.goal.status).toBe("partial");
 });
 it("does not promote an uncertain model assessment or infer missing evidence from the journal",()=>{
  const f=fixture();f.payload.assessment!.goal.status="uncertain";expect(project(f).assessment?.goal.status).toBe("uncertain");
  f.context.nativeAppointmentAction=nativeAction(randomUUID(),f.context.callAttemptId,f.context.compilationSnapshotHash);f.context.nativeAppointmentAction.state="confirmed";
  f.payload.appointmentExtraction!.nativeOutcome!.disposition="unconfirmed";
  expect(project(f).appointmentResult?.status).toBe("unconfirmed");expect(project(f).assessment?.goal.status).toBe("uncertain");
 });
 it("accepts an inactive conditional branch regardless of a diagnostic journal",()=>{
  const f=fixture();f.context.nativeAppointmentAction=nativeAction(randomUUID(),f.context.callAttemptId,f.context.compilationSnapshotHash);
  f.payload.appointmentExtraction!.candidates=[];Object.assign(f.payload.appointmentExtraction!.nativeOutcome!,{disposition:"not_required",candidateId:null});
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).not.toThrow();expect(project(f).assessment?.goal.status).toBe("achieved");
  expect(project(f).appointmentResult).toBeUndefined();expect(project(f).calendar).toBeUndefined();
  delete f.input.assessmentBasis;expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow();
 });
 it("requires recipient citations and rejects a model-supplied result card",()=>{
  const f=fixture();const forged=project(f);delete forged.calendar;
  expect(()=>validateTextProcessingOutput(f.input,forged)).toThrow();
  f.payload.appointmentExtraction!.nativeOutcome!.sourceSegmentIds=["ask"];
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).toThrow();
 });
 it("keeps general information requests free of appointment cards",()=>{
  const f=fixture();f.context.nativeAppointmentAuthorization=null;f.payload.appointmentExtraction={candidates:[],conditions:[]};
  expect(()=>validateTextProcessingOutput(f.input,f.payload)).not.toThrow();
  expect(project(f).appointmentResult).toBeUndefined();expect(project(f).calendar).toBeUndefined();expect(project(f).assessment?.goal.status).toBe("achieved");
 });
 it("applies the same rule to legacy appointment authority",()=>{
  const f=fixture();const context:SummarySourceContext={...f.context,version:1,appointmentAuthorization:{operation:"book",serviceDescription:"Meeting",providerScope:"called_recipient",timeZone:"Europe/Zurich",
   windows:[{date:"2099-09-16",startTime:"15:00",endTime:"15:00"}],selection:"first_matching",maxAppointments:1,financialPolicy:"no_new_financial_terms"}};
  delete f.payload.appointmentExtraction!.nativeOutcome;
  expect(composeCalendarSummary(f.payload,context,"en",version)).toMatchObject({assessment:{goal:{status:"achieved"}},appointmentResult:{status:"confirmed"}});
 });
 it("pins historical prompts while the new prompt defines the evidence boundary",()=>{
  const f=fixture();const legacy="When call_summary includes sourceContext, legacy. The user message is a JSON data envelope";
  expect(nativeSummaryInstructions(legacy,f.input)).toContain("Assessment basis: conversation");
  expect(nativeSummaryInstructions(legacy,f.input)).not.toContain("calendar membership and journal consistency");
  delete f.input.assessmentBasis;expect(nativeSummaryInstructions(legacy,f.input)).toContain("calendar membership and journal consistency");
 });
});
