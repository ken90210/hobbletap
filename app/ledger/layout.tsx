import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getUser } from "@/lib/supabase/server";
import "./ledger.css";

export const metadata: Metadata = {
  title: "Partner ledger",
  robots: { index: false, follow: false },
};

// Signed-in pages are always rendered per request, so the build never needs the Supabase keys.
export const dynamic = "force-dynamic";

export default async function LedgerLayout({ children }: { children: React.ReactNode }) {
  const { user } = await getUser();
  if (!user) redirect("/login?next=/ledger");
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo href="/ledger" />
          <nav className="row" aria-label="Account">
            <Link href="/ledger">Ledger</Link>
            <Link href="/dashboard">My profiles</Link>
            <form action="/auth/signout" method="post" style={{ display: "inline" }}>
              <button className="linkish" type="submit">Log out</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="wrap ledger">{children}</main>
    </>
  );
}
