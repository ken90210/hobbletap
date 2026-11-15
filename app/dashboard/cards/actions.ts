"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";

export type CardState = { error?: string; ok?: string } | undefined;

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/dashboard/cards");
  return supabase;
}

const uuidOrNull = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^[0-9a-f-]{36}$/i.test(s) ? s : null;
};

export async function createCard(_: CardState, formData: FormData): Promise<CardState> {
  const supabase = await requireUser();
  const { data, error } = await supabase.rpc("create_my_card", { p_label: String(formData.get("label") ?? "") });
  if (error) return { error: /limit/i.test(error.message) ? "You've reached the 50 card limit." : "Couldn't create a card link." };
  revalidatePath("/dashboard/cards");
  return { ok: `New card link made: ${data}` };
}

export async function claimCard(_: CardState, formData: FormData): Promise<CardState> {
  const supabase = await requireUser();
  const code = String(formData.get("code") ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return { error: "Card codes are 8 letters and numbers, printed on the back." };
  const { data, error } = await supabase.rpc("claim_card", { p_code: code });
  if (error || !data) return { error: "That code isn't available. Check it and try again." };
  revalidatePath("/dashboard/cards");
  return { ok: `Card ${code} added. Choose what it opens below.` };
}

export async function assignCard(formData: FormData) {
  const supabase = await requireUser();
  const target = String(formData.get("target") ?? "");
  const [type, id] = target.split(":");
  await supabase.rpc("assign_card", {
    p_code: String(formData.get("code") ?? ""),
    p_profile_id: type === "profile" ? uuidOrNull(id) : null,
    p_item_id: type === "item" ? uuidOrNull(id) : null,
    p_label: String(formData.get("label") ?? ""),
  });
  revalidatePath("/dashboard/cards");
}

export async function releaseCard(formData: FormData) {
  const supabase = await requireUser();
  await supabase.rpc("release_card", { p_code: String(formData.get("code") ?? "") });
  revalidatePath("/dashboard/cards");
}
