"use client";
import { useActionState, useState } from "react";
import { correctEntry, reviewEntry, type LedgerFormState } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";
import type { EntryStatus } from "@/lib/ledger";

type Mode = null | "dispute" | "withdraw" | "note" | "correct";

const COPY: Record<Exclude<Mode, null>, { title: string; help: string; button: string; placeholder: string; required: boolean }> = {
  dispute: {
    title: "Dispute this entry",
    help: "Say what's wrong. It stays out of the balance until it's sorted.",
    button: "Dispute",
    placeholder: "e.g. This was a personal purchase",
    required: true,
  },
  withdraw: {
    title: "Withdraw this entry",
    help: "It stays in the trail but stops counting.",
    button: "Withdraw",
    placeholder: "Reason (optional)",
    required: false,
  },
  note: {
    title: "Add a note",
    help: "Notes appear in this entry's audit trail.",
    button: "Add note",
    placeholder: "Your note",
    required: true,
  },
  correct: {
    title: "Correct this entry",
    help: "Approved entries can't be edited. This adds an entry for the opposite amount, which cancels the original once approved. Then add the right version as a new entry.",
    button: "Add correction",
    placeholder: "What was wrong with the original",
    required: true,
  },
};

export function EntryActions({
  ledgerId,
  entryId,
  status,
  mine,
  canCorrect,
  otherLabel,
}: {
  ledgerId: string;
  entryId: string;
  status: EntryStatus;
  mine: boolean;
  canCorrect: boolean;
  otherLabel: string;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [reviewState, reviewAction] = useActionState<LedgerFormState, FormData>(reviewEntry, undefined);
  const [correctState, correctAction] = useActionState<LedgerFormState, FormData>(correctEntry, undefined);
  const open = status === "pending" || status === "disputed";
  const state = mode === "correct" ? correctState : reviewState;

  if (mode) {
    const c = COPY[mode];
    return (
      <form action={mode === "correct" ? correctAction : reviewAction} className="entry-form">
        <input type="hidden" name="ledger_id" value={ledgerId} />
        <input type="hidden" name="entry_id" value={entryId} />
        {mode !== "correct" ? <input type="hidden" name="action" value={mode} /> : null}
        <label htmlFor={`note-${entryId}`}>
          {c.title} <small>{c.help}</small>
          <textarea id={`note-${entryId}`} name="note" placeholder={c.placeholder} required={c.required} maxLength={1000} />
        </label>
        {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
        <div className="row">
          <SubmitButton className={`btn small${mode === "dispute" || mode === "withdraw" ? " danger" : ""}`}>{c.button}</SubmitButton>
          <button type="button" className="btn quiet small" onClick={() => setMode(null)}>Cancel</button>
        </div>
      </form>
    );
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      {reviewState?.error ? <p className="notice error" role="alert">{reviewState.error}</p> : null}
      {correctState?.saved ? <p className="notice ok" role="status">Correction added for approval.</p> : null}
      <div className="row">
        {!mine && open ? (
          <form action={reviewAction} style={{ display: "inline" }}>
            <input type="hidden" name="ledger_id" value={ledgerId} />
            <input type="hidden" name="entry_id" value={entryId} />
            <input type="hidden" name="action" value="approve" />
            <SubmitButton className="btn small" pending="Approving…">Approve</SubmitButton>
          </form>
        ) : null}
        {!mine && status === "pending" ? (
          <button type="button" className="btn quiet small" onClick={() => setMode("dispute")}>Dispute</button>
        ) : null}
        {mine && open ? (
          <button type="button" className="btn quiet small" onClick={() => setMode("withdraw")}>Withdraw</button>
        ) : null}
        {open ? (
          <button type="button" className="btn quiet small" onClick={() => setMode("note")}>Add note</button>
        ) : null}
        {canCorrect ? (
          <button type="button" className="btn quiet small" onClick={() => setMode("correct")}>Correct this entry</button>
        ) : null}
      </div>
      {mine && status === "pending" ? (
        <p className="muted small">{otherLabel} needs to approve this before it counts in the agreed balance.</p>
      ) : null}
    </div>
  );
}
