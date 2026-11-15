"use client";
import { useActionState, useEffect, useRef } from "react";
import { addItem, updateItem, type ItemState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

type Item = { id: string; name: string; finder_message: string | null; contact_phone: string | null; contact_email: string | null };

export function ItemForm({ item }: { item?: Item }) {
  const [state, action] = useActionState<ItemState, FormData>(item ? updateItem : addItem, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved && !item) ref.current?.reset();
  }, [state, item]);
  const k = item?.id ?? "new";
  return (
    <form action={action} ref={ref} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.saved && item ? <p className="notice ok" role="status">Saved.</p> : null}
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <div className="grid-2">
        <label htmlFor={`it-name-${k}`}>
          Item
          <input id={`it-name-${k}`} name="name" required maxLength={60} placeholder="House keys, school bag, wallet…" defaultValue={item?.name ?? ""} />
        </label>
        <label htmlFor={`it-phone-${k}`}>
          Finder can call <small>Optional</small>
          <input id={`it-phone-${k}`} name="contact_phone" type="tel" defaultValue={item?.contact_phone ?? ""} />
        </label>
        <label htmlFor={`it-email-${k}`}>
          Finder can email <small>Optional</small>
          <input id={`it-email-${k}`} name="contact_email" type="email" defaultValue={item?.contact_email ?? ""} />
        </label>
        <label htmlFor={`it-msg-${k}`}>
          Message for whoever finds it <small>Optional</small>
          <input id={`it-msg-${k}`} name="finder_message" maxLength={300} placeholder="Thank you! There's a reward." defaultValue={item?.finder_message ?? ""} />
        </label>
      </div>
      <div className="row">
        <SubmitButton className={item ? "btn small" : "btn secondary"} pending="Saving…">{item ? "Save" : "Add item"}</SubmitButton>
      </div>
    </form>
  );
}
