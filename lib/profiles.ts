export type Brand = "paperless" | "beepbop";
export type Status = "draft" | "published" | "archived";

export type Profile = {
  id: string;
  brand: Brand;
  profile_type: string;
  display_name: string;
  slug: string;
  company_name: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  work_address: string | null;
  biography: string | null;
  avatar_url: string | null;
  logo_url: string | null;
  show_email: boolean;
  show_phone: boolean;
  show_address: boolean;
  status: Status;
  is_default: boolean;
  updated_at: string;
};

export type SocialLink = {
  id: string;
  profile_id: string;
  platform: Platform;
  url: string;
  display_order: number;
  is_visible: boolean;
};

/** What visitors receive from get_public_profile(). Hidden fields are already null. */
export type PublicProfile = {
  slug: string;
  brand: Brand;
  profile_type: string;
  display_name: string;
  company_name: string | null;
  job_title: string | null;
  biography: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  work_address: string | null;
  avatar_url: string | null;
  logo_url: string | null;
  social_links: { platform: Platform; url: string }[];
  buttons: { kind: ButtonKind; label: string; url: string }[];
};

export type ProfileButton = {
  id: string;
  profile_id: string;
  kind: ButtonKind;
  label: string;
  url: string;
  display_order: number;
  is_visible: boolean;
};

/** Link-tree buttons. Google review goes first for shops. */
export const BUTTON_KINDS = {
  review: { label: "Leave a Google review", icon: "★", hint: "Your Google review link" },
  discount: { label: "Get my next-visit discount", icon: "%", hint: "A voucher, offer or sign-up page" },
  booking: { label: "Book an appointment", icon: "◷", hint: "Calendly, Fresha, Booksy…" },
  menu: { label: "See our menu", icon: "☰", hint: "Menu page or PDF link" },
  brochure: { label: "View our brochure", icon: "▤", hint: "Brochure, catalogue or portfolio" },
  payment: { label: "Pay us", icon: "£", hint: "Stripe, PayPal or SumUp payment link" },
  custom: { label: "Find out more", icon: "→", hint: "Any link" },
} as const;
export type ButtonKind = keyof typeof BUTTON_KINDS;

export const BRANDS: Record<Brand, { name: string; type: string; blurb: string }> = {
  paperless: { name: "Hobble Tap", type: "business", blurb: "Business profile" },
  beepbop: { name: "Beep Bop", type: "personal", blurb: "Personal profile" },
};

export const PLATFORMS = {
  linkedin: { label: "LinkedIn", hosts: ["linkedin.com"], handle: null },
  instagram: { label: "Instagram", hosts: ["instagram.com"], handle: "https://instagram.com/" },
  facebook: { label: "Facebook", hosts: ["facebook.com", "fb.com"], handle: "https://facebook.com/" },
  tiktok: { label: "TikTok", hosts: ["tiktok.com"], handle: "https://tiktok.com/@" },
  youtube: { label: "YouTube", hosts: ["youtube.com", "youtu.be"], handle: "https://youtube.com/@" },
  x: { label: "X", hosts: ["x.com", "twitter.com"], handle: "https://x.com/" },
  website: { label: "Website", hosts: null, handle: null },
  other: { label: "Link", hosts: null, handle: null },
} as const;
export type Platform = keyof typeof PLATFORMS;

export const SITE_FIELDS = ["display_name", "company_name", "job_title", "email", "phone", "website", "work_address", "biography"] as const;

// ───────────── validation ─────────────

export class FieldError extends Error {}

export function text(value: FormDataEntryValue | null, label: string, max: number, required = false) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) {
    if (required) throw new FieldError(`${label} is required.`);
    return null;
  }
  if (v.length > max) throw new FieldError(`${label} must be ${max} characters or fewer.`);
  return v;
}

export function email(value: FormDataEntryValue | null) {
  const v = text(value, "Email", 254);
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new FieldError("Enter a valid email address, like name@example.com.");
  return v;
}

export function phone(value: FormDataEntryValue | null) {
  const v = text(value, "Phone", 30);
  if (v && !/^\+?[0-9 ()-]{6,30}$/.test(v)) throw new FieldError("Phone numbers can only use digits, spaces, brackets, dashes and a leading +.");
  return v;
}

export function httpsUrl(value: FormDataEntryValue | null, label = "Website") {
  let v = text(value, label, 500);
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  v = v.replace(/^http:\/\//i, "https://");
  try {
    const u = new URL(v);
    if (!u.hostname.includes(".")) throw new Error();
    return u.toString();
  } catch {
    throw new FieldError(`${label} doesn't look like a web address. Try something like example.com.`);
  }
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function slug(value: FormDataEntryValue | null) {
  const raw = typeof value === "string" ? value : "";
  const v = slugify(raw);
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(v)) {
    throw new FieldError("Your link needs 3 to 40 letters or numbers. Dashes are fine in the middle.");
  }
  return v;
}

/** Accepts a full link or, for some platforms, just a handle like @ken. */
export function socialUrl(platform: Platform, value: FormDataEntryValue | null) {
  const p = PLATFORMS[platform];
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) throw new FieldError("Add the link or username.");
  let candidate = raw;
  if (p.handle && !raw.includes(".") && !raw.includes("/")) {
    candidate = p.handle + raw.replace(/^@/, "");
  }
  const url = httpsUrl(candidate, p.label);
  if (!url) throw new FieldError("Add the link or username.");
  if (p.hosts) {
    const host = new URL(url).hostname.replace(/^www\.|^m\./, "");
    if (!p.hosts.some((h) => host === h || host.endsWith(`.${h}`))) {
      throw new FieldError(`That isn't a ${p.label} link. It should be on ${p.hosts[0]}.`);
    }
  }
  return url;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

// ───────────── vCard ─────────────

function esc(v: string) {
  return v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export function buildVCard(p: PublicProfile, profileUrl: string) {
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${esc(p.display_name)}`];
  const parts = p.display_name.trim().split(/\s+/);
  const family = parts.length > 1 ? parts[parts.length - 1] : "";
  const given = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "";
  lines.push(`N:${esc(family)};${esc(given)};;;`);
  if (p.company_name) lines.push(`ORG:${esc(p.company_name)}`);
  if (p.job_title) lines.push(`TITLE:${esc(p.job_title)}`);
  if (p.phone) lines.push(`TEL;TYPE=CELL:${esc(p.phone)}`);
  if (p.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(p.email)}`);
  if (p.website) lines.push(`URL:${esc(p.website)}`);
  if (p.work_address) lines.push(`ADR;TYPE=WORK:;;${esc(p.work_address)};;;;`);
  for (const s of p.social_links) lines.push(`URL;TYPE=${s.platform.toUpperCase()}:${esc(s.url)}`);
  lines.push(`NOTE:${esc([p.biography, profileUrl].filter(Boolean).join("\n"))}`);
  lines.push("END:VCARD");
  return lines.join("\r\n") + "\r\n";
}
