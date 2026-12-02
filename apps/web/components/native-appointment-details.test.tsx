import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {it,expect} from "vitest";
import {nativeAuthorityFromLegacy,uiLocales} from "@callassist/contracts";
import {NativeAppointmentDetails,NativeAppointmentResult,CallAppointmentResult} from "./native-appointment-details";
import type {CallSummaryPayload,NativeAppointmentAction} from "@callassist/contracts";
it.each(uiLocales)("shows all actionable schedule and limit fields for review in %s",locale=>{
 const authority=nativeAuthorityFromLegacy({operation:"book",serviceDescription:"Consultation",providerScope:"called_recipient",timeZone:"Europe/Zurich",windows:[{date:"2099-09-16",startTime:"09:00",endTime:"12:00"}],selection:"first_matching",maxAppointments:1,financialPolicy:"no_new_financial_terms"});
 authority.operation="reschedule";authority.existingAppointment={date:"2099-09-10",startTime:"10:00",reference:"TEST-123"};authority.requirements=[{id:"doctor",description:"Dr Example only",sourceText:"Dr Example only"}];
 authority.limits={finishBy:{time:"13:00",dayOffset:0,inclusive:true},maxTotalPrice:{amount:150,currency:"CHF"}};
 const html=renderToStaticMarkup(<NativeAppointmentDetails authority={authority} locale={locale}/>);
 for(const value of ["Consultation","Europe/Zurich","TEST-123","09:00","12:00","13:00","150","CHF","Dr Example only"])expect(html).toContain(value);
});

const summary:CallSummaryPayload={schemaVersion:3,appointmentExtraction:{candidates:[],conditions:[]},overview:[],findings:[],nextSteps:[],unresolved:[],
 appointmentResult:{operation:"book",representedPerson:"Alex Example",date:"2026-11-25",startTime:"10:00",timeZone:"Europe/Zurich",status:"confirmed",sourceSegmentIds:["yes"]}};
it.each(uiLocales)("retains the appointment result card from conversation evidence in %s",locale=>{
 for(const operation of ["book","confirm_existing","reschedule","cancel"] as const){
  const html=renderToStaticMarkup(<CallAppointmentResult summary={{...summary,appointmentResult:{...summary.appointmentResult!,operation}}} generatorVersion="summary-v9:test" attemptId="attempt" locale={locale}/>);
  for(const value of ["Alex Example","10:00","Europe/Zurich"])expect(html).toContain(value);
  expect(html).toContain('class="review-questions"');expect(html).toContain('class="muted-text"');
 }
});
it.each(["summary-v9:test","summary-v10:test","summary-v11:test"])("keeps the existing German block and does not require a journal entry for %s",generatorVersion=>{
 const html=renderToStaticMarkup(<CallAppointmentResult summary={summary} generatorVersion={generatorVersion} attemptId="attempt" locale="de"/>);
 expect(html).toContain("Buchen · Alex Example");expect(html).toContain("Bestätigung der Gegenstelle erfasst");expect(html).toContain("keine unabhängige Kalenderprüfung");
});
it.each(["summary-v9:test","summary-v10:test","summary-v11:test"])("does not create a booking block for a general or inactive conditional task in %s",generatorVersion=>{
 const {appointmentResult:_,...general}=summary;
 const action={representedPerson:"Journal",callAttemptId:"attempt",proposal:{operation:"book",date:"2026-11-24",startTime:"14:00",timeZone:"Europe/Zurich"},state:"confirmed"} as NativeAppointmentAction;
 expect(renderToStaticMarkup(<CallAppointmentResult summary={general} generatorVersion={generatorVersion} action={action} attemptId="attempt" locale="de"/>)).toBe("");
 expect(renderToStaticMarkup(<CallAppointmentResult summary={null} generatorVersion="summary-v8:test" action={action} attemptId="attempt" locale="de"/>)).toContain("Buchen · Journal");
 expect(renderToStaticMarkup(<CallAppointmentResult summary={null} generatorVersion="summary-v8:test" action={action} attemptId="other" locale="de"/>)).toBe("");
 const html=renderToStaticMarkup(<CallAppointmentResult summary={summary} generatorVersion={generatorVersion} action={action} attemptId="attempt" locale="de"/>);
 expect(html).toContain("Alex Example");expect(html).not.toContain("Journal");
});

it("does not turn an optional unrecorded observation into an unconfirmed conversation result",()=>{
 const id="11111111-1111-4111-8111-111111111111",now="2026-11-22T12:00:00.000Z";
 const candidate={operation:"book" as const,alternativeId:"first",date:"2026-11-25",startTime:"10:00",timeZone:"Europe/Zurich",
  existingAppointment:null,totalPrice:{kind:"unknown" as const},durationMinutes:15,requiresUnapprovedTerms:false};
 // A mechanically prepared candidate can close without an optional result write.
 const action:Extract<NativeAppointmentAction,{schemaVersion:2}>={schemaVersion:2,id,callBriefId:id,callAttemptId:id,
  revision:2,snapshotHash:"a".repeat(64),proposalHash:"b".repeat(64),representedPerson:"Journal",candidate,
  proposal:{operation:candidate.operation,alternativeId:candidate.alternativeId,date:candidate.date,startTime:candidate.startTime,
   timeZone:candidate.timeZone,serviceMatches:true,recipientMatches:true,requiresUnapprovedTerms:false,totalPrice:null,
   durationMinutes:15,termsQuote:null,requirements:[],unavailableAlternatives:[],selectionEvidence:null},
  state:"uncertain",intent:"request",episode:1,delivery:{status:"not_observed",mark:null,assistantQuote:null,observedAt:null},
  authorizedAt:now,updatedAt:now,confirmation:null,observation:null};
 expect(renderToStaticMarkup(<NativeAppointmentResult action={action} locale="en"/>)).toBe("");
 expect(renderToStaticMarkup(<CallAppointmentResult summary={null} action={action} attemptId={id} locale="en"/>)).toBe("");
 const html=renderToStaticMarkup(<CallAppointmentResult summary={summary} generatorVersion="summary-v9:test" action={action} attemptId={id} locale="en"/>);
 expect(html).toContain("Alex Example");expect(html).toContain("Provider confirmation recorded");expect(html).not.toContain("Journal");
});

it("renders the observed existing-slot confirmation for v11 instead of a reschedule journal",()=>{
 const result={...summary.appointmentResult!,operation:"confirm_existing" as const,date:"2027-02-04",startTime:"13:00"};
 const action={representedPerson:"Journal",callAttemptId:"attempt",proposal:{operation:"reschedule",date:"2027-02-05",startTime:"14:00",timeZone:"Europe/Zurich"},state:"confirmed"} as NativeAppointmentAction;
 const html=renderToStaticMarkup(<CallAppointmentResult summary={{...summary,appointmentResult:result}} generatorVersion="summary-v11:grounded-v3:test" action={action} attemptId="attempt" locale="en"/>);
 expect(html).toContain("Alex Example");expect(html).toContain("13:00");
 expect(html).toContain("Provider confirmation recorded");
 expect(html).not.toContain("Journal");expect(html).not.toContain("14:00");
});
