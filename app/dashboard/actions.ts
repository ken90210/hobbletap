"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import {
  BRANDS,
  BUTTON_KINDS,
  type ButtonKind,
  FieldError,
  PLATFORMS,
  email,
  httpsUrl,
  phone,
  slug,
  socialUrl,
  text,
  type Brand,
  type Platform,
} from "@/lib/profiles";

export type FormState = { error?: string; saved?: boolean } | undefined;

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

function id(formData: FormData, key = "id") {
  const v = String(formData.get(key) ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(v)) throw new FieldError("Something went wrong. Refresh the page and try again.");
  return v;
}

function readProfileFields(formData: FormData) {
  return {
    display_name: text(formData.get("display_name"), "Name", 80, true)!,
    company_name: text(formData.get("company_name"), "Company", 120),
    job_title: text(formData.get("job_title"), "Job title", 120),
    email: email(formData.get("email")),
    phone: phone(formData.get("phone")),
    website: httpsUrl(formData.get("website")),
    work_address: text(formData.get("work_address"), "Address", 300),
    biography: text(formData.get("biography"), "About", 500),
    show_email: formData.get("show_email") === "on",
    show_phone: formData.get("show_phone") === "on",
    show_address: formData.get("show_address") === "on",
    slug: slug(formData.get("slug")),
  };
}

function friendly(err: unknown): FormState {
  if (err instanceof FieldError) return { error: err.message };
  const e = err as { code?: string; message?: string };
  if (e?.code === "23505") return { error: "That link is already taken. Try adding a word or number." };
  console.error(err);
  return { error: "We couldn't save that. Please try again." };
}

// ───────────── profiles ─────────────

export async function createProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  let newId: string;
  try {
    const brand = String(formData.get("brand")) as Brand;
    if (!(brand in BRANDS)) throw new FieldError("Choose a business or personal profile.");
    const fields = readProfileFields(formData);

    const { count } = await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("owner_user_id", user.id);
    const { data, error } = await supabase
      .from("profiles")
      .insert({
        ...fields,
        owner_user_id: user.id,
        brand,
        profile_type: BRANDS[brand].type,
        status: "draft",
        is_default: (count ?? 0) === 0,
      })
      .select("id")
      .single();
    if (error) throw error;
    newId = data.id;
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard");
  redirect(`/dashboard/p/${newId}?created=1`);
}

export async function updateProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  try {
    const profileId = id(formData);
    const fields = readProfileFields(formData);
    const { data, error } = await supabase.from("profiles").update(fields).eq("id", profileId).select("id");
    if (error) throw error;
    if (!data?.length) throw new FieldError("That profile wasn't found on your account.");
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard", "layout");
  return { saved: true };
}

export async function setStatus(formData: FormData) {
  const { supabase } = await requireUser();
  const profileId = id(formData);
  const status = String(formData.get("status"));
  if (!["draft", "published", "archived"].includes(status)) return;
  const patch: Record<string, unknown> = { status };
  if (status === "archived") patch.is_default = false;
  await supabase.from("profiles").update(patch).eq("id", profileId);
  revalidatePath("/dashboard", "layout");
}

export async function makeDefault(formData: FormData) {
  const { supabase, user } = await requireUser();
  const profileId = id(formData);
  // Only one default per account (enforced by the database too)
  await supabase.from("profiles").update({ is_default: false }).eq("owner_user_id", user.id).eq("is_default", true);
  await supabase.from("profiles").update({ is_default: true }).eq("id", profileId);
  revalidatePath("/dashboard", "layout");
}

export async function deleteProfile(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  try {
    const profileId = id(formData);
    if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") {
      throw new FieldError("Type DELETE to confirm.");
    }
    const { error } = await supabase.from("profiles").delete().eq("id", profileId);
    if (error) throw error;
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard?deleted=1");
}

// ───────────── social links ─────────────

export async function addSocialLink(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  try {
    const profileId = id(formData, "profile_id");
    const platform = String(formData.get("platform")) as Platform;
    if (!(platform in PLATFORMS)) throw new FieldError("Choose a platform.");
    const url = socialUrl(platform, formData.get("url"));

    const { data: last } = await supabase
      .from("social_links")
      .select("display_order")
      .eq("profile_id", profileId)
      .order("display_order", { ascending: false })
      .limit(1);
    const { error } = await supabase
      .from("social_links")
      .insert({ profile_id: profileId, platform, url, display_order: (last?.[0]?.display_order ?? -1) + 1 });
    if (error) throw error;
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard", "layout");
  return { saved: true };
}

export async function removeSocialLink(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("social_links").delete().eq("id", id(formData));
  revalidatePath("/dashboard", "layout");
}

export async function moveSocialLink(formData: FormData) {
  const { supabase } = await requireUser();
  const linkId = id(formData);
  const profileId = id(formData, "profile_id");
  const dir = formData.get("dir") === "up" ? -1 : 1;

  const { data: links } = await supabase
    .from("social_links")
    .select("id, display_order")
    .eq("profile_id", profileId)
    .order("display_order");
  if (!links) return;
  const i = links.findIndex((l) => l.id === linkId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= links.length) return;
  [links[i], links[j]] = [links[j], links[i]];
  // Renumber so the order is always clean
  await Promise.all(
    links.map((l, n) => supabase.from("social_links").update({ display_order: n }).eq("id", l.id))
  );
  revalidatePath("/dashboard", "layout");
}

// ───────────── account ─────────────

export async function changePassword(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { saved: true };
}

// ───────────── photo + logo ─────────────

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

export async function uploadImage(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  try {
    const profileId = id(formData, "profile_id");
    const kind = formData.get("kind") === "logo" ? "logo" : "avatar";
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new FieldError("Choose a picture first.");
    const ext = IMAGE_TYPES[file.type];
    if (!ext) throw new FieldError("Use a JPG, PNG, WebP or GIF image.");
    if (file.size > 4 * 1024 * 1024) throw new FieldError("That picture is over 4 MB. Try a smaller one.");

    const { data: current } = await supabase.from("profiles").select(`id, ${kind}_url`).eq("id", profileId).eq("owner_user_id", user.id).maybeSingle();
    if (!current) throw new FieldError("That profile wasn't found on your account.");

    const path = `${user.id}/${profileId}-${kind}-${Date.now()}.${ext}`;
    const { error: upErr } = await supabase.storage.from("media").upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from("media").getPublicUrl(path);

    const { error } = await supabase.from("profiles").update({ [`${kind}_url`]: pub.publicUrl }).eq("id", profileId);
    if (error) throw error;

    // Tidy up the previous picture
    const old = (current as Record<string, string | null>)[`${kind}_url`];
    const marker = "/storage/v1/object/public/media/";
    if (old?.includes(marker)) {
      const oldPath = old.split(marker)[1];
      if (oldPath.startsWith(`${user.id}/`)) await supabase.storage.from("media").remove([oldPath]);
    }
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard", "layout");
  return { saved: true };
}

export async function removeImage(formData: FormData) {
  const { supabase, user } = await requireUser();
  const profileId = id(formData, "profile_id");
  const kind = formData.get("kind") === "logo" ? "logo" : "avatar";
  const { data: current } = await supabase.from("profiles").select(`${kind}_url`).eq("id", profileId).eq("owner_user_id", user.id).maybeSingle();
  const old = (current as Record<string, string | null> | null)?.[`${kind}_url`];
  const marker = "/storage/v1/object/public/media/";
  if (old?.includes(marker)) {
    const oldPath = old.split(marker)[1];
    if (oldPath.startsWith(`${user.id}/`)) await supabase.storage.from("media").remove([oldPath]);
  }
  await supabase.from("profiles").update({ [`${kind}_url`]: null }).eq("id", profileId);
  revalidatePath("/dashboard", "layout");
}

// ───────────── buttons (reviews, discounts, booking, menus…) ─────────────

export async function addButton(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  try {
    const profileId = id(formData, "profile_id");
    const kind = String(formData.get("kind")) as ButtonKind;
    if (!(kind in BUTTON_KINDS)) throw new FieldError("Choose a button type.");
    const label = text(formData.get("label"), "Button text", 60) ?? BUTTON_KINDS[kind].label;
    const url = httpsUrl(formData.get("url"), "Link");
    if (!url) throw new FieldError("Add the link this button opens.");
    const { data: last } = await supabase
      .from("profile_buttons")
      .select("display_order")
      .eq("profile_id", profileId)
      .order("display_order", { ascending: false })
      .limit(1);
    // Review buttons jump to the top, everything else goes to the end
    const order = kind === "review" ? -1 : (last?.[0]?.display_order ?? -1) + 1;
    const { error } = await supabase.from("profile_buttons").insert({ profile_id: profileId, kind, label, url, display_order: order });
    if (error) throw error;
  } catch (err) {
    return friendly(err);
  }
  revalidatePath("/dashboard", "layout");
  return { saved: true };
}

export async function removeButton(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("profile_buttons").delete().eq("id", id(formData));
  revalidatePath("/dashboard", "layout");
}

export async function moveButton(formData: FormData) {
  const { supabase } = await requireUser();
  const buttonId = id(formData);
  const profileId = id(formData, "profile_id");
  const dir = formData.get("dir") === "up" ? -1 : 1;
  const { data: rows } = await supabase
    .from("profile_buttons")
    .select("id, display_order")
    .eq("profile_id", profileId)
    .order("display_order");
  if (!rows) return;
  const i = rows.findIndex((r) => r.id === buttonId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  await Promise.all(rows.map((r, n) => supabase.from("profile_buttons").update({ display_order: n }).eq("id", r.id)));
  revalidatePath("/dashboard", "layout");
}

export async function deleteLead(formData: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("leads").delete().eq("id", id(formData));
  revalidatePath("/dashboard", "layout");
}
