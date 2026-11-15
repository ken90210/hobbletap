import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand-link" href={href} aria-label="Hobble Tap">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hobble-tap-logo-v2.png" alt="" width={115} height={36} />
      <span className="tagline" aria-hidden="true">for a <b>paperless</b>
        <br />
        <b className="soc">society</b></span>
    </Link>
  );
}
