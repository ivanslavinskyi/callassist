import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { liveAppointmentCandidateSchema, type LiveAppointmentCandidate, type LiveAppointmentObservationRecord,
  type NativeAppointmentExecutionAuthorization } from "@callassist/contracts";
import type { NativeLiveStore } from "../storage/native-live-store";
import { toNativeAppointmentProposal, validateLiveAppointment } from "../appointments/live-appointment-authorization";

const prepareSchema=z.strictObject({proposal:liveAppointmentCandidateSchema,intent:z.enum(["request","status_check"])});
const resultSchema=z.strictObject({
  actionId:z.uuid().nullable(),revision:z.number().int().positive().nullable(),proposal:liveAppointmentCandidateSchema.nullable(),
  outcome:z.enum(["confirmed","declined","uncertain"]),
  observedThroughEpoch:z.number().int().nonnegative().nullable().describe("Latest recipient epoch in nativeObservedConversation considered by Live, including later acknowledgments or corrections. Null only when no transcript epoch is available."),
  assistantQuote:z.string().min(1).max(8000).nullable(),recipientQuote:z.string().min(1).max(8000).nullable()
});
export function liveAppointmentObservationTools(authority:NativeAppointmentExecutionAuthorization){
  const candidate=liveAppointmentCandidateSchema.extend({operation:z.literal(authority.operation),timeZone:z.literal(authority.timeZone)});
  return [
    {type:"function",name:"prepare_appointment",strict:true,
      description:"Check the current candidate against the approved mechanical limits before a dependent commitment. This neither books a calendar nor determines whether a human agreed. Use existing facts; repair technical arguments internally. A result for an existing arrangement never authorizes a duplicate request.",
      parameters:z.toJSONSchema(prepareSchema.extend({proposal:candidate}))},
    {type:"function",name:"record_appointment_result",strict:true,
      description:"Record Live's interpretation of an observed result, including a spoken agreement when that is the task. This is internal recording, not another confirmation request. Use the current actionId/revision, or null for both plus the proposal when no candidate was registered yet. Quotes are optional audit links; missing captions never require new speech. The host binds the observation to the input available to this response. A confirmed result means the requested task-specific agreement or operation was accepted, not independently verified calendar execution.",
      parameters:z.toJSONSchema(resultSchema.omit({observedThroughEpoch:true}))}
  ];
}

type Fragment={role:"assistant"|"recipient";text:string;start:number;end:number;sequence:number;epoch:number;receivedAt:string};
type Ports={store:NativeLiveStore;callId:string;attemptId:string;snapshotHash:string;representedPerson:string;locale:string;
  mark(name:string):void;trace(event:Record<string,unknown>):void;changed?(record:LiveAppointmentObservationRecord):void};
export type ObservationPersistence={status:"pending"|"saved"|"failed";revision:number;durableRevision:number};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const noDelivery={status:"not_observed" as const,mark:null,assistantQuote:null,observedAt:null};

/** Live owns meaning; this journal never requires speech to match a storage sequence. */
export class LiveAppointmentObservation {
  #action:LiveAppointmentObservationRecord|null=null;
  #captureId=randomUUID();
  #fragments:Fragment[]=[];#sequence=0;#recipientEpoch=0;#closed=false;
  #pending:LiveAppointmentObservationRecord[]=[];#writing:Promise<void>|null=null;
  #equivalentEvidenceRevisions=new Set<number>();
  #durableRevision=0;#failed=false;
  constructor(readonly authority:NativeAppointmentExecutionAuthorization,private readonly ports:Ports){}
  get action(){return this.#action;}
  get observationCurrent(){const observation=this.#action?.observation;return !!observation?.current&&
    observation.captureId===this.#captureId&&observation.observedThroughEpoch===this.#recipientEpoch;}
  get persistence():ObservationPersistence{return {status:this.#failed?"failed":this.#pending.length?"pending":"saved",
    revision:this.#action?.revision??0,durableRevision:this.#durableRevision};}
  async restore(){
    const saved=await this.ports.store.readAction(this.ports.attemptId);
    if(!saved)return;
    if(saved.callBriefId!==this.ports.callId||saved.callAttemptId!==this.ports.attemptId||saved.snapshotHash!==this.ports.snapshotHash)
      throw Error("LIVE_ACTION_BINDING_INVALID");
    if(saved.schemaVersion!==2)throw Error("LIVE_ACTION_RUNTIME_MISMATCH");
    this.#action=saved;this.#durableRevision=saved.revision;
    if(saved.state==="authorized")this.#publish({...saved,state:"uncertain"});
  }
  transcript(role:Fragment["role"],text:string,start:number,end:number,epoch?:number){
    if(this.#closed||!text)return;
    const sequence=++this.#sequence,revision=epoch??sequence;
    this.#fragments.push({role,text,start:Math.max(0,start),end:Math.max(0,end),sequence,epoch:revision,receivedAt:new Date().toISOString()});
    this.#fragments=this.#fragments.slice(-512);
    if(role==="recipient")this.#recipientEpoch=Math.max(this.#recipientEpoch,revision);
    // Delayed captions may attach evidence, never change Live's interpretation or its considered input horizon.
    const action=this.#action;
    if(action?.observation&&action.observation.captureId===this.#captureId&&action.observation.coverage!=="linked"){
      const linked=this.#evidence(action.observation.assistantQuote,action.observation.recipientQuote);
      if(JSON.stringify(linked.references)!==JSON.stringify(action.observation.references)){
        const {recipientLinked:_linked,recipientEpoch:_epoch,...storedEvidence}=linked;
        this.#publish({...action,observation:{...action.observation,...storedEvidence},confirmation:
          action.state==="confirmed"&&linked.observedAt&&linked.recipientLinked&&action.observation.recipientQuote
            ? {recipientQuote:action.observation.recipientQuote,observedAt:linked.observedAt,source:"recipient_statement",independentlyVerified:false}
            : action.confirmation},true);
      }
    }
  }
  observesRecipient(quote:string){return !!quote.trim()&&this.#fragments.filter(f=>f.role==="recipient").map(f=>f.text).join("").includes(quote);}
  audio(_payload:string){}
  acknowledge(_mark:string){return false;}
  interrupt(){} // Playback is not an agreement; input/correction freshness is handled separately.

  async tool(name:string,args:unknown,current:()=>boolean):Promise<Record<string,unknown>>{
    if(this.#closed||!current())return {ok:false,reason:"stale_request"};
    if(this.#failed)this.#flush();
    if(name==="prepare_appointment")return this.#prepare(args);
    if(name==="record_appointment_result")return this.#record(args);
    return {ok:false,reason:"unknown_tool"};
  }
  #identity(candidate:LiveAppointmentCandidate){return hash({snapshotHash:this.ports.snapshotHash,candidate});}
  #base(candidate:LiveAppointmentCandidate):LiveAppointmentObservationRecord{
    const now=new Date().toISOString();
    return {schemaVersion:2,id:randomUUID(),callBriefId:this.ports.callId,callAttemptId:this.ports.attemptId,
      snapshotHash:this.ports.snapshotHash,proposalHash:this.#identity(candidate),representedPerson:this.ports.representedPerson,
      proposal:toNativeAppointmentProposal(candidate),candidate,state:"authorized",intent:"request",episode:1,revision:1,
      delivery:{...noDelivery},confirmation:null,authorizedAt:null,updatedAt:now,observation:null};
  }
  #prepare(args:unknown):Record<string,unknown>{
    const parsed=prepareSchema.safeParse(args);if(!parsed.success)return {ok:false,reason:"invalid_arguments",instruction:"Repair candidate arguments internally from the approved task and known facts."};
    const checked=validateLiveAppointment(this.authority,parsed.data.proposal,new Date());if(!checked.ok)return {...checked};
    const previous=this.#action,identity=this.#identity(checked.candidate);
    if(previous&&previous.state!=="declined"){
      if(previous.proposalHash!==identity&&previous.state==="authorized"&&previous.observation===null){
        const action=this.#publish({...previous,candidate:checked.candidate,proposal:checked.proposal,
          proposalHash:identity,authorizedAt:checked.validatedAt});
        return {ok:true,action,startsAt:checked.startsAt,persistence:this.persistence,
          instruction:"This checked candidate replaces the earlier candidate permission. Permission alone is not an agreement or a booking; Live preserves the actual conversation and must not repeat a commitment."};
      }
      if(previous.proposalHash!==identity)return {ok:false,reason:"existing_action_requires_resolution",action:previous,
        instruction:"Use the existing conversation to establish the current arrangement's result before requesting a replacement. Do not repeat an answered question."};
      if(previous.state==="uncertain"&&parsed.data.intent!=="status_check")return {ok:false,reason:"status_check_required",action:previous,
        instruction:"The existing arrangement may already be in effect. Reuse an available answer; only clarify its actual status if genuinely unknown. Do not request it again."};
      return {ok:true,action:previous,startsAt:checked.startsAt,persistence:this.persistence,
        instruction:"This candidate is within the mechanical limits. Reuse the existing arrangement and observed result; no duplicate commitment is authorized."};
    }
    const action=this.#publish({...this.#base(checked.candidate),intent:parsed.data.intent,authorizedAt:checked.validatedAt});
    return {ok:true,action,startsAt:checked.startsAt,persistence:this.persistence,
      instruction:"This candidate is within the approved mechanical limits. Live applies the task's semantic conditions. No external appointment has been created by this check."};
  }
  #record(args:unknown):Record<string,unknown>{
    const parsed=resultSchema.safeParse(args);if(!parsed.success)return {ok:false,reason:"invalid_arguments",instruction:"Repair internal result arguments using existing observations; do not ask the recipient to repeat."};
    const value=parsed.data,key=hash(value),previous=this.#action;
    if(previous?.observation?.requestHash===key)return {ok:true,action:previous,persistence:this.persistence,instruction:"Already observed. Do not repeat the agreement or closing."};
    if(previous&&(value.actionId!==previous.id||value.revision!==previous.revision&&!this.#equivalentEvidenceRevisions.has(value.revision??-1)))return {ok:false,reason:"action_revision_mismatch",
      currentAction:{actionId:previous.id,revision:previous.revision},instruction:"Use the current candidate revision and existing conversation. An older result cannot replace a later correction."};
    if(!previous&&(value.actionId!==null||value.revision!==null))return {ok:false,reason:"action_revision_mismatch",currentAction:null};
    const candidate=value.proposal??previous?.candidate;
    if(!candidate)return {ok:false,reason:"proposal_required",instruction:"Supply the observed candidate from existing task facts; no additional human confirmation is needed."};
    if(value.observedThroughEpoch!==null&&value.observedThroughEpoch>this.#recipientEpoch)
      return {ok:false,reason:"invalid_observation_epoch",latestRecipientEpoch:this.#recipientEpoch,
        instruction:"Use an observed recipient epoch from the existing conversation, never a guessed future revision. No new human answer is needed."};
    const evidence=this.#evidence(value.assistantQuote,value.recipientQuote);
    const checked=validateLiveAppointment(this.authority,candidate,new Date(),"observation");
    const changed=!!previous&&previous.proposalHash!==this.#identity(candidate)&&previous.state!=="declined";
    const reason=changed?"existing_action_requires_resolution":checked.ok?null:checked.reason;
    const horizon=value.observedThroughEpoch??evidence.recipientEpoch;
    const current=horizon!==null&&horizon===this.#recipientEpoch;
    const state=changed||!current||value.outcome==="confirmed"&&reason?"uncertain":value.outcome;
    const base=previous&&previous.state!=="declined"?previous:this.#base(candidate);
    const {recipientLinked,recipientEpoch:_epoch,...storedEvidence}=evidence;
    const retainedCandidate=changed?base.candidate:candidate;
    const action=this.#publish({...base,candidate:retainedCandidate,proposal:toNativeAppointmentProposal(retainedCandidate),proposalHash:this.#identity(retainedCandidate),state,
      observation:{source:"live_interpretation",outcome:value.outcome,requestHash:key,reportedAt:new Date().toISOString(),
        captureId:this.#captureId,observedThroughEpoch:horizon,current,reportedCandidate:changed?candidate:null,authority:{status:reason?"outside":"within",reason},
        assistantQuote:value.assistantQuote,recipientQuote:value.recipientQuote,...storedEvidence},
      confirmation:state==="confirmed"&&recipientLinked&&evidence.observedAt&&value.recipientQuote
        ? {recipientQuote:value.recipientQuote,observedAt:evidence.observedAt,source:"recipient_statement",independentlyVerified:false}:null});
    return {ok:true,action,persistence:this.persistence,instruction:reason
      ? "The conversation observation is retained with a mechanical authority discrepancy. Do not conceal or repeat the commitment; address the actual discrepancy honestly."
      : !current?"The observation is retained with incomplete coverage of newer recipient input. Consider that existing input internally; never ask the recipient to repeat for registration."
      : "The conversation result is observed. No additional human confirmation or database receipt is needed to continue the natural closing."};
  }
  #evidence(assistantQuote:string|null,recipientQuote:string|null){
    const match=(role:Fragment["role"],quote:string|null)=>{
      if(!quote)return [];
      const fragments=this.#fragments.filter(f=>f.role===role),text=fragments.map(f=>f.text).join("");
      const index=text.lastIndexOf(quote);if(index<0)return [];let offset=0;
      return fragments.filter(f=>{const start=offset;offset+=f.text.length;return offset>index&&start<index+quote.length;});
    };
    const assistant=match("assistant",assistantQuote),recipient=match("recipient",recipientQuote);
    const references=[...assistant,...recipient].map(f=>({role:f.role,sequence:f.sequence,epoch:f.epoch,startMs:f.start,endMs:f.end}));
    return {references,coverage:recipient.length&&(!assistantQuote||assistant.length)?"linked" as const:references.length?"partial" as const:"missing" as const,
      observedAt:recipient.at(-1)?.receivedAt??null,recipientLinked:recipient.length>0,recipientEpoch:recipient.at(-1)?.epoch??null};
  }
  #publish(input:LiveAppointmentObservationRecord,evidenceOnly=false){
    if(evidenceOnly&&this.#action)this.#equivalentEvidenceRevisions.add(this.#action.revision);
    else this.#equivalentEvidenceRevisions.clear();
    const next={...input,revision:(this.#action?.revision??0)+1,updatedAt:new Date().toISOString()};
    this.#action=next;this.#pending.push(structuredClone(next));
    if(!this.#closed)this.ports.changed?.(next);
    this.ports.trace({type:"appointment.observed",actionId:next.id,revision:next.revision,state:next.state,persistence:"pending",
      coverage:next.observation?.coverage??null,current:next.observation?.current??null});
    this.#flush();return next;
  }
  #flush(){
    if(this.#writing||!this.#pending.length)return;
    this.#failed=false;
    this.#writing=(async()=>{
      while(this.#pending.length){
        const next=this.#pending[0]!;
        try{await this.ports.store.saveAction(next);}
        catch{
          // A lost acknowledgement may follow a committed write. Reconcile only this exact revision.
          const saved=await this.ports.store.readAction(this.ports.attemptId).catch(()=>null);
          if(!saved||saved.schemaVersion!==2||!isDeepStrictEqual(saved,next)){
            this.#failed=true;this.ports.trace({type:"appointment.persist_failed",actionId:next.id,revision:next.revision,
              durableRevision:this.#durableRevision,coverage:"missing_durable_record"});return;
          }
        }
        this.#pending.shift();this.#durableRevision=next.revision;
        this.ports.trace({type:"appointment.persisted",actionId:next.id,revision:next.revision});
      }
    })().finally(()=>{this.#writing=null;});
  }
  async settled(_reconcileTerms=false){this.#flush();await this.#writing;return this.#action;}
  close(){
    if(this.#closed)return;this.#closed=true;
    if(this.#action?.state==="authorized")this.#publish({...this.#action,state:"uncertain"});
    this.#fragments=[];
    // Writes remain bounded by the repository/host lifetime; an in-memory queue is never called durable.
  }
}
