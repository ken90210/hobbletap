"use client";
import { useState, useTransition } from "react";
import { retryPayment } from "../actions";

export function RetryPay({ reference }: { reference: string }) {
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="stack"
      style={{ gap: 10 }}
      action={(fd) =>
        start(async () => {
          setErr(null);
          const r = await retryPayment(fd);
          if (r.url) window.location.href = r.url;
          else setErr(r.error ?? "Payment couldn't start.");
        })
      }
    >
      <input type="hidden" name="ref" value={reference} />
      <label htmlFor="rp-email">
        Email used on the order
        <input id="rp-email" name="email" type="email" required autoComplete="email" inputMode="email" />
      </label>
      <button className="btn" type="submit" disabled={pending}>{pending ? "Opening payment…" : "Pay now"}</button>
      {err ? <p className="notice error" role="alert">{err}</p> : null}
    </form>
  );
}
