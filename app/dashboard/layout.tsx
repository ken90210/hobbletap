import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getUser } from "@/lib/supabase/server";

// Signed-in pages are always rendered per request, so the build never needs the Supabase keys.
export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  const { data: isAdmin } = await supabase.rpc("is_admin");
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo href="/dashboard" />
          <nav className="row app-nav" aria-label="Account">
            <Link href="/dashboard">Profiles</Link>
            <Link href="/dashboard/cards">Stickers</Link>
            <Link href="/dashboard/family">Family</Link>
            <Link href="/dashboard/orders">Orders</Link>
            <Link href="/dashboard/account">Account</Link>
            {isAdmin ? <Link href="/admin" className="admin-link">Admin</Link> : null}
            <form action="/auth/signout" method="post" style={{ display: "inline" }}>
              <button className="linkish" type="submit">Log out</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="wrap">{children}</main>
    </>
  );
}
