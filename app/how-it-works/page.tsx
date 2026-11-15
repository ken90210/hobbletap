import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ClassicLanding } from "@/components/ClassicLanding";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Hobble Tap NFC smart cards and digital profiles work, what's included and how to order.",
};

export default function HowItWorksPage() {
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo />
          <nav className="row" aria-label="How it works">
            <Link className="btn quiet" href="/contact">Contact</Link>
            <Link className="btn" href="/order">Order Now</Link>
          </nav>
        </div>
      </header>
      <ClassicLanding />
      <footer className="hiw-foot">
        <div className="wrap row between">
          <span className="muted">© 2026 Hobble Tap</span>
          <span className="row">
            <Link href="/">Home</Link>
            <Link href="/contact?type=quote">Get a quote</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </span>
        </div>
      </footer>
    </>
  );
}
