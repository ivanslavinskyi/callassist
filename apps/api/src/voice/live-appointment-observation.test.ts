import { randomUUID } from "node:crypto";
import { afterEach,describe,expect,it,vi } from "vitest";
import type { LiveAppointmentCandidate } from "@callassist/contracts";
import { nativeAppointmentActionSchema } from "@callassist/contracts";
import { MemoryNativeLiveStore } from "../storage/native-live-store";
import { nativeAuthority,nativeAction } from "../test-helpers/native-appointment";
import { LiveAppointmentObservation,liveAppointmentObservationTools } from "./live-appointment-observation";
import { NativeAppointmentCall } from "./native-appointment-call";

const candidate:LiveAppointmentCandidate={operation:"book",alternativeId:"preferred",date:"2099-09-16",startTime:"15:00",timeZone:"Europe/Zurich",
  existingAppointment:null,totalPrice:{kind:"unknown"},durationMinutes:15,requiresUnapprovedTerms:false};
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();});
async function fixture(){
  const store=new MemoryNativeLiveStore(),callId=randomUUID(),attemptId=randomUUID();await store.reserve(callId,attemptId);
  const ports={store,callId,attemptId,snapshotHash:"a".repeat(64),representedPerson:"Nina Keller",locale:"en-GB",mark:vi.fn(),trace:vi.fn(),changed:vi.fn()};
  const call=new LiveAppointmentObservation(nativeAuthority,ports);await call.restore();
  const prepare=(proposal=candidate,intent="request")=>call.tool("prepare_appointment",{proposal,intent},()=>true);
  const result=(patch:Record<string,unknown>={})=>call.tool("record_appointment_result",{
    actionId:call.action?.id??null,revision:call.action?.revision??null,proposal:call.action?null:candidate,outcome:"confirmed",
    observedThroughEpoch:null,assistantQuote:null,recipientQuote:"Yes",...patch},()=>true);
  return {call,store,ports,prepare,result};
}
describe("Live-owned appointment observations",()=>{
  it("records an agreement before prepare without inventing authorization or delivery",async()=>{
    const h=await fixture();h.call.transcript("assistant","A meeting on September 16 at 15:00, correct?",1000,2000,0);
    h.call.transcript("recipient","Yes",2100,2300,1);
    expect(await h.result()).toMatchObject({ok:true,action:{schemaVersion:2,state:"confirmed",authorizedAt:null,
      delivery:{status:"not_observed",mark:null},observation:{current:true,coverage:"linked",authority:{status:"within"}}}});
    expect(h.ports.mark).not.toHaveBeenCalled();await h.call.settled();
    expect(await h.store.readAction(h.ports.attemptId)).toEqual(h.call.action);
  });
  it.each([true,false])("does not turn delayed recording into a past-time authority breach (prepared: %s)",async prepared=>{
    vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date("2099-09-16T12:59:50.000Z"));
    const h=await fixture();if(prepared)expect(await h.prepare()).toMatchObject({ok:true});
    const authorizedAt=h.call.action?.authorizedAt??null;
    vi.setSystemTime(new Date("2099-09-16T13:00:02.000Z"));
    expect(await h.result({recipientQuote:null,observedThroughEpoch:0})).toMatchObject({ok:true,action:{state:"confirmed",authorizedAt,
      observation:{authority:{status:"within",reason:null},coverage:"missing",observedAt:null}}});
    expect(await h.prepare()).toMatchObject({ok:false,reason:"past_time"});
    await h.call.settled();expect((await h.store.readAction(h.ports.attemptId))?.state).toBe("confirmed");
  });
  it("uses the actual later request after an earlier recap without a playback gate",async()=>{
    const h=await fixture();await h.prepare();h.call.transcript("assistant","Three o'clock works for you.",1000,2000,0);
    h.call.audio("any");h.call.acknowledge("native-action:old");
    h.call.transcript("assistant","Please arrange the meeting at three.",3000,4000,0);
    h.call.transcript("recipient","Yes",4100,4300,1);
    expect(await h.result({assistantQuote:"Please arrange the meeting at three."})).toMatchObject({ok:true,action:{state:"confirmed",observation:{coverage:"linked"}}});
    await h.call.settled();expect(h.call.action?.confirmation?.recipientQuote).toBe("Yes");
  });
  it("reports immediate in-memory agreement while persistence is pending",async()=>{
    const h=await fixture(),save=h.store.saveAction.bind(h.store);let release!:()=>void;
    vi.spyOn(h.store,"saveAction").mockImplementation(async value=>{await new Promise<void>(r=>{release=r;});return save(value);});
    h.call.transcript("recipient","Yes",0,200,1);
    const result=await h.result();expect(result).toMatchObject({ok:true,persistence:{status:"pending",durableRevision:0}});
    expect(h.ports.changed).toHaveBeenCalledWith(expect.objectContaining({state:"confirmed"}));
    expect(await h.store.readAction(h.ports.attemptId)).toBeNull();h.call.close();release();await h.call.settled();
    expect(await h.store.readAction(h.ports.attemptId)).toMatchObject({state:"confirmed"});
  });
  it("retains storage failure as technical coverage, then retries the identical revision",async()=>{
    const h=await fixture(),save=h.store.saveAction.bind(h.store),spy=vi.spyOn(h.store,"saveAction").mockRejectedValue(Error("offline"));
    h.call.transcript("recipient","Yes",0,200,1);expect(await h.result()).toMatchObject({ok:true,action:{state:"confirmed"}});
    await h.call.settled();expect(h.call.persistence).toMatchObject({status:"failed",durableRevision:0});
    expect(await h.store.readAction(h.ports.attemptId)).toBeNull();spy.mockImplementation(save);await h.call.settled();
    expect(h.call.persistence).toMatchObject({status:"saved",durableRevision:1});
  });
  it("does not promise crash recovery for an observation never handed to durable storage",async()=>{
    const h=await fixture();vi.spyOn(h.store,"saveAction").mockRejectedValue(Error("offline"));
    h.call.transcript("recipient","Yes",0,200,1);await h.result();await h.call.settled();
    const recovered=new LiveAppointmentObservation(nativeAuthority,h.ports);await recovered.restore();
    expect(recovered.action).toBeNull();expect(h.call.persistence.status).toBe("failed");
  });
  it("reconciles a committed write whose acknowledgement was lost without another revision",async()=>{
    const h=await fixture(),save=h.store.saveAction.bind(h.store);
    vi.spyOn(h.store,"saveAction").mockImplementation(async value=>{await save(value);throw Error("lost acknowledgement");});
    h.call.transcript("recipient","Yes",0,200,1);await h.result();await h.call.settled();
    expect(h.call.persistence).toEqual({status:"saved",revision:1,durableRevision:1});expect(h.store.actions.get(h.ports.attemptId)).toHaveLength(1);
  });
  it("preserves a stale observation without publishing it as the current confirmed result",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);h.call.transcript("recipient","Wait, that day is wrong.",1000,2000,2);
    expect(await h.result({observedThroughEpoch:1})).toMatchObject({ok:true,action:{state:"uncertain",observation:{outcome:"confirmed",current:false}}});
    expect(h.ports.changed).not.toHaveBeenCalledWith(expect.objectContaining({state:"confirmed"}));await h.call.settled();
    expect(await h.result({outcome:"uncertain",observedThroughEpoch:2,recipientQuote:"Wait, that day is wrong."})).toMatchObject({ok:true,action:{state:"uncertain",observation:{current:true}}});
    await h.call.settled();
  });
  it("accepts an earlier answer when Live has also considered a later goodbye",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);h.call.transcript("recipient","Thank you, goodbye.",1000,2000,2);
    expect(await h.result({observedThroughEpoch:2})).toMatchObject({ok:true,action:{state:"confirmed",observation:{current:true,observedThroughEpoch:2}}});
    await h.call.settled();
  });
  it("reuses a checked candidate after stale observation without a status-check ritual or result promotion",async()=>{
    const h=await fixture();await h.prepare();h.call.transcript("recipient","Yes",0,200,1);h.call.transcript("recipient","Thank you",300,500,2);
    await h.result({observedThroughEpoch:1});const previous=structuredClone(h.call.action);
    expect(previous).toMatchObject({state:"uncertain",observation:{current:false,outcome:"confirmed"}});
    expect(await h.prepare()).toMatchObject({ok:true,action:previous});expect(h.call.action).toEqual(previous);
    expect(await h.prepare({...candidate,startTime:"16:00"})).toMatchObject({reason:"existing_action_requires_resolution"});
    await h.call.settled();
  });
  it("revokes fast-closing freshness on new input without rewriting the semantic observation",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);await h.result();expect(h.call.observationCurrent).toBe(true);
    h.call.transcript("recipient","Wait",1000,1200,2);expect(h.call.observationCurrent).toBe(false);
    expect(h.call.action?.state).toBe("confirmed");await h.call.settled();
  });
  it("does not release an arrangement from a stale rejection",async()=>{
    const h=await fixture();h.call.transcript("recipient","No",0,200,1);h.call.transcript("recipient","Actually, yes.",1000,2000,2);
    expect(await h.result({outcome:"declined",recipientQuote:"No",observedThroughEpoch:1})).toMatchObject({ok:true,action:{state:"uncertain",
      observation:{outcome:"declined",current:false}}});
    expect(await h.prepare({...candidate,startTime:"16:00"})).toMatchObject({reason:"existing_action_requires_resolution"});await h.call.settled();
  });
  it("rejects a fabricated future horizon and stale candidate revision",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);
    expect(await h.result({observedThroughEpoch:999})).toMatchObject({ok:false,reason:"invalid_observation_epoch"});
    await h.prepare();const old=h.call.action!;await h.result();
    expect(await h.result({actionId:old.id,revision:old.revision,outcome:"declined"})).toMatchObject({ok:false,reason:"action_revision_mismatch"});
    await h.call.settled();
  });
  it("keeps duplicate tool delivery idempotent",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);
    const args={actionId:null,revision:null,proposal:candidate,outcome:"confirmed",observedThroughEpoch:1,assistantQuote:null,recipientQuote:"Yes"};
    await h.call.tool("record_appointment_result",args,()=>true);await h.call.tool("record_appointment_result",args,()=>true);await h.call.settled();
    expect(h.call.action?.revision).toBe(1);expect(h.store.actions.get(h.ports.attemptId)).toHaveLength(1);
  });
  it("records out-of-bounds speech truthfully without granting permission",async()=>{
    const h=await fixture(),outside={...candidate,startTime:"20:00"};
    expect(await h.prepare(outside)).toMatchObject({ok:false,reason:"outside_authorized_window"});
    h.call.transcript("recipient","Yes",0,200,1);
    expect(await h.result({proposal:outside})).toMatchObject({ok:true,action:{state:"uncertain",authorizedAt:null,
      observation:{outcome:"confirmed",authority:{status:"outside",reason:"outside_authorized_window"}}}});
    await h.call.settled();expect(await h.store.readAction(h.ports.attemptId)).toMatchObject({state:"uncertain"});
  });
  it("retains the result with missing captions and attaches later evidence without changing meaning",async()=>{
    const h=await fixture();await h.result({observedThroughEpoch:0});const reportedAt=h.call.action!.observation!.reportedAt;
    expect(h.call.action).toMatchObject({state:"confirmed",confirmation:null,observation:{coverage:"missing",observedAt:null}});
    h.call.transcript("recipient","Yes",0,200,0);await h.call.settled();
    expect(h.call.action).toMatchObject({state:"confirmed",observation:{coverage:"linked",reportedAt},confirmation:{recipientQuote:"Yes"}});
    expect(nativeAppointmentActionSchema.safeParse(h.call.action).success).toBe(true);
  });
  it("does not make an evidence-only attachment invalidate a pending structured correction",async()=>{
    const h=await fixture();await h.result({observedThroughEpoch:0});const original=h.call.action!;
    h.call.transcript("recipient","Yes",0,200,0);expect(h.call.action!.revision).toBeGreaterThan(original.revision);
    expect(await h.result({actionId:original.id,revision:original.revision,outcome:"uncertain",observedThroughEpoch:0})).toMatchObject({ok:true,action:{state:"uncertain"}});
    await h.call.settled();
  });
  it("requires resolution before preparing another candidate, but records a conflicting observation",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,1);await h.result();
    const different={...candidate,startTime:"16:00"};expect(await h.prepare(different)).toMatchObject({reason:"existing_action_requires_resolution"});
    expect(await h.result({proposal:different})).toMatchObject({ok:true,action:{state:"uncertain",observation:{authority:{reason:"existing_action_requires_resolution"}}}});
    await h.call.settled();expect(await h.store.readAction(h.ports.attemptId)).toMatchObject({state:"uncertain",candidate,
      observation:{reportedCandidate:different}});
  });
  it("amends an unobserved permission directly while retaining history and fencing the superseded candidate",async()=>{
    const h=await fixture();await h.prepare();const first=h.call.action!,different={...candidate,startTime:"16:00"};
    expect(await h.prepare(different)).toMatchObject({ok:true,action:{id:first.id,revision:first.revision+1,state:"authorized",candidate:different,observation:null}});
    h.call.transcript("recipient","Yes",0,200,1);
    expect(await h.result({actionId:first.id,revision:first.revision,proposal:candidate})).toMatchObject({ok:false,reason:"action_revision_mismatch"});
    await h.call.settled();const revisions=h.store.actions.get(h.ports.attemptId)!;
    expect(revisions).toHaveLength(2);expect(revisions[0]!.proposal.startTime).toBe("15:00");expect(revisions[1]!.proposal.startTime).toBe("16:00");
    expect(revisions[0]!.proposalHash).not.toBe(revisions[1]!.proposalHash);
  });
  it("replaces only a declined proposal and never automatically repeats after restore",async()=>{
    const h=await fixture();await h.prepare();h.call.transcript("recipient","No",0,200,1);await h.result({outcome:"declined",recipientQuote:"No"});
    const old=h.call.action!.id;await h.prepare({...candidate,startTime:"16:00"});expect(h.call.action!.id).not.toBe(old);
    await h.call.settled();const recovered=new LiveAppointmentObservation(nativeAuthority,h.ports);await recovered.restore();await recovered.settled();
    const restored=structuredClone(recovered.action);
    expect(restored?.state).toBe("uncertain");expect(await recovered.tool("prepare_appointment",{proposal:{...candidate,startTime:"16:00"},intent:"request"},()=>true)).toMatchObject({ok:true,action:restored});
    expect(recovered.action).toEqual(restored);
  });
  it("keeps a new capture's epochs independent of a prior capture",async()=>{
    const h=await fixture();h.call.transcript("recipient","Yes",0,200,100);await h.result();await h.call.settled();
    const recovered=new LiveAppointmentObservation(nativeAuthority,h.ports);await recovered.restore();recovered.transcript("recipient","Actually no.",0,300,1);
    expect(await recovered.tool("record_appointment_result",{actionId:recovered.action!.id,revision:recovered.action!.revision,proposal:null,
      outcome:"declined",observedThroughEpoch:1,assistantQuote:null,recipientQuote:"Actually no."},()=>true)).toMatchObject({ok:true,action:{state:"declined",observation:{current:true}}});
    await recovered.settled();
  });
  it("does not attach new-session captions to an old missing-evidence observation",async()=>{
    const h=await fixture();h.call.transcript("recipient","hello",0,200,1);await h.result({observedThroughEpoch:1});await h.call.settled();
    expect(h.call.action?.observation?.coverage).toBe("missing");
    const recovered=new LiveAppointmentObservation(nativeAuthority,h.ports);await recovered.restore();const revision=recovered.action!.revision;
    recovered.transcript("recipient","Yes",0,200,1);expect(recovered.observationCurrent).toBe(false);
    expect(recovered.action!.revision).toBe(revision);expect(recovered.action!.observation!.coverage).toBe("missing");
  });
  it("keeps refusal fences effective for a pending write",async()=>{
    const h=await fixture(),save=h.store.saveAction.bind(h.store);let release!:()=>void;
    vi.spyOn(h.store,"saveAction").mockImplementation(async value=>{await new Promise<void>(r=>{release=r;});return save(value);});
    h.call.transcript("recipient","Yes",0,200,1);await h.result();h.call.close();await h.store.discard(h.ports.attemptId,"recording_refused");
    release();await h.call.settled();expect(await h.store.readAction(h.ports.attemptId)).toBeNull();expect(h.call.persistence.status).toBe("failed");
    expect(await h.result()).toMatchObject({reason:"stale_request"});
  });
  it("does not mix stable historical journals into a new candidate runtime",async()=>{
    const h=await fixture();await h.store.saveAction(nativeAction(h.ports.callId,h.ports.attemptId,h.ports.snapshotHash));
    await expect(h.call.restore()).rejects.toThrow("LIVE_ACTION_RUNTIME_MISMATCH");
  });
  it("does not let stable restore mutate a version-two journal before runtime pinning",async()=>{
    const h=await fixture();await h.prepare();await h.call.settled();const before=structuredClone(h.store.actions.get(h.ports.attemptId));
    const stable=new NativeAppointmentCall(nativeAuthority,h.ports);
    await expect(stable.restore()).rejects.toThrow("LIVE_ACTION_RUNTIME_MISMATCH");
    expect(h.store.actions.get(h.ports.attemptId)).toEqual(before);
  });
  it("keeps tool result quotes optional and no playback receipt in its protocol",()=>{
    const tools=liveAppointmentObservationTools(nativeAuthority);
    expect(tools.map(t=>t.name)).toEqual(["prepare_appointment","record_appointment_result"]);
    expect(JSON.stringify(tools[1]!.parameters)).not.toContain("latestRecipientQuote");
    expect(JSON.stringify(tools[1]!.parameters)).not.toContain("observedThroughEpoch");
  });
});
