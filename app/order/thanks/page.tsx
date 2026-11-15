import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { createPublicClient } from "@/lib/supabase/public";
import { getCheckout, stripeReady } from "@/lib/stripe";
import { RetryPay } from "./RetryPay";
import "../order.css";

export const metadata: Metadata = { title: "Thank you", robots: { index: false } };
export const dynamic = "force-dynamic";

type State = "paid" | "pending" | "cancelled" | "unknown";

async function confirm(ref: string, sessionId: string): Promise<State> {
  if (!stripeReady() || !process.env.ORDER_PAYMENT_SECRET) return "unknown";
  try {
    const s = await getCheckout(sessionId);
    if (s.client_reference_id !== ref || s.currency !== "gbp" || s.amount_total == null) return "unknown";
    if (s.payment_status !== "paid") return "pending";
    const { data, error } = await createPublicClient().rpc("mark_order_paid", {
      p_ref: ref, p_session: s.id, p_amount_pence: s.amount_total, p_secret: process.env.ORDER_PAYMENT_SECRET,
    });
    if (error) console.error(error);
    if (data) await createPublicClient().rpc("log_funnel_event", { p_session: ref, p_event: "paid" }); // anonymous funnel count
    return data ? "paid" : "unknown";
  } catch {
    return "unknown";
  }
}

export default async function Thanks({ searchParams }: { searchParams: Promise<{ ref?: string; session_id?: string; cancelled?: string }> }) {
  const { ref: rawRef, session_id, cancelled } = await searchParams;
  const ref = /^PS-[A-F0-9]{6}$/.test(rawRef ?? "") ? rawRef! : "";
  const state: State = cancelled ? "cancelled" : ref && session_id ? await confirm(ref, session_id) : "unknown";

  return (
    <>
      <header className="app-header">
        <div className="wrap"><Logo /></div>
      </header>
      <main className="wrap" style={{ maxWidth: 640 }}>
        <div className="quiz">
          <div className="quiz-step stack">
            {ref ? <span className="pill published" style={{ justifySelf: "start" }}>Order {ref}</span> : null}
            {state === "paid" ? (
              <>
                <h1>Thank you. You&apos;re all set.</h1>
                <p>Your payment went through and your order is in. Stripe has emailed you a receipt.</p>
                <ol className="next-steps">
                  <li><b>Set up your profile.</b> If you ordered one, <Link href="/signup">create your account</Link> (or <Link href="/login">log in</Link>) with the email you ordered with, then add your photo, links and socials.</li>
                  <li><b>We design and print your cards</b> if you ordered any, and email you if we need anything.</li>
                  <li><b>We post them free</b> in the UK. When they arrive, connect each card to a profile from <b>Cards</b> in your account.</li>
                </ol>
                <p className="muted">Questions? Email <a href="mailto:hellopaperlesssociety@gmail.com">hellopaperlesssociety@gmail.com</a> with your reference {ref}.</p>
              </>
            ) : state === "cancelled" ? (
              <>
                <h1>Payment not finished.</h1>
                <p>Your order {ref} is saved, but it hasn&apos;t been paid yet. You can pay now, or we&apos;ll email you a payment link.</p>
                {ref ? <RetryPay reference={ref} /> : null}
              </>
            ) : state === "pending" ? (
              <>
                <h1>Payment processing.</h1>
                <p>Stripe is still confirming your payment. You&apos;ll get a receipt by email as soon as it goes through.</p>
              </>
            ) : (
              <>
                <h1>Thank you.</h1>
                <p>Your order {ref ? <b>{ref}</b> : null} is with us. If you paid, Stripe will email your receipt. If anything&apos;s unclear, email <a href="mailto:hellopaperlesssociety@gmail.com">hellopaperlesssociety@gmail.com</a>.</p>
              </>
            )}
            <p><Link className="btn secondary" href="/">Back to Hobble Tap</Link></p>
          </div>
        </div>
      </main>
    </>
  );
}
