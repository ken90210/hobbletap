"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { logIn, signUp, resetPassword, type AuthState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<AuthState, FormData>(logIn, undefined);
  const [reset, resetAction] = useActionState<AuthState, FormData>(resetPassword, undefined);
  const [showReset, setShowReset] = useState(false);

  if (showReset) {
    return (
      <form action={resetAction}>
        {reset?.sent ? (
          <p className="notice ok">If {reset.sent} has an account, a reset link is on its way.</p>
        ) : null}
        {reset?.error ? <p className="notice error" role="alert">{reset.error}</p> : null}
        <label htmlFor="reset-email">
          Email
          <input id="reset-email" name="email" type="email" autoComplete="email" required />
        </label>
        <SubmitButton pending="Sending…">Send reset link</SubmitButton>
        <button type="button" className="linkish" onClick={() => setShowReset(false)}>Back to log in</button>
      </form>
    );
  }

  return (
    <form action={action}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <input type="hidden" name="next" value={next ?? "/dashboard"} />
      <label htmlFor="login-email">
        Email
        <input id="login-email" name="email" type="email" autoComplete="email" required />
      </label>
      <label htmlFor="login-password">
        Password
        <input id="login-password" name="password" type="password" autoComplete="current-password" required />
      </label>
      <SubmitButton pending="Logging in…">Log in</SubmitButton>
      <div className="row between">
        <button type="button" className="linkish" onClick={() => setShowReset(true)}>Forgot password?</button>
        <Link href="/signup">Create an account</Link>
      </div>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState<AuthState, FormData>(signUp, undefined);
  if (state?.sent) {
    return (
      <div className="stack">
        <p className="notice ok">
          Check your inbox. We&apos;ve sent a confirmation link to <b>{state.sent}</b>. Open it on this device to finish signing up.
        </p>
        <p className="muted">No email after a few minutes? Check your spam folder.</p>
      </div>
    );
  }
  return (
    <form action={action}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <label htmlFor="signup-email">
        Email
        <input id="signup-email" name="email" type="email" autoComplete="email" required />
      </label>
      <label htmlFor="signup-password">
        Password <small>At least 8 characters</small>
        <input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="check consent">
        <input type="checkbox" name="marketing_consent" value="yes" />
        <span>Keep me updated about Hobble Tap products and offers by email, SMS, phone and WhatsApp. <small>Optional. You can unsubscribe any time.</small></span>
      </label>
      <SubmitButton pending="Creating account…">Create account</SubmitButton>
      <p className="terms-note">
        By creating an account you agree to our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.
      </p>
      <p className="muted">
        One account holds all your profiles: business, personal and more. Already have one? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
