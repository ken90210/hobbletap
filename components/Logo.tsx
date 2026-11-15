import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link className="brand-link" href={href} aria-label="Hobble Tap">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hobble-tap-logo.png" alt="" width={115} height={36} />
    </Link>
  );
}
