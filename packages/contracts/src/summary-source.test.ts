import { describe, expect, it } from "vitest";
import { supportsConversationSummary, supportsObservedAppointmentResult, supportsSummaryAssessment, supportsSummarySourceReferences } from "./summary-source";

describe("versioned summary behavior", () => {
  it.each([
    [8, false, false, false],
    [9, true, false, false],
    [10, true, true, false],
    [11, true, true, true]
  ] as const)("retains the pinned contract for v%s", (version, conversation, references, observed) => {
    const generator = `summary-v${version}:grounded-v3:openai:model`;
    expect(supportsSummaryAssessment(generator)).toBe(true);
    expect(supportsConversationSummary(generator)).toBe(conversation);
    expect(supportsSummarySourceReferences(generator)).toBe(references);
    expect(supportsObservedAppointmentResult(generator)).toBe(observed);
  });

  it.each(["summary-v11", "summary-v110:grounded-v3:model", "summary-v12:grounded-v3:model", "translation-v11:grounded-v3:model"])("does not silently opt unsupported version %s into the new contract", version => {
    expect(supportsSummaryAssessment(version)).toBe(false);
    expect(supportsConversationSummary(version)).toBe(false);
    expect(supportsSummarySourceReferences(version)).toBe(false);
    expect(supportsObservedAppointmentResult(version)).toBe(false);
  });
});
