"use client";
import { useActionState, useState } from "react";
import { createProfile, updateProfile, type FormState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { slugify, type Brand, type Profile } from "@/lib/profiles";

export function ProfileForm({ brand, profile, origin }: { brand: Brand; profile?: Profile; origin: string }) {
  const editing = Boolean(profile);
  const [state, action] = useActionState<FormState, FormData>(editing ? updateProfile : createProfile, undefined);
  const [slugValue, setSlug] = useState(profile?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(editing);
  const business = brand === "paperless";
  const host = origin.replace(/^https?:\/\//, "");

  return (
    <form action={action}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      {state?.saved ? <p className="notice ok" role="status">Saved. Your public page is updated.</p> : null}
      {profile ? <input type="hidden" name="id" value={profile.id} /> : <input type="hidden" name="brand" value={brand} />}

      <div className="grid-2">
        <label htmlFor="pf-name">
          {business ? "Your name" : "Name or nickname"}
          <input
            id="pf-name"
            name="display_name"
            type="text"
            required
            maxLength={80}
            defaultValue={profile?.display_name ?? ""}
            onChange={(e) => {
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </label>
        {business ? (
          <label htmlFor="pf-company">
            Company
            <input id="pf-company" name="company_name" type="text" maxLength={120} defaultValue={profile?.company_name ?? ""} />
          </label>
        ) : null}
        {business ? (
          <label htmlFor="pf-title">
            Job title
            <input id="pf-title" name="job_title" type="text" maxLength={120} defaultValue={profile?.job_title ?? ""} />
          </label>
        ) : null}
        <label htmlFor="pf-website">
          Website <small>Optional</small>
          <input id="pf-website" name="website" type="text" inputMode="url" placeholder="example.com" defaultValue={profile?.website ?? ""} />
        </label>
      </div>

      <label htmlFor="pf-slug">
        Your profile link
        <span className="prefix">
          <span>{host}/p/</span>
          <input
            id="pf-slug"
            name="slug"
            type="text"
            required
            value={slugValue}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
        </span>
        {editing ? <small>Changing this breaks links and cards you&apos;ve already shared.</small> : <small>Letters, numbers and dashes.</small>}
      </label>

      <fieldset className="panel tint" style={{ margin: 0 }}>
        <legend className="muted" style={{ padding: "0 6px" }}>Contact details</legend>
        <div className="grid-2">
          <label htmlFor="pf-email">
            Email
            <input id="pf-email" name="email" type="email" defaultValue={profile?.email ?? ""} />
          </label>
          <label htmlFor="pf-phone">
            Phone
            <input id="pf-phone" name="phone" type="tel" defaultValue={profile?.phone ?? ""} />
          </label>
        </div>
        <div className="row" style={{ gap: 20 }}>
          <label className="check" htmlFor="pf-show-email">
            <input id="pf-show-email" name="show_email" type="checkbox" defaultChecked={profile?.show_email ?? true} /> Show email publicly
          </label>
          <label className="check" htmlFor="pf-show-phone">
            <input id="pf-show-phone" name="show_phone" type="checkbox" defaultChecked={profile?.show_phone ?? business} /> Show phone publicly
          </label>
        </div>
        {business ? (
          <>
            <label htmlFor="pf-address">
              Business address <small>Optional</small>
              <input id="pf-address" name="work_address" type="text" maxLength={300} defaultValue={profile?.work_address ?? ""} />
            </label>
            <label className="check" htmlFor="pf-show-address">
              <input id="pf-show-address" name="show_address" type="checkbox" defaultChecked={profile?.show_address ?? false} /> Show address publicly
            </label>
          </>
        ) : null}
        <p className="muted">Hidden details are never sent to visitors, not even behind the scenes.</p>
      </fieldset>

      <label htmlFor="pf-bio">
        {business ? "About the business" : "About you"} <small>Optional, up to 500 characters</small>
        <textarea id="pf-bio" name="biography" maxLength={500} defaultValue={profile?.biography ?? ""} />
      </label>

      <div className="row">
        <SubmitButton className={business ? "btn" : "btn beepbop"} pending={editing ? "Saving…" : "Creating…"}>
          {editing ? "Save changes" : "Create profile"}
        </SubmitButton>
      </div>
    </form>
  );
}
