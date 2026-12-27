import Link from "next/link";
import { Logo } from "@/components/Logo";

/** Shared layout for the privacy policy and terms of sale. */
export function LegalShell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo />
          <nav className="row" aria-label="Legal">
            <Link className="btn quiet" href="/contact">Contact</Link>
            <Link className="btn" href="/#sticker">Get your free sticker</Link>
          </nav>
        </div>
      </header>
      <main className="wrap legal" style={{ maxWidth: 760 }}>
        <div className="page-head">
          <h1>{title}</h1>
          <p className="muted">Last updated {updated}</p>
        </div>
        {children}
      </main>
      <footer className="hiw-foot">
        <div className="wrap row between">
          <span className="muted">© 2026 Hobble Tap</span>
          <span className="row">
            <Link href="/">Home</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/contact">Contact</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
