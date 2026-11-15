"use client";
import { useActionState } from "react";
import { changePassword, type FormState } from "../actions";
import { SubmitButton } from "@/components/SubmitButton";

export function PasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(changePassword, undefined);
  return (
    <form action={action}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.saved ? <p className="notice ok" role="status">Password updated.</p> : null}
      <label htmlFor="new-password">
        New password <small>At least 8 characters</small>
        <input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </label>
      <SubmitButton pending="Updating…">Update password</SubmitButton>
    </form>
  );
}
