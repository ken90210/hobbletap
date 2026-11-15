"use client";
import { useActionState, useState } from "react";
import { reportSighting, type FinderState } from "./actions";

export function FinderForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState<FinderState, FormData>(reportSighting, undefined);
  const [loc, setLoc] = useState<{ lat: number; lng: number } | null>(null);
  const [locMsg, setLocMsg] = useState<string | null>(null);
  if (state?.ok) return <p className="pp-lead-done" role="status">Thank you. The owner has been told where it was found.</p>;
  return (
    <form action={action} className="pp-lead">
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="lat" value={loc?.lat ?? ""} />
      <input type="hidden" name="lng" value={loc?.lng ?? ""} />
      <button
        type="button"
        className="pp-lead-open"
        onClick={() => {
          if (!navigator.geolocation) return setLocMsg("Your phone can't share location here.");
          setLocMsg("Finding you…");
          navigator.geolocation.getCurrentPosition(
            (p) => {
              setLoc({ lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) });
              setLocMsg("Location added. Only the owner will see it.");
            },
            () => setLocMsg("Location not shared. That's fine, you can still send a message."),
            { enableHighAccuracy: true, timeout: 10000 }
          );
        }}
      >
        {loc ? "✓ Location added" : "Share where you found it"}
      </button>
      {locMsg ? <p className="muted" role="status">{locMsg}</p> : null}
      <label>Message for the owner <small>Optional</small><textarea name="message" maxLength={500} rows={3} placeholder="e.g. Handed in at the café on the corner" /></label>
      <label>Your phone or email <small>Optional</small><input name="contact" maxLength={120} /></label>
      {state?.error ? <p className="pp-lead-err" role="alert">{state.error}</p> : null}
      <button type="submit" disabled={pending}>{pending ? "Sending…" : "Tell the owner"}</button>
    </form>
  );
}
