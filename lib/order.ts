// Order system (v2). Prices here are for display only;
// the database function submit_order_v2() works out the real price.

export const CARD_PRICE = 30;
export const PROFILE_PRICE = 80;
export const DELIVERY_PRICE = 0; // free UK delivery
export const MAX_QTY = 50;

export const KINDS = {
  card: { label: "NFC Smart Card", price: "£30", hint: "A custom-printed card that opens any web address you choose" },
  profile: { label: "Digital Networking Profile", price: "£80", hint: "Your own page with contact details, links, reviews and Save Contact" },
  both: { label: "Smart Card + Digital Profile", price: "£110", hint: "One custom card that opens your own digital profile" },
} as const;
export type Kind = keyof typeof KINDS;

export const WHO = {
  me: { label: "Just myself", hint: "One card or profile for you" },
  me_multi: { label: "Multiple cards for myself", hint: "Spare cards, or cards for different uses" },
  team: { label: "My team or business", hint: "A card or profile for each person" },
} as const;
export type Who = keyof typeof WHO;

export const DESIGNS = {
  black: { label: "Classic Black", swatch: "#111a24" },
  green: { label: "Society Green", swatch: "linear-gradient(135deg,#01574b,#2f8a4d)" },
  white: { label: "Clean White", swatch: "#ffffff" },
  custom: { label: "Fully custom", swatch: "linear-gradient(135deg,#188bf6,#3ecd9d)" },
} as const;
export type DesignKey = keyof typeof DESIGNS;

/** Old homepage links (?package=…) map onto the new choices. */
export function kindFromPackage(p?: string): Kind | undefined {
  if (p === "card") return "card";
  if (p === "profile") return "profile";
  if (p === "complete" || p === "offer80" || p === "both") return "both";
  return undefined;
}

/** How many unique sets of details (people / card designs) the order needs. */
export function detailSets(kind: Kind, who: Who, qty: number, same: boolean) {
  if (who === "me") return 1;
  if (who === "team") return qty;
  if (kind === "profile") return qty;
  return same ? 1 : qty;
}

export function priceOf(kind: Kind, who: Who, qty: number, same: boolean) {
  const q = who === "me" ? 1 : qty;
  const sets = detailSets(kind, who, q, same);
  const cards = kind === "profile" ? 0 : q;
  const profiles = kind === "card" ? 0 : sets;
  const subtotal = CARD_PRICE * cards + PROFILE_PRICE * profiles;
  return { cards, profiles, sets, subtotal, delivery: cards > 0 ? DELIVERY_PRICE : 0, total: subtotal + (cards > 0 ? DELIVERY_PRICE : 0) };
}

export const gbp = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

// Fields collected for each person. `card` = only when cards are ordered, `profile` = only with a profile.
export type PersonKey =
  | "first_name" | "last_name" | "job_title" | "company" | "bio" | "photo_path"
  | "email" | "mobile" | "phone" | "whatsapp" | "website" | "address"
  | "linkedin" | "instagram" | "facebook" | "tiktok" | "youtube" | "x" | "other_social"
  | "booking" | "google_review" | "portfolio" | "other_links"
  | "logo_path" | "cover_path" | "brand_colours" | "design_notes"
  | "card_name" | "card_company" | "card_title" | "card_url" | "card_colours" | "card_notes" | "card_artwork_path";
export type Person = Partial<Record<PersonKey, string>>;

export const PERSON_KEYS: PersonKey[] = [
  "first_name", "last_name", "job_title", "company", "bio", "photo_path",
  "email", "mobile", "phone", "whatsapp", "website", "address",
  "linkedin", "instagram", "facebook", "tiktok", "youtube", "x", "other_social",
  "booking", "google_review", "portfolio", "other_links",
  "logo_path", "cover_path", "brand_colours", "design_notes",
  "card_name", "card_company", "card_title", "card_url", "card_colours", "card_notes", "card_artwork_path",
];

export const LABELS: Record<PersonKey, string> = {
  first_name: "First name", last_name: "Last name", job_title: "Job title", company: "Company name",
  bio: "Short bio", photo_path: "Profile picture",
  email: "Email", mobile: "Mobile", phone: "Business phone", whatsapp: "WhatsApp", website: "Website",
  address: "Business address",
  linkedin: "LinkedIn", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube",
  x: "X / Twitter", other_social: "Other social links",
  booking: "Calendar booking link", google_review: "Google review link", portfolio: "Portfolio",
  other_links: "Other links",
  logo_path: "Logo", cover_path: "Cover image", brand_colours: "Brand colours", design_notes: "Design instructions",
  card_name: "Name on card", card_company: "Company on card", card_title: "Job title on card",
  card_url: "Card opens this link", card_colours: "Card colours", card_notes: "Card design notes",
  card_artwork_path: "Card artwork",
};

export type Branding = {
  shared?: "yes" | "no";
  logo_path?: string;
  cover_path?: string;
  brand_colours?: string;
  design_style?: DesignKey;
  design_notes?: string;
  card_colours?: string;
};

// Spreadsheet upload for teams
export const CSV_COLUMNS: PersonKey[] = [
  "first_name", "last_name", "job_title", "company", "email", "mobile", "phone", "whatsapp", "website",
  "linkedin", "instagram", "facebook", "tiktok", "youtube", "x", "bio",
];

// ───────────── field checks (shared by the form and the server) ─────────────

const POSTCODE = /^(GIR ?0AA|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/;

/** UK postcode in the standard format ("n165aa" → "N16 5AA"), or null if it isn't one. */
export function ukPostcode(v: string): string | null {
  const c = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length < 5 || c.length > 7) return null;
  const out = `${c.slice(0, -3)} ${c.slice(-3)}`;
  return POSTCODE.test(out) ? out : null;
}

/** Phone check: UK numbers (07…, 020…, +44…) or international (+ and 8–15 digits). */
export function validPhone(v: string): boolean {
  const t = v.trim();
  if (!/^\+?[0-9 ()-]+$/.test(t)) return false;
  const d = t.replace(/\D/g, "");
  if (t.startsWith("+44") || d.startsWith("44")) return d.length === 12;
  if (t.startsWith("+")) return d.length >= 8 && d.length <= 15;
  return d.startsWith("0") && d.length === 11;
}

export const validEmail = (v: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/.test(v.trim());

/** Town or city: letters, spaces, apostrophes, dots and dashes. */
export const validTown = (v: string) => /^[A-Za-z][A-Za-z .'’-]{1,99}$/.test(v.trim());

/** One name per line, blank lines ignored. */
export const nameLines = (v: string) => v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
