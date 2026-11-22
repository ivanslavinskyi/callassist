import { afterEach, expect, it, vi } from "vitest";
import { createCallBrief } from "./api";

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

it("opens a prepared plan when progress goes directly from generation to final moderation",async()=>{
  vi.useFakeTimers();
  const base={id:"preparation-id",status:"processing",attemptCount:1,callBriefId:null,failureCode:null};
  const progress=[{...base,stage:"compilation"},{...base,stage:"output_moderation"},
    {...base,status:"succeeded",callBriefId:"call-id"}];
  const brief={id:"call-id",status:"review_required"};
  const fetchMock=vi.fn<typeof fetch>(async(url,init)=>{
    if(init?.method==="POST")return Response.json({...base,stage:"input_moderation"},{status:202});
    if(String(url).endsWith("/api/call-preparations/preparation-id"))return Response.json(progress.shift());
    if(String(url).endsWith("/api/call-briefs/call-id"))return Response.json({brief});
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch",fetchMock);
  const onProgress=vi.fn();
  const result=createCallBrief({recipientName:"Office",phoneNumber:"+41710000001",objective:"Ask about opening hours.",
    assistantProfileId:"anna",representedPersonFirstName:"Nina",representedPersonLastName:"Example",locale:"en-GB",allowedFacts:[]},
    "preparation-operation",undefined,onProgress);
  const assertion=expect(result).resolves.toEqual(brief);
  await vi.advanceTimersByTimeAsync(2_000);
  await assertion;
  expect(onProgress.mock.calls.map(([stage])=>stage)).toEqual(["input_moderation","compilation","output_moderation"]);
  expect(fetchMock.mock.calls.filter(([,init])=>init?.method==="POST")).toHaveLength(1);
});
