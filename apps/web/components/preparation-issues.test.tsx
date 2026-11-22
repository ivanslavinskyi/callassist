import {describe,expect,it} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {preparationIssue,type CallCompilation} from "@callassist/contracts";
import {CompilationReview} from "./compilation-review";
import {UiLocaleProvider} from "./ui-locale-provider";
import {preparationIssueMessage} from "../lib/i18n/preparation-issue-messages";
import {getCallPreparationErrorMessage,CallPreparationFailedError} from "../lib/api";
describe("preparation issue presentation",()=>{
 it("distinguishes a technical preparation failure from a rejected generated plan",()=>{
  const technical=preparationIssue("BRIEF_COMPILATION_FAILED","transport");
  expect(technical).toMatchObject({kind:"provider_unavailable",action:"retry",affectedFields:[]});
  const message=getCallPreparationErrorMessage(new CallPreparationFailedError(technical.code,technical),{},"ru");
  expect(message).toContain("Сервис подготовки временно недоступен. Введённое задание сохранено.");
  expect(message).not.toContain("надёжный план");
  expect(getCallPreparationErrorMessage(new CallPreparationFailedError(technical.code),{},"ru")).toBe(message);
  const invalid=preparationIssue("BRIEF_COMPILER_RESPONSE_INVALID","transport");
  expect(invalid.kind).toBe("plan_validation_failed");
  expect(preparationIssueMessage(invalid,"ru")).toContain("Не удалось подготовить надёжный план.");
 });
 it.each(["de","fr","it","rm","en","ru","uk"] as const)("shows the specific reason in %s without an approval button",locale=>{
  const issue=preparationIssue("prohibited_content","input_moderation",["harassment_or_abuse"]);
  const compilation={rawBrief:{allowedFacts:[]},compiledBrief:null,policyDecision:{status:"blocked",reasonCodes:["prohibited_content"],clarificationQuestions:[],issue}} as unknown as CallCompilation;
  const html=renderToStaticMarkup(<UiLocaleProvider locale={locale} contentOnly><CompilationReview compilation={compilation} busy={false} recipientName="Office" onEdit={()=>{}} onApproveAndCall={()=>{}} onAnswerClarifications={async()=>{}} /></UiLocaleProvider>);
  expect(html).toContain('role="alert"');expect(html).not.toContain('prohibited_content');expect(html).not.toContain('harassment_or_abuse');
  const error=new CallPreparationFailedError("BRIEF_COMPILATION_FAILED",issue);
  expect(getCallPreparationErrorMessage(error,{},locale)).toBe(preparationIssueMessage(issue,locale));
  const output=preparationIssueMessage(preparationIssue("prohibited_content","output_moderation",["harassment_or_abuse"]),locale);
  expect(output).not.toBe(preparationIssueMessage(issue,locale));expect(output).not.toContain("undefined");
 });
});
