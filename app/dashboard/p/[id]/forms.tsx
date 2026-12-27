"use client";
import { useActionState, useRef, useEffect, useState } from "react";
import { addButton, addSocialLink, deleteProfile, removeImage, uploadImage, type FormState } from "../../actions";
import { SubmitButton } from "@/components/SubmitButton";
import { BUTTON_KINDS, PLATFORMS, type ButtonKind } from "@/lib/profiles";

export function AddLinkForm({ profileId }: { profileId: string }) {
  const [state, action] = useActionState<FormState, FormData>(addSocialLink, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved) formRef.current?.reset();
  }, [state]);
  return (
    <form action={action} ref={formRef}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <input type="hidden" name="profile_id" value={profileId} />
      <div className="inline-form">
        <label htmlFor="sl-platform">
          Platform
          <select id="sl-platform" name="platform" defaultValue="instagram">
            {Object.entries(PLATFORMS).map(([key, p]) => (
              <option key={key} value={key}>{p.label}</option>
            ))}
          </select>
        </label>
        <label htmlFor="sl-url">
          Link or @username
          <input id="sl-url" name="url" type="text" placeholder="@yourname or full link" required />
        </label>
        <SubmitButton className="btn secondary" pending="Adding…">Add link</SubmitButton>
      </div>
    </form>
  );
}

export function DeleteForm({ profileId }: { profileId: string }) {
  const [state, action] = useActionState<FormState, FormData>(deleteProfile, undefined);
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div>
        <button type="button" className="linkish" style={{ color: "var(--red)" }} onClick={() => setOpen(true)}>
          Delete this profile permanently
        </button>
      </div>
    );
  }
  return (
    <form action={action} className="panel" style={{ borderColor: "var(--red)" }}>
      <p>
        This deletes the profile and its social links for good. Anyone with the link, or a sticker pointing to it, will see &ldquo;not found&rdquo;.
      </p>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <input type="hidden" name="id" value={profileId} />
      <label htmlFor="del-confirm">
        Type DELETE to confirm
        <input id="del-confirm" name="confirm" type="text" autoComplete="off" required />
      </label>
      <div className="row">
        <SubmitButton className="btn danger" pending="Deleting…">Delete profile</SubmitButton>
        <button type="button" className="btn quiet" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

export function ImageForm({ profileId, kind, current, label }: { profileId: string; kind: "avatar" | "logo"; current: string | null; label: string }) {
  const [state, action] = useActionState<FormState, FormData>(uploadImage, undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved) {
      formRef.current?.reset();
      setPreview(null);
    }
  }, [state]);
  const shown = preview ?? current;
  return (
    <form action={action} ref={formRef} className="image-form">
      <input type="hidden" name="profile_id" value={profileId} />
      <input type="hidden" name="kind" value={kind} />
      <div className={`image-slot ${kind}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown ? <img src={shown} alt="" /> : <span aria-hidden="true">{kind === "logo" ? "Logo" : "Photo"}</span>}
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <b>{label}</b>
        <input
          type="file"
          name="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          aria-label={`Choose ${label.toLowerCase()}`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            setPreview(f ? URL.createObjectURL(f) : null);
          }}
        />
        {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
        {state?.saved ? <p className="notice ok" role="status">Uploaded.</p> : null}
        <div className="row">
          {preview ? <SubmitButton className="btn small" pending="Uploading…">Upload</SubmitButton> : null}
          {current && !preview ? (
            <button className="btn quiet small" type="submit" formAction={removeImage}>Remove</button>
          ) : null}
        </div>
      </div>
    </form>
  );
}

export function AddButtonForm({ profileId }: { profileId: string }) {
  const [state, action] = useActionState<FormState, FormData>(addButton, undefined);
  const [kind, setKind] = useState<ButtonKind>("review");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.saved) formRef.current?.reset();
  }, [state]);
  return (
    <form action={action} ref={formRef} className="stack" style={{ gap: 10 }}>
      {state?.error ? <p className="notice error" role="alert">{state.error}</p> : null}
      <input type="hidden" name="profile_id" value={profileId} />
      <div className="grid-2">
        <label htmlFor="bt-kind">
          Button type
          <select id="bt-kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as ButtonKind)}>
            {Object.entries(BUTTON_KINDS).map(([key, b]) => (
              <option key={key} value={key}>{b.label}</option>
            ))}
          </select>
        </label>
        <label htmlFor="bt-label">
          Button text <small>Optional</small>
          <input id="bt-label" name="label" type="text" maxLength={60} placeholder={BUTTON_KINDS[kind].label} />
        </label>
      </div>
      <label htmlFor="bt-url">
        Link
        <input id="bt-url" name="url" type="text" inputMode="url" required placeholder={BUTTON_KINDS[kind].hint} />
      </label>
      <div className="row">
        <SubmitButton className="btn secondary" pending="Adding…">Add button</SubmitButton>
      </div>
    </form>
  );
}
