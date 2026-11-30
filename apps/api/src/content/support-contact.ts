import type { ContentSection, UiLocale } from "@callassist/contracts";

const copy = {
  de: ["Allgemeine Fragen", "Für allgemeine Fragen zu Shprohli kontaktieren Sie uns per E-Mail."],
  en: ["General enquiries", "For general questions about Shprohli, contact us by email."],
  fr: ["Questions générales", "Pour toute question générale sur Shprohli, contactez-nous par e-mail."],
  it: ["Domande generali", "Per domande generali su Shprohli, contattaci via e-mail."],
  rm: ["Dumondas generalas", "Per dumondas generalas davart Shprohli ans contactai per e-mail."],
  ru: ["Общие вопросы", "По общим вопросам о Shprohli напишите нам на электронную почту."],
  uk: ["Загальні питання", "Із загальних питань про Shprohli напишіть нам на електронну пошту."]
} satisfies Record<UiLocale, [string, string]>;

export function supportContactSection(locale: UiLocale): ContentSection {
  return {
    heading: copy[locale][0], paragraphs: [copy[locale][1]], bullets: [],
    links: [{ kind: "email", label: "info@shprohli.ch", address: "info@shprohli.ch" }]
  };
}
