// Shared types and maths for the private partner ledger (/ledger).

export type EntryType = "spend" | "income" | "settle";
export type EntryStatus = "pending" | "approved" | "disputed" | "withdrawn";
export type TaxTreatment = "review" | "running" | "capital" | "private";

export type Member = { ledger_id: string; user_id: string; label: string; cost_share: number | string };

export type Entry = {
  id: string;
  ledger_id: string;
  entry_type: EntryType;
  entry_date: string;
  description: string;
  amount_pence: number;
  vat_pence: number;
  ledger_share: number;
  category: string | null;
  paid_by: string | null;
  settle_from: string | null;
  settle_to: string | null;
  purpose: string | null;
  tax_treatment: TaxTreatment;
  is_capital: boolean;
  is_pre_trading: boolean;
  is_mixed_use: boolean;
  receipt_path: string | null;
  no_receipt_reason: string | null;
  status: EntryStatus;
  corrects_id: string | null;
  corrected_by_id: string | null;
  created_by: string;
  created_at: string;
};

export type LedgerEvent = {
  id: number;
  entry_id: string | null;
  actor: string | null;
  action: string;
  note: string | null;
  created_at: string;
};

export const TYPE_LABEL: Record<EntryType, string> = { spend: "Spend", income: "Money in", settle: "Settle-up" };
export const STATUS_LABEL: Record<EntryStatus, string> = {
  pending: "Waiting for approval",
  approved: "Approved",
  disputed: "Disputed",
  withdrawn: "Withdrawn",
};
export const TAX_LABEL: Record<TaxTreatment, string> = {
  review: "Accountant to review",
  running: "Running cost (likely allowable)",
  capital: "Capital item (allowances)",
  private: "Not deductible / private",
};
export const CATEGORIES = [
  "Card stock & production",
  "Domains & hosting",
  "Software & subscriptions",
  "Phone, internet & office",
  "Advertising & marketing",
  "Travel & vehicle",
  "Premises, rent & insurance",
  "Equipment",
  "Accountancy, legal & professional",
  "Bank & payment fees",
  "Other",
] as const;

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const money = (pence: number) => gbp.format((pence || 0) / 100);

export function toPence(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").replace(/[£,\s]/g, "");
  if (!s) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100);
}

export function fmtDate(iso: string) {
  const d = new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso);
  return isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
}

/** The part of an entry that belongs to this ledger's venture. */
export function ventureAmount(e: Pick<Entry, "entry_type" | "amount_pence" | "ledger_share">) {
  return e.entry_type === "settle" ? e.amount_pence : (e.amount_pence * e.ledger_share) / 100;
}

export type Balance = {
  net: Record<string, number>; // + means the others owe this partner
  paid: Record<string, number>;
  share: Record<string, number>;
  received: Record<string, number>;
  businessPaid: number;
  businessReceived: number;
};

/**
 * Internal reconciliation between partners.
 * A partner who pays a cost is credited with it; every partner then carries their cost share.
 * Income works the other way. Settle-ups move money directly between two partners.
 * Costs paid or income received by the business account don't move the balance.
 */
export function computeBalance(entries: Entry[], members: Member[]): Balance {
  const shareOf: Record<string, number> = {};
  const b: Balance = { net: {}, paid: {}, share: {}, received: {}, businessPaid: 0, businessReceived: 0 };
  for (const m of members) {
    shareOf[m.user_id] = Number(m.cost_share) / 100;
    b.net[m.user_id] = 0;
    b.paid[m.user_id] = 0;
    b.share[m.user_id] = 0;
    b.received[m.user_id] = 0;
  }
  const isMember = (id: string | null): id is string => !!id && id in shareOf;
  for (const e of entries) {
    const A = ventureAmount(e);
    if (e.entry_type === "spend") {
      if (!isMember(e.paid_by)) { b.businessPaid += A; continue; }
      b.paid[e.paid_by] += A;
      b.net[e.paid_by] += A;
      for (const id in shareOf) { b.net[id] -= A * shareOf[id]; b.share[id] += A * shareOf[id]; }
    } else if (e.entry_type === "income") {
      if (!isMember(e.paid_by)) { b.businessReceived += A; continue; }
      b.received[e.paid_by] += A;
      b.net[e.paid_by] -= A;
      for (const id in shareOf) { b.net[id] += A * shareOf[id]; b.share[id] -= A * shareOf[id]; }
    } else if (isMember(e.settle_from) && isMember(e.settle_to)) {
      b.net[e.settle_from] += A;
      b.net[e.settle_to] -= A;
    }
  }
  return b;
}

/** For two partners: who owes whom, in pence (rounded). */
export function owes(b: Balance, members: Member[]) {
  if (members.length !== 2) return null;
  const [a, c] = members;
  const n = Math.round(b.net[a.user_id] ?? 0);
  if (Math.abs(n) < 1) return { square: true as const };
  return n > 0
    ? { square: false as const, from: c, to: a, pence: n }
    : { square: false as const, from: a, to: c, pence: -n };
}
