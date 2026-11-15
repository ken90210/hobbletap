import type { Metadata } from "next";
import { AuthShell } from "../auth/AuthShell";
import { SignupForm } from "../auth/AuthForms";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" intro="Free to start. Add a business profile, a Beep Bop personal profile, or both.">
      <SignupForm />
    </AuthShell>
  );
}
