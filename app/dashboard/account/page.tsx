import type { Metadata } from "next";
import { getUser } from "@/lib/supabase/server";
import { PasswordForm } from "./PasswordForm";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const { user } = await getUser();
  return (
    <div className="stack" style={{ gap: 22, maxWidth: 480 }}>
      <div className="page-head">
        <h1>Account</h1>
        <p>Signed in as <b>{user?.email}</b>. This one login manages all your profiles.</p>
      </div>
      <section className="panel">
        <h2>Change password</h2>
        <PasswordForm />
      </section>
    </div>
  );
}
