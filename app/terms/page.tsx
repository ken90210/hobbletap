import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/LegalShell";

export const metadata: Metadata = {
  title: "Terms of sale",
  description: "The terms that apply when you order Hobble Tap NFC cards and digital profiles.",
};

export default function TermsPage() {
  return (
    <LegalShell title="Terms of sale" updated="1 November 2026">
      <section>
        <p>
          These terms apply when you order NFC smart cards or digital profiles from Hobble Tap (&ldquo;we&rdquo;, &ldquo;us&rdquo;)
          through hobbletap.com. Please read them before you order. If you&apos;re buying as a consumer, nothing here affects
          your legal rights.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Email <a href="mailto:hellopaperlesssociety@gmail.com">hellopaperlesssociety@gmail.com</a> or call{" "}
          <a href="tel:+447725448918">+44 7725 448918</a>.
        </p>
      </section>

      <section>
        <h2>What you can buy</h2>
        <ul>
          <li><b>NFC smart card</b> (£30): a card custom-printed with your design that opens the web address you choose.</li>
          <li><b>Digital profile</b> (£80): your own profile page, hosted by us, which you fill in from your account with your contact details, links, photo and branding, plus a Save contact button.</li>
          <li><b>Smart card + digital profile</b> (£110): a custom card that opens your own digital profile.</li>
          <li><b>Free profile</b> (£0): a profile you create and manage yourself, with no card.</li>
        </ul>
        <p>
          Team orders are priced per card and per profile. Prices are in pounds sterling, are one-off, and are shown at checkout before
          you pay. There&apos;s no monthly subscription.
        </p>
      </section>

      <section>
        <h2>How your order works</h2>
        <ol>
          <li>You choose what you&apos;d like and how many, send us your card design (logo, colours or artwork) and give a delivery address for cards.</li>
          <li>You pay securely through Stripe. If online payment isn&apos;t available, we&apos;ll email you a secure payment link.</li>
          <li>Our contract starts when we confirm your order by email after payment.</li>
          <li>We design and print your cards using what you sent, and contact you if we need anything. You set up your profiles from your account, and we&apos;re happy to help.</li>
          <li>We print and post your cards. You can follow your order&apos;s progress from your account.</li>
        </ol>
        <p>
          If we can&apos;t accept an order, for example because the content breaks these terms, we&apos;ll tell you and refund anything
          you&apos;ve paid.
        </p>
      </section>

      <section>
        <h2>Your content and artwork</h2>
        <p>
          You&apos;re responsible for the details, logos, photos and artwork you send us. Please only send material you own or have
          permission to use. We won&apos;t print or publish anything unlawful, misleading, offensive or that infringes someone
          else&apos;s rights, and we may remove such content from profiles.
        </p>
      </section>

      <section>
        <h2>Delivery</h2>
        <p>
          Delivery within the UK is free. We&apos;ll keep you updated as your order is made and posted. If your cards haven&apos;t arrived
          when expected, please contact us.
        </p>
      </section>

      <section>
        <h2>Cancelling and refunds</h2>
        <ul>
          <li>
            <b>Before we start making your order</b>, you can cancel and we&apos;ll refund you in full.
          </li>
          <li>
            <b>Cards</b> are made to your own design, so the 14-day right to change your mind doesn&apos;t apply once we&apos;ve started
            making them.
          </li>
          <li>
            <b>Digital profiles</b>: you can cancel within 14 days of ordering. If you asked us to start setting it up during that
            time, we may keep a fair amount for the work already done.
          </li>
          <li>
            <b>Faulty or not as described</b>: if a card doesn&apos;t work or isn&apos;t what you ordered, tell us and we&apos;ll put it right
            with a replacement or a refund, in line with your rights under the Consumer Rights Act 2015.
          </li>
        </ul>
        <p>Refunds go back to the payment method you used.</p>
      </section>

      <section>
        <h2>Your profile and card links</h2>
        <p>
          Paid and free profiles are hosted by us at no ongoing cost while Hobble Tap runs the service. You can change your
          profile, and where your card points, at any time from your account. If we ever have to close the service, we&apos;ll give
          you reasonable notice. We aim to keep profiles available at all times, but can&apos;t promise there will never be
          interruptions, for example during maintenance.
        </p>
        <p>
          Cards work with most modern phones that support NFC. Every profile also has a link and QR code, so it can be shared with
          phones that can&apos;t read the card.
        </p>
      </section>

      <section>
        <h2>Our responsibility to you</h2>
        <p>
          If we break these terms, we&apos;re responsible for loss or damage you suffer that was a foreseeable result of that, up to the
          amount you paid for the order. We don&apos;t limit our responsibility where it would be unlawful to do so, such as for death or
          personal injury caused by our negligence, or for fraud. If you&apos;re buying for a business, we&apos;re not responsible for loss
          of profit, business or opportunity.
        </p>
      </section>

      <section>
        <h2>Complaints and the law</h2>
        <p>
          If something isn&apos;t right, please contact us first and we&apos;ll do our best to sort it out. These terms are governed by the
          law of England and Wales. If you live elsewhere in the UK, you can also bring a claim in your local courts.
        </p>
        <p>
          How we use your personal information is explained in our <Link href="/privacy">privacy policy</Link>.
        </p>
      </section>
    </LegalShell>
  );
}
