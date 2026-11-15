import type { Metadata } from "next";
import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { initials, type Profile } from "@/lib/profiles";
import { CopyLink } from "@/components/CopyLink";

export const metadata: Metadata = { title: "My profiles" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const { supabase, user } = await getUser();
  const origin = await siteOrigin();
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("owner_user_id", user?.id ?? "")
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  const profiles = (data ?? []) as Profile[];
  const active = profiles.filter((p) => p.status !== "archived");
  const archived = profiles.filter((p) => p.status === "archived");

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div className="page-head">
        <h1>My profiles</h1>
        <p>
          One login for every side of you. Signed in as <b>{user?.email}</b>.
        </p>
      </div>

      {deleted ? <p className="notice ok">Profile deleted.</p> : null}

      <div className="row">
        <Link className="btn" href="/dashboard/new?brand=paperless">+ Business profile</Link>
        <Link className="btn beepbop" href="/dashboard/new?brand=beepbop">+ Beep Bop personal profile</Link>
      </div>

      {active.length === 0 ? (
        <div className="panel tint">
          <h2>No profiles yet</h2>
          <p>
            Start with a <b>business profile</b> for your company, or a <b>Beep Bop</b> profile for personal sharing. You can add as many as you
            need, all under this one login.
          </p>
        </div>
      ) : (
        <div className="profiles">
          {active.map((p) => (
            <ProfileCard key={p.id} p={p} origin={origin} />
          ))}
        </div>
      )}

      {archived.length ? (
        <details>
          <summary className="muted">Archived ({archived.length})</summary>
          <div className="profiles" style={{ marginTop: 14 }}>
            {archived.map((p) => (
              <ProfileCard key={p.id} p={p} origin={origin} />
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function ProfileCard({ p, origin }: { p: Profile; origin: string }) {
  const url = `${origin}/p/${p.slug}`;
  const subtitle = [p.job_title, p.company_name].filter(Boolean).join(" · ");
  return (
    <article className="profile-card">
      <div className="row">
        <span className={`pill ${p.brand}`}>{p.brand === "beepbop" ? "Beep Bop" : "Business"}</span>
        <span className={`pill ${p.status}`}>{p.status === "published" ? "Live" : p.status === "draft" ? "Draft" : "Archived"}</span>
        {p.is_default ? <span className="pill default">Default</span> : null}
      </div>
      <div className="who">
        <span className={`avatar ${p.brand}`} aria-hidden="true">{initials(p.display_name)}</span>
        <div>
          <h3>{p.display_name}</h3>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
          <p className="url">{url.replace(/^https?:\/\//, "")}</p>
        </div>
      </div>
      <div className="row">
        <Link className="btn small" href={`/dashboard/p/${p.id}`}>Edit</Link>
        {p.status === "published" ? (
          <>
            <a className="btn quiet small" href={`/p/${p.slug}`} target="_blank" rel="noopener">View</a>
            <CopyLink url={url} />
          </>
        ) : null}
      </div>
    </article>
  );
}
