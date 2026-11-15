"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { toPence } from "@/lib/ledger";

export type PriceFormState = { error?: string; saved?: boolean } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
class PriceError extends Error {}

const str = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

function friendly(err: unknown): PriceFormState {
  if (err instanceof PriceError) return { error: err.message };
  const e = err as { code?: string; message?: string };
  if (e?.code === "P0001" && e.message) return { error: e.message };
  console.error(err);
  return { error: "That didn't save. Please try again." };
}

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/ledger");
  return supabase;
}

function ledgerIdFrom(formData: FormData) {
  const id = String(formData.get("ledger_id") ?? "");
  if (!UUID.test(id)) throw new PriceError("Something went wrong. Refresh the page and try again.");
  return id;
}

export async function addPriceFind(_: PriceFormState, formData: FormData): Promise<PriceFormState> {
  const supabase = await requireUser();
  try {
    const ledgerId = ledgerIdFrom(formData);
    const price = toPence(formData.get("price"));
    if (price === null || Number.isNaN(price) || price <= 0) throw new PriceError("Enter a price above £0, like 24.99.");
    const delivery = toPence(formData.get("delivery"));
    if (delivery !== null && (Number.isNaN(delivery) || delivery < 0)) throw new PriceError("Delivery should be £0 or more.");
    const qty = Number(formData.get("quantity") || 1);
    if (!Number.isInteger(qty) || qty < 1) throw new PriceError("Quantity must be a whole number, 1 or more.");

    const { error } = await supabase.rpc("ledger_add_price_find", {
      p: {
        ledger_id: ledgerId,
        product: str(formData.get("product"), 120),
        supplier: str(formData.get("supplier"), 120),
        url: str(formData.get("url"), 500),
        price_pence: price,
        quantity: qty,
        delivery_pence: delivery ?? 0,
        includes_vat: formData.get("includes_vat") !== "no",
        found_on: str(formData.get("found_on"), 10),
        note: str(formData.get("note"), 500),
      },
    });
    if (error) throw error;
    revalidatePath(`/ledger/${ledgerId}/prices`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}

export async function archivePriceFind(_: PriceFormState, formData: FormData): Promise<PriceFormState> {
  const supabase = await requireUser();
  try {
    const ledgerId = ledgerIdFrom(formData);
    const id = String(formData.get("find_id") ?? "");
    if (!UUID.test(id)) throw new PriceError("Something went wrong. Refresh the page and try again.");
    const { error } = await supabase.rpc("ledger_archive_price_find", { p_id: id });
    if (error) throw error;
    revalidatePath(`/ledger/${ledgerId}/prices`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}

/** Runs the AI price check now (Supabase Edge Function "price-review"). */
export async function runPriceCheck(_: PriceFormState, formData: FormData): Promise<PriceFormState> {
  const supabase = await requireUser();
  try {
    const ledgerId = ledgerIdFrom(formData);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw new PriceError("Please sign in again.");
    const { data, error } = await supabase.functions.invoke("price-review", {
      body: { ledger_id: ledgerId },
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    if (error) {
      // The function returns { error } with a plain-English message
      const ctx = (error as { context?: Response }).context;
      let msg = "The price check didn't run. Try again in a few minutes.";
      try {
        const body = ctx ? await ctx.json() : null;
        if (body?.error) msg = body.error;
      } catch {}
      throw new PriceError(msg);
    }
    if (!data?.ok) throw new PriceError(data?.error ?? "The price check didn't run.");
    revalidatePath(`/ledger/${ledgerId}/prices`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}
