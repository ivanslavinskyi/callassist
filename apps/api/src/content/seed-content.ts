import { updateTranscriptCopy } from "./transcript-copy";
import { supportContactSection } from "./support-contact";
import { contentUiLocales } from "@callassist/contracts";
import { localizedPublicText, localizePublicPage, publicText } from "./public-localizations";
import type {
  ContentLink,
  ContentLocale,
  ContentPageKey,
  ContentSection,
  FaqItem,
  LandingBlock,
  NavigationItem
} from "@callassist/contracts";
import type { SeedContentPage, SeedEditorialCollection } from "./content-repository";

type SeedTranslation = {
  slug: string;
  title: string;
  summary: string;
  seoTitle: string;
  seoDescription: string;
  sections: ContentSection[];
};

type SeedDefinition = {
  key: ContentPageKey;
  pageId: string;
  revisionId: string;
  requiresReacceptance: boolean;
  translations: Record<ContentLocale, SeedTranslation>;
};

const publishedAt = "2026-09-02T00:00:00.000Z";

export const publicReleaseCopy = {
  en: {
    consent: "SHPROHLI identifies itself as an AI assistant and asks the recipient whether the conversation may be recorded and transcribed. Their answer is processed by AI to recognise the choice. The main conversation and recording start only after consent.",
    control: "Before the call, you review the plan and the information the assistant may share. During the conversation, SHPROHLI uses that information as needed. You can follow the transcript and stop the call.",
    missingInformation: "The assistant is instructed to use the information approved before the call and to ask for clarification or explain when information is missing. AI conversations can contain errors.",
    appointments: "With your explicit approval of the service and date/time limits, SHPROHLI may either book or confirm one appointment with the called recipient. Confirming an existing appointment requires its exact date and time. A new booking uses the first offered time that meets your limits. Rescheduling, cancellations, payments, deposits and new financial or cancellation terms are excluded. The recipient must confirm the appointment during the call; a proposed time alone is not a confirmed booking. SHPROHLI has no access to the recipient's calendar.",
    credits: "A credit is reserved when a call starts. It is used only after the recipient consents and gives a substantive answer to your task. A factual negative answer, an answer that they do not know, or a referral to another contact also counts. A connection, greeting, silence or immediate refusal alone does not use a credit. If no substantive answer is confirmed, the credit is returned when the call ends. The task does not have to be resolved. No payments during the beta."
  },
  de: {
    consent: "SHPROHLI stellt sich als KI-Assistent vor und fragt, ob das Gespräch aufgezeichnet und transkribiert werden darf. Die Antwort wird durch KI verarbeitet, um die Entscheidung zu erkennen. Das eigentliche Gespräch und die Aufzeichnung beginnen erst nach der Zustimmung.",
    control: "Vor dem Anruf prüfen Sie den Plan und die Angaben, die der Assistent weitergeben darf. Während des Gesprächs nutzt SHPROHLI diese Angaben nach Bedarf. Sie können das Transkript verfolgen und den Anruf beenden.",
    missingInformation: "Der Assistent ist angewiesen, die vor dem Anruf freigegebenen Angaben zu verwenden und bei fehlenden Informationen nachzufragen oder darauf hinzuweisen. KI-Gespräche können Fehler enthalten.",
    appointments: "Mit Ihrer ausdrücklichen Freigabe der Leistung und der Zeitfenster kann SHPROHLI bei der angerufenen Stelle entweder einen Termin vereinbaren oder einen bestehenden Termin bestätigen. Für die Bestätigung eines bestehenden Termins sind das genaue Datum und die Uhrzeit erforderlich. Bei einer neuen Buchung wird der erste angebotene Termin gewählt, der zu Ihren Vorgaben passt. Verschieben, Absagen, Zahlungen, Anzahlungen sowie neue finanzielle Bedingungen oder Stornogebühren sind ausgeschlossen. Die angerufene Person muss den Termin im Gespräch bestätigen; ein Vorschlag allein ist keine bestätigte Buchung. SHPROHLI hat keinen Zugriff auf deren Kalender.",
    credits: "Beim Start wird ein Anrufguthaben reserviert. Es wird erst verbraucht, wenn die angerufene Person zugestimmt und inhaltlich auf Ihr Anliegen geantwortet hat. Auch eine sachlich negative Antwort, Nichtwissen oder der Verweis an eine andere Stelle zählt. Eine Verbindung, Begrüssung, Stille oder sofortige Gesprächsverweigerung allein verbraucht kein Guthaben. Wird keine inhaltliche Antwort bestätigt, erhalten Sie das Guthaben nach Anrufende zurück. Das Anliegen muss nicht gelöst sein. Während der Beta gibt es keine Zahlungen."
  }
} as const;

function section(
  heading: string,
  paragraphs: string | string[],
  bullets: string[] = [],
  links?: ContentLink[]
): ContentSection {
  return {
    heading,
    paragraphs: Array.isArray(paragraphs) ? paragraphs : [paragraphs],
    bullets,
    ...(links ? { links } : {})
  };
}

const definitions: SeedDefinition[] = [
  {
    key: "privacy",
    pageId: "10000000-0000-4000-8000-000000000001",
    revisionId: "22000000-0000-4000-8000-000000000001",
    requiresReacceptance: false,
    translations: {
      en: {
        slug: "privacy",
        title: "Privacy Notice",
        summary: "How SHPROHLI handles personal data when you create an account, prepare a call and use the service.",
        seoTitle: "Privacy Notice | SHPROHLI",
        seoDescription: "How SHPROHLI handles account, recipient, call, recording and transcript data.",
        sections: [
          section("1. Who is responsible", "SHPROHLI is operated by Ivan Slavinskyi, [on request], 8355 Aadorf, Switzerland. Questions about privacy or personal data can be sent to privacy@shprohli.ch.", [], [{ kind: "email", label: "Contact SHPROHLI about privacy", address: "privacy@shprohli.ch" }]),
          section("2. Account data", "We process the information needed to create and protect your account, including your name, email address, verified mobile number, account settings, active sessions and credit history."),
          section("3. Preparing and making a call", "To prepare and place a call, we process the recipient's name and phone number, your call objective, the information you approve, the selected language, assistance reason and call settings. SHPROHLI uses this information to prepare a call plan for your review and to carry out the call after you approve it."),
          section("4. Recipient data and consent", `${publicReleaseCopy.en.consent} The assistant says who it represents. Consent is requested verbally first. If the answer cannot be understood reliably, the assistant may offer confirmation by keypad. If the recipient does not consent, the conversation ends.`),
          section("5. Recording and transcription", "After consent, SHPROHLI can show a live transcript during the call and create a final transcript from the recording after the call. Live and final transcripts are generated by AI and may contain mistakes. Important names, dates, numbers and commitments should be checked against the recording while it is available."),
          section("6. Service providers and international processing", "Twilio provides telephone calling and SMS verification. OpenAI processes call preparation, consent recognition, AI conversation and transcription. Where translation or call summaries are enabled, OpenAI also processes the relevant plan or original transcript for those operations. Resend delivers account emails using the recipient email address and message content; call recordings and transcripts are not included in those emails. These providers process the data needed to deliver their part of the service and may process it outside Switzerland. We use provider arrangements and safeguards intended to protect personal data when it is processed internationally."),
          section("7. Retention", "Audio retention is selected for each call: delete the recording after the final transcript is created, keep it for 7 days, or keep it for 30 days. The first option still involves temporary recording; it does not delete the transcript. Translation or summary processing does not extend audio retention. Other account and call data, including saved translations and summaries where enabled, is retained while it is needed to provide the service, meet the selected settings, protect the service and comply with applicable obligations."),
          section("8. Data export and deletion", "You can download a JSON copy of the personal data currently associated with your account. You can delete stored recordings and completed call data from the relevant call view, and you can request deletion of your SHPROHLI account from the account page. Certain limited records may be retained where necessary for security, abuse prevention, accounting or legal obligations."),
          section("9. Security", "We use access controls, account verification and operational safeguards designed to protect the service and the personal data it processes. No online service can guarantee absolute security, so keep your password and verification codes private and report suspicious activity promptly."),
          section("10. Your rights", "Depending on the circumstances and applicable law, you may ask for access to your personal data, correction of inaccurate data, deletion or restriction of processing. We may need to verify your identity before completing a request."),
          section("11. Contact", "Send privacy and personal-data requests to privacy@shprohli.ch. For account, call or abuse-related help, use support@shprohli.ch.", [], [{ kind: "email", label: "privacy@shprohli.ch", address: "privacy@shprohli.ch" }, { kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("12. Effective date", "The version and effective date shown above identify the Privacy Notice that is currently published.")
        ]
      },
      de: {
        slug: "datenschutz",
        title: "Datenschutzhinweise",
        summary: "Wie SHPROHLI Personendaten verarbeitet, wenn Sie ein Konto erstellen, einen Anruf vorbereiten und den Dienst nutzen.",
        seoTitle: "Datenschutzhinweise | SHPROHLI",
        seoDescription: "Wie SHPROHLI Konto-, Empfänger-, Anruf-, Aufnahme- und Transkriptdaten verarbeitet.",
        sections: [
          section("1. Verantwortliche Person", "SHPROHLI wird von Ivan Slavinskyi, [auf Anfrage], 8355 Aadorf, Schweiz, betrieben. Fragen zum Datenschutz oder zu Personendaten können Sie an privacy@shprohli.ch senden.", [], [{ kind: "email", label: "SHPROHLI zum Datenschutz kontaktieren", address: "privacy@shprohli.ch" }]),
          section("2. Kontodaten", "Wir verarbeiten die Angaben, die zur Erstellung und zum Schutz Ihres Kontos erforderlich sind. Dazu gehören Name, E-Mail-Adresse, bestätigte Mobilnummer, Kontoeinstellungen, aktive Sitzungen und Guthabenverlauf."),
          section("3. Vorbereitung und Durchführung eines Anrufs", "Für einen Anruf verarbeiten wir Name und Telefonnummer der angerufenen Person, Ihr Anrufziel, die von Ihnen freigegebenen Angaben, die gewählte Sprache, den Unterstützungsgrund und die Anrufeinstellungen. Daraus erstellt SHPROHLI einen Anrufplan, den Sie vor dem Anruf prüfen und freigeben."),
          section("4. Daten der angerufenen Person und Zustimmung", `${publicReleaseCopy.de.consent} Der Assistent nennt die Person, in deren Auftrag er anruft. SHPROHLI fragt zuerst mündlich. Kann die Antwort nicht zuverlässig verstanden werden, kann der Assistent eine Bestätigung über die Telefontastatur anbieten. Ohne Zustimmung wird das Gespräch beendet.`),
          section("5. Aufnahme und Transkription", "Nach der Zustimmung kann SHPROHLI während des Anrufs ein Live-Transkript anzeigen und danach aus der Aufnahme ein Endtranskript erstellen. Beide Transkripte werden mit KI erstellt und können Fehler enthalten. Wichtige Namen, Daten, Zahlen und Zusagen sollten Sie mit der Aufnahme vergleichen, solange diese verfügbar ist."),
          section("6. Dienstleister und internationale Bearbeitung", "Twilio stellt Telefonie und SMS-Bestätigung bereit. OpenAI verarbeitet Anrufvorbereitung, Zustimmungserkennung, KI-Gespräche und Transkription. Wenn Übersetzungen oder Zusammenfassungen freigeschaltet sind, verarbeitet OpenAI dafür auch den jeweiligen Plan oder das Originaltranskript. Resend versendet Konto-E-Mails mit der Empfängeradresse und dem Nachrichteninhalt; Gesprächsaufnahmen und Transkripte sind darin nicht enthalten. Diese Anbieter bearbeiten die für ihren Dienst erforderlichen Daten und können dies ausserhalb der Schweiz tun. Für die internationale Bearbeitung verwenden wir Vereinbarungen und Schutzmassnahmen zum Schutz von Personendaten."),
          section("7. Aufbewahrung", "Für jeden Anruf wählen Sie eine Audioaufbewahrung: Aufnahme nach Erstellung des Endtranskripts löschen, 7 Tage aufbewahren oder 30 Tage aufbewahren. Auch die erste Option umfasst eine vorübergehende Aufnahme; das Transkript wird dabei nicht gelöscht. Übersetzungen und Zusammenfassungen verlängern die Audioaufbewahrung nicht. Andere Konto- und Anrufdaten, einschliesslich gespeicherter Übersetzungen und Zusammenfassungen bei freigeschalteten Funktionen, werden so lange gespeichert, wie dies für den Dienst, Ihre Einstellungen, den Schutz des Dienstes oder anwendbare Pflichten erforderlich ist."),
          section("8. Datenexport und Löschung", "Sie können eine JSON-Kopie der Personendaten herunterladen, die aktuell mit Ihrem Konto verknüpft sind. Gespeicherte Aufnahmen und Daten abgeschlossener Anrufe können Sie in der jeweiligen Anrufansicht löschen. Die Löschung Ihres SHPROHLI-Kontos können Sie auf der Kontoseite anfordern. Bestimmte begrenzte Angaben dürfen aufbewahrt werden, soweit dies für Sicherheit, Missbrauchsschutz, Abrechnung oder rechtliche Pflichten erforderlich ist."),
          section("9. Sicherheit", "Wir verwenden Zugriffskontrollen, Kontobestätigung und betriebliche Schutzmassnahmen für den Dienst und die bearbeiteten Personendaten. Kein Onlinedienst kann vollständige Sicherheit garantieren. Halten Sie deshalb Passwort und Bestätigungscodes geheim und melden Sie verdächtige Aktivitäten umgehend."),
          section("10. Ihre Rechte", "Je nach Situation und anwendbarem Recht können Sie Auskunft über Ihre Personendaten, die Berichtigung unrichtiger Angaben sowie Löschung oder Einschränkung der Bearbeitung verlangen. Vor der Bearbeitung einer Anfrage müssen wir gegebenenfalls Ihre Identität prüfen."),
          section("11. Kontakt", "Datenschutz- und Personendatenanfragen senden Sie an privacy@shprohli.ch. Für Hilfe zu Konto, Anrufen oder Missbrauch verwenden Sie support@shprohli.ch.", [], [{ kind: "email", label: "privacy@shprohli.ch", address: "privacy@shprohli.ch" }, { kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("12. Gültig ab", "Version und Datum oberhalb des Dokuments bezeichnen die aktuell veröffentlichte Fassung dieser Datenschutzhinweise.")
        ]
      }
    }
  },
  {
    key: "terms",
    pageId: "10000000-0000-4000-8000-000000000002",
    revisionId: "22000000-0000-4000-8000-000000000002",
    requiresReacceptance: true,
    translations: {
      en: {
        slug: "terms",
        title: "Terms of Use",
        summary: "The terms that apply when you create a SHPROHLI account and use the beta.",
        seoTitle: "Terms of Use | SHPROHLI",
        seoDescription: "Plain-language terms for using the SHPROHLI beta.",
        sections: [
          section("1. About SHPROHLI", "SHPROHLI is a beta service for legitimate, low-risk everyday phone calls. Access and calling availability may be limited during testing. It helps people make calls when speaking or the local language is a barrier. It is not an emergency service or a substitute for professional legal, medical or financial advice."),
          section("2. Your account", "Provide accurate account information, use your real first and last name, keep your sign-in details secure and do not share verification codes. You are responsible for activity through your account and active sessions. You may download your data or request account deletion from the account page."),
          section("3. What the service does", `${publicReleaseCopy.en.control} ${publicReleaseCopy.en.consent} SHPROHLI can show a live transcript and create a final transcript after the call. ${publicReleaseCopy.en.appointments}`),
          section("4. Your responsibilities", "You must have a legitimate reason to contact the recipient and be entitled to use and share the information you provide. Review the call plan carefully, respect refusals and blocked-number requests, and follow the Acceptable Use Policy and applicable law."),
          section("5. Beta credits and availability", `The current beta credit allowance is shown at registration and in your account. ${publicReleaseCopy.en.credits} Supported destinations, languages, limits, features and availability may change during the beta.`),
          section("6. AI limitations", "AI conversations, live transcripts and final transcripts can be incomplete, inaccurate or unexpected. Check important names, dates, numbers, instructions and commitments. Do not rely on SHPROHLI for urgent or high-risk decisions."),
          section("7. Suspension and termination", "SHPROHLI may block or stop calls, suspend an account or restrict access when safety, abuse prevention, security or service limits require it. You may stop using the service at any time and can request deletion of your account through the available account controls."),
          section("8. Changes to these terms", "We may update these terms as the beta develops. The version and effective date shown above identify the current terms. If a future change requires renewed acceptance, SHPROHLI will ask you before you can place another call.")
        ]
      },
      de: {
        slug: "nutzungsbedingungen",
        title: "Nutzungsbedingungen",
        summary: "Diese Bedingungen gelten, wenn Sie ein SHPROHLI-Konto erstellen und die Beta nutzen.",
        seoTitle: "Nutzungsbedingungen | SHPROHLI",
        seoDescription: "Verständliche Bedingungen für die Nutzung der SHPROHLI-Beta.",
        sections: [
          section("1. Über SHPROHLI", "SHPROHLI ist ein Beta-Dienst für legitime, risikoarme Alltagstelefonate. Zugang und Anrufverfügbarkeit können während der Erprobung eingeschränkt sein. Der Dienst hilft Menschen beim Telefonieren, wenn das Sprechen oder die lokale Sprache eine Hürde ist. SHPROHLI ist weder ein Notfalldienst noch ein Ersatz für rechtliche, medizinische oder finanzielle Fachberatung."),
          section("2. Ihr Konto", "Machen Sie korrekte Kontoangaben, verwenden Sie Ihren echten Vor- und Nachnamen, schützen Sie Ihre Anmeldedaten und geben Sie keine Bestätigungscodes weiter. Sie sind für Aktivitäten über Ihr Konto und aktive Sitzungen verantwortlich. Auf der Kontoseite können Sie Ihre Daten herunterladen oder die Kontolöschung anfordern."),
          section("3. Funktionsweise des Dienstes", `${publicReleaseCopy.de.control} ${publicReleaseCopy.de.consent} SHPROHLI kann ein Live-Transkript anzeigen und nach dem Anruf ein Endtranskript erstellen. ${publicReleaseCopy.de.appointments}`),
          section("4. Ihre Verantwortung", "Sie benötigen einen legitimen Grund für den Kontakt und müssen berechtigt sein, die angegebenen Informationen zu verwenden und weiterzugeben. Prüfen Sie den Anrufplan sorgfältig, respektieren Sie Ablehnungen und Nummernsperren und halten Sie die Regeln zur akzeptablen Nutzung sowie das anwendbare Recht ein."),
          section("5. Beta-Guthaben und Verfügbarkeit", `Das aktuelle Beta-Anrufguthaben wird bei der Registrierung und in Ihrem Konto angezeigt. ${publicReleaseCopy.de.credits} Unterstützte Ziele, Sprachen, Limiten, Funktionen und Verfügbarkeit können sich während der Beta ändern.`),
          section("6. Grenzen der KI", "KI-Gespräche, Live-Transkripte und Endtranskripte können unvollständig, ungenau oder unerwartet sein. Prüfen Sie wichtige Namen, Daten, Zahlen, Anweisungen und Zusagen. Verlassen Sie sich bei dringenden oder risikoreichen Entscheidungen nicht auf SHPROHLI."),
          section("7. Sperrung und Beendigung", "SHPROHLI kann Anrufe blockieren oder beenden, ein Konto sperren oder den Zugriff einschränken, wenn dies für Sicherheit, Missbrauchsschutz oder Dienstlimiten erforderlich ist. Sie können die Nutzung jederzeit beenden und die Löschung Ihres Kontos über die vorhandenen Kontofunktionen anfordern."),
          section("8. Änderungen dieser Bedingungen", "Wir können diese Bedingungen im Verlauf der Beta anpassen. Version und Datum oberhalb des Dokuments bezeichnen die aktuelle Fassung. Falls eine spätere Änderung eine erneute Zustimmung erfordert, fragt SHPROHLI danach, bevor Sie einen weiteren Anruf tätigen können.")
        ]
      }
    }
  },
  {
    key: "acceptable_use",
    pageId: "10000000-0000-4000-8000-000000000003",
    revisionId: "22000000-0000-4000-8000-000000000003",
    requiresReacceptance: true,
    translations: {
      en: {
        slug: "acceptable-use",
        title: "Acceptable Use Policy",
        summary: "The rules for safe, legitimate and low-risk use of SHPROHLI.",
        seoTitle: "Acceptable Use Policy | SHPROHLI",
        seoDescription: "Acceptable-use and safety rules for SHPROHLI calls.",
        sections: [
          section("Supported use", ["Use SHPROHLI for legitimate, low-risk everyday calls where the recipient may reasonably be contacted.", publicReleaseCopy.en.appointments], ["Request routine information", "Ask about appointment times or documents, or explicitly authorise one appointment within your approved limits", "Ask whether a document arrived, request a form or check an application status", "Deliver a neutral everyday message"]),
          section("Prohibited use", "Do not use SHPROHLI for emergencies, harassment, threats, coercion, deception, impersonation, spam, bulk marketing, political persuasion, unlawful surveillance or attempts to bypass a refusal. High-risk legal, medical, financial, contractual and employment decisions or negotiations are not supported."),
          section("Identity and facts", "Use your real identity and provide only information you are entitled to use. Check the prepared call plan and do not ask the assistant to invent facts, conceal who it represents or make unauthorised commitments."),
          section("Consent and recording", `${publicReleaseCopy.en.consent} Do not attempt to bypass, pressure or mislead the recipient about this choice.`),
          section("Service limits", "SHPROHLI supports only the destinations, languages and call types shown in the product. SHPROHLI may block or stop calls when safety, abuse-prevention or service limits require it.")
        ]
      },
      de: {
        slug: "nutzungsregeln",
        title: "Regeln zur akzeptablen Nutzung",
        summary: "Regeln für eine sichere, legitime und risikoarme Nutzung von SHPROHLI.",
        seoTitle: "Regeln zur akzeptablen Nutzung | SHPROHLI",
        seoDescription: "Nutzungs- und Sicherheitsregeln für SHPROHLI-Anrufe.",
        sections: [
          section("Unterstützte Nutzung", ["Nutzen Sie SHPROHLI für legitime, risikoarme Alltagstelefonate, bei denen die angerufene Person vernünftigerweise kontaktiert werden darf.", publicReleaseCopy.de.appointments], ["Routinemässige Informationen anfragen", "Nach Terminen oder Unterlagen fragen oder einen Termin innerhalb Ihrer Vorgaben ausdrücklich freigeben", "Nachfragen, ob ein Dokument angekommen ist, ein Formular anfordern oder den Stand eines Antrags prüfen", "Eine neutrale Alltagsnachricht übermitteln"]),
          section("Verbotene Nutzung", "Verwenden Sie SHPROHLI nicht für Notfälle, Belästigung, Drohungen, Zwang, Täuschung, Identitätsvortäuschung, Spam, Massenwerbung, politische Beeinflussung, rechtswidrige Überwachung oder die Umgehung einer Ablehnung. Rechtliche, medizinische, finanzielle, vertragliche oder arbeitsbezogene Entscheidungen und Verhandlungen mit hohem Risiko werden nicht unterstützt."),
          section("Identität und Angaben", "Verwenden Sie Ihre echte Identität und nur Angaben, zu deren Nutzung Sie berechtigt sind. Prüfen Sie den vorbereiteten Anrufplan. Fordern Sie den Assistenten nicht auf, Fakten zu erfinden, seinen Auftraggeber zu verbergen oder unbefugte Zusagen zu machen."),
          section("Zustimmung und Aufnahme", `${publicReleaseCopy.de.consent} Versuchen Sie nicht, diese Entscheidung zu umgehen, zu erzwingen oder irreführend darzustellen.`),
          section("Dienstlimiten", "SHPROHLI unterstützt nur die im Produkt angegebenen Ziele, Sprachen und Anrufarten. SHPROHLI kann Anrufe blockieren oder beenden, wenn dies wegen Sicherheit, Missbrauchsschutz oder Dienstlimiten erforderlich ist.")
        ]
      }
    }
  },
  {
    key: "support",
    pageId: "10000000-0000-4000-8000-000000000004",
    revisionId: "22000000-0000-4000-8000-000000000004",
    requiresReacceptance: false,
    translations: {
      en: {
        slug: "support",
        title: "Support",
        summary: "Help with your account, a call, privacy, accessibility or unwanted SHPROHLI calls.",
        seoTitle: "Support | SHPROHLI",
        seoDescription: "Get help with SHPROHLI accounts, calls, privacy, accessibility or unwanted calls.",
        sections: [
          section("Account or call help", ["Email support@shprohli.ch for help with your account or a call. You can also use this address to report an accessibility problem.", "Do not send passwords, SMS or email verification codes, session cookies or tokens, or transcript and private content that is not needed to investigate the problem."], ["Approximate time", "Call status", "Browser or device", "Short description"], [{ kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("Privacy requests", "For access, correction, deletion or other personal-data questions, contact privacy@shprohli.ch. Include the email address connected to your account and briefly describe the request. We may ask you to verify your identity.", [], [{ kind: "email", label: "privacy@shprohli.ch", address: "privacy@shprohli.ch" }]),
          section("Unwanted or abusive calls", "If you received an unwanted or abusive call, you can block future SHPROHLI calls to your number. You can also report abuse to support@shprohli.ch without sharing unnecessary private content.", [], [{ kind: "internal", label: "Block future SHPROHLI calls", destination: "opt_out" }]),
          section("Emergency", "SHPROHLI is not an emergency service. Contact the appropriate local emergency service directly.")
        ]
      },
      de: {
        slug: "hilfe",
        title: "Support",
        summary: "Hilfe bei Fragen zu Konto, Anrufen, Datenschutz, Barrierefreiheit oder unerwünschten SHPROHLI-Anrufen.",
        seoTitle: "Support | SHPROHLI",
        seoDescription: "Hilfe zu SHPROHLI-Konten, Anrufen, Datenschutz, Barrierefreiheit und unerwünschten Anrufen.",
        sections: [
          section("Hilfe zu Konto oder Anruf", ["Schreiben Sie für Hilfe zu Ihrem Konto oder einem Anruf an support@shprohli.ch. An diese Adresse können Sie auch Probleme mit der Barrierefreiheit melden.", "Senden Sie keine Passwörter, SMS- oder E-Mail-Bestätigungscodes, Sitzungscookies oder Tokens und keine unnötigen Transkript- oder privaten Inhalte."], ["Ungefährer Zeitpunkt", "Anrufstatus", "Browser oder Gerät", "Kurze Beschreibung"], [{ kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("Datenschutzanfragen", "Für Auskunft, Berichtigung, Löschung oder andere Fragen zu Personendaten schreiben Sie an privacy@shprohli.ch. Nennen Sie die mit Ihrem Konto verknüpfte E-Mail-Adresse und beschreiben Sie die Anfrage kurz. Gegebenenfalls müssen wir Ihre Identität prüfen.", [], [{ kind: "email", label: "privacy@shprohli.ch", address: "privacy@shprohli.ch" }]),
          section("Unerwünschte oder missbräuchliche Anrufe", "Wenn Sie einen unerwünschten oder missbräuchlichen Anruf erhalten haben, können Sie künftige SHPROHLI-Anrufe an Ihre Nummer sperren. Missbrauch können Sie auch an support@shprohli.ch melden, ohne unnötige private Inhalte weiterzugeben.", [], [{ kind: "internal", label: "Künftige SHPROHLI-Anrufe sperren", destination: "opt_out" }]),
          section("Notfall", "SHPROHLI ist kein Notfalldienst. Kontaktieren Sie direkt den zuständigen lokalen Notfalldienst.")
        ]
      }
    }
  },
  {
    key: "faq",
    pageId: "10000000-0000-4000-8000-000000000005",
    revisionId: "22000000-0000-4000-8000-000000000005",
    requiresReacceptance: false,
    translations: {
      en: {
        slug: "faq",
        title: "Frequently asked questions",
        summary: "Short answers about what happens before, during and after a SHPROHLI call.",
        seoTitle: "Frequently asked questions | SHPROHLI",
        seoDescription: "Answers about consent, call plans, transcripts, supported calls and deletion in SHPROHLI.",
        sections: [
          section("Does the person know an AI assistant is calling?", "Yes. SHPROHLI identifies itself as an AI assistant and says who it is calling for before asking for consent."),
          section("How does the recipient give consent?", `${publicReleaseCopy.en.consent} SHPROHLI first asks verbally. If the answer cannot be understood reliably, the assistant may offer confirmation by keypad.`),
          section("What happens if the recipient says no?", "The call ends. SHPROHLI does not continue the conversation or start recording it."),
          section("What information can the assistant share?", `${publicReleaseCopy.en.control} The assistant is instructed to share concrete facts only from the approved objective and approved information. Background context alone does not authorise disclosure.`),
          section("What happens if the recipient asks an unexpected question?", publicReleaseCopy.en.missingInformation),
          section("Are transcripts always accurate?", "No. Live and final transcripts are generated by AI and can contain errors. Check important names, dates, numbers and commitments against the recording while it is available."),
          section("Which calls and phone numbers are supported?", `The beta supports legitimate, low-risk everyday calls to valid Swiss destination numbers in the languages shown when you create a call. ${publicReleaseCopy.en.appointments}`),
          section("Can I delete my recording and call data?", "Yes. You can delete a stored recording or delete the personal content of a completed call from its call page. Some limited records may remain where needed for security, abuse prevention, accounting or legal obligations."),
          section("When is a call credit used?", publicReleaseCopy.en.credits)
        ]
      },
      de: {
        slug: "faq",
        title: "Häufig gestellte Fragen",
        summary: "Kurze Antworten dazu, was vor, während und nach einem SHPROHLI-Anruf geschieht.",
        seoTitle: "Häufig gestellte Fragen | SHPROHLI",
        seoDescription: "Antworten zu Zustimmung, Anrufplänen, Transkripten, unterstützten Anrufen und Löschung bei SHPROHLI.",
        sections: [
          section("Weiss die angerufene Person, dass ein KI-Assistent anruft?", "Ja. SHPROHLI stellt sich als KI-Assistent vor und nennt die Person, in deren Auftrag der Anruf erfolgt, bevor nach Zustimmung gefragt wird."),
          section("Wie stimmt die angerufene Person zu?", `${publicReleaseCopy.de.consent} SHPROHLI fragt zuerst mündlich. Kann die Antwort nicht zuverlässig verstanden werden, kann der Assistent eine Bestätigung über die Telefontastatur anbieten.`),
          section("Was geschieht, wenn die angerufene Person Nein sagt?", "Der Anruf wird beendet. SHPROHLI führt das Gespräch nicht weiter und beginnt keine Aufzeichnung."),
          section("Welche Angaben darf der Assistent weitergeben?", `${publicReleaseCopy.de.control} Der Assistent ist angewiesen, konkrete Fakten nur aus dem freigegebenen Ziel und den freigegebenen Angaben weiterzugeben. Hintergrundinformationen allein erlauben keine Weitergabe.`),
          section("Was geschieht bei einer unerwarteten Rückfrage?", publicReleaseCopy.de.missingInformation),
          section("Sind Transkripte immer korrekt?", "Nein. Live- und Endtranskripte werden mit KI erstellt und können Fehler enthalten. Prüfen Sie wichtige Namen, Daten, Zahlen und Zusagen mit der Aufnahme, solange diese verfügbar ist."),
          section("Welche Anrufe und Telefonnummern werden unterstützt?", `Die Beta unterstützt legitime, risikoarme Alltagstelefonate an gültige Schweizer Zielnummern in den Sprachen, die beim Erstellen eines Anrufs angeboten werden. ${publicReleaseCopy.de.appointments}`),
          section("Kann ich meine Aufnahme und Anrufdaten löschen?", "Ja. Auf der Anrufseite können Sie eine gespeicherte Aufnahme oder die persönlichen Inhalte eines abgeschlossenen Anrufs löschen. Bestimmte begrenzte Angaben dürfen verbleiben, soweit sie für Sicherheit, Missbrauchsschutz, Abrechnung oder rechtliche Pflichten erforderlich sind."),
          section("Wann wird ein Anrufguthaben verbraucht?", publicReleaseCopy.de.credits)
        ]
      }
    }
  },
  {
    key: "imprint",
    pageId: "10000000-0000-4000-8000-000000000006",
    revisionId: "22000000-0000-4000-8000-000000000006",
    requiresReacceptance: false,
    translations: {
      en: {
        slug: "imprint",
        title: "Imprint",
        summary: "Operator and contact information for SHPROHLI.",
        seoTitle: "Imprint | SHPROHLI",
        seoDescription: "Operator, address and contact information for SHPROHLI in Switzerland.",
        sections: [
          section("Operator and service provider", "SHPROHLI\nIvan Slavinskyi\n[on request]\n8355 Aadorf\nSwitzerland", [], [{ kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("Person responsible for the service", "Ivan Slavinskyi"),
          section("About the project", "SHPROHLI is an independent Swiss project created by Ivan Slavinskyi. It grew from the idea that a routine phone call should not become an obstacle because speaking is difficult or the local language is unfamiliar. SHPROHLI helps people prepare and make low-risk everyday calls while keeping them in control of the information shared. The project is in beta; access and calling availability may be limited during testing.")
        ]
      },
      de: {
        slug: "impressum",
        title: "Impressum",
        summary: "Betreiber- und Kontaktangaben für SHPROHLI.",
        seoTitle: "Impressum | SHPROHLI",
        seoDescription: "Betreiber, Adresse und Kontaktangaben von SHPROHLI in der Schweiz.",
        sections: [
          section("Betreiber und Dienstanbieter", "SHPROHLI\nIvan Slavinskyi\n[auf Anfrage]\n8355 Aadorf\nSchweiz", [], [{ kind: "email", label: "support@shprohli.ch", address: "support@shprohli.ch" }]),
          section("Für den Dienst verantwortliche Person", "Ivan Slavinskyi"),
          section("Über das Projekt", "SHPROHLI ist ein unabhängiges Schweizer Projekt von Ivan Slavinskyi. Ausgangspunkt war die Idee, dass ein alltäglicher Telefonanruf nicht zur Hürde werden sollte, nur weil das Sprechen schwerfällt oder die lokale Sprache noch ungewohnt ist. SHPROHLI hilft Menschen, risikoarme Alltagstelefonate vorzubereiten und zu führen, während sie die Kontrolle über die weitergegebenen Angaben behalten. Das Projekt ist in der Beta; Zugang und Anrufverfügbarkeit können während der Erprobung eingeschränkt sein.")
        ]
      }
    }
  }
];

for (const definition of definitions) {
  for (const locale of contentUiLocales) {
    if (!definition.translations[locale]) definition.translations[locale] = localizePublicPage(definition.translations.en!, definition.key, locale);
  }
  if (definition.key === "support") {
    for (const locale of contentUiLocales) definition.translations[locale]!.sections.push(supportContactSection(locale));
  }
  definition.translations = updateTranscriptCopy(definition.translations, `page:${definition.key}`);
}

export const seededContentPages: SeedContentPage[] = definitions.flatMap(
  (definition, pageIndex) => contentUiLocales.map((locale) => {
    const translation = definition.translations[locale];
    const suffix = String(locale === "en" || locale === "de" ? pageIndex * 2 + (locale === "de" ? 2 : 1) : (pageIndex + 1) * 100000 + locale.charCodeAt(0) * 100 + locale.charCodeAt(1)).padStart(12, "0");
    return {
      key: definition.key,
      pageType: "page",
      sourceLocale: "en",
      locale,
      slug: translation.slug,
      title: translation.title,
      summary: translation.summary,
      sections: translation.sections,
      seoTitle: translation.seoTitle,
      seoDescription: translation.seoDescription,
      revision: { id: definition.revisionId, number: 1, requiresReacceptance: definition.requiresReacceptance, sourceRevisionNumber: 1, publishedAt },
      requiresReacceptanceOnUpgrade: false,
      pageId: definition.pageId,
      localizationId: `30000000-0000-4000-8000-${suffix}`,
      revisionLocalizationId: `42000000-0000-4000-8000-${suffix}`
    };
  })
);

const faqDefinition = definitions.find(({ key }) => key === "faq")!;
const faqItems: FaqItem[] = faqDefinition.translations.en.sections.map((item, index) => ({
  id: `70000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  sortOrder: index,
  enabled: true,
  question: Object.fromEntries(contentUiLocales.map(locale => [locale, faqDefinition.translations[locale]!.sections[index]!.heading])),
  answer: Object.fromEntries(contentUiLocales.map(locale => [locale, sectionAnswer(faqDefinition.translations[locale]!.sections[index]!)]))
}));

const navigationItems: NavigationItem[] = [
  navigationItem(1, "how_it_works", "header", "How it works", "So funktioniert es"),
  navigationItem(2, "faq", "header", "FAQ", "FAQ"),
  navigationItem(3, "faq", "footer", "FAQ", "FAQ"),
  navigationItem(4, "support", "footer", "Support", "Support"),
  navigationItem(5, "opt_out", "footer", "Block calls", "Anrufe sperren"),
  navigationItem(6, "privacy", "footer", "Privacy", "Datenschutz"),
  navigationItem(7, "terms", "footer", "Terms", "Bedingungen"),
  navigationItem(8, "acceptable_use", "footer", "Acceptable Use", "Nutzungsregeln"),
  navigationItem(9, "imprint", "footer", "Imprint", "Impressum")
];

const landingBlocks: LandingBlock[] = [
  { id: "72000000-0000-4000-8000-000000000001", blockType: "hero", sortOrder: 0, enabled: true,
    eyebrow: localized("PHONE CALLS, MADE MORE ACCESSIBLE", "TELEFONIEREN MIT WENIGER HÜRDEN"),
    title: localized("A phone call shouldn’t stand in your way.", "Ein Anruf sollte kein Hindernis sein."),
    lead: localized("When speaking is difficult or the local language is a barrier, SHPROHLI makes the call on your behalf.", "Wenn das Sprechen schwerfällt oder die lokale Sprache eine Hürde ist, übernimmt SHPROHLI den Anruf für Sie."),
    secondaryText: localized("Describe your task, review the plan and let the AI assistant speak for you. Follow the conversation in text and keep the answers afterwards.", "Beschreiben Sie Ihr Anliegen und prüfen Sie den Plan. Der KI-Assistent spricht für Sie. Sie lesen das Gespräch mit und haben die Antworten danach zum Nachschlagen."),
    badges: localizedList(["Free beta access", "Call credits for the beta", "Calls to Swiss numbers"], ["Kostenloser Beta-Zugang", "Anrufguthaben für die Beta", "Anrufe auf Schweizer Nummern"]),
    primaryCtaLabel: localized("Create an account", "Konto erstellen"), secondaryCtaLabel: localized("Try the demo", "Demo ausprobieren"),
    seoTitle: localized("SHPROHLI — AI-assisted phone calls", "SHPROHLI — KI-unterstützte Telefonanrufe"),
    seoDescription: localized("SHPROHLI helps people make everyday phone calls when speaking or the local language is a barrier.", "SHPROHLI hilft bei alltäglichen Telefonanrufen, wenn das Sprechen oder die lokale Sprache eine Hürde ist.") },
  { id: "72000000-0000-4000-8000-000000000008", blockType: "problem", sortOrder: 4, enabled: true,
    eyebrow: localized("WHY SHPROHLI", "WARUM SHPROHLI"), title: localized("Some calls are harder than they should be.", "Manche Telefonate sind schwieriger, als sie sein sollten."),
    items: [
      landingContentItem(11, "Speaking on the phone is difficult", "Sprechen am Telefon ist schwierig", "You know what you want to say, but a speech impairment, fatigue or another communication difficulty can make a call stressful or impractical.", "Sie wissen, was Sie sagen möchten. Eine Sprechbeeinträchtigung, Erschöpfung oder eine andere Kommunikationshürde kann einen Anruf trotzdem belastend oder kaum möglich machen."),
      landingContentItem(12, "The local language is the barrier", "Die lokale Sprache ist die Hürde", "Everyday conversations may be manageable, while explaining a problem and responding to questions on the phone is still difficult.", "Im Alltag klappt die Verständigung vielleicht gut. Am Telefon ein Anliegen zu erklären und spontan auf Fragen zu antworten, kann trotzdem schwierig sein.") ] },
  { id: "72000000-0000-4000-8000-000000000003", blockType: "use_cases", sortOrder: 1, enabled: true,
    eyebrow: localized("EVERYDAY CALLS", "ALLTÄGLICHE TELEFONATE"), title: localized("What would you like to get done?", "Was möchten Sie erledigen?"), text: localized("Start with a question, a message or your own task. These are examples — you describe the goal and review what the assistant may say and do.", "Beginnen Sie mit einer Frage, einer Nachricht oder Ihrem eigenen Anliegen. Dies sind Beispiele: Sie beschreiben das Ziel und prüfen, was der Assistent sagen und tun darf."),
    items: [
      landingContentItem(21, "Can you repair my bike?", "Können Sie mein Velo reparieren?", "Ask a workshop about your model, appointment requirements and what to bring.", "Fragen Sie eine Werkstatt nach Ihrem Modell, ob ein Termin nötig ist und was Sie mitbringen sollen."),
      landingContentItem(22, "Which course would suit me?", "Welcher Kurs passt zu mir?", "Ask a course provider about levels, available places and accessibility. The provider answers your questions.", "Fragen Sie einen Kursanbieter nach Niveaus, freien Plätzen und Barrierefreiheit. Der Anbieter beantwortet Ihre Fragen."),
      landingContentItem(23, "Did my form arrive?", "Ist mein Formular angekommen?", "Check with your Gemeinde whether an application arrived, which documents are missing and how to send them.", "Klären Sie mit Ihrer Gemeinde, ob ein Antrag angekommen ist, welche Unterlagen fehlen und wie Sie diese einreichen können."),
      landingContentItem(24, "Can I book a time on Tuesday?", "Kann ich einen Termin am Dienstag buchen?", "Approve one booking within your chosen time window, or confirm an existing appointment. No rescheduling, cancellations or payments.", "Geben Sie eine Buchung in Ihrem Zeitfenster frei oder lassen Sie einen bestehenden Termin bestätigen. Kein Verschieben, Absagen oder Bezahlen."),
      landingContentItem(25, "Please let them know I’m late.", "Bitte sagen Sie Bescheid, dass ich später komme.", "Pass on a message, report a repair issue or ask someone to call you back.", "Übermitteln Sie eine Nachricht, melden Sie einen Reparaturbedarf oder bitten Sie um Rückruf."),
      landingContentItem(26, "I have something else to ask.", "Ich habe ein anderes Anliegen.", "Describe your own everyday task: who to call, what to ask and what information may be shared. You review the plan before the call.", "Beschreiben Sie Ihr eigenes Alltagsanliegen: wen wir anrufen, was wir fragen und welche Angaben wir weitergeben dürfen. Sie prüfen den Plan vor dem Anruf.") ] },
  { id: "72000000-0000-4000-8000-000000000009", blockType: "example", sortOrder: 3, enabled: true, title: localized("What would you like to ask?", "Worum geht es?"),
    items: [
      landingContentItem(31, "Your request", "Ihre Anfrage", "Call my Gemeinde and ask whether they received my residence form. If anything is missing, ask what I need to send.", "Rufen Sie meine Gemeinde an und fragen Sie, ob mein Aufenthaltsformular angekommen ist. Falls etwas fehlt, fragen Sie bitte, was ich noch senden muss."),
      landingContentItem(32, "SHPROHLI prepares", "SHPROHLI bereitet vor", "SHPROHLI turns the request into a clear call plan. You review the objective, information and what the assistant may say.", "SHPROHLI erstellt daraus einen klaren Anrufplan. Sie prüfen Ziel, Angaben und was der Assistent sagen darf."),
      landingContentItem(33, "The call", "Der Anruf", "Hello. I'm an AI assistant calling on behalf of Anna Keller. She asked me to check whether her residence form has been received.", "Guten Tag. Ich bin ein KI-Assistent und rufe im Auftrag von Anna Keller an. Sie möchte wissen, ob ihr Aufenthaltsformular eingegangen ist."),
      landingContentItem(34, "Result", "Ergebnis", "Form received. A copy of the passport is still required and can be sent by email.", "Das Formular ist eingegangen. Eine Passkopie fehlt noch und kann per E-Mail eingereicht werden.") ] },
  { id: "72000000-0000-4000-8000-000000000002", blockType: "how_it_works", sortOrder: 2, enabled: true,
    eyebrow: localized("HOW IT WORKS", "SO FUNKTIONIERT ES"), title: localized("You stay in control from start to finish.", "Sie behalten von Anfang bis Ende die Kontrolle."),
    steps: [
      landingStep(1, "Tell us what you need", "Beschreiben Sie Ihr Anliegen", "Write naturally. You do not need to prepare a script.", "Schreiben Sie einfach in Ihren eigenen Worten. Sie brauchen kein fertiges Telefonskript."),
      landingStep(2, "Check the call plan", "Prüfen Sie den Anrufplan", "SHPROHLI prepares a call plan that you can review and change.", "SHPROHLI erstellt einen Anrufplan, den Sie prüfen und ändern können."),
      landingStep(3, "Approve the call", "Geben Sie den Anruf frei", "The assistant dials only after you approve the prepared call.", "Erst nach Ihrer Freigabe wird die Nummer gewählt."),
      landingStep(4, "See what happened", "Sehen Sie das Ergebnis", "Follow the live transcript and review the final transcript afterwards.", "Verfolgen Sie das Live-Transkript und prüfen Sie danach das Endtranskript.") ] },
  { id: "72000000-0000-4000-8000-000000000004", blockType: "safety_privacy", sortOrder: 5, enabled: true,
    eyebrow: localized("CONTROL AND TRANSPARENCY", "KONTROLLE UND TRANSPARENZ"), title: localized("Clear limits for everyday calls", "Klare Grenzen für alltägliche Anrufe"),
    text: localized("SHPROHLI is designed for legitimate, low-risk everyday calls. It is not for emergencies, harassment, mass marketing or high-risk legal, medical or financial decisions.", "SHPROHLI ist für legitime, risikoarme Alltagstelefonate gedacht. Der Dienst ist nicht für Notfälle, Belästigung, Massenwerbung oder rechtlich, medizinisch oder finanziell folgenreiche Entscheidungen bestimmt."),
    limitsTitle: localized("What to expect", "Was Sie erwarten können"),
    limits: localizedList([publicReleaseCopy.en.control, "The assistant identifies itself as AI and asks to record and transcribe the call. AI processes the reply to recognise consent. The main conversation and recording start after consent.", "AI conversations and transcripts can contain errors.", "You choose whether the recording is deleted after final transcription or kept for 7 or 30 days."], [publicReleaseCopy.de.control, "Der Assistent stellt sich als KI vor und fragt nach Zustimmung zur Aufnahme und Transkription. KI erkennt die Entscheidung anhand der Antwort. Erst nach Zustimmung beginnen das eigentliche Gespräch und die Aufnahme.", "KI-Gespräche und Transkripte können Fehler enthalten.", "Sie wählen, ob die Aufnahme nach dem Endtranskript gelöscht oder 7 beziehungsweise 30 Tage aufbewahrt wird."]) },
  { id: "72000000-0000-4000-8000-000000000005", blockType: "languages", sortOrder: 6, enabled: true,
    title: localized("Choose the language for your call.", "Wählen Sie die Sprache für Ihren Anruf."), text: localized("The website language does not determine the call language. Choose a supported language separately for each call.", "Die Sprache der Website bestimmt nicht die Sprache des Telefonats. Für jeden Anruf wählen Sie die passende unterstützte Sprache separat aus.") },
  { id: "72000000-0000-4000-8000-000000000006", blockType: "faq", sortOrder: 7, enabled: true, eyebrow: localized("Frequently asked questions", "Häufig gestellte Fragen"), title: localized("What happens when SHPROHLI makes a call?", "Was geschieht bei einem SHPROHLI-Anruf?"), itemLimit: 9 },
  { id: "72000000-0000-4000-8000-000000000007", blockType: "cta", sortOrder: 8, enabled: true, title: localized("One less call to put off.", "Ein Anruf weniger, den Sie aufschieben."), text: localized("See the current call-credit allowance when registering. A credit is used only after the recipient agrees and gives a substantive answer about your task.", "Das aktuelle Anrufguthaben sehen Sie bei der Registrierung. Ein Guthaben wird erst nach Zustimmung und einer inhaltlichen Antwort auf Ihr Anliegen verbraucht."), primaryCtaLabel: localized("Create an account", "Konto erstellen") }
];

export const seededEditorialCollections: SeedEditorialCollection[] = [
  { collectionId: "80000000-0000-4000-8000-000000000001", revision: { key: "faq", id: "82000000-0000-4000-8000-000000000001", number: 1, status: "published", createdByUserId: null, createdAt: publishedAt, updatedAt: publishedAt, publishedAt, requiredLocales: [...contentUiLocales], items: faqItems } },
  { collectionId: "80000000-0000-4000-8000-000000000002", revision: { key: "navigation", id: "82000000-0000-4000-8000-000000000002", number: 1, status: "published", createdByUserId: null, createdAt: publishedAt, updatedAt: publishedAt, publishedAt, requiredLocales: [...contentUiLocales], items: navigationItems } },
  { collectionId: "80000000-0000-4000-8000-000000000003", revision: { key: "landing", id: "82000000-0000-4000-8000-000000000003", number: 1, status: "published", createdByUserId: null, createdAt: publishedAt, updatedAt: publishedAt, publishedAt, requiredLocales: [...contentUiLocales], items: landingBlocks } }
].map(collection => updateTranscriptCopy(collection, `collection:${collection.revision.key}`)) as SeedEditorialCollection[];

function sectionAnswer(value: ContentSection) {
  return [...value.paragraphs, ...value.bullets.map((bullet) => `• ${bullet}`)].join("\n\n");
}

function navigationItem(sequence: number, destination: NavigationItem["destination"], location: NavigationItem["location"], en: string, de: string): NavigationItem {
  return { id: `71000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`, sortOrder: sequence - 1, enabled: true, location, destination, label: localized(en, de) };
}

function localized(en: string, de: string) { return localizedPublicText(en, de); }
function localizedList(en: string[], de: string[]) { return Object.fromEntries(contentUiLocales.map(locale => [locale, locale === "de" ? de : en.map(value => publicText(value, locale))])); }

function landingContentItem(sequence: number, enTitle: string, deTitle: string, enText: string, deText: string) {
  return { id: `74000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`, title: localized(enTitle, deTitle), text: localized(enText, deText) };
}

function landingStep(sequence: number, enTitle: string, deTitle: string, enText: string, deText: string) {
  return { id: `73000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`, title: localized(enTitle, deTitle), text: localized(enText, deText) };
}
