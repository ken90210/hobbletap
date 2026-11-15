"use server";
import { createPublicClient } from "@/lib/supabase/public";

export type LeadState = { ok?: boolean; error?: string } | undefined;

export async function submitLead(_: LeadState, formData: FormData): Promise<LeadState> {
  const slug = String(formData.get("slug") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  if (String(formData.get("website_url") ?? "")) return { ok: true }; // spam trap
  if (!name) return { error: "Add your name." };
  if (!email && !phone) return { error: "Add an email or phone number so they can reach you." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "That email doesn't look right." };
  if (phone && !/^\+?[0-9 ()-]{6,30}$/.test(phone)) return { error: "That phone number doesn't look right." };
  const supabase = createPublicClient();
  const { data, error } = await supabase.rpc("submit_lead", {
    p_slug: slug,
    p_name: name.slice(0, 120),
    p_email: email,
    p_phone: phone,
    p_message: message.slice(0, 1000),
  });
  if (error || !data) return { error: "That didn't send. Please try again." };
  return { ok: true };
}
