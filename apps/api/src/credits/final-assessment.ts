import { callAssessmentDecisionSchema, type CallAssessmentDecision, type SourceSegment } from "@callassist/contracts";

export const assessmentVersion = "final-assessment-v1";
export const assessmentDeadlineMs = 5 * 60_000;
export const uncertainAssessment = (): CallAssessmentDecision => ({
  conversation: { status: "uncertain", category: "uncertain", questionSegmentId: null, answerSegmentId: null, answerQuote: "" },
  goal: { status: "uncertain", sourceSegmentIds: [] }, criteria: []
});

export class FinalAssessmentValidationError extends Error {
  constructor(readonly fieldPath: string, readonly reason: string) { super("CALL_ASSESSMENT_EVIDENCE_INVALID"); }
}

/** Only original, speaker-attributed evidence can support an assessment. */
export function validateFinalAssessment(value: unknown, segments: SourceSegment[], criteriaIds: string[], binding?: "source_references"): CallAssessmentDecision {
  const result = callAssessmentDecisionSchema.parse(value);
  const fail = (path: string, reason: string): never => { throw new FinalAssessmentValidationError(`assessment.${path}`, reason); };
  const byId = new Map(segments.map((s, index) => [s.id, { ...s, index }]));
  const { conversation, goal, criteria } = result;
  if (criteria.length !== criteriaIds.length) fail("criteria", "criterion_count_mismatch");
  for (const [index, criterion] of criteria.entries()) if (criterion.id !== criteriaIds[index]) fail(`criteria.${index}.id`, "criterion_order_mismatch");
  for (const [index, part] of [goal, ...criteria].entries()) {
    const path = index === 0 ? "goal" : `criteria.${index - 1}`;
    if (new Set(part.sourceSegmentIds).size !== part.sourceSegmentIds.length) fail(`${path}.sourceSegmentIds`, "duplicate_source");
    if (part.sourceSegmentIds.some(id => !byId.has(id))) fail(`${path}.sourceSegmentIds`, "unknown_source");
    if (part.status !== "uncertain" && !part.sourceSegmentIds.some(id => byId.get(id)?.role === "recipient")) fail(`${path}.sourceSegmentIds`, "missing_recipient_evidence");
  }
  if (conversation.status === "confirmed") {
    const question = byId.get(conversation.questionSegmentId ?? "");
    const answer = byId.get(conversation.answerSegmentId ?? "");
    if (!question) fail("conversation.questionSegmentId", "unknown_source");
    if (!answer) fail("conversation.answerSegmentId", "unknown_source");
    if (question!.role !== "assistant") fail("conversation.questionSegmentId", "wrong_speaker");
    if (answer!.role !== "recipient") fail("conversation.answerSegmentId", "wrong_speaker");
    if (["none", "uncertain"].includes(conversation.category)) fail("conversation.category", "unconfirmed_category");
    if (binding === "source_references") {
      // Meaning belongs to the whole-conversation assessment; ASR turn order and
      // model quotation formatting are not independent evidence. Display source.
      conversation.answerQuote = answer!.text.slice(0, 600);
    } else {
      if (question!.index >= answer!.index) fail("conversation.answerSegmentId", "answer_precedes_question");
      if (!conversation.answerQuote.trim() || !answer!.text.includes(conversation.answerQuote)) fail("conversation.answerQuote", "quote_mismatch");
      if (question?.startSeconds != null && answer?.endSeconds != null && question.startSeconds > answer.endSeconds) fail("conversation.answerSegmentId", "answer_precedes_question_time");
    }
  } else if (conversation.questionSegmentId !== null || conversation.answerSegmentId !== null || conversation.answerQuote !== "" ||
    conversation.category !== (conversation.status === "absent" ? "none" : "uncertain")) fail("conversation", "unconfirmed_conversation_has_evidence");
  if (goal.status === "achieved" && criteria.some(c => c.status !== "achieved")) fail("goal.status", "unmet_criterion");
  if ((goal.status === "achieved" || goal.status === "partial") && conversation.status !== "confirmed") fail("goal.status", "missing_confirmed_conversation");
  return result;
}
