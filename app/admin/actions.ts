"use server";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { FieldError, httpsUrl, slugify, text } from "@/lib/profiles";

async function requireAdmin() {
  const { supabase, user } = await getUser();
  if (!user) notFound();
  const { data } = await supabase.rpc("is_admin");
  if (!data) notFound();
  return supabase;
}

const ORDER_STATUSES = ["submitted", "awaiting_payment", "paid", "in_production", "shipped", "delivered", "cancelled"];
const ENQUIRY_STATUSES = ["new", "in_progress", "done"];
const CATEGORIES = ["landmark", "station", "park", "bench", "museum", "food", "other"];

export async function setOrderStatus(formData: FormData) {
  const supabase = await requireAdmin();
  const status = String(formData.get("status"));
  if (!ORDER_STATUSES.includes(status)) return;
  await supabase.from("orders").update({ status }).eq("reference", String(formData.get("reference")));
  revalidatePath("/admin", "layout");
}

export async function setEnquiryStatus(formData: FormData) {
  const supabase = await requireAdmin();
  const status = String(formData.get("status"));
  if (!ENQUIRY_STATUSES.includes(status)) return;
  await supabase.from("enquiries").update({ status }).eq("id", String(formData.get("id")));
  revalidatePath("/admin", "layout");
}

export type AdminState = { error?: string; ok?: string; codes?: string[] } | undefined;

export async function makeCards(_: AdminState, formData: FormData): Promise<AdminState> {
  const supabase = await requireAdmin();
  const count = Number(formData.get("count"));
  if (!Number.isInteger(count) || count < 1 || count > 500) return { error: "Choose between 1 and 500 cards." };
  const place = String(formData.get("place_id") ?? "");
  const { data, error } = await supabase.rpc("admin_create_cards", {
    p_count: count,
    p_place_id: /^[0-9a-f-]{36}$/i.test(place) ? place : null,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin/cards");
  return { ok: `${count} card codes made.`, codes: (data ?? []) as string[] };
}

export async function toggleCard(formData: FormData) {
  const supabase = await requireAdmin();
  await supabase.from("cards").update({ is_active: formData.get("active") === "1" }).eq("code", String(formData.get("code")));
  revalidatePath("/admin/cards");
}

export async function savePlace(_: AdminState, formData: FormData): Promise<AdminState> {
  const supabase = await requireAdmin();
  try {
    const name = text(formData.get("name"), "Name", 80, true)!;
    const slug = slugify(String(formData.get("slug") || name)).slice(0, 60);
    if (slug.length < 3) throw new FieldError("The link needs at least 3 letters.");
    const category = String(formData.get("category"));
    if (!CATEGORIES.includes(category)) throw new FieldError("Choose a category.");
    const num = (k: string) => {
      const v = String(formData.get(k) ?? "").trim();
      if (!v) return null;
      const n = Number(v);
      if (!Number.isFinite(n)) throw new FieldError("Latitude and longitude must be numbers.");
      return n;
    };
    const row = {
      name,
      slug,
      category,
      area: text(formData.get("area"), "Area", 80),
      description: text(formData.get("description"), "Description", 1500),
      link_url: httpsUrl(formData.get("link_url"), "Link"),
      lat: num("lat"),
      lng: num("lng"),
      is_published: formData.get("is_published") === "on",
    };
    const id = String(formData.get("id") ?? "");
    const { error } = /^[0-9a-f-]{36}$/i.test(id)
      ? await supabase.from("places").update(row).eq("id", id)
      : await supabase.from("places").insert(row);
    if (error) throw error.code === "23505" ? new FieldError("That link is taken.") : error;
  } catch (e) {
    return { error: e instanceof FieldError ? e.message : "Couldn't save the place." };
  }
  revalidatePath("/admin/places");
  revalidatePath("/explore");
  return { ok: "Saved." };
}

export async function deletePlace(formData: FormData) {
  const supabase = await requireAdmin();
  await supabase.from("places").delete().eq("id", String(formData.get("id")));
  revalidatePath("/admin/places");
}
