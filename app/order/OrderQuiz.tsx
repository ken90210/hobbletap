"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { placeOrder, type OrderResult } from "./actions";
import { ArtworkUpload, FileField, type Artwork } from "./ArtworkUpload";
import {
  KINDS, MAX_QTY, gbp, nameLines, priceOf, ukPostcode, validEmail, validPhone, validTown,
  type Branding, type Kind, type Person, type Who,
} from "@/lib/order";

// Short checkout: what → how many → card design (cards only) → your details → review.
// Profiles are filled in by the customer from their dashboard after they've paid.
type StepKey = "what" | "qty" | "design" | "details" | "review";
const STEP_LABEL: Record<StepKey, string> = {
  what: "Your order", qty: "How many", design: "Card design", details: "Your details", review: "Review",
};

type Buyer = { customer_name: string; email: string; phone: string; address_line1: string; address_line2: string; city: string; postcode: string };
const EMPTY_BUYER: Buyer = { customer_name: "", email: "", phone: "", address_line1: "", address_line2: "", city: "", postcode: "" };

const looksLikeUrl = (v?: string) => !!v && /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}$/i.test(v.trim());

/** Anonymous order-form progress: a random id that lives only in this page, no cookies or storage. */
function useFunnel() {
  const id = useRef<string>("");
  return (event: string) => {
    try {
      if (!id.current) id.current = crypto.randomUUID();
      const body = JSON.stringify({ s: id.current, e: event });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/funnel", new Blob([body], { type: "application/json" }));
      else void fetch("/api/funnel", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
    } catch {
      /* analytics must never get in the way of an order */
    }
  };
}

export function OrderQuiz({ initialKind }: { initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind | undefined>(initialKind);
  const [qty, setQty] = useState<number>(1);
  const [qtyChoice, setQtyChoice] = useState<string>("1");
  const [branding, setBranding] = useState<Branding>({ shared: "yes" });
  const [artwork, setArtwork] = useState<Artwork[]>([]);
  const [fileNames, setFileNames] = useState<Record<string, string>>({});
  const [names, setNames] = useState("");
  const [cardName, setCardName] = useState("");
  const [company, setCompany] = useState("");
  const [cardUrl, setCardUrl] = useState("");
  const [buyer, setBuyer] = useState<Buyer>(EMPTY_BUYER);
  const [at, setAt] = useState<StepKey>(initialKind ? "qty" : "what");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<OrderResult, { ok: true }> | null>(null);
  const [pending, start] = useTransition();
  const [consent, setConsent] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const track = useFunnel();

  const who: Who = qty > 1 ? "team" : "me";
  const price = kind ? priceOf(kind, who, qty, false) : null;
  const cards = (price?.cards ?? 0) > 0;
  const team = qty > 1;
  const namesNeeded = team && kind !== "card";

  const steps = useMemo<StepKey[]>(() => {
    const s: StepKey[] = ["what", "qty"];
    if (kind && kind !== "profile") s.push("design");
    s.push("details", "review");
    return s;
  }, [kind]);
  const idx = Math.max(0, steps.indexOf(at));

  // Count each step once per visit, so the admin page can show where people stop
  const seen = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (seen.current.has(at)) return;
    seen.current.add(at);
    track(at);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps

  const setFile = (setter: (path: string) => void) => (path: string, name: string) => {
    setter(path);
    if (path) setFileNames((m) => ({ ...m, [path]: name }));
  };

  function check(step: StepKey): string | null {
    if (step === "what" && !kind) return "Choose what you'd like to order.";
    if (step === "qty" && (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY))
      return `Choose a number between 1 and ${MAX_QTY}. For more than ${MAX_QTY}, get in touch for a quote.`;
    if (step === "details") {
      if (buyer.customer_name.trim().length < 2) return "Add your name.";
      if (!validEmail(buyer.email)) return "Enter a valid email address, like name@example.com.";
      if (buyer.phone.trim() && !validPhone(buyer.phone)) return "Check the phone number. UK numbers have 11 digits, like 07700 900123.";
      if (namesNeeded) {
        const n = nameLines(names).length;
        if (n !== qty) return `Add ${qty} names, one per line. You've added ${n}.`;
      }
      if (kind === "card" && !looksLikeUrl(cardUrl)) return "Add the web address the cards should open, like yourwebsite.com.";
      if (cards) {
        if (buyer.address_line1.trim().length < 3) return "Add the first line of the delivery address.";
        if (!validTown(buyer.city)) return "Add the town or city, using letters only.";
        if (!ukPostcode(buyer.postcode)) return "Enter a full UK postcode, like N16 5AA.";
      }
    }
    return null;
  }

  function go(to: StepKey) {
    setError(null);
    setAt(to);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }
  function next() {
    const problem = check(at);
    if (problem) return setError(problem);
    if (at === "details" && cards) {
      const pc = ukPostcode(buyer.postcode);
      if (pc) setBuyer((b) => ({ ...b, postcode: pc }));
    }
    go(steps[idx + 1]);
  }
  function back() {
    go(steps[Math.max(0, idx - 1)]);
  }

  /** One set of details per card/profile, built from the names given. */
  function people(): Person[] {
    const list = team ? nameLines(names) : [(cardName || buyer.customer_name).trim()];
    return Array.from({ length: price?.sets ?? 1 }, (_, i) => {
      const full = (list[i] ?? "").trim();
      const [first, ...rest] = full.split(/\s+/);
      const p: Person = {};
      if (kind !== "card" && first) {
        p.first_name = first;
        if (rest.length) p.last_name = rest.join(" ");
        if (company.trim()) p.company = company.trim();
      }
      if (cards) {
        if (full) p.card_name = full;
        if (company.trim()) p.card_company = company.trim();
      }
      if (kind === "card") p.card_url = cardUrl.trim();
      return p;
    });
  }

  function submit() {
    for (const s of steps) {
      const problem = check(s);
      if (problem) {
        go(s);
        return setError(problem);
      }
    }
    setError(null);
    start(async () => {
      const r = await placeOrder({
        kind: kind!, who, quantity: qty, same_info: false,
        branding: cards ? branding : {},
        people: people(),
        artwork_paths: cards ? artwork.map((a) => a.path) : [],
        ...buyer,
        postcode: cards ? ukPostcode(buyer.postcode) ?? buyer.postcode : "",
        marketing_consent: consent,
      });
      if (!r.ok) return setError(r.error);
      track("placed");
      if (r.payUrl) {
        track("to_stripe");
        window.location.href = r.payUrl;
        return;
      }
      setResult(r);
      top.current?.scrollIntoView({ block: "start" });
    });
  }

  if (result) return <Done result={result} />;

  const noun = kind === "profile" ? "profiles" : "cards";

  return (
    <div className="quiz" ref={top}>
      <div className="quiz-progress" aria-label={`Step ${idx + 1} of ${steps.length}`}>
        <div className="row between">
          <span className="eyebrow-sm">{STEP_LABEL[at]}</span>
          <span className="muted">Step {idx + 1} of {steps.length}</span>
        </div>
        <div className="bar"><span style={{ width: `${((idx + 1) / steps.length) * 100}%` }} /></div>
      </div>

      <div className="quiz-step" key={at}>
        {at === "what" && (
          <>
            <h1>What would you like to order?</h1>
            <fieldset>
              <legend className="sr-only">What would you like to order?</legend>
              <div className="choices one-col">
                {(Object.keys(KINDS) as Kind[]).map((k) => (
                  <Choice key={k} name="kind" value={k} checked={kind === k} onChange={() => setKind(k)}>
                    <span className="row between"><b>{KINDS[k].label}</b><b className="price">{KINDS[k].price}</b></span>
                    <span>{KINDS[k].hint}</span>
                  </Choice>
                ))}
              </div>
            </fieldset>
            <p className="muted small">Free UK delivery on all cards. Ordering for your team? Choose how many on the next step.</p>
          </>
        )}

        {at === "qty" && (
          <>
            <h1>How many {noun}?</h1>
            <p className="muted">
              {kind === "card" ? "One card each, or spares." : kind === "profile" ? "One profile for each person." : "Each person gets their own card and profile."}
            </p>
            <fieldset>
              <legend className="sr-only">How many {noun}?</legend>
              <div className="choices count">
                {["1", "2", "3", "4", "5+"].map((c) => (
                  <Choice key={c} name="qty" value={c} checked={qtyChoice === c} onChange={() => { setQtyChoice(c); setQty(c === "5+" ? Math.max(qty, 5) : Number(c)); }}>
                    <b>{c}</b>
                  </Choice>
                ))}
              </div>
            </fieldset>
            {qtyChoice === "5+" ? (
              <label htmlFor="o-qty">
                Exactly how many? <small>5 to {MAX_QTY}</small>
                <input id="o-qty" type="number" inputMode="numeric" min={5} max={MAX_QTY} value={qty || ""} onChange={(e) => setQty(Math.floor(Number(e.target.value)))} />
              </label>
            ) : null}
          </>
        )}

        {at === "design" && (
          <>
            <h1>Your card design.</h1>
            <p className="muted">Every card starts blank and white, ready for your image or brand. Upload your favourite photo, artwork or logo, or leave it to us and we&apos;ll design it for you.</p>
            <div className="blank-card" aria-hidden="true"><span>Your design here</span></div>
            <ArtworkUpload files={artwork} onChange={setArtwork} label="Your image or design" />
            <FileField
              label="Logo"
              hint="PNG, JPG or PDF. A transparent PNG or a PDF prints best."
              imagesOnly={false}
              checkPrint
              value={branding.logo_path}
              name={branding.logo_path ? fileNames[branding.logo_path] : ""}
              onChange={setFile((p) => setBranding((b) => ({ ...b, logo_path: p })))}
            />
            <Field label="Card colours" optional value={branding.card_colours} max={200} placeholder="e.g. green and white, #01574b" onChange={(v) => setBranding((b) => ({ ...b, card_colours: v }))} />
            <label htmlFor="o-design-notes">
              Anything else? <small>Optional</small>
              <textarea id="o-design-notes" maxLength={1000} value={branding.design_notes ?? ""} onChange={(e) => setBranding((b) => ({ ...b, design_notes: e.target.value }))} />
            </label>
          </>
        )}

        {at === "details" && (
          <>
            <h1>Your details.</h1>
            <p className="muted">For your order confirmation{cards ? " and delivery" : ""}.</p>
            <Field label="Your name" value={buyer.customer_name} max={120} autoComplete="name" onChange={(v) => setBuyer((b) => ({ ...b, customer_name: v }))} />
            <div className="grid-2">
              <Field label="Email" type="email" value={buyer.email} max={254} autoComplete="email" onChange={(v) => setBuyer((b) => ({ ...b, email: v }))} />
              <Field label="Phone" optional type="tel" value={buyer.phone} max={20} autoComplete="tel" placeholder="07700 900123" onChange={(v) => setBuyer((b) => ({ ...b, phone: v }))} />
            </div>

            {cards || kind !== "card" ? (
              <Field label="Company name" optional value={company} max={120} autoComplete="organization"
                hint={cards ? "Printed on the card" : undefined} onChange={setCompany} />
            ) : null}

            {team ? (
              <label htmlFor="o-names">
                {namesNeeded ? `Names for each person (${qty})` : "Names to print on the cards"} {namesNeeded ? null : <small>Optional</small>}
                <small className="hint">One per line. {namesNeeded ? "Everyone sets up the rest of their profile after checkout." : ""}</small>
                <textarea id="o-names" rows={Math.min(Math.max(qty, 3), 8)} maxLength={4000} value={names} onChange={(e) => setNames(e.target.value)}
                  placeholder={"Alex Smith\nSam Jones"} />
              </label>
            ) : cards ? (
              <Field label="Name on the card" optional value={cardName} max={120} placeholder={buyer.customer_name || "Your name"}
                hint="Leave blank to use your name" onChange={setCardName} />
            ) : null}

            {kind === "card" ? (
              <Field label="Cards open this link" type="url" value={cardUrl} max={500} placeholder="yourwebsite.com"
                hint="Your website, booking page or Google review link. You can change it any time." onChange={setCardUrl} />
            ) : null}

            {cards ? (
              <fieldset className="address">
                <legend>Delivery address <small>Free UK delivery</small></legend>
                <Field label="Address line 1" value={buyer.address_line1} max={200} autoComplete="address-line1" onChange={(v) => setBuyer((b) => ({ ...b, address_line1: v }))} />
                <Field label="Address line 2" optional value={buyer.address_line2} max={200} autoComplete="address-line2" onChange={(v) => setBuyer((b) => ({ ...b, address_line2: v }))} />
                <div className="grid-2">
                  <Field label="Town or city" value={buyer.city} max={100} autoComplete="address-level2" onChange={(v) => setBuyer((b) => ({ ...b, city: v }))} />
                  <Field label="Postcode" value={buyer.postcode} max={8} autoComplete="postal-code" placeholder="N16 5AA"
                    onChange={(v) => setBuyer((b) => ({ ...b, postcode: v.toUpperCase() }))}
                    onBlur={() => setBuyer((b) => ({ ...b, postcode: ukPostcode(b.postcode) ?? b.postcode }))} />
                </div>
              </fieldset>
            ) : null}
          </>
        )}

        {at === "review" && price && (
          <>
            <h1>Check your order.</h1>
            <dl className="summary">
              <Row label="Order" value={`${KINDS[kind!].label} · ${qty} ${qty === 1 ? noun.slice(0, -1) : noun}`} edit={() => go("what")} />
              {cards ? (
                <Row
                  label="Design"
                  value={[branding.logo_path ? "logo" : "", artwork.length ? `${artwork.length} artwork file${artwork.length > 1 ? "s" : ""}` : "", branding.card_colours].filter(Boolean).join(" · ") || "We'll design it for you"}
                  edit={() => go("design")}
                />
              ) : null}
              {team ? <Row label="Names" value={nameLines(names).join(", ")} edit={() => go("details")} /> : null}
              {kind === "card" ? <Row label="Cards open" value={cardUrl} edit={() => go("details")} /> : null}
              <Row label="Contact" value={[buyer.customer_name, company, buyer.email, buyer.phone].filter(Boolean).join(" · ")} edit={() => go("details")} />
              {cards ? <Row label="Delivery" value={[buyer.address_line1, buyer.address_line2, buyer.city, buyer.postcode].filter(Boolean).join(", ")} edit={() => go("details")} /> : null}
            </dl>
            {kind !== "card" ? (
              <p className="notice info">After you pay, sign in with <b>{buyer.email || "your email"}</b> to add photos, links and socials to {team ? "each profile" : "your profile"}.</p>
            ) : null}
          </>
        )}
      </div>

      {price && at !== "what" ? <Summary price={price} final={at === "review"} /> : null}

      {error ? <p className="notice error" role="alert">{error}</p> : null}

      {at === "review" ? (
        <label className="check consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>Keep me updated about Hobble Tap products and offers by email, SMS, phone and WhatsApp. <small>Optional. You can unsubscribe any time.</small></span>
        </label>
      ) : null}

      {at === "review" ? (
        <p className="terms-note">
          Secure payment by Stripe. By placing your order you agree to our <a href="/terms" target="_blank">terms of sale</a>, and
          we use your details as set out in our <a href="/privacy" target="_blank">privacy policy</a>.
        </p>
      ) : null}

      <div className="quiz-nav">
        {idx > 0 ? <button type="button" className="btn quiet" onClick={back} disabled={pending}>Back</button> : <span />}
        {at !== "review" ? (
          <button type="button" className="btn" onClick={next}>Continue</button>
        ) : (
          <button type="button" className="btn" onClick={submit} disabled={pending}>
            {pending ? "Placing order…" : `Pay ${price ? gbp(price.total) : ""} securely`}
          </button>
        )}
      </div>
    </div>
  );
}

function Summary({ price, final }: { price: ReturnType<typeof priceOf>; final: boolean }) {
  return (
    <section className={`order-summary${final ? " final" : ""}`} aria-label="Order summary" aria-live="polite">
      <div className="os-rows">
        {price.cards ? <div className="row between"><span>{price.cards} NFC card{price.cards > 1 ? "s" : ""} × £30</span><span>{gbp(price.cards * 30)}</span></div> : null}
        {price.profiles ? <div className="row between"><span>{price.profiles} digital profile{price.profiles > 1 ? "s" : ""} × £80</span><span>{gbp(price.profiles * 80)}</span></div> : null}
        {final ? <div className="row between muted"><span>Subtotal</span><span>{gbp(price.subtotal)}</span></div> : null}
        {price.cards ? <div className="row between muted"><span>UK delivery</span><span>{price.delivery ? gbp(price.delivery) : "Free"}</span></div> : null}
      </div>
      <div className="row between os-total">
        <b>Total<span className="os-compact"> · {[price.cards ? `${price.cards} card${price.cards > 1 ? "s" : ""}` : "", price.profiles ? `${price.profiles} profile${price.profiles > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}</span></b>
        <b className="price">{gbp(price.total)}</b>
      </div>
    </section>
  );
}

function Field({
  label, value, onChange, optional, type = "text", max, placeholder, autoComplete, hint, onBlur,
}: {
  label: string; value?: string; onChange: (v: string) => void; optional?: boolean; type?: string; max: number;
  placeholder?: string; autoComplete?: string; hint?: string; onBlur?: () => void;
}) {
  const id = `f-${label.replace(/\W+/g, "-").toLowerCase()}-${Math.abs(hash(label + (placeholder ?? "")))}`;
  return (
    <label htmlFor={id}>
      {label} {optional ? <small>Optional</small> : null}
      {hint ? <small className="hint">{hint}</small> : null}
      <input id={id} type={type === "url" ? "text" : type} maxLength={max} value={value ?? ""} placeholder={placeholder} autoComplete={autoComplete}
        inputMode={type === "tel" ? "tel" : type === "email" ? "email" : type === "url" ? "url" : undefined}
        autoCapitalize={type === "url" || type === "email" ? "none" : undefined}
        onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
    </label>
  );
}
function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

// ───────────── small parts ─────────────

function Choice({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: () => void; children: React.ReactNode }) {
  const id = `${name}-${value}`;
  return (
    <label htmlFor={id} className={`choice${checked ? " on" : ""}`}>
      <input id={id} type="radio" name={name} value={value} checked={checked} onChange={onChange} />
      <span className="choice-body">{children}</span>
    </label>
  );
}

function Row({ label, value, edit }: { label: string; value: string; edit: () => void }) {
  return (
    <div className="summary-row">
      <dt>{label}</dt>
      <dd>{value || "—"}</dd>
      <button type="button" className="linkish" onClick={edit} aria-label={`Change ${label.toLowerCase()}`}>Change</button>
    </div>
  );
}

function Done({ result }: { result: Extract<OrderResult, { ok: true }> }) {
  return (
    <div className="quiz">
      <div className="quiz-step stack">
        <span className="pill published" style={{ justifySelf: "start" }}>Order {result.reference}</span>
        <h1>Order received.</h1>
        <p>
          Thanks. Your order is saved. Online payment isn&apos;t available right now, so we&apos;ll email <b>{result.email}</b> a secure
          payment link for <b>{gbp(result.total)}</b>, usually within one working day.
        </p>
        <p className="muted">Keep your reference <b>{result.reference}</b> in case you need to contact us.</p>
        <p><Link className="btn secondary" href="/">Back to Hobble Tap</Link></p>
      </div>
    </div>
  );
}
