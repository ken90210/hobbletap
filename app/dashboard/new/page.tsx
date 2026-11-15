import type { Metadata } from "next";
import Link from "next/link";
import { ProfileForm } from "../ProfileForm";
import { siteOrigin } from "@/lib/site";
import type { Brand } from "@/lib/profiles";

export const metadata: Metadata = { title: "New profile" };

export default async function NewProfile({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const { brand: b } = await searchParams;
  const brand: Brand = b === "beepbop" ? "beepbop" : "paperless";
  const origin = await siteOrigin();
  return (
    <div className="stack" style={{ gap: 22 }}>
      <Link href="/dashboard">← My profiles</Link>
      <div className="page-head">
        <span className={`pill ${brand}`} style={{ justifySelf: "start" }}>{brand === "beepbop" ? "Beep Bop" : "Hobble Tap"}</span>
        <h1>{brand === "beepbop" ? "New personal profile" : "New business profile"}</h1>
        <p>
          {brand === "beepbop"
            ? "Share only what you want with the people you meet. Only your name and link are needed."
            : "Your professional details in one place. Only your name and link are needed to start."}{" "}
          It stays a draft until you publish it.
        </p>
      </div>
      <ProfileForm brand={brand} origin={origin} />
    </div>
  );
}
