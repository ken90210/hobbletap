import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { BUTTON_KINDS, PLATFORMS, type Profile, type ProfileButton, type SocialLink } from "@/lib/profiles";
import { ProfileForm } from "../../ProfileForm";
import { ProfileSwitcher } from "@/components/ProfileSwitcher";
import { CopyLink } from "@/components/CopyLink";
import { SubmitButton } from "@/components/SubmitButton";
import { deleteLead, makeDefault, moveButton, moveSocialLink, removeButton, removeSocialLink, setStatus } from "../../actions";
import { AddButtonForm, AddLinkForm, DeleteForm, ImageForm } from "./forms";
import { QrCode } from "@/components/QrCode";

export const metadata: Metadata = { title: "Edit profile" };

export default async function EditProfile({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { supabase, user } = await getUser();
  // RLS means this only ever returns the signed-in user's own profiles
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [{ data: profile }, { data: all }, { data: links }, { data: btns }, { data: events }, { data: leadRows }, { data: cardRows }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).eq("owner_user_id", user?.id ?? "").maybeSingle(),
    supabase.from("profiles").select("id, display_name, brand").eq("owner_user_id", user?.id ?? "").neq("status", "archived").order("created_at"),
    supabase.from("social_links").select("*").eq("profile_id", id).order("display_order"),
    supabase.from("profile_buttons").select("*").eq("profile_id", id).order("display_order"),
    supabase.from("profile_events").select("kind").eq("profile_id", id).gte("created_at", since).limit(10000),
    supabase.from("leads").select("*").eq("profile_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("cards").select("code, label, tap_count").eq("profile_id", id),
  ]);
  if (!profile) notFound();

  const p = profile as Profile;
  const socials = (links ?? []) as SocialLink[];
  const buttons = (btns ?? []) as ProfileButton[];
  const counts: Record<string, number> = {};
  for (const e of events ?? []) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  const leads = (leadRows ?? []) as { id: string; name: string; email: string | null; phone: string | null; message: string | null; created_at: string }[];
  const cards = cardRows ?? [];
  const origin = await siteOrigin();
  const url = `${origin}/p/${p.slug}`;
  const switcherList = all?.some((x) => x.id === p.id) ? all : [...(all ?? []), p];

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div className="row between">
        <Link href="/dashboard">← My profiles</Link>
        {switcherList && switcherList.length > 1 ? <ProfileSwitcher current={p.id} profiles={switcherList} /> : null}
      </div>

      <div className="page-head">
        <div className="row">
          <span className={`pill ${p.brand}`}>{p.brand === "beepbop" ? "Beep Bop" : "Business"}</span>
          <span className={`pill ${p.status}`}>{p.status === "published" ? "Live" : p.status === "draft" ? "Draft" : "Archived"}</span>
          {p.is_default ? <span className="pill default">Default</span> : null}
        </div>
        <h1>{p.display_name}</h1>
      </div>

      {created ? <p className="notice ok">Profile created as a draft. Add your links, then publish it when you&apos;re ready.</p> : null}

      {/* Publish + share */}
      <section className="panel tint">
        <h2>{p.status === "published" ? "Your profile is live" : p.status === "draft" ? "Ready to go live?" : "This profile is archived"}</h2>
        {p.status === "published" ? (
          <>
            <p style={{ overflowWrap: "anywhere" }}>
              <a href={`/p/${p.slug}`} target="_blank" rel="noopener">{url.replace(/^https?:\/\//, "")}</a>
            </p>
            <div className="row">
              <CopyLink url={url} className="btn small" />
              <a className="btn quiet small" href={`/p/${p.slug}`} target="_blank" rel="noopener">View</a>
              <StatusButton id={p.id} status="draft" label="Unpublish" />
            </div>
          </>
        ) : p.status === "draft" ? (
          <>
            <p>Publishing makes your page visible at its link. Only details you&apos;ve chosen to show will appear.</p>
            <div className="row">
              <StatusButton id={p.id} status="published" label="Publish profile" primary />
            </div>
          </>
        ) : (
          <div className="row">
            <StatusButton id={p.id} status="draft" label="Restore as draft" primary />
          </div>
        )}
        {!p.is_default && p.status !== "archived" ? (
          <form action={makeDefault}>
            <input type="hidden" name="id" value={p.id} />
            <SubmitButton className="linkish" pending="Saving…">Make this my default profile</SubmitButton>
          </form>
        ) : null}
      </section>

      {p.status === "published" ? (
        <section className="panel">
          <h2>Last 30 days</h2>
          <div className="stats">
            <Stat n={counts.view} label="Profile views" />
            <Stat n={counts.tap} label="Card taps" />
            <Stat n={counts.qr} label="QR scans" />
            <Stat n={counts.save} label="Contacts saved" />
            <Stat n={counts.lead} label="New leads" />
          </div>
        </section>
      ) : null}

      <section className="panel">
        <h2>Share it</h2>
        <div className="share-grid">
          <div className="stack" style={{ gap: 8 }}>
            <b>QR code</b>
            <p className="muted">Print it on flyers, menus, shop windows or the back of your card. Scans are counted separately.</p>
            <QrCode url={`${url}?src=qr`} filename={`${p.slug}-qr`} dark={p.brand === "beepbop" ? "#3d7bff" : "#0f172a"} />
          </div>
          <div className="stack" style={{ gap: 8 }}>
            <b>NFC cards</b>
            {cards.length ? (
              <ul className="plain">
                {cards.map((c) => (
                  <li key={c.code}><code>{c.code}</code> {c.label ? `· ${c.label}` : ""} <span className="muted">· {c.tap_count} taps</span></li>
                ))}
              </ul>
            ) : (
              <p className="muted">No cards point here yet.</p>
            )}
            <Link className="btn quiet small" href="/dashboard/cards">Manage cards</Link>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>Photo and logo</h2>
        <div className="grid-2">
          <ImageForm profileId={p.id} kind="avatar" current={p.avatar_url} label="Profile photo" />
          <ImageForm profileId={p.id} kind="logo" current={p.logo_url} label={p.brand === "beepbop" ? "Banner picture" : "Company logo"} />
        </div>
      </section>

      <section className="panel">
        <h2>Details</h2>
        <ProfileForm key={p.id} brand={p.brand} profile={p} origin={origin} />
      </section>

      <section className="panel">
        <div className="stack" style={{ gap: 4 }}>
          <h2>Social links</h2>
          <p className="muted">These appear on this profile only. Your other profiles keep their own.</p>
        </div>
        {socials.length ? (
          <ul className="links">
            {socials.map((s, i) => (
              <li key={s.id}>
                <div>
                  <b>{PLATFORMS[s.platform]?.label ?? s.platform}</b>
                  <div className="u">{s.url}</div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <form action={moveSocialLink}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="profile_id" value={p.id} />
                    <input type="hidden" name="dir" value="up" />
                    <button className="icon-btn" type="submit" disabled={i === 0} aria-label={`Move ${PLATFORMS[s.platform]?.label} up`}>↑</button>
                  </form>
                  <form action={moveSocialLink}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="profile_id" value={p.id} />
                    <input type="hidden" name="dir" value="down" />
                    <button className="icon-btn" type="submit" disabled={i === socials.length - 1} aria-label={`Move ${PLATFORMS[s.platform]?.label} down`}>↓</button>
                  </form>
                  <form action={removeSocialLink}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="icon-btn" type="submit" aria-label={`Remove ${PLATFORMS[s.platform]?.label}`}>✕</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No links yet. Add the two or three you want people to see.</p>
        )}
        <AddLinkForm profileId={p.id} />
      </section>

      <section className="panel">
        <div className="stack" style={{ gap: 4 }}>
          <h2>Buttons</h2>
          <p className="muted">Big tappable buttons at the top of your page. Shops: put your Google review link first, then a next-visit discount.</p>
        </div>
        {buttons.length ? (
          <ul className="links">
            {buttons.map((b, i) => (
              <li key={b.id}>
                <div>
                  <b>{BUTTON_KINDS[b.kind]?.icon} {b.label}</b>
                  <div className="u">{b.url}</div>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <form action={moveButton}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="profile_id" value={p.id} />
                    <input type="hidden" name="dir" value="up" />
                    <button className="icon-btn" type="submit" disabled={i === 0} aria-label={`Move ${b.label} up`}>↑</button>
                  </form>
                  <form action={moveButton}>
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="profile_id" value={p.id} />
                    <input type="hidden" name="dir" value="down" />
                    <button className="icon-btn" type="submit" disabled={i === buttons.length - 1} aria-label={`Move ${b.label} down`}>↓</button>
                  </form>
                  <form action={removeButton}>
                    <input type="hidden" name="id" value={b.id} />
                    <button className="icon-btn" type="submit" aria-label={`Remove ${b.label}`}>✕</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        <AddButtonForm profileId={p.id} />
      </section>

      <section className="panel">
        <div className="stack" style={{ gap: 4 }}>
          <h2>Leads</h2>
          <p className="muted">People who shared their details with you from your page.</p>
        </div>
        {leads.length ? (
          <ul className="links">
            {leads.map((l) => (
              <li key={l.id}>
                <div>
                  <b>{l.name}</b>{" "}
                  <span className="muted">· {new Date(l.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
                  <div className="u">
                    {l.email ? <a href={`mailto:${l.email}`}>{l.email}</a> : null}
                    {l.email && l.phone ? " · " : null}
                    {l.phone ? <a href={`tel:${l.phone.replace(/\s/g, "")}`}>{l.phone}</a> : null}
                  </div>
                  {l.message ? <div className="u">“{l.message}”</div> : null}
                </div>
                <form action={deleteLead}>
                  <input type="hidden" name="id" value={l.id} />
                  <button className="icon-btn" type="submit" aria-label={`Delete lead from ${l.name}`}>✕</button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">No leads yet. Visitors see a &ldquo;Share your details&rdquo; form on your page.</p>
        )}
      </section>

      <section className="panel">
        <h2>Archive or delete</h2>
        {p.status !== "archived" ? (
          <div className="row">
            <p className="muted" style={{ flex: "1 1 240px" }}>Archiving hides the page but keeps everything, so you can restore it later.</p>
            <StatusButton id={p.id} status="archived" label="Archive" />
          </div>
        ) : null}
        <DeleteForm profileId={p.id} />
      </section>
    </div>
  );
}

function StatusButton({ id, status, label, primary }: { id: string; status: string; label: string; primary?: boolean }) {
  return (
    <form action={setStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton className={primary ? "btn" : "btn quiet small"} pending="Saving…">{label}</SubmitButton>
    </form>
  );
}

function Stat({ n, label }: { n?: number; label: string }) {
  return (
    <div className="stat">
      <b>{n ?? 0}</b>
      <span>{label}</span>
    </div>
  );
}
