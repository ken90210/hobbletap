"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { FieldError, email, phone, text } from "@/lib/profiles";

export type ItemState = { error?: string; saved?: boolean } | undefined;

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/dashboard/family");
  return { supabase, user };
}

function itemId(formData: FormData) {
  const v = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(v)) throw new FieldError("Something went wrong. Refresh and try again.");
  return v;
}

function fields(formData: FormData) {
  return {
    name: text(formData.get("name"), "Item name", 60, true)!,
    finder_message: text(formData.get("finder_message"), "Message for finders", 300),
    contact_phone: phone(formData.get("contact_phone")),
    contact_email: email(formData.get("contact_email")),
  };
}

export async function addItem(_: ItemState, formData: FormData): Promise<ItemState> {
  const { supabase, user } = await requireUser();
  try {
    const { error } = await supabase.from("tracked_items").insert({ ...fields(formData), owner_user_id: user.id });
    if (error) throw error;
  } catch (e) {
    return { error: e instanceof FieldError ? e.message : "Couldn't add that item." };
  }
  revalidatePath("/dashboard/family");
  return { saved: true };
}

export async function updateItem(_: ItemState, formData: FormData): Promise<ItemState> {
  const { supabase } = await requireUser();
  try {
    const { error } = await supabase.from("tracked_items").update(fields(formData)).eq("id", itemId(formData));
    if (error) throw error;
  } catch (e) {
    return { error: e instanceof FieldError ? e.message : "Couldn't save." };
  }
  revalidatePath("/dashboard/family");
  return { saved: true };
}

export async function toggleLost(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("tracked_items").update({ is_lost: formData.get("lost") === "1" }).eq("id", itemId(formData));
  revalidatePath("/dashboard/family");
}

export async function deleteItem(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("tracked_items").delete().eq("id", itemId(formData));
  revalidatePath("/dashboard/family");
}
