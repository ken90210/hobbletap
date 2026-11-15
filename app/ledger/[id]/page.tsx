import Link from "next/link";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import {
  STATUS_LABEL,
  TAX_LABEL,
  TYPE_LABEL,
  computeBalance,
  fmtDate,
  money,
  owes,
  ventureAmount,
  type Entry,
  type LedgerEvent,
  type Member,
} from "@/lib/ledger";
import { EntryActions } from "./EntryActions";
import { SharesForm } from "./SharesForm";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILTERS = [
  ["all", "All"],
  ["review", "Your review"],
  ["disputed", "Disputed"],
  ["income", "Money in"],
] as const;
type Filter = (typeof FILTERS)[number][0];

export default async function LedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ f?: string; added?: string }>;
}) {
  const { id } = await params;
  const { f, added } = await searchParams;
  if (!UUID.test(id)) notFound();
  const filter: Filter = FILTERS.some(([k]) => k === f) ? (f as Filter) : "all";

  const { supabase, user } = await getUser();
  const me = user!.id;
  const [{ data: ledger }, { data: memberRows }, { data: entryRows }, { data: eventRows }] = await Promise.all([
    supabase.from("ledgers").select("id, name, structure").eq("id", id).maybeSingle(),
    supabase.from("ledger_members").select("ledger_id, user_id, label, cost_share").eq("ledger_id", id).order("joined_at"),
    supabase
      .from("ledger_entries")
      .select("*")
      .eq("ledger_id", id)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("ledger_events")
      .select("id, entry_id, actor, action, note, created_at")
      .eq("ledger_id", id)
      .order("created_at", { ascending: true })
      .limit(5000),
  ]);
  if (!ledger) notFound();

  const members = (memberRows ?? []) as Member[];
  const entries = (entryRows ?? []) as Entry[];
  const events = (eventRows ?? []) as LedgerEvent[];
  const label = (uid: string | null) =>
    uid ? members.find((m) => m.user_id === uid)?.label ?? "A former partner" : "Business account";

  const agreed = computeBalance(entries.filter((e) => e.status === "approved"), members);
  const ifApproved = computeBalance(entries.filter((e) => e.status === "approved" || e.status === "pending"), members);
  const agreedOwes = owes(agreed, members);
  const pendingOwes = owes(ifApproved, members);
  const pendingCount = entries.filter((e) => e.status === "pending").length;
  const toReview = entries.filter((e) => (e.status === "pending" || e.status === "disputed") && e.created_by !== me);

  const visible = entries.filter((e) => {
    if (filter === "review") return (e.status === "pending" || e.status === "disputed") && e.created_by !== me;
    if (filter === "disputed") return e.status === "disputed";
    if (filter === "income") return e.entry_type === "income";
    return true;
  });

  // Receipts are private: short-lived signed links, made per page load
  const paths = visible.map((e) => e.receipt_path).filter((p): p is string => !!p);
  const signed: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage.from("ledger-receipts").createSignedUrls(paths, 60 * 30);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed[s.path] = s.signedUrl;
  }

  const eventsFor = (entryId: string) => events.filter((ev) => ev.entry_id === entryId);
  const settingsLog = events.filter((ev) => !ev.entry_id).slice(-6).reverse();

  return (
    <div className="stack" style={{ gap: 26 }}>
      <div className="page-head">
        <span className="eyebrow">{ledger.structure} · Private to the partners</span>
        <h1>{ledger.name} ledger</h1>
      </div>

      {added ? <p className="notice ok" role="status">Saved. It counts once the other partner approves it.</p> : null}

      {/* Balance */}
      <section className="panel balance" aria-labelledby="bal-h">
        <span className="eyebrow" id="bal-h">Agreed balance</span>
        <p className="verdict">
          {agreedOwes && !agreedOwes.square ? (
            <>
              {agreedOwes.from.label} owes {agreedOwes.to.label}
              <span className="amt">{money(agreedOwes.pence)}</span>
            </>
          ) : (
            <>
              All square<span className="amt">{money(0)}</span>
            </>
          )}
        </p>
        {pendingCount ? (
          <p className="muted">
            {pendingCount} {pendingCount === 1 ? "entry is" : "entries are"} waiting for approval. If approved:{" "}
            <b>
              {pendingOwes && !pendingOwes.square
                ? `${pendingOwes.from.label} would owe ${pendingOwes.to.label} ${money(pendingOwes.pence)}`
                : "all square"}
            </b>
            .
          </p>
        ) : null}
        <div className="partners">
          {members.map((m, i) => (
            <div className={`partner p${i % 2}`} key={m.user_id}>
              <h3>
                {m.label}
                {m.user_id === me ? <span className="you">you</span> : null}
              </h3>
              <span className="muted small">Cost share {Number(m.cost_share)}%</span>
              <dl>
                <dt>Paid for the venture</dt>
                <dd>{money(agreed.paid[m.user_id])}</dd>
                <dt>Sales received</dt>
                <dd>{money(agreed.received[m.user_id])}</dd>
                <dt>Their share, after income</dt>
                <dd>{money(agreed.share[m.user_id])}</dd>
              </dl>
            </div>
          ))}
        </div>
        {agreed.businessPaid || agreed.businessReceived ? (
          <p className="muted small">
            Business account: paid {money(agreed.businessPaid)}, received {money(agreed.businessReceived)}. These don't move the
            balance between partners.
          </p>
        ) : null}
        <p className="muted small">
          Counts approved entries only. This is an internal reconciliation between partners, not a legal debt, and it doesn't
          decide who owns any asset.
        </p>
      </section>

      {/* Toolbar */}
      <div className="row between">
        <nav className="seg" aria-label="Filter entries">
          {FILTERS.map(([k, l]) => (
            <Link key={k} href={k === "all" ? `/ledger/${id}` : `/ledger/${id}?f=${k}`} aria-current={filter === k ? "page" : undefined}>
              {k === "review" && toReview.length ? `${l} (${toReview.length})` : l}
            </Link>
          ))}
        </nav>
        <div className="row">
          <Link className="btn quiet small" href={`/ledger/${id}/prices`}>Price finds</Link>
          <a className="btn quiet small" href={`/ledger/${id}/export`}>Export CSV</a>
          <Link className="btn small" href={`/ledger/${id}/new`}>+ Add entry</Link>
        </div>
      </div>

      {/* Entries */}
      <section aria-label="Entries" className="entries">
        {visible.length === 0 ? (
          <div className="empty">
            <h2>{entries.length ? "Nothing here" : "No entries yet"}</h2>
            <p className="muted">
              {entries.length
                ? "No entries match this filter."
                : "Add the first spend, such as the domain or the NFC test cards, with who paid and a receipt. Older costs count too, so log them while you both remember."}
            </p>
          </div>
        ) : (
          visible.map((e) => {
            const who =
              e.entry_type === "settle"
                ? "Settle-up"
                : e.entry_type === "income"
                  ? `Received by ${label(e.paid_by)}`
                  : `Paid by ${label(e.paid_by)}`;
            const receiptUrl = e.receipt_path ? signed[e.receipt_path] : undefined;
            return (
              <details className="entry" key={e.id}>
                <summary>
                  <span className="t">{e.entry_type === "settle" ? `${label(e.settle_from)} paid ${label(e.settle_to)}` : e.description}</span>
                  <span className={`a${e.amount_pence < 0 ? " neg" : ""}`}>
                    {e.entry_type === "income" && e.amount_pence > 0 ? "+" : ""}
                    {money(e.amount_pence)}
                  </span>
                  <span className="meta">
                    {fmtDate(e.entry_date)} · {who}
                    {e.entry_type !== "settle" && e.ledger_share < 100 ? <span className="chip">Venture {e.ledger_share}%</span> : null}
                    {e.corrects_id ? <span className="chip">Correction</span> : null}
                  </span>
                  <span className={`pill ${e.status}`}>{STATUS_LABEL[e.status]}</span>
                </summary>
                <div className="entry-body">
                  <dl className="facts">
                    <div><dt>Type</dt><dd>{TYPE_LABEL[e.entry_type]}</dd></div>
                    {e.entry_type !== "settle" ? (
                      <>
                        {e.category ? <div><dt>Category</dt><dd>{e.category}</dd></div> : null}
                        <div><dt>Charged to this venture</dt><dd>{e.ledger_share}% = {money(ventureAmount(e))}</dd></div>
                      </>
                    ) : null}
                    {e.entry_type === "spend" ? (
                      <>
                        <div><dt>VAT on receipt</dt><dd>{e.vat_pence ? money(e.vat_pence) : "None shown"}</dd></div>
                        <div><dt>Tax treatment</dt><dd>{TAX_LABEL[e.tax_treatment]}</dd></div>
                        <div>
                          <dt>Flags</dt>
                          <dd>
                            {[e.is_capital && "Capital purchase", e.is_pre_trading && "Pre-trading cost", e.is_mixed_use && "Home or vehicle use"]
                              .filter(Boolean)
                              .join(", ") || "None"}
                          </dd>
                        </div>
                      </>
                    ) : null}
                    <div><dt>Added by</dt><dd>{label(e.created_by)}</dd></div>
                  </dl>
                  {e.purpose ? (
                    <div>
                      <span className="eyebrow">{e.entry_type === "spend" ? "Business purpose" : "Note"}</span>
                      <p>{e.purpose}</p>
                    </div>
                  ) : null}
                  {e.receipt_path ? (
                    receiptUrl ? (
                      <div className="receipt">
                        <span className="eyebrow">Receipt</span>
                        {e.receipt_path.endsWith(".pdf") ? (
                          <a href={receiptUrl} target="_blank" rel="noopener noreferrer">Open receipt (PDF)</a>
                        ) : (
                          <a href={receiptUrl} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={receiptUrl} alt={`Receipt for ${e.description}`} loading="lazy" />
                          </a>
                        )}
                      </div>
                    ) : (
                      <p className="muted small">Receipt attached, but it couldn't be loaded. Refresh to try again.</p>
                    )
                  ) : e.entry_type === "spend" ? (
                    <p className="muted small">No receipt{e.no_receipt_reason ? `: ${e.no_receipt_reason}` : "."}</p>
                  ) : null}
                  {e.corrected_by_id ? <p className="muted small">A correction has been added for this entry.</p> : null}
                  <div>
                    <span className="eyebrow">Audit trail</span>
                    <ol className="log">
                      {eventsFor(e.id).map((ev) => (
                        <li key={ev.id}>
                          {fmtDate(ev.created_at)} · {ev.actor ? label(ev.actor) : "Site owner"} {ev.action}
                          {ev.note ? `: “${ev.note}”` : ""}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <EntryActions
                    ledgerId={id}
                    entryId={e.id}
                    status={e.status}
                    mine={e.created_by === me}
                    canCorrect={e.status === "approved" && !e.corrected_by_id && !e.corrects_id}
                    otherLabel={members.find((m) => m.user_id !== me)?.label ?? "The other partner"}
                  />
                </div>
              </details>
            );
          })
        )}
      </section>

      {/* Settings */}
      <details className="panel tint settings">
        <summary><b>Cost shares &amp; how this works</b></summary>
        <div className="stack">
          <p className="muted">
            Every transaction is recorded once. A cost paid by one partner counts as their contribution, and each partner then carries
            their cost share of everything charged to the venture. Approved entries can't be edited: a correction cancels the original
            and both stay in the trail. Tax treatment is a label for the accountant, not a decision about what's deductible.
          </p>
          <SharesForm ledgerId={id} members={members.map((m) => ({ id: m.user_id, label: m.label, share: Number(m.cost_share) }))} />
          {settingsLog.length ? (
            <div>
              <span className="eyebrow">Recent changes</span>
              <ol className="log">
                {settingsLog.map((ev) => (
                  <li key={ev.id}>
                    {fmtDate(ev.created_at)} · {ev.actor ? label(ev.actor) : "Site owner"} {ev.action}
                    {ev.note ? `: ${ev.note}` : ""}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
