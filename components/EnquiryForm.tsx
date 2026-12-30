"use client";
import { useState } from "react";

const PRINTED = ["Business cards", "Flyers & leaflets", "Menus", "Brochures", "Loyalty cards", "Paper forms", "Receipts", "Posters & signs"];

export function EnquiryForm({ kind }: { kind: "contact" | "paper_audit" | "team_quote" }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const audit = kind === "paper_audit";
  const quote = kind === "team_quote";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    const email = String(f.get("email") ?? "").trim();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Add your name and a valid email address.");
      setState("error");
      return;
    }
    setState("sending");
    const details = audit
      ? { printed: f.getAll("printed"), team_size: f.get("team_size"), monthly_spend: f.get("monthly_spend") }
      : quote
        ? { quantity: f.get("quantity") }
        : {};
    try {
      const r = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, name, email, phone: f.get("phone"), company: f.get("company"), message: f.get("message"), details, marketing_consent: f.get("marketing_consent") === "yes" }),
      });
      if (r.status === 429) {
        setError("We've had several messages from you already. Please try again later, or email hellopaperlesssociety@gmail.com.");
        setState("error");
        return;
      }
      if (!r.ok) throw new Error();
      setState("sent");
    } catch {
      setError("That didn't send. Please try again, or email hellopaperlesssociety@gmail.com.");
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <div className="notice ok" role="status">
        Thank you. {audit ? "We'll look at what you print and send your free paper audit within two working days." : "We'll reply within one working day."}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="stack" noValidate>
      {state === "error" ? <p className="notice error" role="alert">{error}</p> : null}
      <div className="grid-2">
        <label>Your name<input name="name" autoComplete="name" required /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Phone <small>Optional</small><input name="phone" type="tel" autoComplete="tel" /></label>
        <label>{audit ? "Business name" : "Company"} <small>{audit ? "" : "Optional"}</small><input name="company" autoComplete="organization" /></label>
      </div>
      {audit ? (
        <>
          <fieldset className="panel tint" style={{ margin: 0 }}>
            <legend className="muted" style={{ padding: "0 6px" }}>What do you print now?</legend>
            <div className="check-grid">
              {PRINTED.map((p) => (
                <label key={p} className="check"><input type="checkbox" name="printed" value={p} /> {p}</label>
              ))}
            </div>
          </fieldset>
          <div className="grid-2">
            <label>Team size
              <select name="team_size" defaultValue="1-5">
                <option>Just me</option><option>1-5</option><option>6-20</option><option>21-100</option><option>100+</option>
              </select>
            </label>
            <label>Roughly spent on printing a month
              <select name="monthly_spend" defaultValue="Not sure">
                <option>Not sure</option><option>Under £50</option><option>£50–£200</option><option>£200–£1,000</option><option>Over £1,000</option>
              </select>
            </label>
          </div>
        </>
      ) : null}
      {quote ? (
        <label>How many stickers?
          <select name="quantity" defaultValue="1">
            <option>1</option><option>5</option><option>10</option><option>25</option><option>50</option><option>100+</option>
          </select>
        </label>
      ) : null}
      <label>{audit ? "Anything else we should know?" : "Message"} <small>{audit ? "Optional" : ""}</small><textarea name="message" maxLength={2000} /></label>
      <label className="check consent">
        <input type="checkbox" name="marketing_consent" value="yes" />
        <span>Keep me updated about Hobble Tap products and offers by email, SMS, phone and WhatsApp. <small>Optional. You can unsubscribe any time.</small></span>
      </label>
      <div className="row">
        <button className="btn" type="submit" disabled={state === "sending"}>{state === "sending" ? "Sending…" : audit ? "Get my free audit" : quote ? "Send enquiry" : "Send message"}</button>
      </div>
      <p className="muted">We use your details to reply to you. We only send marketing if you tick the box above.</p>
    </form>
  );
}
