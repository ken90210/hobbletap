import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { EnquiryForm } from "@/components/EnquiryForm";

export const metadata: Metadata = { title: "Free paper audit", description: "Find out what your business could stop printing, and what it would save." };

export default function AuditPage() {
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /><Link href="/#sticker" className="muted">Get your free sticker</Link></div></header>
      <main className="wrap" style={{ maxWidth: 720 }}>
        <div className="page-head">
          <h1>Free paper audit</h1>
          <p>Tell us what your business prints. We&apos;ll show you what can go digital (cards, menus, flyers, loyalty cards, forms) and roughly what you&apos;d save. No cost, no obligation.</p>
        </div>
        <div className="panel"><EnquiryForm kind="paper_audit" /></div>
      </main>
    </>
  );
}
