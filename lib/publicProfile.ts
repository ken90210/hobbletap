import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/public";
import type { PublicProfile } from "@/lib/profiles";

/** Loads a published profile through get_public_profile(): visible fields only. */
export const getPublicProfile = cache(async (slug: string): Promise<PublicProfile | null> => {
  if (!/^[a-z0-9-]{3,40}$/i.test(slug)) return null;
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("get_public_profile", { p_slug: slug.toLowerCase() });
  if (error) {
    console.error(error);
    return null;
  }
  return (data as PublicProfile | null) ?? null;
});

export function whatsappLink(phone: string) {
  let digits = phone.replace(/[^0-9+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `44${digits.slice(1)}`; // assume UK
  return `https://wa.me/${digits}`;
}
