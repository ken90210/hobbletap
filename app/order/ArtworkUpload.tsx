"use client";
import { useId, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";

export type Artwork = { path: string; name: string; size: number; warning?: string };

const MAX_FILES = 3;
const MAX_BYTES = 20 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
// A card is 85.6 × 54 mm; at 300 dpi that's about 1011 × 638 pixels
const MIN_LONG = 1011;
const MIN_SHORT = 638;

let _client: ReturnType<typeof createClient> | null = null;
function client() {
  if (_client) return _client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
  _client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return _client;
}

async function printWarning(file: File): Promise<string | undefined> {
  if (!file.type.startsWith("image/")) return undefined;
  try {
    const bmp = await createImageBitmap(file);
    const long = Math.max(bmp.width, bmp.height);
    const short = Math.min(bmp.width, bmp.height);
    bmp.close();
    if (long < MIN_LONG || short < MIN_SHORT) {
      return `This image is ${long} × ${short} pixels, so it may print blurry. If you have a bigger version or a PDF, use that instead.`;
    }
  } catch {}
  return undefined;
}

/** Uploads one file to private storage (only our team can open it). Throws a plain-English Error. */
export async function uploadOrderFile(file: File, opts: { imagesOnly?: boolean; checkPrint?: boolean } = {}): Promise<Artwork> {
  const ext = TYPES[file.type];
  if (!ext || (opts.imagesOnly && ext === "pdf")) {
    throw new Error(`“${file.name}” isn't ${opts.imagesOnly ? "a PNG, JPG or WebP image" : "a PNG, JPG, WebP or PDF"}. Save it as one of those and try again.`);
  }
  if (file.size > MAX_BYTES) throw new Error(`“${file.name}” is over 20 MB. Try a smaller export.`);
  const path = `pending/${crypto.randomUUID()}.${ext}`;
  const { error } = await client().storage.from("order-artwork").upload(path, file, { contentType: file.type, upsert: false });
  if (error) {
    console.error(error);
    throw new Error(`“${file.name}” didn't upload. Check your connection and try again.`);
  }
  return { path, name: file.name, size: file.size, warning: opts.checkPrint ? await printWarning(file) : undefined };
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Several files (card artwork). */
export function ArtworkUpload({ files, onChange, label = "Upload your card artwork" }: { files: Artwork[]; onChange: (f: Artwork[]) => void; label?: string }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const room = MAX_FILES - files.length;
    const picked = [...list].slice(0, room);
    if (list.length > room) setError(`You can add up to ${MAX_FILES} files.`);
    setBusy(true);
    const added: Artwork[] = [];
    try {
      for (const file of picked) {
        try {
          added.push(await uploadOrderFile(file, { checkPrint: true }));
        } catch (e) {
          setError((e as Error).message);
        }
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
    if (added.length) onChange([...files, ...added]);
  }

  return (
    <div className="artwork">
      <label htmlFor={id}>
        {label} <small>Optional · up to {MAX_FILES} files</small>
      </label>
      <p className="muted small">
        A finished card design, or anything you want printed. PNG, JPG or PDF, up to 20 MB each. For a sharp print, use a
        PDF or an image at least 1011 × 638 pixels. Only our team can see these files.
      </p>
      {files.length ? (
        <ul className="artwork-list">
          {files.map((f) => (
            <li key={f.path}>
              <div className="row between">
                <span className="artwork-name">
                  <b>{f.name}</b> <span className="muted small">{kb(f.size)} · uploaded</span>
                </span>
                <button type="button" className="linkish small" onClick={() => onChange(files.filter((x) => x.path !== f.path))}>
                  Remove
                </button>
              </div>
              {f.warning ? <p className="artwork-warn small">{f.warning}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {files.length < MAX_FILES ? (
        <div>
          <input
            ref={input}
            id={id}
            className="artwork-input"
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"
            multiple
            disabled={busy}
            onChange={(e) => add(e.target.files)}
          />
          <button type="button" className="btn quiet" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : files.length ? "Add another file" : "Choose files"}
          </button>
        </div>
      ) : null}
      {error ? <p className="notice error" role="alert">{error}</p> : null}
    </div>
  );
}

/** One file (profile picture, logo, cover image). */
export function FileField({
  label,
  hint,
  value,
  name,
  onChange,
  imagesOnly = true,
  checkPrint = false,
}: {
  label: string;
  hint?: string;
  value?: string;
  name?: string;
  onChange: (path: string, name: string) => void;
  imagesOnly?: boolean;
  checkPrint?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | undefined>();

  async function pick(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const up = await uploadOrderFile(file, { imagesOnly, checkPrint });
      setWarning(up.warning);
      onChange(up.path, up.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="artwork">
      <label htmlFor={id}>
        {label} <small>Optional</small>
      </label>
      {hint ? <p className="muted small">{hint}</p> : null}
      {value ? (
        <ul className="artwork-list">
          <li>
            <div className="row between">
              <span className="artwork-name"><b>{name || "File"}</b> <span className="muted small">uploaded</span></span>
              <button type="button" className="linkish small" onClick={() => { setWarning(undefined); onChange("", ""); }}>Remove</button>
            </div>
            {warning ? <p className="artwork-warn small">{warning}</p> : null}
          </li>
        </ul>
      ) : (
        <div>
          <input
            ref={input}
            id={id}
            className="artwork-input"
            type="file"
            accept={imagesOnly ? ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" : ".png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf"}
            disabled={busy}
            onChange={(e) => pick(e.target.files)}
          />
          <button type="button" className="btn quiet" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Uploading…" : "Choose file"}
          </button>
        </div>
      )}
      {error ? <p className="notice error" role="alert">{error}</p> : null}
    </div>
  );
}
