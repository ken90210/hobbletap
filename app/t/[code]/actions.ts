"use server";
import { createPublicClient } from "@/lib/supabase/public";

export type FinderState = { ok?: boolean; error?: string } | undefined;

export async function reportSighting(_: FinderState, formData: FormData): Promise<FinderState> {
  const code = String(formData.get("code") ?? "").toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return { error: "Something went wrong." };
  const num = (k: string, lim: number) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) && Math.abs(v) <= lim && String(formData.get(k) ?? "") !== "" ? v : null;
  };
  const { data, error } = await createPublicClient().rpc("report_sighting", {
    p_code: code,
    p_lat: num("lat", 90),
    p_lng: num("lng", 180),
    p_message: String(formData.get("message") ?? "").slice(0, 500),
    p_contact: String(formData.get("contact") ?? "").slice(0, 120),
  });
  if (error || !data) return { error: "That didn't send. Please try again." };
  return { ok: true };
}
