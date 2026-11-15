import { NextResponse } from "next/server";
import { getUser } from "@/lib/supabase/server";
import { TAX_LABEL, TYPE_LABEL, ventureAmount, type Entry, type Member } from "@/lib/ledger";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CSV for the accountant. Row Level Security means only partners get rows back. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new NextResponse("Not found", { status: 404 });
  const { supabase, user } = await getUser();
  if (!user) return new NextResponse("Sign in first", { status: 401 });

  const [{ data: ledger }, { data: members }, { data: rows }] = await Promise.all([
    supabase.from("ledgers").select("name").eq("id", id).maybeSingle(),
    supabase.from("ledger_members").select("ledger_id, user_id, label, cost_share").eq("ledger_id", id),
    supabase.from("ledger_entries").select("*").eq("ledger_id", id).order("entry_date").order("created_at").limit(5000),
  ]);
  if (!ledger) return new NextResponse("Not found", { status: 404 });

  const ms = (members ?? []) as Member[];
  const label = (uid: string | null) => (uid ? ms.find((m) => m.user_id === uid)?.label ?? "Former partner" : "Business account");
  const n = (p: number) => ((p || 0) / 100).toFixed(2);
  const esc = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const header = [
    "Date", "Type", "Supplier / description", "Category", "Total (GBP)", "VAT (GBP)", "Venture share %", "Charged to venture (GBP)",
    "Paid by / received into", "Settle-up from", "Settle-up to", "Status", "Tax treatment", "Capital", "Pre-trading",
    "Home/vehicle use", "Business purpose / note", "Receipt attached", "Added by", "Entry ID", "Corrects entry",
  ];
  const lines = ((rows ?? []) as Entry[]).map((e) => [
    e.entry_date, TYPE_LABEL[e.entry_type], e.description, e.category ?? "", n(e.amount_pence), n(e.vat_pence),
    e.entry_type === "settle" ? "" : e.ledger_share, n(ventureAmount(e)),
    e.entry_type === "settle" ? "" : label(e.paid_by),
    e.entry_type === "settle" ? label(e.settle_from) : "", e.entry_type === "settle" ? label(e.settle_to) : "",
    e.status, e.entry_type === "spend" ? TAX_LABEL[e.tax_treatment] : "",
    e.is_capital ? "Yes" : "", e.is_pre_trading ? "Yes" : "", e.is_mixed_use ? "Yes" : "", e.purpose ?? "",
    e.receipt_path ? "Yes" : e.entry_type === "spend" ? `No${e.no_receipt_reason ? " - " + e.no_receipt_reason : ""}` : "",
    label(e.created_by), e.id, e.corrects_id ?? "",
  ]);
  const csv = "﻿" + [header, ...lines].map((r) => r.map(esc).join(",")).join("\r\n");
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const slug = ledger.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}-ledger-${day}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
