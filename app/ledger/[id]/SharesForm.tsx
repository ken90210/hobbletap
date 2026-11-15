"use client";
import { useActionState, useState } from "react";
import { setShares, type LedgerFormState } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";

export function SharesForm({ ledgerId, members }: { ledgerId: string; members: { id: string; label: string; share: number }[] }) {
  const [state, action] = useActionState<LedgerFormState, FormData>(setShares, undefined);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(members.map((m) => [m.id, String(m.share)]))
  );
  const total = Object.values(values).reduce((s, v) => s + (Number(v) || 0), 0);
  const ok = Math.abs(total - 100) < 0.001;

  return (
    <form action={action}>
      <input type="hidden" name="ledger_id" value={ledgerId} />
      <div className="grid-2">
        {members.map((m) => (
          <label key={m.id} htmlFor={`share-${m.id}`}>
            {m.label}'s cost share (%)
            <input
              id={`share-${m.id}`}
              name={`share:${m.id}`}
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.01"
              value={values[m.id]}
              onChange={(ev) => setValues((v) => ({ ...v, [m.id]: ev.target.value }))}
              required
            />
          </label>
        ))}
      </div>
      <p className={`small ${ok ? "muted" : "warn-text"}`}>
        Total {Math.round(total * 100) / 100}%{ok ? "" : ". Shares must add up to 100%."} Agree this with each other before
        relying on the balance; every change is logged.
      </p>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.saved ? <p className="notice ok" role="status">Cost shares updated.</p> : null}
      <div>
        <SubmitButton className="btn quiet small" pending="Saving…">Save cost shares</SubmitButton>
      </div>
    </form>
  );
}
