"use client";
import { useActionState } from "react";
import { claimCard, createCard, type CardState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export function ClaimForm({ initialCode }: { initialCode?: string }) {
  const [state, action] = useActionState<CardState, FormData>(claimCard, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.ok ? <p className="notice ok" role="status">{state.ok}</p> : null}
      <div className="inline-form" style={{ gridTemplateColumns: "1fr auto" }}>
        <label htmlFor="claim-code">
          Sticker code <small>Tap the sticker with your phone and this fills in for you</small>
          <input id="claim-code" name="code" defaultValue={initialCode ?? ""} placeholder="e.g. K7Q2M9XD" autoCapitalize="characters" required />
        </label>
        <SubmitButton className="btn secondary" pending="Adding…">Add sticker</SubmitButton>
      </div>
    </form>
  );
}

export function CreateForm() {
  const [state, action] = useActionState<CardState, FormData>(createCard, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.ok ? <p className="notice ok" role="status">{state.ok}</p> : null}
      <div className="inline-form" style={{ gridTemplateColumns: "1fr auto" }}>
        <label htmlFor="new-label">
          Name it <small>Optional, e.g. &ldquo;Front door&rdquo; or &ldquo;Shop counter&rdquo;</small>
          <input id="new-label" name="label" maxLength={60} />
        </label>
        <SubmitButton className="btn secondary" pending="Making…">Make a sticker link</SubmitButton>
      </div>
    </form>
  );
}
