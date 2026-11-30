"use client";

import { useEffect, useState } from "react";
import { pitchVideoMessages } from "@/lib/i18n/pitch-video-messages";
import { useUiLocale } from "./ui-locale-provider";
import styles from "./public-founder-story.module.css";

export function PublicPitchVideo() {
  const { locale } = useUiLocale();
  const [portrait, setPortrait] = useState<boolean | null>(null);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setPortrait(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const asset = `/brand/pitch/shprohli-pitch-demo-en-v2-${portrait ? "4x5" : "16x9"}`;
  return (
    <figure className={styles.video}>
      <video
        key={asset}
        controls
        playsInline
        preload="none"
        poster={`${asset}.jpg`}
        src={portrait === null ? undefined : `${asset}.mp4`}
        aria-label={pitchVideoMessages[locale]}
      />
      <figcaption>{pitchVideoMessages[locale]}</figcaption>
    </figure>
  );
}
