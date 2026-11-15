"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { CATEGORIES, toPence } from "@/lib/ledger";

export type LedgerFormState = { error?: string; saved?: boolean } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECEIPT_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_RECEIPT = 4 * 1024 * 1024;

class LedgerError extends Error {}

async function requireUser() {
  const { supabase, user } = await getUser();
  if (!user) redirect("/login?next=/ledger");
  return { supabase, user };
}

function uuid(v: FormDataEntryValue | null) {
  const s = String(v ?? "");
  if (!UUID.test(s)) throw new LedgerError("Something went wrong. Refresh the page and try again.");
  return s;
}

function str(v: FormDataEntryValue | null, max: number) {
  const s = String(v ?? "").trim();
  return s.length > max ? s.slice(0, max) : s;
}

/** Database functions raise plain-English messages; pass those through, hide anything else. */
function friendly(err: unknown): LedgerFormState {
  if (err instanceof LedgerError) return { error: err.message };
  const e = err as { code?: string; message?: string };
  if (e?.code === "P0001" && e.message) return { error: e.message };
  console.error(err);
  return { error: "That didn't save. Please try again." };
}

// ───────────── add an entry ─────────────

export async function addEntry(_: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  const { supabase } = await requireUser();
  let ledgerId: string;
  try {
    ledgerId = uuid(formData.get("ledger_id"));
    const type = String(formData.get("entry_type"));
    if (!["spend", "income", "settle"].includes(type)) throw new LedgerError("Choose spend, money in or settle-up.");

    const amount = toPence(formData.get("amount"));
    if (amount === null || Number.isNaN(amount) || amount <= 0) throw new LedgerError("Enter an amount above £0, like 12.99.");
    const vat = toPence(formData.get("vat"));
    if (vat !== null && (Number.isNaN(vat) || vat < 0 || vat > amount)) throw new LedgerError("VAT must be between £0 and the total.");

    const category = str(formData.get("category"), 60);
    const payload: Record<string, unknown> = {
      ledger_id: ledgerId,
      entry_type: type,
      entry_date: str(formData.get("entry_date"), 10),
      description: str(formData.get("description"), 160),
      amount_pence: amount,
      vat_pence: vat ?? 0,
      ledger_share: Number(formData.get("ledger_share") || 100),
      category: (CATEGORIES as readonly string[]).includes(category) ? category : null,
      paid_by: formData.get("paid_by") === "business" ? null : str(formData.get("paid_by"), 36),
      settle_from: str(formData.get("settle_from"), 36),
      settle_to: str(formData.get("settle_to"), 36),
      purpose: str(formData.get("purpose"), 1000),
      tax_treatment: str(formData.get("tax_treatment"), 10),
      is_capital: formData.get("is_capital") === "on",
      is_pre_trading: formData.get("is_pre_trading") === "on",
      is_mixed_use: formData.get("is_mixed_use") === "on",
      no_receipt_reason: str(formData.get("no_receipt_reason"), 300),
    };

    const file = formData.get("receipt");
    const hasFile = file instanceof File && file.size > 0;
    if (type === "spend" && !hasFile && !payload.no_receipt_reason) {
      throw new LedgerError("Attach the receipt, or say why there isn't one.");
    }
    if (type === "spend" && hasFile) {
      const ext = RECEIPT_TYPES[file.type];
      if (!ext) throw new LedgerError("Use a JPG, PNG, WebP or PDF receipt.");
      if (file.size > MAX_RECEIPT) throw new LedgerError("That receipt is over 4 MB. Take a smaller photo or compress the PDF.");
      const path = `${ledgerId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("ledger-receipts")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) {
        console.error(upErr);
        throw new LedgerError("The receipt didn't upload. Try again, or explain below and add it later.");
      }
      payload.receipt_path = path;
    }

    const { error } = await supabase.rpc("ledger_add_entry", { p: payload });
    if (error) throw error;
  } catch (err) {
    return friendly(err);
  }
  revalidatePath(`/ledger/${ledgerId}`);
  redirect(`/ledger/${ledgerId}?added=1`);
}

// ───────────── approve / dispute / withdraw / note ─────────────

export async function reviewEntry(_: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  const { supabase } = await requireUser();
  try {
    const entryId = uuid(formData.get("entry_id"));
    const ledgerId = uuid(formData.get("ledger_id"));
    const action = String(formData.get("action"));
    if (!["approve", "dispute", "withdraw", "note"].includes(action)) throw new LedgerError("Unknown action.");
    const { error } = await supabase.rpc("ledger_review", {
      p_entry: entryId,
      p_action: action,
      p_note: str(formData.get("note"), 1000) || null,
    });
    if (error) throw error;
    revalidatePath(`/ledger/${ledgerId}`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}

// ───────────── correct an approved entry ─────────────

export async function correctEntry(_: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  const { supabase } = await requireUser();
  try {
    const entryId = uuid(formData.get("entry_id"));
    const ledgerId = uuid(formData.get("ledger_id"));
    const { error } = await supabase.rpc("ledger_correct", { p_entry: entryId, p_note: str(formData.get("note"), 1000) });
    if (error) throw error;
    revalidatePath(`/ledger/${ledgerId}`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}

// ───────────── cost shares ─────────────

export async function setShares(_: LedgerFormState, formData: FormData): Promise<LedgerFormState> {
  const { supabase } = await requireUser();
  try {
    const ledgerId = uuid(formData.get("ledger_id"));
    const shares: Record<string, number> = {};
    for (const [k, v] of formData.entries()) {
      if (!k.startsWith("share:")) continue;
      const id = k.slice(6);
      if (!UUID.test(id)) continue;
      const n = Number(v);
      if (!Number.isFinite(n)) throw new LedgerError("Each share must be a number.");
      shares[id] = Math.round(n * 100) / 100;
    }
    const { error } = await supabase.rpc("ledger_set_shares", { p_ledger: ledgerId, p_shares: shares });
    if (error) throw error;
    revalidatePath(`/ledger/${ledgerId}`);
    return { saved: true };
  } catch (err) {
    return friendly(err);
  }
}
