import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Sticker not found", robots: { index: false } };

export default function CardNotFound() {
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /></div></header>
      <main className="wrap" style={{ maxWidth: 520 }}>
        <div className="panel stack">
          <h1>We don&apos;t recognise this sticker</h1>
          <p>It may have been switched off by its owner. Want one of your own?</p>
          <div className="row">
            <Link className="btn" href="/#sticker">Get your free sticker</Link>
            <Link className="btn quiet" href="/">Home</Link>
          </div>
        </div>
      </main>
    </>
  );
}
