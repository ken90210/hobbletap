import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { EnquiryForm } from "@/components/EnquiryForm";

export const metadata: Metadata = { title: "Contact us" };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const quote = (await searchParams).type === "quote";
  return (
    <>
      <header className="app-header"><div className="wrap"><Logo /></div></header>
      <main className="wrap" style={{ maxWidth: 720 }}>
        <div className="page-head">
          <h1>{quote ? "Get a quote" : "Get in touch"}</h1>
          <p>
            Email <a href="mailto:hellopaperlesssociety@gmail.com">hellopaperlesssociety@gmail.com</a>, call or WhatsApp{" "}
            <a href="tel:+447725448918">+44 7725 448918</a> or{" "}
            <a href="tel:+447873358642">+44 7873 358642</a>, or send a message below.
            {quote ? " Tell us how many cards you need and we'll reply with a price, usually within one working day." : ""}
          </p>
        </div>
        <div className="panel"><EnquiryForm kind={quote ? "team_quote" : "contact"} /></div>
      </main>
    </>
  );
}
