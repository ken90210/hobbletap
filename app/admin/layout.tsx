import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/admin");
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) notFound();
  return (
    <>
      <header className="app-header admin-header">
        <div className="wrap">
          <Logo href="/admin" />
          <nav className="row app-nav" aria-label="Admin">
            <Link href="/admin">Overview</Link>
            <Link href="/admin/orders">Orders</Link>
            <Link href="/admin/funnel">Funnel</Link>
            <Link href="/admin/enquiries">Enquiries</Link>
            <Link href="/admin/cards">Cards</Link>
            <Link href="/admin/places">Places</Link>
            <Link href="/admin/profiles">Profiles</Link>
            <Link href="/dashboard" className="muted">My account</Link>
          </nav>
        </div>
      </header>
      <main className="wrap wide">{children}</main>
    </>
  );
}
