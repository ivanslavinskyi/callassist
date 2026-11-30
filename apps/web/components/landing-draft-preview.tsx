"use client";

import type { PublishedFaq, PublishedLanding } from "@callassist/contracts";
import { resolveUiLocale } from "@callassist/contracts";
import Link from "next/link";
import { AppShell } from "./app-shell";
import { PublicHomeContent } from "./public-home";
import { UiLocaleProvider } from "./ui-locale-provider";

export function LandingDraftPreview({
  faq,
  interfaceLocale,
  landing
}: {
  faq: PublishedFaq | null;
  interfaceLocale: "en" | "de";
  landing: PublishedLanding;
}) {
  const isGerman = interfaceLocale === "de";
  const editorHref = "/admin/content/editorial";
  return (
    <AppShell>
      <UiLocaleProvider locale={resolveUiLocale(landing.locale)} contentOnly>
      <PublicHomeContent
        faq={faq}
        landing={landing}
        showFounderStory
        previewBanner={(
          <div className="content-preview-banner" role="status">
            <div>
              <strong>{isGerman ? "Private Entwurfsvorschau" : "Private draft preview"}</strong>
              <span>{isGerman ? "Nicht öffentlich sichtbar" : "Not visible to the public"}</span>
            </div>
            <Link href={editorHref}>
              {isGerman ? "Zurück zum Editor" : "Back to editor"}
            </Link>
          </div>
        )}
        registerHref={`/${landing.locale}/register`}
      />
      </UiLocaleProvider>
    </AppShell>
  );
}
