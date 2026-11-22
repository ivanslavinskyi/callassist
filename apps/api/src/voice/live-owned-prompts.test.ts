import { describe, expect, it } from "vitest";
import { approvedPlanOnlyCall, authorization } from "./voice-test-helpers";
import { nativeV2Session } from "./live-task-context";
import { nativeConfigurationIdentity, LIVE_OWNED_CONFIGURATION_VERSION, NATIVE_CONFIGURATION_VERSION } from "./live-native-configuration";
import { assertPinnedLiveRuntime, type RuntimeDescriptor } from "./runtime-descriptor";

function section(text: string, title: string) {
  const start = text.indexOf(`# ${title}\n`);
  if (start < 0) throw Error(`Missing section ${title}`);
  const end = text.indexOf("\n# ", start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

describe("Live owned conversation prompt boundary", () => {
  it.each(["en-GB", "de-CH", "ru-RU"] as const)("preserves complete startup context, identity and conversational sections in %s", async locale => {
    const h = await approvedPlanOnlyCall(authorization, undefined, locale);
    try {
      const stable = nativeV2Session(h.snapshot);
      const candidate = nativeV2Session(h.snapshot, { orchestration: "live_owned" });
      expect(candidate.input).toEqual(stable.input);
      expect(candidate.opening).toBe(stable.opening);
      expect(candidate.briefHash).toBe(stable.briefHash);
      expect(candidate.briefUtf8Bytes).toBe(stable.briefUtf8Bytes);
      expect(candidate.backendMaxOutputTokens).toBe(stable.backendMaxOutputTokens);
      for (const title of ["Role and conversation", "Opening", "Interruption policy", "Closing"])
        expect(section(candidate.instructions, title)).toBe(section(stable.instructions, title));
      const backchannel = section(stable.instructions, "Backchannel policy").split("\nAppointment tools")[0];
      expect(section(candidate.instructions, "Backchannel policy").startsWith(backchannel!)).toBe(true);
      const fullTask = (stable.input[1] as {content: Array<{text: string}>}).content[0]!.text;
      expect(candidate.backendInstructions).toContain(fullTask);
      expect(candidate.instructions).toContain("BEFORE requesting or accepting the appointment commitment");
      expect(candidate.instructions).not.toContain("have the result recorded before announcing success");
      expect(candidate.instructions).not.toContain("Have the existing answer recorded before reporting success");
      expect(candidate.backendInstructions).not.toContain("objective_resolved requires confirmed journal state");
      expect(candidate.backendInstructions).toContain("never add a calendar entry or invitation requirement");
      expect(candidate.backendInstructions).toContain("After accepted end_call, return no text");
      expect(candidate.instructions.length).toBeLessThanOrEqual(16_384);
      const toolNames = (candidate.tools as Array<{name: string}>).map(tool => tool.name);
      expect(toolNames).toEqual(["end_call", "stop_and_discard", "prepare_appointment", "record_appointment_result"]);
      const end = candidate.tools?.find((tool: any) => tool.name === "end_call") as any;
      const stableEnd = stable.tools?.find((tool: any) => tool.name === "end_call") as any;
      expect(end).toEqual({ ...stableEnd, parameters: { ...stableEnd.parameters,
        properties: { ...stableEnd.parameters.properties, noActionRequired: {type: "null"} } } });
      expect(candidate.backendInstructions).toContain("always set noActionRequired to null");
    } finally { await h.service.close(); }
  });

  it("leaves general task instructions and tools identical while pinning the selected orchestration", async () => {
    const h = await approvedPlanOnlyCall();
    try {
      const stable = nativeV2Session(h.snapshot);
      const candidate = nativeV2Session(h.snapshot, { orchestration: "live_owned" });
      expect(candidate).toEqual({ ...stable, orchestration: "live_owned" });
      const stableIdentity = nativeConfigurationIdentity(stable);
      const candidateIdentity = nativeConfigurationIdentity(candidate);
      expect(stableIdentity.version).toBe(NATIVE_CONFIGURATION_VERSION);
      expect(candidateIdentity.version).toBe(LIVE_OWNED_CONFIGURATION_VERSION);
      expect(candidateIdentity.startupHash).toBe(stableIdentity.startupHash);
      const prior = { runtime: "live_native_v2", nativeConfiguration: stableIdentity } as RuntimeDescriptor;
      expect(() => assertPinnedLiveRuntime(prior, { ...prior, nativeConfiguration: candidateIdentity }))
        .toThrow("LIVE_RUNTIME_SELECTION_CHANGED");
    } finally { await h.service.close(); }
  });
});
