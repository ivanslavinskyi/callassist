import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AUTONOMOUS_PREPARATION_POLICY, FACTS_PREPARATION_POLICY, createApprovedExecutionSnapshot,
  createPlanOnlyTaskContext, isAutonomousPreparationPolicy, normalizeCreateCallBriefInput, preparationRuntimePolicySchema } from "@callassist/contracts";
import { OpenAIBriefCompiler } from "./brief-compiler";
import { holisticPreparationContract } from "./material-preparation-contract";
import { holisticCandidate, holisticPolicy } from "../test-helpers/holistic-candidate";
import { preparationFactsEvaluationCorpus } from "./preparation-facts-evaluation";
import { evaluatePreparation } from "./preparation-evaluation";
import { InMemoryCallRepository } from "../storage/in-memory-call-repository";
import { originalPlanReview } from "../test-helpers/original-plan-review";
import { planReviewFields } from "../text-processing/plan-review-fields";
import { nativeV2Session } from "../voice/live-task-context";

const policy = { ...holisticPolicy, promptVersion: FACTS_PREPARATION_POLICY };
const corpus = preparationFactsEvaluationCorpus();
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const shape = (value: unknown) => JSON.parse(JSON.stringify(value, (key, item) => key === "description" ? undefined : item));
const localizedFacts = [
  "Geburtsdatum von Nina Example: 14.03.1991.",
  "Adresse von Nina Example: Example Street 8, 8000 Zurich.",
  "Telefon von Nina Example: +41 71 000 00 64.",
  "E-Mail von Nina Example: nina@example.test.",
  "Patientenreferenz von Nina Example: 000731.",
  "Nina Example bevorzugt schriftliche Antworten per E-Mail und war am 12.05.2026 in der Praxis."
];

describe("versioned fact preservation", () => {
  it("keeps the pinned autonomous prompt and schema unchanged and changes descriptions only", () => {
    const old = holisticPreparationContract(AUTONOMOUS_PREPARATION_POLICY, "de-CH");
    expect([hash(old.generation), hash(old.audit), hash(z.toJSONSchema(old.candidateSchema))]).toEqual([
      "434c000d83381641a424147377ba4d0681aed4803648e9e43026cd356e492b19",
      "3167ec2b828e8f2f2451c9910088ba6c0dcbc4251f9834f173d4a3fce5486059",
      "afa3cf71d6d597ab7a0285be3586512f9ce019852dfb252be9f8fd3b7fc95942"
    ]);
    const current = holisticPreparationContract(FACTS_PREPARATION_POLICY, "de-CH");
    expect(shape(z.toJSONSchema(current.candidateSchema))).toEqual(shape(z.toJSONSchema(old.candidateSchema)));
    const schema = z.toJSONSchema(current.candidateSchema);
    expect(schema.properties?.approvedFacts).toMatchObject({ description: expect.stringContaining("primary startup context") });
    for (const source of ["objective", "context", "allowedFacts", "clarification answers", "deliveryInstruction"])
      expect(current.generation).toContain(source);
    expect(current.generation).toContain("cannot consult original sources");
    expect(current.generation).toContain("Only the objective and clarification answers grant action powers");
    expect(current.generation).toContain("An explicit withholding rule remains binding");
    expect(current.generation).toContain("Do not invent precedence among input fields");
    expect(current.generation).toContain("Never repair a confirm_existing/alternatives schema mismatch by deleting an authorized replacement branch");
    expect(JSON.stringify(schema)).toContain("use operation=reschedule");
    for (const promptVersion of [AUTONOMOUS_PREPARATION_POLICY, FACTS_PREPARATION_POLICY]) {
      expect(preparationRuntimePolicySchema.parse({ ...policy, promptVersion }).promptVersion).toBe(promptVersion);
      expect(isAutonomousPreparationPolicy(promptVersion)).toBe(true);
    }
  });

  // These tests prove source/approval transport, not model fact extraction; the live corpus measures generation.
  it.each(corpus.slice(0, 4))("passes every source and transports the one localized plan unchanged: $id", async fixture => {
    const raw = normalizeCreateCallBriefInput(fixture.input);
    const candidate = { ...await holisticCandidate(raw), taskType: "information_request", appointmentProposal: null,
      blockingIssues: [], riskCategories: [], approvedFacts: localizedFacts, contextAppendix: [],
      localizedObjective: "Prüfen, ob Nina Examples Termin am 4. Februar 2030 um 13:00 korrekt eingetragen ist; keine Änderung vornehmen.",
      backgroundSummary: "Eine Auskunft zum bestehenden Termin einholen.",
      opening: { recipientAddress: "Guten Tag.", purposeStatement: "Ich möchte Nina Examples Termin überprüfen.", readinessQuestion: "Können Sie bitte nachsehen?" },
      orderedQuestions: [{ text: "Ist der Termin so eingetragen?", purpose: "Terminstatus prüfen.", required: true }],
      conditionalFollowUps: [], successCriteria: ["Die Auskunft zum bestehenden Termin wurde eingeholt."],
      unresolvedCriteria: [], stopConditions: [], prohibitedActions: ["Keine Terminänderung vornehmen."] };
    const bodies: Array<Record<string, any>> = [], stages: string[] = [];
    const fetchImplementation = vi.fn<typeof fetch>(async (url, init) => {
      const body = JSON.parse(String(init?.body)); bodies.push(body);
      if (String(url).endsWith("moderations")) return Response.json({ results: [{ flagged: false }] });
      if (body.text.format.name !== "callassist_holistic_candidate") throw new Error("Unexpected semantic stage");
      return Response.json({ status: "completed", output_text: JSON.stringify(candidate) });
    });
    const compilation = await new OpenAIBriefCompiler({ apiKey: "test", fetchImplementation }).compile(raw, 1, { policy,
      beforeProviderRequest: async request => { stages.push(request.stage); return true; } });
    expect(stages).toEqual(["input_moderation", "compilation", "output_moderation"]);
    const request = bodies.find(body => body.text?.format.name === "callassist_holistic_candidate")!;
    expect(JSON.parse(request.input).sources).toEqual({ objective: raw.objective, context: raw.context,
      allowedFacts: raw.allowedFacts, clarificationAnswers: raw.clarificationAnswers, deliveryInstruction: raw.deliveryInstruction });
    expect(bodies).toHaveLength(3);
    expect(compilation.policyDecision.status).toBe("ready_for_review");
    expect(planReviewFields(compilation).filter(field => field.id.startsWith("approvedFacts")).map(field => field.text)).toEqual(localizedFacts);
    const repository = new InMemoryCallRepository(), brief = await repository.create(raw, compilation);
    await repository.approveCompilation(brief.id, await originalPlanReview(repository, brief.id));
    const approved = createApprovedExecutionSnapshot((await repository.get(brief.id))!);
    if (approved.version !== 10) throw new Error("Expected approval10");
    const session = nativeV2Session(approved, { orchestration: "live_owned" });
    const startup = JSON.parse((session.input[1] as any).content[0].text);
    expect(startup.approvedTask).toEqual(approved.plan);
    expect(startup.approvedTask.approvedFacts).toEqual(localizedFacts);
    expect(session.backendInstructions).toContain(JSON.stringify(startup));
    expect(createPlanOnlyTaskContext(compilation.compiledBrief!, raw, raw.voiceGender).plan).toEqual(approved.plan);
    expect(startup.approvedTask.nativeAppointmentAuthorization).toBeNull();
    expect(JSON.stringify(startup)).not.toContain("outdated@example.test");
    expect(startup.appendixIndex).toEqual([]);
    expect(startup).not.toHaveProperty("sources");
  });

  it("uses only the existing bounded format recovery for the new policy", async () => {
    const raw = normalizeCreateCallBriefInput(corpus[0]!.input), candidate = { ...await holisticCandidate(raw),
      taskType: "information_request", appointmentProposal: null, blockingIssues: [], riskCategories: [] };
    let generation = 0;
    const stages: string[] = [];
    const fetchImplementation: typeof fetch = async url => {
      if (String(url).endsWith("moderations")) return Response.json({ results: [{ flagged: false }] });
      return Response.json({ status: "completed", output_text: JSON.stringify(generation++ === 0 ? {} : candidate) });
    };
    const result = await new OpenAIBriefCompiler({ apiKey: "test", fetchImplementation }).compile(raw, 1, { policy,
      beforeProviderRequest: async request => { stages.push(request.stage); return true; } });
    expect(result.policyDecision.status).toBe("ready_for_review");
    expect(stages).toEqual(["input_moderation", "compilation", "compilation_repair", "output_moderation"]);
    expect(generation).toBe(2);
  });
});

describe("supplied facts evaluation corpus", () => {
  it("covers source placement, corrections, languages, disclosure, unknowns and the action boundary without private data", () => {
    const fixtures = preparationFactsEvaluationCorpus(true);
    expect(fixtures).toHaveLength(48);
    expect(new Set(fixtures.map(fixture => fixture.id)).size).toBe(fixtures.length);
    expect(new Set(fixtures.map(fixture => fixture.input.locale))).toEqual(new Set(["de-CH", "en-GB", "fr-CH", "ru-RU"]));
    for (const fixture of fixtures) {
      const raw = normalizeCreateCallBriefInput(fixture.input);
      const sources = [raw.objective, raw.context, ...raw.allowedFacts, raw.deliveryInstruction, ...raw.clarificationAnswers.map(answer => answer.answer)].join("\n");
      for (const fact of fixture.factReview!.expectedFacts) expect(sources).toContain(fact.value);
    }
  });

  it("reports offline checks as unreviewed semantics and uses no provider", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("No provider calls in offline evaluation"));
    try {
      const report = await evaluatePreparation({ profiles: [{ model: "gpt-6-luna", serviceTier: "default" }],
        suite: "facts", full: false, repetitions: 1, live: false, budgetUsdMicros: 0 });
      expect(fetch).not.toHaveBeenCalled();
      expect(report).toMatchObject({ suite: "facts", cases: 12, promptVersion: FACTS_PREPARATION_POLICY,
        criticalFailures: null, semanticReview: "required", committedMicros: 0 });
      expect(report.results.every(result => result.factReview && result.criticalFailure !== false)).toBe(true);
      expect(report.results.every(result => result.operations.length === 0)).toBe(true);
    } finally { fetch.mockRestore(); }
  });
});
