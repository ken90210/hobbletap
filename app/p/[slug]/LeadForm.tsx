"use client";
import { useActionState, useState } from "react";
import { submitLead, type LeadState } from "./actions";

export function LeadForm({ slug, name }: { slug: string; name: string }) {
  const [state, action, pending] = useActionState<LeadState, FormData>(submitLead, undefined);
  const [open, setOpen] = useState(false);
  const first = name.split(/\s+/)[0];
  if (state?.ok) return <p className="pp-lead-done" role="status">Sent. {first} now has your details.</p>;
  if (!open) {
    return (
      <button type="button" className="pp-lead-open" onClick={() => setOpen(true)}>
        Share your details with {first}
      </button>
    );
  }
  return (
    <form action={action} className="pp-lead">
      <input type="hidden" name="slug" value={slug} />
      <input type="text" name="website_url" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      <label>Your name<input name="name" autoComplete="name" required maxLength={120} /></label>
      <label>Email<input name="email" type="email" autoComplete="email" /></label>
      <label>Phone<input name="phone" type="tel" autoComplete="tel" /></label>
      <label>Message <small>Optional</small><textarea name="message" maxLength={1000} rows={3} /></label>
      {state?.error ? <p className="pp-lead-err" role="alert">{state.error}</p> : null}
      <button type="submit" disabled={pending}>{pending ? "Sending…" : "Send my details"}</button>
    </form>
  );
}
