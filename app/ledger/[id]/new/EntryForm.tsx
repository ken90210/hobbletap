"use client";
import { startTransition, useActionState, useState } from "react";
import { addEntry, type LedgerFormState } from "../../actions";
import { CATEGORIES, TAX_LABEL, TYPE_LABEL, type EntryType } from "@/lib/ledger";

const MAX_BYTES = 4 * 1024 * 1024;

/** Phone photos are often 3–8 MB. Shrink to a sharp, readable JPEG before upload. */
async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 900 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function EntryForm({
  ledgerId,
  me,
  today,
  members,
}: {
  ledgerId: string;
  me: string;
  today: string;
  members: { id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState<LedgerFormState, FormData>(addEntry, undefined);
  const [type, setType] = useState<EntryType>("spend");
  const [fileNote, setFileNote] = useState("");
  const [fileError, setFileError] = useState("");
  const other = members.find((m) => m.id !== me);

  async function onFile(ev: React.ChangeEvent<HTMLInputElement>) {
    const input = ev.currentTarget;
    const file = input.files?.[0];
    setFileError("");
    setFileNote("");
    if (!file) return;
    setFileNote("Preparing…");
    const out = await shrinkImage(file);
    if (out !== file) {
      const dt = new DataTransfer();
      dt.items.add(out);
      input.files = dt.files;
    }
    if (out.size > MAX_BYTES) {
      setFileNote("");
      setFileError("That file is over 4 MB. Take a smaller photo or compress the PDF.");
      input.value = "";
      return;
    }
    setFileNote(`${out.name} · ${Math.max(1, Math.round(out.size / 1024))} KB`);
  }

  return (
    <form
      className="entry-form"
      onSubmit={(ev) => {
        // Submit without React's automatic form reset, so a validation error keeps what was typed
        ev.preventDefault();
        const data = new FormData(ev.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="ledger_id" value={ledgerId} />
      <input type="hidden" name="entry_type" value={type} />

      <div className="seg" role="group" aria-label="Entry type">
        {(Object.keys(TYPE_LABEL) as EntryType[]).map((t) => (
          <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>
            {TYPE_LABEL[t]}
          </button>
        ))}
      </div>

      {type === "settle" ? (
        <>
          <p className="muted">Money one partner paid the other to square up. It reduces the balance once approved.</p>
          <div className="grid-2">
            <label htmlFor="settle_from">
              Paid by
              <select id="settle_from" name="settle_from" defaultValue={other?.id ?? ""}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label htmlFor="settle_to">
              Paid to
              <select id="settle_to" name="settle_to" defaultValue={me}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
          </div>
        </>
      ) : (
        <label htmlFor="description">
          {type === "income" ? "From / description" : "Supplier / what was bought"}
          <input
            id="description"
            name="description"
            type="text"
            required
            maxLength={160}
            placeholder={type === "income" ? "e.g. Stripe payout, card order" : "e.g. Domain renewal, 123-reg"}
          />
        </label>
      )}

      <div className="grid-2">
        <label htmlFor="entry_date">
          Date
          <input id="entry_date" name="entry_date" type="date" defaultValue={today} max={today} required />
        </label>
        <label htmlFor="amount">
          {type === "income" ? "Amount received (£)" : type === "settle" ? "Amount (£)" : "Total paid (£)"}
          <input id="amount" name="amount" type="text" inputMode="decimal" placeholder="0.00" required className="num" />
        </label>
      </div>

      {type !== "settle" ? (
        <div className="grid-2">
          <label htmlFor="paid_by">
            {type === "income" ? "Received into" : "Paid by"}
            <select id="paid_by" name="paid_by" defaultValue={me}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              <option value="business">Business account</option>
            </select>
          </label>
          <label htmlFor="ledger_share">
            Share for this venture (%)
            <small>{type === "income" ? "Usually 100%." : "Under 100% if another business also uses it."}</small>
            <input id="ledger_share" name="ledger_share" type="number" min={1} max={100} step={1} defaultValue={100} required />
          </label>
        </div>
      ) : null}

      {type === "spend" ? (
        <>
          <div className="grid-2">
            <label htmlFor="category">
              Category
              <select id="category" name="category" defaultValue="Other">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label htmlFor="vat">
              VAT shown on receipt (£) <small>Leave blank if none.</small>
              <input id="vat" name="vat" type="text" inputMode="decimal" placeholder="0.00" className="num" />
            </label>
          </div>
          <label htmlFor="tax_treatment">
            Tax treatment <small>Leave on "Accountant to review" if you're unsure.</small>
            <select id="tax_treatment" name="tax_treatment" defaultValue="review">
              {Object.entries(TAX_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <fieldset className="flags">
            <legend>Flags for the accountant</legend>
            <label className="check"><input type="checkbox" name="is_capital" /> Capital purchase: equipment or something that lasts years</label>
            <label className="check"><input type="checkbox" name="is_pre_trading" /> Pre-trading cost: spent before the venture started selling</label>
            <label className="check"><input type="checkbox" name="is_mixed_use" /> Home or vehicle use: partly personal</label>
          </fieldset>
        </>
      ) : null}

      <label htmlFor="purpose">
        {type === "spend" ? "Business purpose" : "Note"}
        <textarea
          id="purpose"
          name="purpose"
          maxLength={1000}
          placeholder={type === "spend" ? "What it was for, in a sentence" : "Optional"}
        />
      </label>

      {type === "spend" ? (
        <fieldset className="flags">
          <legend>Receipt</legend>
          <label htmlFor="receipt">
            Photo or PDF <small>Required unless you explain below. Photos are shrunk before upload.</small>
            <input id="receipt" name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={onFile} />
          </label>
          {fileNote ? <p className="muted small" aria-live="polite">{fileNote}</p> : null}
          {fileError ? <p className="notice error" role="alert">{fileError}</p> : null}
          <label htmlFor="no_receipt_reason">
            No receipt? Say why
            <input id="no_receipt_reason" name="no_receipt_reason" type="text" maxLength={300} placeholder="e.g. Online order, confirmation email only" />
          </label>
        </fieldset>
      ) : null}

      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <div className="row">
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Saving…" : other ? `Save for ${other.label}'s approval` : "Save entry"}
        </button>
      </div>
    </form>
  );
}
