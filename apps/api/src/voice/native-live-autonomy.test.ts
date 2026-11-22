import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveAppointmentCandidate, NativeAppointmentAction } from "@callassist/contracts";
import { approvedPlanOnlyCall, authorization, flush, speech, TestSocket } from "./voice-test-helpers";
import { NativeLiveV2Call } from "./native-live-v2-call";
import { NATIVE_COMPLETION_TIMING } from "./live-native-completion";
import { LIVE_OWNED_CONFIGURATION_VERSION, NATIVE_CONFIGURATION_VERSION, NATIVE_TRACE_DRAIN_MS } from "./live-native-configuration";
import { MemoryNativeLiveStore } from "../storage/native-live-store";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => { for (const close of cleanup.splice(0)) await close(); vi.useRealTimers(); });
async function settle() { for (let i = 0; i < 8; i++) await flush(); }
const candidate: LiveAppointmentCandidate = {
  operation: "book", alternativeId: "approved", date: "2099-09-16", startTime: "15:00", timeZone: "Europe/Zurich",
  existingAppointment: null, totalPrice: {kind: "unknown"}, durationMinutes: 15, requiresUnapprovedTerms: false
};
const question = "A 15-minute meeting with Nina Keller on 16 September at 15:00. Is that correct?";
const farewell = "The meeting is agreed. Thank you, goodbye.";

async function fixture(liveOwned = true, withAppointment = true) {
  vi.useFakeTimers({toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"]});
  const h = await approvedPlanOnlyCall(withAppointment ? authorization : undefined);
  const live = new TestSocket(), twilio = new TestSocket(); live.autoAcknowledge = true;
  const release: Array<() => void> = [];
  await h.repository.nativeLive.reserve(h.brief.id, h.attempt.id);
  await h.repository.nativeLive.bind(h.attempt.id, "CA-LIVE");
  const hangup = vi.spyOn(h.service, "prepareAgentHangup").mockResolvedValue(true);
  const descriptor = vi.spyOn(h.service, "recordRuntimeDescriptor");
  const logger={info:vi.fn(),warn:vi.fn(),error:vi.fn()};
  const call = new NativeLiveV2Call({service: h.service, apiKey: "fixture", agentHangupEnabled: true, nativeV2: true,
    ...(liveOwned ? {nativeOrchestration: "live_owned" as const} : {}),
    createLiveSocket: () => live.ws, speechFetch: vi.fn(), logger, validateStreamToken: (_binding, token) => token === "valid"});
  cleanup.push(async () => {
    for (const resume of release) resume();
    call.dispose(); live.receive({type: "session.closed", reason: "close_requested", usage: {seconds: 2}});
    await settle(); await h.service.close();
  });
  const preflight = call.preflight(h.brief.id, h.attempt.id);
  await flush(); live.emit("open"); live.startLive("autonomy-session"); await preflight;
  await h.repository.transitionAnswering(h.brief.id, {attemptId: h.attempt.id, providerCallId: "CA-LIVE",
    snapshotHash: h.snapshot.compilationSnapshotHash, kind: "resolve", answeredBy: "human", now: new Date().toISOString()});
  call.attach(twilio.ws);
  twilio.receive({event: "start", start: {callSid: "CA-LIVE", streamSid: "MZ", customParameters: {
    callBriefId: h.brief.id, callAttemptId: h.attempt.id, compilationSnapshotHash: h.snapshot.compilationSnapshotHash, streamToken: "valid"
  }}});
  await settle();
  const invoke = (name: string, args: object) => call.tool({name, arguments: JSON.stringify(args)}, () => true);
  const transcript = (role: "assistant" | "recipient", text: string, start = 0, end = 1000) => call.transcript(role, text, start, end, () => {});
  const end = (recipientQuote = "Yes.", closingQuote = farewell) => invoke("end_call", {
    reason: "objective_resolved", closingQuote, ...(!liveOwned?{recipientQuote,noActionRequired:null}:{})
  });
  const observe = (proposal: LiveAppointmentCandidate | null = candidate, action?: NativeAppointmentAction) => invoke("record_appointment_result", {
    actionId: action?.id ?? null, revision: action?.revision ?? null, proposal, outcome: "confirmed", observedThroughEpoch: null, assistantQuote: question, recipientQuote: "Yes."
  });
  return {...h, live, twilio, call, hangup, descriptor, logger, invoke, transcript, end, observe, release};
}
type Harness = Awaited<ReturnType<typeof fixture>>;
async function drain(h: Harness) {
  await vi.advanceTimersByTimeAsync(1001);
  const mark = h.twilio.sent.filter(e => e.event === "mark" && e.mark.name.startsWith("live-native-close:")).at(-1);
  expect(mark).toBeTruthy(); h.twilio.receive(mark);
  await vi.advanceTimersByTimeAsync(351); await settle();
}
async function reviewReply(h: Harness, id: string, end?: {recipientQuote: string; closingQuote: string}) {
  const command = h.live.sent.filter(e => e.type === "response.create").at(-1);
  expect(command).toBeTruthy();
  h.live.receive({type: "response.event", client_event_id: command.event_id, event: {type: "response.created", response: {id}}});
  if (end) h.live.receive({type: "response.event", event: {type: "response.output_item.done", response_id: id,
    item: {type: "function_call", call_id: id + "-end", name: "end_call", arguments: JSON.stringify({reason: "objective_resolved", closingQuote:end.closingQuote})}}});
  h.live.receive({type: "response.event", event: {type: "response.completed", response: {id, status: "completed", output: []}}});
  await settle();
}
function delayObservationSave(h: Harness) {
  const save = h.repository.nativeLive.saveAction.bind(h.repository.nativeLive);
  let resume!: () => void;
  const barrier = new Promise<void>(resolve => { resume = resolve; });
  h.release.push(resume);
  vi.spyOn(h.repository.nativeLive, "saveAction").mockImplementation(async action => { await barrier; return save(action); });
  return resume;
}

describe("Live-owned appointment lifecycle with protected native closing", () => {
  it("closes an observed agreement without a journal while the default runtime retains its journal gate", async () => {
    for (const liveOwned of [false, true]) {
      const h = await fixture(liveOwned);
      h.transcript("recipient", "Yes."); h.transcript("assistant", farewell, 1100, 2000); h.call.audio(speech);
      expect(await h.end()).toMatchObject(liveOwned ? {ok: true} : {ok: false, reason: "appointment_result_unconfirmed"});
      if (liveOwned) { await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1); }
      else { expect(h.hangup).not.toHaveBeenCalled(); h.call.dispose(); }
      expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
      expect(h.descriptor.mock.calls[0]![2].implementationVersion).toBe(liveOwned ? LIVE_OWNED_CONFIGURATION_VERSION : NATIVE_CONFIGURATION_VERSION);
    }
  });

  it("records a late contextual agreement and hangs up while observation persistence is pending", async () => {
    const h = await fixture(), resume = delayObservationSave(h);
    h.transcript("assistant", "Thank you.", 0, 300); h.call.audio(speech);
    await vi.advanceTimersByTimeAsync(1001);
    expect(h.twilio.sent.filter(e => e.event === "mark")).toHaveLength(0);
    h.transcript("assistant", question, 1000, 3000); h.call.audio(speech);
    h.transcript("recipient", "Yes.", 3100, 3400);
    expect(await h.observe()).toMatchObject({ok: true, action: {schemaVersion: 2, state: "confirmed"}});
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
    h.transcript("assistant", farewell, 3500, 4800); h.call.audio(speech);
    expect(await h.end()).toMatchObject({ok: true});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
    resume(); await settle();
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toMatchObject({schemaVersion: 2, state: "confirmed",
      delivery: {status: "not_observed", mark: null}, observation: {outcome: "confirmed"}});
  });

  it("preserves the two-second confirmed-result review from memory and deduplicates later caption linkage", async () => {
    const h = await fixture(); delayObservationSave(h);
    h.transcript("assistant", question); h.call.audio(speech);
    h.transcript("recipient", "Yes.", 1100, 1400);
    // An optional diagnostic quotation has not arrived; the human result is
    // already understood and is not converted to a request for repeated speech.
    expect(await h.invoke("record_appointment_result", {actionId: null, revision: null, proposal: candidate,
      outcome: "confirmed", observedThroughEpoch: 2, assistantQuote: question, recipientQuote: "Yes. Exactly."})).toMatchObject({ok: true});
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.actionBoundaryMs - 1);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(1);
    const review = h.live.sent.filter(e => e.item?.type === "message").at(-1).item.content[0].text;
    expect(review).toContain("does not require an appointment journal entry");
    await reviewReply(h, "accepted-observation-review");
    h.transcript("recipient", " Exactly.", 1500, 1800);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.actionBoundaryMs);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(1);
    expect(h.hangup).not.toHaveBeenCalled();
    h.transcript("assistant", farewell, 2000, 3300); h.call.audio(speech);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.farewellQuietMs);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(2);
    await reviewReply(h, "farewell-review", {closingQuote: farewell, recipientQuote: "Yes. Exactly."});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
  });

  it("does not schedule a missing-result review after an authorized candidate and recipient answer", async () => {
    const h = await fixture();
    expect(await h.invoke("prepare_appointment", {proposal: candidate, intent: "request"})).toMatchObject({ok: true});
    const state = h.live.sent.find(e => e.type === "session.thinking.append" && e.content.includes("applicationAppointmentState"));
    expect(JSON.parse(state.content.slice(state.content.indexOf("\n") + 1)).applicationAppointmentState.proposal)
      .toMatchObject({totalPrice: {kind: "unknown"}, existingAppointment: null});
    h.transcript("assistant", question); h.call.audio(speech);
    h.transcript("recipient", "Yes.", 1100, 1400);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.actionBoundaryMs + 1001);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(0);
    expect(h.twilio.sent.filter(e => e.event === "mark")).toHaveLength(0);
    h.transcript("assistant", farewell, 1500, 2400); h.call.audio(speech);
    expect(await h.end()).toMatchObject({ok: true}); await drain(h);
    expect(h.hangup).toHaveBeenCalledTimes(1);
  });

  it("does not accelerate closing from an accepted observation after newer recipient input", async () => {
    const h = await fixture();
    h.transcript("assistant", question); h.call.audio(speech);
    h.transcript("recipient", "Yes.", 1100, 1400);
    expect(await h.observe()).toMatchObject({ok: true, action: {state: "confirmed"}});
    await vi.advanceTimersByTimeAsync(1500);
    h.transcript("recipient", " Wait, I cannot attend at that time.", 1500, 2200);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.actionBoundaryMs + 1);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(0);
    expect(h.hangup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.quietEpisodeMs - NATIVE_COMPLETION_TIMING.actionBoundaryMs);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(1);
    expect(h.hangup).not.toHaveBeenCalled();
  });

  it("keeps the observed closing and host freshness without asking the backend to copy recipient words", async () => {
    const h = await fixture();
    h.transcript("recipient", "Yes."); h.transcript("assistant", farewell, 1100, 2000); h.call.audio(speech);
    expect(await h.end("Yes.", "Invented goodbye.")).toMatchObject({reason: "closing_quote_not_observed"});
    h.transcript("recipient", "Thank you, goodbye.", 2100, 3000);
    expect(await h.call.tool({name:"end_call",arguments:JSON.stringify({reason:"objective_resolved",closingQuote:farewell})},()=>false))
      .toMatchObject({reason:"stale_request"});
    expect(await h.end()).toMatchObject({ok:true});
    await drain(h);expect(h.hangup).toHaveBeenCalledOnce();
  });
  it.each(["delayed","failed"] as const)("drains the spoken farewell while terminal audit persistence is %s",async mode=>{
    const h=await fixture(),save=h.repository.recordTerminalDecision.bind(h.repository);
    let resume!:()=>void;const barrier=new Promise<void>(resolve=>{resume=resolve;});h.release.push(resume);
    const persistence=vi.spyOn(h.repository,"recordTerminalDecision").mockImplementation(async decision=>{
      if(mode==="delayed")await barrier;
      else throw new Error("private transcript and database details");
      return save(decision);
    });
    h.transcript("recipient","Yes.");h.transcript("assistant",farewell,1100,2000);h.call.audio(speech);
    expect(await h.end()).toMatchObject({ok:true,state:"closing_requested"});
    await settle();expect(persistence).toHaveBeenCalledOnce();
    await drain(h);expect(h.hangup).toHaveBeenCalledOnce();expect(h.twilio.readyState).toBe(3);
    const store=h.repository.nativeLive as MemoryNativeLiveStore;
    h.live.receive({type:"session.closed",reason:"close_requested",usage:{seconds:2}});await settle();
    if(mode==="delayed"){
      await h.repository.updateStatus(h.brief.id,"completed");
      expect((await h.repository.getLatestAttempt(h.brief.id))?.endedAt).not.toBeNull();
      expect(store.traces.get(h.attempt.id)?.some(row=>row.eventType==="trace.manifest")).toBe(false);
      await vi.advanceTimersByTimeAsync(NATIVE_TRACE_DRAIN_MS+1);await settle();
      expect(store.traces.get(h.attempt.id)?.filter(row=>row.eventType==="trace.manifest")).toHaveLength(1);
      resume();await settle();
      expect((await h.repository.exportCallTextData(h.brief.id)).terminalDecisions).toMatchObject([{callAttemptId:h.attempt.id,reason:"objective_resolved"}]);
      expect(h.logger.warn).not.toHaveBeenCalledWith(expect.objectContaining({code:"LIVE_TERMINAL_DECISION_WRITE_FAILED"}),expect.any(String));
    }else{
      expect(store.traces.get(h.attempt.id)?.some(row=>row.eventType==="closing.decision_persistence_failed")).toBe(true);
      expect(h.logger.warn).toHaveBeenCalledWith({callAttemptId:h.attempt.id,code:"LIVE_TERMINAL_DECISION_WRITE_FAILED"},"Live closing audit unavailable");
      expect(JSON.stringify(h.logger.warn.mock.calls)).not.toContain("private transcript");
    }
    expect(h.live.sent.some(event=>event.type==="session.thinking.append")).toBe(false);
  });

  it("forwards speech and captions while backend work runs and drains only the matching current mark", async () => {
    const h = await fixture();
    h.live.receive({type: "response.event", delegation_id: "reasoning", event: {type: "response.created", response: {id: "reasoning"}}});
    h.live.receive({type: "session.input_transcript.delta", delta: "Yes.", start_ms: 0, end_ms: 500});
    h.live.receive({type: "session.output_audio.delta", delta: speech});
    h.live.receive({type: "session.output_transcript.delta", delta: farewell, start_ms: 600, end_ms: 2000});
    expect(h.twilio.sent.filter(e => e.event === "media").map(e => e.media.payload)).toContain(speech);
    expect(await h.end()).toMatchObject({ok: true});
    await vi.advanceTimersByTimeAsync(1001);
    const old = h.twilio.sent.filter(e => e.event === "mark").at(-1);
    h.call.audio(speech); h.twilio.receive(old);
    await vi.advanceTimersByTimeAsync(351); expect(h.hangup).not.toHaveBeenCalled();
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
  });

  it("renews closing after a reciprocal goodbye without another assistant phrase or accepting the old mark", async () => {
    const h = await fixture();
    h.transcript("recipient", "Yes."); h.transcript("assistant", farewell, 1100, 2000); h.call.audio(speech);
    await h.end(); await vi.advanceTimersByTimeAsync(1001);
    const old = h.twilio.sent.filter(e => e.event === "mark").at(-1);
    h.transcript("recipient", " Goodbye.", 2100, 2400); h.twilio.receive(old);
    await vi.advanceTimersByTimeAsync(351); expect(h.hangup).not.toHaveBeenCalled();
    expect(await h.end("Goodbye.")).toMatchObject({ok: true});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
    expect(h.live.sent.filter(e => e.type === "session.commentary.append")).toHaveLength(1);
  });

  it("retains quiet fallback for unknown farewell wording when Live does not delegate", async () => {
    const h = await fixture(), ending = "That is agreed. Until next time.";
    h.transcript("recipient", "Yes."); h.transcript("assistant", ending, 1100, 2000); h.call.audio(speech);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.quietEpisodeMs - 1);
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    await reviewReply(h, "unknown-farewell", {closingQuote: ending, recipientQuote: "Yes."});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
  });
  it("does not require an appointment journal in a general candidate closing review",async()=>{
    const h=await fixture(true,false),ending="That answers the question. Until next time.";
    h.transcript("recipient","Yes.");h.transcript("assistant",ending,1100,2000);h.call.audio(speech);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.quietEpisodeMs);
    const review=h.live.sent.findLast(event=>event.type==="response.item.create"&&event.item.type==="message");
    expect(review.item.content[0].text).toContain("does not require an appointment journal entry");
    expect(review.item.content[0].text).not.toContain("latest recipientQuote");
    expect(review.item.content[0].text).not.toContain("requires confirmed journal state");
    await reviewReply(h,"general-closing",{closingQuote:ending,recipientQuote:"Yes."});await drain(h);
    expect(h.hangup).toHaveBeenCalledOnce();
  });
  it("ends a rejected backend retry silently while preserving the actual agreement and transcript",async()=>{
    const h=await fixture();
    h.live.receive({type:"session.output_transcript.delta",delta:question,start_ms:0,end_ms:1000});
    h.live.receive({type:"session.input_transcript.delta",delta:"Yes.",start_ms:1100,end_ms:1400});
    expect(await h.observe()).toMatchObject({ok:true,action:{state:"confirmed"}});
    h.live.receive({type:"session.output_audio.delta",delta:speech});
    h.live.receive({type:"session.output_transcript.delta",delta:farewell,start_ms:1500,end_ms:2400});
    await settle();await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.farewellQuietMs+1);
    const original=h.live.sent.findLast(event=>event.type==="response.create");expect(original).toBeTruthy();
    const thinkingCount=h.live.sent.filter(event=>event.type==="session.thinking.append").length;
    h.live.receive({type:"error",error:{code:"temporary_rejection",client_event_id:original.event_id}});
    const retry=h.live.sent.findLast(event=>event.type==="response.create");
    expect(retry.event_id).not.toBe(original.event_id);expect(h.call.closed).toBe(false);
    h.live.receive({type:"error",error:{code:"temporary_rejection",client_event_id:retry.event_id}});
    expect(h.call.closed).toBe(true);expect(h.twilio.readyState).toBe(3);
    const reviewCount=h.live.sent.filter(event=>event.type==="response.create").length;
    h.live.receive({type:"session.closed",reason:"close_requested",usage:{seconds:2}});await settle();
    await vi.advanceTimersByTimeAsync(NATIVE_TRACE_DRAIN_MS+1);await settle();
    expect(h.live.sent.filter(event=>event.type==="session.thinking.append")).toHaveLength(thinkingCount);
    expect(h.live.sent.filter(event=>event.type==="response.create")).toHaveLength(reviewCount);
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toMatchObject({state:"confirmed",observation:{outcome:"confirmed"}});
    const work=await h.repository.getNativeTranscriptAttemptWork(h.brief.id,h.attempt.id);
    expect(work.snapshot.transcript.map(segment=>segment.text).join(" ")).toContain(farewell);
    const trace=(h.repository.nativeLive as MemoryNativeLiveStore).traces.get(h.attempt.id)!;
    expect(trace.find(row=>row.eventType==="runtime.failure")?.payload).toEqual({type:"runtime.failure",code:"LIVE_COMMAND_REJECTED"});
  });

  it("keeps a genuine interrupted question open beyond the old closing deadline", async () => {
    const h = await fixture();
    h.transcript("recipient", "Yes."); h.transcript("assistant", farewell, 1100, 2000); h.call.audio(speech);
    await h.end(); await vi.advanceTimersByTimeAsync(1001);
    const old = h.twilio.sent.filter(e => e.event === "mark").at(-1);
    h.call.activity("started"); h.transcript("recipient", " Wait", 2100, 2300); h.twilio.receive(old);
    await vi.advanceTimersByTimeAsync(35000);
    expect(h.call.closed).toBe(false); expect(h.hangup).not.toHaveBeenCalled();
    h.transcript("recipient", ", which date?", 2400, 2800); h.call.activity("stopped");
    const answer = "16 September at 15:00. Thank you, goodbye.";
    h.transcript("assistant", answer, 2900, 4200); h.call.audio(speech);
    expect(await h.end("Wait, which date?", answer)).toMatchObject({ok: true});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
  });

  it("closes promptly on recipient-first hangup while observation persistence remains independent", async () => {
    const h = await fixture(), resume = delayObservationSave(h);
    h.transcript("assistant", question); h.transcript("recipient", "Yes.", 1100, 1400);
    expect(await h.observe()).toMatchObject({ok: true});
    h.twilio.receive({event: "stop"}); await settle();
    expect(h.call.closed).toBe(true); expect(h.hangup).not.toHaveBeenCalled();
    resume(); await settle();
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toMatchObject({schemaVersion: 2, state: "confirmed"});
  });

  it("does not turn an observation storage failure into missing human confirmation or a closing gate", async () => {
    const h = await fixture();
    vi.spyOn(h.repository.nativeLive, "saveAction").mockRejectedValue(new Error("fixture storage unavailable"));
    h.transcript("assistant", question); h.transcript("recipient", "Yes.", 1100, 1400);
    expect(await h.observe()).toMatchObject({ok: true, action: {state: "confirmed"}});
    await settle();
    h.transcript("assistant", farewell, 1500, 2400); h.call.audio(speech);
    expect(await h.end()).toMatchObject({ok: true}); await drain(h);
    expect(h.hangup).toHaveBeenCalledTimes(1);
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
  });

  it("keeps refusal immediate and fences a pending observation write after deletion", async () => {
    const h = await fixture(), resume = delayObservationSave(h);
    h.transcript("assistant", question); h.transcript("recipient", "Yes.", 1100, 1400);
    expect(await h.observe()).toMatchObject({ok: true});
    const discard = vi.spyOn(h.service, "discardNativeConversation")
      .mockImplementation(async (_call, attempt, reason) => h.repository.nativeLive.discard(attempt, reason));
    h.live.receive({type: "response.event", delegation_id: "refusal", event: {type: "response.created", response: {id: "refusal"}}});
    h.live.receive({type: "session.input_transcript.delta", delta: "Do not record this.", start_ms: 1500, end_ms: 2200});
    h.live.receive({type: "response.event", delegation_id: "refusal", event: {type: "response.output_item.done", response_id: "refusal",
      item: {type: "function_call", call_id: "discard", name: "stop_and_discard", arguments: '{"reason":"recording_refused"}'}}});
    await settle();
    expect(discard).toHaveBeenCalledTimes(1); expect(h.call.closed).toBe(true);
    expect(h.hangup).not.toHaveBeenCalled();
    resume(); await settle();
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
    expect((await h.repository.nativeLive.get(h.attempt.id))?.state).toBe("discard_requested");
  });

  it("bounds an empty review after a false short caption without treating timeout as successful playback", async () => {
    const h = await fixture();
    h.transcript("recipient", "Yes."); h.transcript("assistant", farewell, 1100, 2000); h.call.audio(speech);
    await h.end();
    h.transcript("recipient", " Aber", 2100, 2300);
    await vi.advanceTimersByTimeAsync(NATIVE_COMPLETION_TIMING.quietEpisodeMs);
    await reviewReply(h, "empty-interrupted-review");
    const requests = h.live.sent.filter(e => e.type === "response.create").length;
    expect(h.live.sent.filter(e => e.type === "session.thinking.append" && e.content.includes("review supplied no decision"))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(24001);
    expect(h.call.closed).toBe(true); expect(h.hangup).not.toHaveBeenCalled();
    expect(h.live.sent.filter(e => e.type === "response.create")).toHaveLength(requests);
  });

  it.each([false, true])("retains an older response and refreshes its observation after newer input, ignoring forged horizon=%s", async forgeHorizon => {
    const h = await fixture(), delegation = "late-observation";
    h.live.receive({type: "session.output_transcript.delta", delta: question, start_ms: 0, end_ms: 1000});
    h.live.receive({type: "session.input_transcript.delta", delta: "Yes.", start_ms: 1100, end_ms: 1400});
    h.live.receive({type: "response.event", delegation_id: delegation, event: {type: "response.created", response: {id: "old-response"}}});
    h.live.receive({type: "session.input_transcript.delta", delta: " Thank you.", start_ms: 1500, end_ms: 1900});
    const resultArgs = {actionId: null, revision: null, proposal: candidate, outcome: "confirmed", assistantQuote: question, recipientQuote: "Yes.",
      ...(forgeHorizon ? {observedThroughEpoch: 999} : {})};
    h.live.receive({type: "response.event", delegation_id: delegation, event: {type: "response.completed", response: {id: "old-response", status: "completed",
      output: [{type: "function_call", call_id: "old-observation", name: "record_appointment_result", arguments: JSON.stringify(resultArgs)}]}}});
    await settle();
    const output = JSON.parse(h.live.sent.find(e => e.item?.call_id === "old-observation").item.output);
    expect(output).toMatchObject({ok: true, action: {state: "uncertain", observation: {outcome: "confirmed", observedThroughEpoch: 1, current: false}}});
    expect(h.hangup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(751); await settle();
    const update = h.live.sent.filter(e => e.item?.role === "developer" && e.item.content[0].text.includes("Newer observed conversation data follows")).at(-1);
    expect(update.item.content[0].text).toContain("Thank you.");
    const command = h.live.sent.filter(e => e.type === "response.create").at(-1);
    h.live.receive({type: "response.event", delegation_id: delegation, client_event_id: command.event_id,
      event: {type: "response.created", response: {id: "fresh-response"}}});
    h.live.receive({type: "response.event", delegation_id: delegation, event: {type: "response.completed", response: {id: "fresh-response", status: "completed",
      output: [{type: "function_call", call_id: "fresh-observation", name: "record_appointment_result", arguments: JSON.stringify({
        actionId: output.action.id, revision: output.action.revision, proposal: null, outcome: "confirmed", assistantQuote: question, recipientQuote: "Yes."
      })}]}}});
    await settle();
    const refreshed = JSON.parse(h.live.sent.find(e => e.item?.call_id === "fresh-observation").item.output);
    expect(refreshed).toMatchObject({ok: true, action: {state: "confirmed", observation: {observedThroughEpoch: 2, current: true}}});
    expect(h.twilio.sent.filter(e => e.event === "media")).toHaveLength(0);
  });

  it("does not stale an in-flight closing when a concurrent observation completes on unchanged input", async () => {
    const h = await fixture();
    let returnObservation!: () => void, persistDecision!: () => void;
    const observationBarrier = new Promise<void>(resolve => { returnObservation = resolve; });
    const decisionBarrier = new Promise<void>(resolve => { persistDecision = resolve; });
    h.release.push(returnObservation, persistDecision);
    const tool = h.call.tool.bind(h.call);
    vi.spyOn(h.call, "tool").mockImplementation(async (request, current) => {
      const result = await tool(request, current);
      if (request.name === "record_appointment_result") await observationBarrier;
      return result;
    });
    const recordDecision = h.repository.recordTerminalDecision.bind(h.repository);
    const decision = vi.spyOn(h.repository, "recordTerminalDecision").mockImplementation(async value => {
      await decisionBarrier; return recordDecision(value);
    });
    h.live.receive({type: "session.output_transcript.delta", delta: question, start_ms: 0, end_ms: 1000});
    h.live.receive({type: "session.input_transcript.delta", delta: "Yes.", start_ms: 1100, end_ms: 1400});
    h.live.receive({type: "session.output_audio.delta", delta: speech});
    h.live.receive({type: "session.output_transcript.delta", delta: farewell, start_ms: 1500, end_ms: 2400});
    for (const id of ["concurrent-observation", "concurrent-closing"])
      h.live.receive({type: "response.event", delegation_id: id, event: {type: "response.created", response: {id}}});
    h.live.receive({type: "response.event", delegation_id: "concurrent-observation", event: {type: "response.completed",
      response: {id: "concurrent-observation", status: "completed", output: [{type: "function_call", call_id: "concurrent-record",
        name: "record_appointment_result", arguments: JSON.stringify({actionId: null, revision: null, proposal: candidate,
          outcome: "confirmed", assistantQuote: question, recipientQuote: "Yes."})}]}}});
    await settle();
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toMatchObject({state: "confirmed"});
    expect(h.live.sent.some(e => e.item?.call_id === "concurrent-record")).toBe(false);
    h.live.receive({type: "response.event", delegation_id: "concurrent-closing", event: {type: "response.completed",
      response: {id: "concurrent-closing", status: "completed", output: [{type: "function_call", call_id: "concurrent-end",
        name: "end_call", arguments: JSON.stringify({reason: "objective_resolved", closingQuote: farewell})}]}}});
    await settle(); expect(decision).toHaveBeenCalledTimes(1);
    returnObservation(); await settle();
    expect(JSON.parse(h.live.sent.find(e => e.item?.call_id === "concurrent-record").item.output)).toMatchObject({ok: true});
    expect(JSON.parse(h.live.sent.find(e => e.item?.call_id === "concurrent-end").item.output))
      .toMatchObject({ok: true, state: "closing_requested"});
    await drain(h); expect(h.hangup).toHaveBeenCalledTimes(1);
    persistDecision(); await settle();
  });

  it.each(["prepare_appointment", "end_call"])("still rejects stale %s after recipient input changes", async name => {
    const h = await fixture();
    h.live.receive({type: "session.input_transcript.delta", delta: "Yes.", start_ms: 0, end_ms: 500});
    h.live.receive({type: "session.output_audio.delta", delta: speech});
    h.live.receive({type: "session.output_transcript.delta", delta: farewell, start_ms: 600, end_ms: 2000});
    h.live.receive({type: "response.event", delegation_id: "stale", event: {type: "response.created", response: {id: "stale-response"}}});
    h.live.receive({type: "session.input_transcript.delta", delta: " Wait, that time is wrong.", start_ms: 2100, end_ms: 2900});
    const args = name === "prepare_appointment" ? {proposal: candidate, intent: "request"}
      : {reason: "objective_resolved", closingQuote: farewell};
    h.live.receive({type: "response.event", delegation_id: "stale", event: {type: "response.completed", response: {id: "stale-response", status: "completed",
      output: [{type: "function_call", call_id: "stale-tool", name, arguments: JSON.stringify(args)}]}}});
    await settle();
    const output = JSON.parse(h.live.sent.find(e => e.item?.call_id === "stale-tool").item.output);
    expect(output).toMatchObject({ok: false, reason: "stale_request", actionExecuted: false});
    expect(await h.repository.nativeLive.readAction(h.attempt.id)).toBeNull();
    expect(h.hangup).not.toHaveBeenCalled();
  });
});
