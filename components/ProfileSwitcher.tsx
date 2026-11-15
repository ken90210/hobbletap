"use client";
import { useRouter } from "next/navigation";

export function ProfileSwitcher({
  current,
  profiles,
}: {
  current: string;
  profiles: { id: string; display_name: string; brand: string }[];
}) {
  const router = useRouter();
  return (
    <label style={{ maxWidth: 360 }}>
      Switch profile
      <select value={current} onChange={(e) => router.push(`/dashboard/p/${e.target.value}`)}>
        {profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {p.display_name} — {p.brand === "beepbop" ? "Beep Bop" : "Hobble Tap"}
          </option>
        ))}
      </select>
    </label>
  );
}
