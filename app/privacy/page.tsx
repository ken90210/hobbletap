import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/LegalShell";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Hobble Tap collects, uses and protects your personal information.",
};

export default function PrivacyPage() {
  return (
    <LegalShell title="Privacy policy" updated="27 December 2026">
      <section>
        <p>
          This policy explains what personal information Hobble Tap (&ldquo;we&rdquo;, &ldquo;us&rdquo;) collects when you use
          hobbletap.com, our NFC stickers, cards and digital profiles, why we use it, who we share it with and the choices you have.
          We are a UK business and we handle personal information in line with UK data protection law (the UK GDPR and the Data
          Protection Act 2018).
        </p>
      </section>

      <section>
        <h2>Who we are and how to contact us</h2>
        <p>
          Hobble Tap is responsible for your personal information. For any privacy question or request, email{" "}
          <a href="mailto:hellopaperlesssociety@gmail.com">hellopaperlesssociety@gmail.com</a> or call{" "}
          <a href="tel:+447725448918">+44 7725 448918</a>.
        </p>
      </section>

      <section>
        <h2>What we collect</h2>
        <ul>
          <li><b>Your account:</b> your email address and a password (stored securely by our sign-in provider; we can&apos;t see it).</li>
          <li><b>Your profiles:</b> what you choose to add, such as your name, job title, company, photo, logo, phone, email, website, social links, buttons and bio, plus your visibility settings.</li>
          <li><b>Orders:</b> your name, email, phone, delivery address, what you ordered, the details and artwork you send for your card and profile, and the status of your order and payment.</li>
          <li><b>Payments:</b> handled by Stripe. We receive confirmation that you&apos;ve paid, but we never see or store your full card details.</li>
          <li><b>Enquiries:</b> what you send through our contact, free sticker, quote and free paper audit forms (name, email, your business and area if you ask for a sticker, and optionally phone, company and your message).</li>
          <li><b>Profile activity:</b> counts of profile views, sticker and card taps, QR scans, contact saves and link clicks, so profile owners can see their totals. We don&apos;t record visitors&apos; IP addresses or identities with these counts.</li>
          <li><b>Order form progress:</b> anonymous counts of how many visits reach the homepage and each step of the order form, so we can see where it&apos;s confusing. Each visit gets a random code made fresh in the page. We don&apos;t use cookies or store anything on your device for this, we don&apos;t link it to you or your order details, and we delete the counts after 90 days.</li>
          <li><b>Leads:</b> if you fill in the &ldquo;Share your details&rdquo; form on someone&apos;s profile, we pass your name, contact details and message to that profile&apos;s owner.</li>
          <li><b>Lost-item tags:</b> if you report a found item, we pass your message and contact details to its owner, and your location only if you choose to share it.</li>
          <li><b>Sticker and card links:</b> the code of each one, the profile or item it opens, and how many times it has been tapped.</li>
        </ul>
      </section>

      <section>
        <h2>Why we use it, and our lawful basis</h2>
        <ul>
          <li><b>To provide what you ask for</b> (contract): creating your account and profiles, making and posting your cards, taking payment, and supporting you.</li>
          <li><b>To reply to you</b> (legitimate interests): answering enquiries, quotes and paper audit requests.</li>
          <li><b>To run, improve and protect the service</b> (legitimate interests): keeping the site secure, preventing misuse, showing profile owners their activity totals, and seeing where people get stuck in the order form.</li>
          <li><b>To meet the law</b> (legal obligation): keeping order and payment records for tax and accounting.</li>
        </ul>
        <p>We don&apos;t sell your personal information and we don&apos;t use it for advertising.</p>
      </section>

      <section>
        <h2>Public profiles</h2>
        <p>
          Anything you publish on a profile can be seen by anyone with the link, QR code, sticker or card. You decide what to show, can hide
          individual details, and can unpublish or delete a profile at any time from your dashboard.
        </p>
      </section>

      <section>
        <h2>Who we share it with</h2>
        <p>We use trusted service providers who process information for us under contract:</p>
        <ul>
          <li><b>Supabase</b> stores our database, sign-ins and uploaded files (in the European Union).</li>
          <li><b>Vercel</b> hosts the website and may process requests in the United States.</li>
          <li><b>Stripe</b> takes card, Apple Pay and Google Pay payments.</li>
          <li><b>Resend</b> sends us an email notice when an order is placed.</li>
          <li><b>Google Fonts</b> supplies the website&apos;s typeface, so your browser contacts Google when pages load.</li>
        </ul>
        <p>
          Where information is processed outside the UK, our providers use legally recognised safeguards, such as the UK
          International Data Transfer Addendum or the UK–US data bridge. We may also share information if the law requires it.
        </p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <ul>
          <li>Account and profile information: while your account is open. Deleting a profile removes it, and its links and activity counts, straight away.</li>
          <li>Orders and payment records: six years, for tax and accounting.</li>
          <li>Enquiries: until we&apos;ve dealt with them and no longer need them. Leads: until the profile owner deletes them, or the profile is deleted.</li>
        </ul>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          We only use the cookies needed to keep you signed in and to keep the site secure. We don&apos;t use advertising or tracking
          cookies.
        </p>
      </section>

      <section>
        <h2>Your rights</h2>
        <p>
          You can ask to see, correct or delete your personal information, to restrict or object to how we use it, or to receive a
          copy to move elsewhere. You can edit or delete most information yourself from your dashboard. To make any request,
          contact us using the details above. We&apos;ll reply within one month.
        </p>
        <p>
          If you&apos;re unhappy with how we&apos;ve handled your information, please tell us first. You also have the right to complain to
          the Information Commissioner&apos;s Office at <a href="https://ico.org.uk" target="_blank" rel="noopener">ico.org.uk</a>.
        </p>
      </section>

      <section>
        <h2>Changes to this policy</h2>
        <p>
          We&apos;ll update this page if how we use personal information changes, and show the date of the latest version at the top.
          See also our <Link href="/terms">terms of sale</Link>.
        </p>
      </section>
    </LegalShell>
  );
}
