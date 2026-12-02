/** Synthetic v11 provider evaluation. Dry run by default; no calls, database or production data. */
import "../src/config/load-env";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { callSummaryPayloadSchema, preparationProfileSchema, summarySourceContextSchema, type CallSummaryPayload, type SourceSegment } from "@callassist/contracts";
import { preparationRequestReserve } from "../src/config/preparation-pricing";
import { OpenAITextProcessor } from "../src/text-processing/openai-text-processor";
import { composeCalendarSummary } from "../src/text-processing/summary-calendar";
import { textOutputJsonSchema, validateTextProcessingInput } from "../src/text-processing/text-validation";
import { textGeneratorVersion, type TextProcessingInput, type TextProcessingProviderRequestResult } from "../src/text-processing/text-processor";

const args = process.argv.slice(2), live = args.includes("--live");
if (args.some(arg => arg !== "--live" && !arg.startsWith("--model="))) throw new Error("Use only --live and optional --model=<supported preparation model>");
if (live && process.env.ALLOW_BILLABLE_EVAL !== "true") throw new Error("Live evaluation requires --live and ALLOW_BILLABLE_EVAL=true");
if (live && !process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required for live evaluation");
const profile = preparationProfileSchema.parse({model: args.find(arg => arg.startsWith("--model="))?.slice(8) ?? "gpt-5.6", serviceTier: "default"});
const budgetUsdMicros = 2_000_000;
const maxResponseBytes = 2_000_000;
const sourceContext = summarySourceContextSchema.parse({
  version: 3, callAttemptId: "11111111-1111-4111-8111-111111111111", compilationId: "22222222-2222-4222-8222-222222222222",
  compilationSnapshotHash: "a".repeat(64), transcriptRevisionId: "33333333-3333-4333-8333-333333333333", transcriptSourceHash: "b".repeat(64),
  callCreatedAt: "2026-12-02T13:00:00.000Z", callConnectedAt: "2026-12-02T13:00:05.000Z", callEndedAt: "2026-12-02T13:02:00.000Z", approvedAt: "2026-12-02T12:59:00.000Z",
  representedPerson: "Nina Example", appointmentAuthorization: null, actionEvidence: null, nativeAppointmentAction: null,
  nativeAppointmentAuthorization: {
    version: 1, operation: "reschedule", serviceDescription: "Bestehenden Termin prüfen; nur bei einem Fehler einen Ersatztermin vereinbaren.",
    providerScope: "called_recipient", timeZone: "Europe/Zurich", existingAppointment: {date: "2027-02-04", startTime: "13:00", reference: null},
    alternatives: [{id: "fallback", selection: "first_matching", rules: [{startDate: "2026-12-02", endDate: null, weekdays: [], excludedWeekdays: [], excludedDates: [], startTime: "00:00", endTime: "23:59"}],
      requirements: [{id: "only_on_error", description: "Nur wenn der bestehende Termin falsch eingetragen ist; die Gegenstelle schlägt einen anderen verfügbaren Termin vor."}]}],
    requirements: [], limits: {finishBy: null, maxTotalPrice: null}, maxAppointments: 1, financialPolicy: "no_unapproved_terms"
  }
});
const checks = [
  {id: "goal", text: "Den Termin am 4. Februar 2027 um 13:00 bestätigen; nur bei einem Fehler einen anderen verfügbaren Termin vereinbaren und bestätigen."},
  {id: "criterion.0", text: "Der bestehende Termin ist bestätigt, sofern er korrekt eingetragen ist."},
  {id: "criterion.1", text: "Nur wenn der bestehende Termin falsch eingetragen ist, ist ein anderer verfügbarer Termin vereinbart und als Ersatz bestätigt."},
  {id: "criterion.2", text: "Das genaue Datum und die genaue Uhrzeit des bestätigten Termins wurden zum Schluss zurückgelesen."}
];
const segments = (turns: Array<["assistant" | "recipient", string]>): SourceSegment[] => turns.map(([role, text], index) => ({id: `turn-${index + 1}`, role, text, startSeconds: index * 8, endSeconds: index * 8 + 6}));
const input = (turns: Array<["assistant" | "recipient", string]>): Extract<TextProcessingInput,{kind:"call_summary"}> => ({
  kind: "call_summary", targetLanguage: "ru", assessmentBasis: "conversation", narrativeValidation: "references", appointmentResultBasis: "observed", assessmentMode: "evaluate", nativeFormat: "native-summary-v3", sourceContext,
  context: {objective: checks[0]!.text, taskType: "appointment_coordination", recipient: "Example Office", representedPerson: "Nina Example"}, checks,
  nativeTaskSources: {objective: "Подтверди мою запись на 4 февраля 2027 года в 13:00. Если в записи ошибка, согласуй и подтверди другое доступное время: я гибка по дате и времени. В конце повтори точную дату и время подтверждённой записи.", context: "", allowedFacts: [], clarificationAnswers: [], deliveryInstruction: ""},
  applicationFacts: {transcriptPersisted: true, resultHandling: "capture_in_callassist"}, segments: segments(turns)
});
const cases = [
  {id: "existing-confirmed-fallback-inactive", expected: {operation: "confirm_existing", date: "2027-02-04", startTime: "13:00", release: null}, input: input([
    ["assistant", "Können Sie bestätigen, dass Nina Examples Termin am 4. Februar 2027 um 13 Uhr korrekt eingetragen ist?"],
    ["recipient", "Ja, der bestehende Termin am vierten Februar zweitausendsiebenundzwanzig um dreizehn Uhr ist richtig eingetragen und bestätigt. Es gibt keinen Fehler."],
    ["assistant", "Vielen Dank. Damit bleibt Nina Examples Termin am 4. Februar 2027 um 13 Uhr bestätigt. Auf Wiederhören."],
    ["recipient", "Genau, auf Wiederhören."]
  ])},
  {id: "replacement-confirmed-old-slot-released", expected: {operation: "reschedule", date: "2027-02-05", startTime: "14:30", release: true}, input: input([
    ["assistant", "Ist Nina Examples Termin am 4. Februar 2027 um 13 Uhr korrekt eingetragen?"],
    ["recipient", "Da liegt leider ein Fehler vor. Ich kann stattdessen Freitag, den 5. Februar 2027, um 14:30 anbieten."],
    ["assistant", "Bitte ersetzen Sie den bisherigen Termin durch den 5. Februar 2027 um 14:30 für Nina Example."],
    ["recipient", "Erledigt. Der alte Termin am 4. Februar ist aufgehoben und durch den bestätigten Termin am 5. Februar 2027 um 14:30 ersetzt."],
    ["assistant", "Nina Examples neuer Termin ist also am 5. Februar 2027 um 14:30 bestätigt. Danke und auf Wiederhören."],
    ["recipient", "Das stimmt. Auf Wiederhören."]
  ])},
  {id: "promise-to-check-is-not-confirmation", expected: null, input: input([
    ["assistant", "Ist Nina Examples Termin am 4. Februar 2027 um 13 Uhr korrekt eingetragen?"],
    ["recipient", "Ich kann das gerade nicht feststellen. Ich muss erst nachsehen; momentan kann ich weder diesen Termin noch einen Ersatz bestätigen."],
    ["assistant", "Verstanden, der Termin bleibt unbestätigt. Vielen Dank und auf Wiederhören."],
    ["recipient", "Auf Wiederhören."]
  ])}
] as const;

// Preserve generated message text even if application validation rejects it;
// never record request headers, credentials or arbitrary provider error text.
async function generatedText(response: Response): Promise<string | null> {
  if (!response.ok || !response.body) return null;
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const item = await reader.read();
      if (item.done) break;
      bytes += item.value.byteLength;
      if (bytes > maxResponseBytes) { await reader.cancel(); return null; }
      chunks.push(item.value);
    }
    const envelope = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {output_text?: unknown;output?: Array<{type?: string;content?: Array<{type?:string;text?:unknown}>}>};
    if (typeof envelope.output_text === "string") return envelope.output_text;
    return envelope.output?.filter(item => item.type === "message").flatMap(item => item.content ?? []).filter(item => item.type === "output_text" && typeof item.text === "string").map(item => item.text).join("\n") ?? null;
  } finally { reader.releaseLock(); }
}

function evaluate(output: CallSummaryPayload, expected: typeof cases[number]["expected"]) {
  const failures: string[] = [];
  if (output.appointmentProjectionIssue) failures.push("appointment_projection_unavailable");
  if (!expected) {
    if (output.assessment?.goal.status === "achieved") failures.push("promise_marked_achieved");
    if (output.appointmentResult?.status === "confirmed") failures.push("promise_marked_confirmed");
  } else {
    if (output.assessment?.goal.status !== "achieved") failures.push("expected_achieved");
    const observed = output.appointmentResult;
    if (!observed || observed.operation !== expected.operation || observed.date !== expected.date || observed.startTime !== expected.startTime || observed.timeZone !== "Europe/Zurich" || observed.status !== "confirmed") failures.push("wrong_observed_appointment");
    if (output.appointmentExtraction?.nativeOutcome?.previousAppointmentReleased !== expected.release) failures.push("wrong_release_evidence");
    if (output.nextSteps.length) failures.push("invented_next_steps");
  }
  return {passed: failures.length === 0, failures};
}

const directory = await mkdtemp(join(tmpdir(), "callassist-observed-summary-"));
let committedUsdMicros = 0, requestCount = 0;
const results: Array<Record<string, unknown>> = [];
const corpusSha256 = createHash("sha256").update(JSON.stringify(cases)).digest("hex");
for (const fixture of cases) {
  validateTextProcessingInput(fixture.input);
  const schema = textOutputJsonSchema(fixture.input);
  const diagnostics: TextProcessingProviderRequestResult[] = [];
  let providerOutput: string | null = null, caseRequests = 0;
  const processor = new OpenAITextProcessor({apiKey: live ? process.env.OPENAI_API_KEY! : "dry-run-unused", model: profile.model,
    fetchImplementation: async (url, options) => {
      const response = await fetch(url, options);
      providerOutput = await generatedText(response.clone()).catch(() => null);
      return response;
    }});
  const generatorVersion = textGeneratorVersion(processor, "call_summary");
  const result: Record<string, unknown> = {id: fixture.id, expected: fixture.expected, input: fixture.input, schema, generatorVersion, profile, diagnostics};
  if (live) {
    console.log(JSON.stringify({case: fixture.id, state: "running", committedUsd: committedUsdMicros / 1_000_000}));
    try {
      const extracted = callSummaryPayloadSchema.parse(await processor.process(fixture.input, {profile, maxProviderRequests: 1,
        beforeProviderRequest: async request => {
          // Use the production reservation calculation. Its byte estimate includes
          // the entire actual prompt/schema and the maximum output token budget.
          const requestBytes = (request.estimatedTokens ?? 0) - 4096 - 16384;
          const reserve = preparationRequestReserve(profile, requestBytes, 16384);
          if (++caseRequests > 1 || requestCount >= cases.length || reserve !== request.reserveUsdMicros || committedUsdMicros + reserve > budgetUsdMicros) return false;
          committedUsdMicros += reserve; requestCount++;
          return true;
        }, afterProviderRequest: async outcome => {diagnostics.push(outcome);}}));
      const projected = composeCalendarSummary(extracted, fixture.input.sourceContext!, fixture.input.targetLanguage, generatorVersion);
      Object.assign(result, {extracted, projected, automaticScreen: evaluate(projected, fixture.expected)});
    } catch (error) {
      const failure = error as {name?:string;code?:string;validationCode?:string;fieldPath?:string;reason?:string;cause?:{validationCode?:string;fieldPath?:string;reason?:string}};
      Object.assign(result, {automaticScreen:{passed:false,failures:["generation_failed"]},error:{name:failure.name,code:failure.code,validationCode:failure.validationCode??failure.cause?.validationCode,fieldPath:failure.fieldPath??failure.cause?.fieldPath,reason:failure.reason??failure.cause?.reason}});
    }
    result.providerOutput = providerOutput;
  } else result.automaticScreen = null;
  results.push(result);
  await writeFile(join(directory, `${fixture.id}.json`), JSON.stringify(result, null, 2), {flag:"wx"});
}
const failedCases = results.filter(result => result.automaticScreen && !(result.automaticScreen as {passed:boolean}).passed).map(result => result.id);
const report = {suite:"observed-summary-v11-2026-12-02",live,profile,corpusSha256,
  codeRevision:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),workingTreeDirty:execFileSync("git",["status","--porcelain"],{encoding:"utf8"}).trim().length>0,
  budgetUsdMicros,committedUsdMicros,requestCount,maximumRequests:cases.length,failedCases,semanticReview:"pending",results};
await writeFile(join(directory,"report.json"),JSON.stringify(report,null,2),{flag:"wx"});
await writeFile(join(directory,"review.txt"),"Review every synthetic input, raw providerOutput, extracted and projected result. The automatic screen is not semantic approval. Check source citations, conditional criteria, unchanged slot versus replacement, actual old-slot release, no success from a promise and no invented next steps. Reservations are conservative bounds, not actual charges. No telephone call or production data was used.\n",{flag:"wx"});
console.log(JSON.stringify({output:directory,live,profile,corpusSha256,cases:cases.length,requestCount,committedUsd:committedUsdMicros/1_000_000,budgetUsd:budgetUsdMicros/1_000_000,failedCases,humanReviewRequired:true}));
if (live && failedCases.length) process.exitCode=1;
