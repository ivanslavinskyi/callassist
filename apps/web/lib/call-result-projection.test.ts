import { nativeAuthorityFromLegacy, type CallBrief, type CallTextArtifact, type FinalTranscriptRevision } from "@callassist/contracts";
import { describe, expect, it } from "vitest";
import { appointmentResultState, currentResultArtifact, displayedResultTranscript, evidencedSummary, translatedTranscript } from "./call-result-projection";
import { buildDerivedTranscriptCopyText, buildDerivedTranscriptPdfDefinition } from "./derived-transcript-export";
import { appointmentResultMessages } from "./i18n/appointment-result-messages";

const revision: FinalTranscriptRevision = {
  id: "revision-2", transcriptId: "same-transcript", revision: 2, callAttemptId: null, sourceHash: "a".repeat(64),
  text: "Noch nicht eingegangen.", createdAt: "2026-09-09T12:00:00.000Z",
  segments: [{ id: "segment-1", role: "unknown", text: "Noch nicht eingegangen.", startSeconds: null, endSeconds: null }]
};
const translation = { id: "artifact-1", kind: "transcript_translation", status: "ready", transcriptRevisionId: revision.id,
  sourceHash: revision.sourceHash, targetLanguage: "ru", payloadHash: "b".repeat(64), createdAt: revision.createdAt,
  payload: { text: "Ещё не получено.", segments: [{ ...revision.segments[0], text: "Ещё не получено." }] }
} as CallTextArtifact;

describe("revision-bound call results", () => {
  it("exports the displayed brand spelling without changing the revision or evidence references", () => {
    const source: FinalTranscriptRevision = { ...revision, text: "Grüezi, ich bin Schprochli.", segments: [
      { ...revision.segments[0], role: "assistant", text: "Grüezi, ich bin Schprochli." }
    ] };
    const original = structuredClone(source);
    const input = { brief: { recipientName: "Office", locale: "de-CH" } as CallBrief,
      revision: source, segments: source.segments, text: source.text, translationLanguage: null, uiLocale: "de" as const };
    for (const output of [buildDerivedTranscriptCopyText(input), JSON.stringify(buildDerivedTranscriptPdfDefinition(input))]) {
      expect(output).toContain("Grüezi, ich bin Shprohli.");
      expect(output).not.toContain("Schprochli");
      expect(output).toContain(source.sourceHash);
      expect(output).toContain(source.segments[0].id);
    }
    expect(source).toEqual(original);
  });
  it("qualifies exported reports with journal state only from the same attempt", () => {
    const boundRevision = { ...revision, callAttemptId: "attempt-2" };
    const action = { callAttemptId: boundRevision.callAttemptId, state: "uncertain" as const, delivery: null };
    const input = { brief: { recipientName: "Office", locale: "de-CH" } as CallBrief,
      revision: boundRevision, segments: revision.segments, text: revision.text, translationLanguage: null, uiLocale: "ru" as const, appointmentAction: action };
    expect(buildDerivedTranscriptCopyText(input)).toContain(appointmentResultMessages.ru.unresolved);
    expect(JSON.stringify(buildDerivedTranscriptPdfDefinition(input))).toContain(appointmentResultMessages.ru.unresolved);
    const foreign = { ...input, appointmentAction: { ...action, callAttemptId: "foreign-attempt" } };
    expect(buildDerivedTranscriptCopyText(foreign)).not.toContain(appointmentResultMessages.ru.unresolved);
    expect(JSON.stringify(buildDerivedTranscriptPdfDefinition(foreign))).not.toContain(appointmentResultMessages.ru.unresolved);
    for (const summaryGeneratorVersion of ["summary-v9:test","summary-v10:test","summary-v11:test"]) {
      const conversation={...input,summaryGeneratorVersion,summary:{schemaVersion:3 as const,appointmentExtraction:{candidates:[],conditions:[]},overview:[],findings:[],nextSteps:[],unresolved:[]}};
      expect(buildDerivedTranscriptCopyText(conversation)).not.toContain(appointmentResultMessages.ru.unresolved);
      expect(JSON.stringify(buildDerivedTranscriptPdfDefinition(conversation))).not.toContain(appointmentResultMessages.ru.unresolved);
    }
  });
  it("shows journal uncertainty independently of reported text and never borrows another attempt's booking", () => {
    const action = { callAttemptId: "current-attempt", state: "uncertain" as const, delivery: null };
    expect(appointmentResultState(action, revision)).toBeNull();
    expect(appointmentResultState(action, { ...revision, callAttemptId: "older-attempt" })).toBeNull();
    expect(appointmentResultState(action, { ...revision, callAttemptId: action.callAttemptId })).toBe("unresolved");
    expect(appointmentResultState({ ...action, state: "confirmed" }, { ...revision, callAttemptId: action.callAttemptId })).toBe("confirmed");
  });
  it.each(["summary-v9:test", "summary-v10:test", "summary-v11:test"])("reads a conversation appointment result from %s", generatorVersion => {
    const source = {...revision, callAttemptId:"attempt", segments:[{...revision.segments[0]!, role:"recipient" as const}]};
    const payload = {schemaVersion:3 as const, appointmentExtraction:{candidates:[],conditions:[]},overview:[],findings:[],nextSteps:[],unresolved:[],
      appointmentResult:{operation:"book" as const,representedPerson:"Alex Example",date:"2026-11-25",startTime:"10:00",timeZone:"Europe/Zurich",status:"confirmed" as const,sourceSegmentIds:[source.segments[0].id]}};
    const artifact: CallTextArtifact = {...translation,kind:"call_summary",generatorVersion,payload,compilationId:"compilation",contextHash:"c".repeat(64),
      sourceContext:{version:1,callAttemptId:source.callAttemptId,transcriptRevisionId:source.id,transcriptSourceHash:source.sourceHash,
        compilationId:"compilation",compilationSnapshotHash:"d".repeat(64),callCreatedAt:source.createdAt,callConnectedAt:null,callEndedAt:null,
        approvedAt:source.createdAt,actionEvidence:null,representedPerson:"Alex Example",appointmentAuthorization:{operation:"book",
          serviceDescription:"Meeting",providerScope:"called_recipient",timeZone:"Europe/Zurich",windows:[{date:"2026-11-25",startTime:"10:00",endTime:"11:00"}],
          selection:"first_matching",maxAppointments:1,financialPolicy:"no_new_financial_terms"}}};
    expect(evidencedSummary(artifact,source)).toEqual(payload);
    expect(evidencedSummary({...artifact,generatorVersion:"summary-v8:test"},source)).toBeNull();
  });
  it("keeps the original readable and exportable until a requested translation is valid and ready", () => {
    for (const unavailable of [
      undefined,
      { ...translation, status: "queued" as const, payload: null },
      { ...translation, status: "processing" as const, payload: null },
      { ...translation, status: "failed" as const, payload: null },
      { ...translation, status: "stale" as const },
      { ...translation, transcriptRevisionId: "previous-revision" },
      { ...translation, payload: { text: "incomplete", segments: [] } }
    ]) {
      expect(displayedResultTranscript(revision, unavailable, "translated")).toEqual({
        translation: null, transcript: revision, view: "original"
      });
    }
  });

  it("reads and exports a confirmed existing appointment without treating fallback permission as the result", () => {
    const source: FinalTranscriptRevision = { ...revision, callAttemptId:"attempt", text:"Yes, the existing appointment is confirmed.",
      segments:[{...revision.segments[0]!, role:"recipient", text:"Yes, the existing appointment is confirmed."}] };
    const authority = nativeAuthorityFromLegacy({operation:"book",serviceDescription:"Consultation",providerScope:"called_recipient",timeZone:"Europe/Zurich",
      windows:[{date:"2027-02-05",startTime:"09:00",endTime:"17:00"}],selection:"first_matching",maxAppointments:1,financialPolicy:"no_new_financial_terms"});
    authority.operation="reschedule";
    authority.existingAppointment={date:"2027-02-04",startTime:"13:00",reference:null};
    const payload = {schemaVersion:3 as const, appointmentExtraction:{candidates:[],conditions:[]},
      overview:[{label:"Appointment",text:"The existing appointment is confirmed; no reschedule was needed.",findingIds:["goal"]}],
      findings:[{id:"goal",label:"Appointment",text:source.text,certainty:"reported" as const,sourceSegmentIds:[source.segments[0]!.id]}],nextSteps:[],unresolved:[],
      appointmentResult:{operation:"confirm_existing" as const,representedPerson:"Alex Example",date:"2027-02-04",startTime:"13:00",timeZone:"Europe/Zurich",status:"confirmed" as const,sourceSegmentIds:[source.segments[0]!.id]}};
    const artifact: CallTextArtifact = {...translation,kind:"call_summary",generatorVersion:"summary-v11:grounded-v3:test",payload,compilationId:"compilation",contextHash:"c".repeat(64),
      sourceContext:{version:3,callAttemptId:source.callAttemptId!,transcriptRevisionId:source.id,transcriptSourceHash:source.sourceHash,
        compilationId:"compilation",compilationSnapshotHash:"d".repeat(64),callCreatedAt:source.createdAt,callConnectedAt:null,callEndedAt:null,
        approvedAt:source.createdAt,actionEvidence:null,representedPerson:"Alex Example",appointmentAuthorization:null,
        nativeAppointmentAuthorization:authority,nativeAppointmentAction:null}};
    expect(evidencedSummary(artifact,source)).toEqual(payload);
    for (const generatorVersion of ["summary-v9:test","summary-v10:test"])
      expect(evidencedSummary({...artifact,generatorVersion},source)).toBeNull();
    for (const result of [{...payload.appointmentResult,representedPerson:"Someone else"}, {...payload.appointmentResult,sourceSegmentIds:["foreign"]}])
      expect(evidencedSummary({...artifact,payload:{...payload,appointmentResult:result}},source)).toBeNull();
    expect(evidencedSummary(artifact,{...source,segments:[{...source.segments[0]!,role:"assistant"}]})).toBeNull();
    const omitted = {...payload,appointmentResult:undefined,
      appointmentProjectionIssue:{fieldPath:"appointmentExtraction.candidates.0.sourceSegmentIds",reason:"unknown_source"}};
    expect(evidencedSummary({...artifact,payload:omitted},source)?.findings).toEqual(payload.findings);
    expect(evidencedSummary({...artifact,payload:{...omitted,findings:[{...payload.findings[0]!,sourceSegmentIds:["foreign"]}]}},source)).toBeNull();
    const input = {brief:{recipientName:"Office",locale:"en-GB"} as CallBrief,revision:source,segments:source.segments,text:source.text,
      translationLanguage:null,uiLocale:"en" as const,summary:payload,summaryGeneratorVersion:artifact.generatorVersion,
      appointmentAction:{callAttemptId:source.callAttemptId!,state:"uncertain" as const,delivery:null}};
    for (const output of [buildDerivedTranscriptCopyText(input),JSON.stringify(buildDerivedTranscriptPdfDefinition(input))]) {
      expect(output).toContain(payload.overview[0]!.text);
      expect(output).not.toContain(appointmentResultMessages.en.unresolved);
    }
  });
  it("switches to a ready translation only when requested and keeps both views available", () => {
    const ready = translatedTranscript(translation, revision);
    expect(displayedResultTranscript(revision, translation, "translated")).toEqual({ translation: ready, transcript: ready, view: "translated" });
    expect(displayedResultTranscript(revision, translation, "original")).toEqual({ translation: ready, transcript: revision, view: "original" });
  });
  it("does not let an older per-artifact language choice replace the fixed task language", () => {
    const otherLanguage = { ...translation, id: "english-artifact", targetLanguage: "en" as const, createdAt: "2026-09-09T13:00:00Z" };
    expect(currentResultArtifact([translation, otherLanguage], revision, "transcript_translation", "ru")).toBe(translation);
    expect(currentResultArtifact([otherLanguage], revision, "transcript_translation", "ru")).toBeUndefined();
  });
  it("keeps an existing evidenced summary readable after a newer attempt fails", () => {
    const saved: CallTextArtifact = { ...translation, kind: "call_summary",
      payload: { schemaVersion: 2 as const, overview: [], findings: [{ id: "goal", label: "Получение", text: "Нет", certainty: "reported", sourceSegmentIds: ["segment-1"] }], nextSteps: [], unresolved: [] } };
    const failed: CallTextArtifact = { ...saved, id: "new-summary", status: "failed", payload: null, createdAt: "2026-09-09T13:00:00Z" };
    expect(currentResultArtifact([failed, saved], revision, "call_summary", "ru")).toBe(saved);
  });
  it("does not offer cancelled cutover metadata as a result to retry", () => {
    const retired: CallTextArtifact = { ...translation, kind: "call_summary", status: "cancelled", payload: null };
    expect(currentResultArtifact([retired], revision, "call_summary", "ru")).toBeUndefined();
  });
  it("keeps a saved translation readable when a newer generator is pending, failed or invalid", () => {
    for (const candidate of [
      { ...translation, id: "new", status: "queued" as const, payload: null },
      { ...translation, id: "new", status: "failed" as const, payload: null },
      { ...translation, id: "new", payload: { text: "incomplete", segments: [] } }
    ]) {
      const newer = { ...candidate, createdAt: "2026-09-09T13:00:00Z" };
      expect(currentResultArtifact([translation, newer], revision, "transcript_translation", "ru")).toBe(translation);
      expect(currentResultArtifact([translation, newer], { ...revision, sourceHash: "c".repeat(64) }, "transcript_translation", "ru")).toBeUndefined();
    }
  });
  it("does not reuse translation when the same transcript has a new revision", () => {
    expect(translatedTranscript(translation, revision)?.text).toBe("Ещё не получено.");
    const later = { ...revision, id: "revision-3", revision: 3 };
    expect(currentResultArtifact([translation], later, "transcript_translation", "ru")).toBeUndefined();
    expect(translatedTranscript(translation, later)).toBeNull();
  });
  it("rejects incomplete translation or invented roles and timestamps", () => {
    const valid = translatedTranscript(translation, revision)!;
    for (const segments of [[], [{ ...valid.segments[0]!, role: "recipient" as const }], [{ ...valid.segments[0]!, startSeconds: 0 }]]) {
      expect(translatedTranscript({ ...translation, payload: { ...valid, segments } }, revision)).toBeNull();
    }
  });
  it("rejects a claimed answer with no evidence or a foreign evidence reference", () => {
    const summary = { ...translation, kind: "call_summary" as const,
      payload: { schemaVersion: 2 as const, overview: [], findings: [{ id: "goal", label: "Получение", text: "Нет", certainty: "reported" as const, sourceSegmentIds: ["segment-1"] }], nextSteps: [], unresolved: [] }
    };
    expect(evidencedSummary(summary, revision)?.findings[0]?.text).toBe("Нет");
    for (const sourceSegmentIds of [[], ["unknown-source"]]) {
      expect(evidencedSummary({ ...summary, payload: { ...summary.payload, findings: [{ ...summary.payload.findings[0]!, sourceSegmentIds }] } }, revision)).toBeNull();
    }
  });
  it("exports the displayed Unicode translation with its language and source identity without invented time", () => {
    const payload = translatedTranscript(translation, revision)!;
    const input = { brief: { recipientName: "Office", agentName: "Sebastian", locale: "de-CH" } as CallBrief,
      revision, ...payload, translationLanguage: "ru" as const, uiLocale: "de" as const };
    const text = buildDerivedTranscriptCopyText(input);
    expect(text).toContain("Ещё не получено.");
    expect(text).toContain("Übersetzung"); expect(text).toContain("Russisch");
    expect(text).toContain("revision-2"); expect(text).toContain("segment-1");
    expect(text).not.toContain("00:00"); expect(text).not.toContain("Noch nicht eingegangen.");
    const pdf = buildDerivedTranscriptPdfDefinition(input);
    expect(pdf.language).toBe("ru"); expect(pdf.defaultStyle?.font).toBe("Roboto");
    expect(JSON.stringify(pdf.content)).toContain("Ещё не получено.");
  });
});
