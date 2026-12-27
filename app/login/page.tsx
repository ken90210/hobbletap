import type { Metadata } from "next";
import { AuthShell } from "../auth/AuthShell";
import { LoginForm } from "../auth/AuthForms";

export const metadata: Metadata = { title: "Log in" };

const MESSAGES: Record<string, string> = {
  confirmed: "Your email is confirmed. Log in to continue.",
  signedout: "You've been logged out.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; message?: string }> }) {
  const { next, message } = await searchParams;
  return (
    <AuthShell title="Log in" intro="Manage your profiles, links and stickers.">
      <div className="stack">
        {message && MESSAGES[message] ? <p className="notice info">{MESSAGES[message]}</p> : null}
        <LoginForm next={next} />
      </div>
    </AuthShell>
  );
}
