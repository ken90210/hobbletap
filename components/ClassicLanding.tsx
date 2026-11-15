"use client";
import { useEffect, useRef } from "react";

/**
 * The original long landing page (public/classic-landing.html), shown on the
 * How it works page. It goes into a shadow root so its styles and the app's styles
 * can't affect each other.
 */
export function ClassicLanding() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    let cancelled = false;
    fetch("/classic-landing.html")
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((html) => {
        if (!cancelled) root.innerHTML = html;
      })
      .catch(() => {
        /* Leave the section empty if it can't load; the page header and links still work */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return <div ref={host} aria-label="About Hobble Tap" />;
}
