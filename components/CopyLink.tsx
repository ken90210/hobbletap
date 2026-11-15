"use client";
import { useState } from "react";

export function CopyLink({ url, className = "btn quiet small" }: { url: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setState("copied");
        } catch {
          setState("failed");
        }
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      {state === "copied" ? "Link copied" : state === "failed" ? "Copy failed — select the link" : "Copy link"}
    </button>
  );
}
