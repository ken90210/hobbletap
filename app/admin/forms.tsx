"use client";
import { useActionState } from "react";
import { makeCards, savePlace, type AdminState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { PLACE_CATEGORIES } from "@/lib/places";

export function MakeCardsForm({ origin, places }: { origin: string; places: { id: string; name: string }[] }) {
  const [state, action] = useActionState<AdminState, FormData>(makeCards, undefined);
  const csv = state?.codes?.length ? "code,url\n" + state.codes.map((c) => `${c},${origin}/c/${c}`).join("\n") : null;
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <div className="inline-form" style={{ gridTemplateColumns: "120px 1fr auto" }}>
        <label>How many<input name="count" type="number" min={1} max={500} defaultValue={10} required /></label>
        <label>
          For
          <select name="place_id" defaultValue="">
            <option value="">Customer cards (claimed with the code)</option>
            {places.map((p) => <option key={p.id} value={p.id}>Public tag: {p.name}</option>)}
          </select>
        </label>
        <SubmitButton className="btn" pending="Making…">Make codes</SubmitButton>
      </div>
      {state?.ok && csv ? (
        <div className="notice ok">
          <p>{state.ok} Program each chip with its URL and print the code on the back.</p>
          <a className="btn small" href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download="hobble-tap-card-codes.csv">Download CSV</a>
          <pre className="codes">{state.codes!.join("  ")}</pre>
        </div>
      ) : null}
    </form>
  );
}

type Place = { id: string; slug: string; name: string; area: string | null; category: string; description: string | null; link_url: string | null; lat: number | null; lng: number | null; is_published: boolean };

export function PlaceForm({ place }: { place?: Place }) {
  const [state, action] = useActionState<AdminState, FormData>(savePlace, undefined);
  const k = place?.id ?? "new";
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.ok ? <p className="notice ok" role="status">{state.ok}</p> : null}
      {place ? <input type="hidden" name="id" value={place.id} /> : null}
      <div className="grid-2">
        <label htmlFor={`pl-name-${k}`}>Name<input id={`pl-name-${k}`} name="name" required maxLength={80} defaultValue={place?.name ?? ""} placeholder="Tower Bridge" /></label>
        <label htmlFor={`pl-slug-${k}`}>Link <small>/explore/…</small><input id={`pl-slug-${k}`} name="slug" maxLength={60} defaultValue={place?.slug ?? ""} placeholder="tower-bridge" /></label>
        <label htmlFor={`pl-area-${k}`}>Area<input id={`pl-area-${k}`} name="area" maxLength={80} defaultValue={place?.area ?? ""} placeholder="Southwark, London" /></label>
        <label htmlFor={`pl-cat-${k}`}>Category
          <select id={`pl-cat-${k}`} name="category" defaultValue={place?.category ?? "landmark"}>
            {Object.entries(PLACE_CATEGORIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label htmlFor={`pl-lat-${k}`}>Latitude <small>Optional</small><input id={`pl-lat-${k}`} name="lat" inputMode="decimal" defaultValue={place?.lat ?? ""} /></label>
        <label htmlFor={`pl-lng-${k}`}>Longitude <small>Optional</small><input id={`pl-lng-${k}`} name="lng" inputMode="decimal" defaultValue={place?.lng ?? ""} /></label>
      </div>
      <label htmlFor={`pl-link-${k}`}>Find out more link <small>Optional</small><input id={`pl-link-${k}`} name="link_url" defaultValue={place?.link_url ?? ""} /></label>
      <label htmlFor={`pl-desc-${k}`}>Description<textarea id={`pl-desc-${k}`} name="description" maxLength={1500} defaultValue={place?.description ?? ""} /></label>
      <label className="check"><input type="checkbox" name="is_published" defaultChecked={place?.is_published ?? false} /> Show on Explore</label>
      <div className="row"><SubmitButton className="btn small" pending="Saving…">{place ? "Save" : "Add place"}</SubmitButton></div>
    </form>
  );
}
