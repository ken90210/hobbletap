"use client";
import { useActionState, useEffect, useRef } from "react";
import { addPriceFind, archivePriceFind, runPriceCheck, type PriceFormState } from "../../price-actions";

export function AddFindForm({ ledgerId, today, products }: { ledgerId: string; today: string; products: string[] }) {
  const [state, action, pending] = useActionState<PriceFormState, FormData>(addPriceFind, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={action} className="stack price-form">
      <input type="hidden" name="ledger_id" value={ledgerId} />
      <label>
        Product
        <input name="product" required maxLength={120} list="pf-products" placeholder="e.g. NFC cards, 100 pack" />
        <datalist id="pf-products">
          {products.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </label>
      <span className="muted small">Use the same product name each time so prices can be compared.</span>
      <label>
        Supplier
        <input name="supplier" required maxLength={120} placeholder="e.g. Zazzle, local printer" />
      </label>
      <label>
        Link <span className="muted small">(optional)</span>
        <input name="url" type="url" inputMode="url" maxLength={500} placeholder="https://" />
      </label>
      <div className="grid-3">
        <label>
          Price £
          <input name="price" required inputMode="decimal" placeholder="24.99" />
        </label>
        <label>
          Quantity
          <input name="quantity" type="number" min={1} step={1} defaultValue={1} required />
        </label>
        <label>
          Delivery £
          <input name="delivery" inputMode="decimal" placeholder="0.00" />
        </label>
      </div>
      <div className="grid-3">
        <label>
          VAT
          <select name="includes_vat" defaultValue="yes">
            <option value="yes">Price includes VAT</option>
            <option value="no">Price is before VAT</option>
          </select>
        </label>
        <label>
          Found on
          <input name="found_on" type="date" defaultValue={today} max={today} />
        </label>
      </div>
      <label>
        Note <span className="muted small">(optional)</span>
        <input name="note" maxLength={500} placeholder="Minimum order, lead time, quality…" />
      </label>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.saved ? <p className="notice ok" role="status">Price saved.</p> : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save price"}
      </button>
    </form>
  );
}

export function RunCheckButton({ ledgerId, first }: { ledgerId: string; first: boolean }) {
  const [state, action, pending] = useActionState<PriceFormState, FormData>(runPriceCheck, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="ledger_id" value={ledgerId} />
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Checking prices… (up to a minute)" : first ? "Run the first price check" : "Run a check now"}
      </button>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
    </form>
  );
}

export function RemoveFind({ ledgerId, findId }: { ledgerId: string; findId: string }) {
  const [state, action, pending] = useActionState<PriceFormState, FormData>(archivePriceFind, undefined);
  return (
    <form action={action} style={{ display: "inline" }}>
      <input type="hidden" name="ledger_id" value={ledgerId} />
      <input type="hidden" name="find_id" value={findId} />
      <button className="linkish small" type="submit" disabled={pending}>
        {pending ? "Removing…" : "Remove"}
      </button>
      {state?.error ? <span className="warn-text small"> {state.error}</span> : null}
    </form>
  );
}
