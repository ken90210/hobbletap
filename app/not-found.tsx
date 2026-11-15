import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="wrap" style={{ maxWidth: 460, paddingBlock: 56 }}>
      <div className="stack">
        <Logo />
        <h1>Page not found</h1>
        <p>This profile may be unpublished, renamed or deleted. If someone shared it with you, ask them for an updated link.</p>
        <p><Link className="btn" href="/">Go to Hobble Tap</Link></p>
      </div>
    </main>
  );
}
