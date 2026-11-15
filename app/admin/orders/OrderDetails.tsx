import { DESIGNS, LABELS, PERSON_KEYS, WHO, type Person, type PersonKey } from "@/lib/order";

type Branding = Record<string, string>;

const isLink = (v: string) => /^https?:\/\/[^\s]+$/i.test(v);

function FileLink({ path, label, signed }: { path?: string; label: string; signed: Record<string, string> }) {
  if (!path) return null;
  const ext = path.split(".").pop()!.toUpperCase();
  return signed[path] ? (
    <a className="btn small quiet" href={signed[path]}>Download {label.toLowerCase()} ({ext})</a>
  ) : (
    <span className="muted">{label} unavailable</span>
  );
}

/** Everything a v2 order collected: shared branding, then each person. Text only; links only if http(s). */
export function OrderDetails({
  who, sameInfo, branding, people, artwork, signed,
}: {
  who: string; sameInfo: boolean | null; branding: Branding; people: Person[]; artwork: string[]; signed: Record<string, string>;
}) {
  const shared = branding.shared !== "no";
  const used = new Set<string>([branding.logo_path, branding.cover_path, ...people.flatMap((p) => PERSON_KEYS.filter((k) => k.endsWith("_path")).map((k) => p[k]))].filter(Boolean) as string[]);
  const extraArtwork = artwork.filter((p) => !used.has(p));
  return (
    <div className="stack small-print" style={{ gap: 14 }}>
      <p className="muted">
        {WHO[who as keyof typeof WHO]?.label ?? who}
        {sameInfo != null && who === "me_multi" ? (sameInfo ? " · identical cards" : " · all different") : ""}
        {people.length > 1 ? ` · ${shared ? "shared branding" : "branding per person"}` : ""}
      </p>
      <div>
        <b>Branding</b>
        <p>
          {[branding.design_style ? DESIGNS[branding.design_style as keyof typeof DESIGNS]?.label : "", branding.brand_colours ? `Brand: ${branding.brand_colours}` : "", branding.card_colours ? `Card: ${branding.card_colours}` : ""].filter(Boolean).join(" · ") || "—"}
        </p>
        {branding.design_notes ? <p className="muted">{branding.design_notes}</p> : null}
        <div className="row" style={{ gap: 8 }}>
          <FileLink path={branding.logo_path} label="Logo" signed={signed} />
          <FileLink path={branding.cover_path} label="Cover image" signed={signed} />
          {extraArtwork.map((p, i) => <FileLink key={p} path={p} label={`Artwork ${i + 1}`} signed={signed} />)}
        </div>
      </div>
      {people.map((p, i) => (
        <details key={i} open={people.length <= 3}>
          <summary><b>{people.length > 1 ? `Person ${i + 1}: ` : ""}{[p.first_name, p.last_name].filter(Boolean).join(" ") || p.card_name || p.card_url || "—"}</b></summary>
          <dl className="kv">
            {PERSON_KEYS.filter((k) => p[k] && !k.endsWith("_path")).map((k: PersonKey) => (
              <div key={k}>
                <dt>{LABELS[k]}</dt>
                <dd>{isLink(p[k]!) ? <a href={p[k]} target="_blank" rel="noopener noreferrer nofollow">{p[k]}</a> : p[k]}</dd>
              </div>
            ))}
          </dl>
          <div className="row" style={{ gap: 8 }}>
            {PERSON_KEYS.filter((k) => k.endsWith("_path") && p[k]).map((k) => <FileLink key={k} path={p[k]} label={LABELS[k]} signed={signed} />)}
          </div>
        </details>
      ))}
    </div>
  );
}
