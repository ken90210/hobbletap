import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { OrderQuiz } from "./OrderQuiz";
import { kindFromPackage } from "@/lib/order";
import "./order.css";

export const metadata: Metadata = { title: "Order your smart card" };

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ package?: string }> }) {
  const { package: p } = await searchParams;
  return (
    <>
      <header className="app-header">
        <div className="wrap">
          <Logo />
          <a href="/contact" className="muted">Questions? Get in touch</a>
        </div>
      </header>
      <main className="wrap" style={{ maxWidth: 640 }}>
        <OrderQuiz initialKind={kindFromPackage(p)} />
      </main>
    </>
  );
}
