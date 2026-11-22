import { describe,expect,it } from "vitest";
import { nativeActionTransitionAllowed,nativeAppointmentActionSchema,legacyNativeAppointmentActionSchema,
  type LiveAppointmentObservationRecord,type NativeAppointmentAction } from "./native-appointment";

const now="2026-11-22T12:00:00.000Z",id="11111111-1111-4111-8111-111111111111";
function observation():LiveAppointmentObservationRecord {
  const candidate={operation:"book" as const,alternativeId:"first",date:"2099-11-24",startTime:"14:00",timeZone:"Europe/Zurich",
    existingAppointment:null,totalPrice:{kind:"unknown" as const},durationMinutes:15,requiresUnapprovedTerms:false};
  return {schemaVersion:2,id,callBriefId:id,callAttemptId:id,revision:1,snapshotHash:"a".repeat(64),proposalHash:"b".repeat(64),
    representedPerson:"Alex Example",candidate,proposal:{operation:candidate.operation,alternativeId:candidate.alternativeId,date:candidate.date,
      startTime:candidate.startTime,timeZone:candidate.timeZone,serviceMatches:true,recipientMatches:true,requiresUnapprovedTerms:false,
      totalPrice:null,durationMinutes:15,termsQuote:null,requirements:[],unavailableAlternatives:[],selectionEvidence:null},
    state:"confirmed",intent:"request",episode:1,delivery:{status:"not_observed",mark:null,assistantQuote:null,observedAt:null},
    authorizedAt:null,updatedAt:now,confirmation:null,observation:{source:"live_interpretation",outcome:"confirmed",reportedAt:now,
      observedAt:null,requestHash:"c".repeat(64),captureId:id,observedThroughEpoch:1,current:true,reportedCandidate:null,
      authority:{status:"within",reason:null},coverage:"missing",assistantQuote:null,recipientQuote:null,references:[]}};
}
function legacy():Extract<NativeAppointmentAction,{schemaVersion:1}>{
  const {candidate:_candidate,observation:_observation,...base}=observation();
  return {...base,schemaVersion:1,state:"authorized",authorizedAt:now};
}
describe("versioned native appointment journals",()=>{
  it("reads historical payloads unchanged and retains the old delivery transition",()=>{
    const old=legacy();expect(nativeAppointmentActionSchema.parse(old)).toEqual(old);
    expect(nativeActionTransitionAllowed(null,old)).toBe(true);
    expect(nativeActionTransitionAllowed(old,{...old,revision:2,state:"confirmed"})).toBe(false);
    const delivered={...old,revision:2,state:"delivered" as const,delivery:{status:"played" as const,mark:"receipt",assistantQuote:"Please arrange it.",observedAt:now}};
    expect(nativeActionTransitionAllowed(old,delivered)).toBe(true);
    expect(nativeActionTransitionAllowed(delivered,{...delivered,revision:3,state:"confirmed",confirmation:{recipientQuote:"Yes",observedAt:now,
      source:"recipient_statement",independentlyVerified:false}})).toBe(true);
  });
  it("accepts a first observed agreement without inventing intermediate playback or authorization",()=>{
    const value=observation();expect(nativeAppointmentActionSchema.parse(value)).toEqual(value);
    expect(nativeActionTransitionAllowed(null,value)).toBe(true);expect(legacyNativeAppointmentActionSchema.safeParse(value).success).toBe(false);
    expect(value.authorizedAt).toBeNull();expect(value.delivery.status).toBe("not_observed");
  });
  it("does not silently mix runtime journal versions",()=>{
    const old=legacy(),next={...observation(),revision:2};
    expect(nativeActionTransitionAllowed(old,next)).toBe(false);
    expect(nativeActionTransitionAllowed(observation(),{...old,revision:2})).toBe(false);
  });
  it.each(["stale","outside","played"])("does not persist a falsely current confirmed result: %s",kind=>{
    const value=observation();
    if(kind==="stale")value.observation!.current=false;
    if(kind==="outside")value.observation!.authority={status:"outside",reason:"outside_authorized_window"};
    if(kind==="played")value.delivery={status:"played",mark:"invented",assistantQuote:"invented",observedAt:now};
    expect(nativeActionTransitionAllowed(null,value)).toBe(false);
  });
  it("records corrections while protecting identity, revisions and duplicate commitments",()=>{
    const value=observation(),correction={...value,revision:2,state:"uncertain" as const,observation:{...value.observation!,outcome:"uncertain" as const}};
    expect(nativeActionTransitionAllowed(value,correction)).toBe(true);
    expect(nativeActionTransitionAllowed(value,{...correction,revision:3})).toBe(false);
    expect(nativeActionTransitionAllowed(value,{...correction,snapshotHash:"d".repeat(64)})).toBe(false);
    expect(nativeActionTransitionAllowed(value,{...correction,id:"22222222-2222-4222-8222-222222222222"})).toBe(false);
    expect(nativeActionTransitionAllowed(value,{...correction,state:"authorized",observation:null})).toBe(false);
  });
  it("amends a permission without manufacturing a human rejection, but protects an observed arrangement",()=>{
    const value=observation(),permission:LiveAppointmentObservationRecord={...value,state:"authorized",authorizedAt:now,observation:null};
    const amended={...permission,revision:2,proposalHash:"d".repeat(64),candidate:{...permission.candidate,startTime:"16:00"},
      proposal:{...permission.proposal,startTime:"16:00"}};
    expect(nativeActionTransitionAllowed(permission,amended)).toBe(true);
    expect(nativeActionTransitionAllowed(value,amended)).toBe(false);
  });
});
