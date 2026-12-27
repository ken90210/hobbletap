import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Set up your sticker", robots: { index: false } };

export default async function CardSetup({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const safe = code && /^[A-Z0-9]{6,12}$/.test(code) ? code : null;
  const next = safe ? `/dashboard/cards?code=${safe}` : "/dashboard/cards";
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /></div></header>
      <main className="wrap" style={{ maxWidth: 520 }}>
        <div className="panel stack">
          <h1>This sticker is ready to set up</h1>
          <p>It isn&apos;t linked to a live profile yet. If it&apos;s yours, sign in and connect it in a few seconds.</p>
          {safe ? <p className="muted">Sticker code: <code>{safe}</code></p> : null}
          <div className="row">
            <Link className="btn" href={`/login?next=${encodeURIComponent(next)}`}>Log in to connect</Link>
            <Link className="btn quiet" href={`/signup?next=${encodeURIComponent(next)}`}>Create a free account</Link>
          </div>
        </div>
      </main>
    </>
  );
}
