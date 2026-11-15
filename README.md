# Hobble Tap

Digital profiles and NFC cards. One login manages many profiles: Hobble Tap business profiles and Beep Bop personal profiles.

**Stack:** Next.js (App Router) on Vercel · Supabase (Auth + Postgres) · GoHighLevel later for CRM only.

## What's here

| Path | What it is |
|---|---|
| `public/index.html` | Marketing homepage, served unchanged at `/` |
| `/signup`, `/login` | Email + password accounts (Supabase Auth) |
| `/dashboard` | My profiles: create, switch, edit, publish, archive, delete |
| `/dashboard/p/[id]` | Edit one profile, its visibility and social links |
| `/p/[slug]` | Public profile page (Paperless or Beep Bop style) |
| `/p/[slug]/vcard` | "Save contact" file |
| `/order` | 6-step order quiz; saves to `orders`, then Stripe or a quote |
| `/dashboard/p/[id]` | Also: photo + logo upload, buttons (Google review, discount, booking, menu…), QR code, 30-day stats, leads |
| `/dashboard/cards` | Claim a printed card by its code, or make a link for a blank NFC card; point each card at a profile or item |
| `/dashboard/family` | Family items (keys, bags, bikes…) with last-seen and finder sightings |
| `/dashboard/orders` | Customer order tracking |
| `/c/[code]` | What every NFC chip opens: logs the tap, then goes to the profile, item or place |
| `/t/[code]` | Finder page for a family item tag |
| `/explore` | Public tags around the city (landmarks, stations, parks, benches) |
| `/audit`, `/contact` | Free paper audit and contact forms (saved to `enquiries`) |
| `/admin` | Admin only: stats, orders, enquiries, card codes, places, all profiles |
| `/ledger` | Private partner ledger (Ken and Mark only): spends, money in, settle-ups, receipts, approvals, balance, CSV export |
| `supabase/migrations/` | Database tables, security rules and the public-profile function |

## Setup

1. **Database:** run each file in `supabase/migrations/` once, in order, in Supabase → SQL Editor.
2. **Vercel environment variables** (Settings → Environment Variables, for Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`); never the service role / secret key
3. **Supabase → Authentication → URL Configuration:**
   - Site URL: `https://paperless-society-two.vercel.app`
   - Redirect URLs: `https://paperless-society-two.vercel.app/**` and `https://paperless-society-*.vercel.app/**`

## Admins

Admin access is by email in the `admins` table (starts with globalhobble@gmail.com). Add another in Supabase SQL Editor:
`insert into public.admins (email) values ('someone@example.com');`

## Security model

- Row Level Security: users can only read and change their own profiles and links.
- Visitors never read tables directly. Public pages call `get_public_profile(slug)`, which returns published profiles only and leaves out hidden fields.
- No secret keys in the app. Only the public anon key is used.

## Local development

```bash
cp .env.example .env.local   # fill in the two values
npm install
npm run dev
```

## Partner ledger (`/ledger`)

A private shared spending ledger for the Hobble Tap partners. Not linked from the public site and not indexed.

**Set up once**

1. Run `supabase/migrations/0005_ledger.sql` in Supabase → SQL Editor. It creates the tables, the rules, the private `ledger-receipts` storage bucket and the "Hobble Tap" ledger.
2. Ken and Mark each sign up on the site (`/signup`) with the email they'll use.
3. Add both as partners from the SQL Editor (this can't be done from the site):

   ```sql
   select public.ledger_admin_add_member('Hobble Tap', 'ken-email@example.com', 'Ken', 50);
   select public.ledger_admin_add_member('Hobble Tap', 'mark-email@example.com', 'Mark', 50);
   ```

   The last number is each person's cost share; together they must make 100. Either partner can change it later on the ledger page, and the change is logged.
4. Open `/ledger` and sign in.

**Price finds (`/ledger/<id>/prices`)**

Prices the partners spot, kept apart from the accounts. Shows "this week so far" (Sunday to today) and the latest AI price check.

- Database: `supabase/migrations/0006_price_finds.sql` (applied).
- AI check: Supabase Edge Function `supabase/functions/price-review`. Needs the Edge Function secret `ANTHROPIC_API_KEY` (Supabase → Edge Functions → Secrets).
- The first check is run from the page. After that pg_cron runs it every Monday at 07:41 UTC; partners can also run one any time.

**Rules the database enforces**

- Only partners can see entries, the audit trail and receipts. Receipts open through short-lived private links.
- Nobody writes to the tables directly; every change goes through a checked function.
- An entry counts in the agreed balance only after the *other* partner approves it.
- Approved entries can't be edited or deleted. A correction adds an equal and opposite entry, and both stay in the trail.
- Every action is logged with who did it and when.
- Tax treatment is a label for the accountant, not a decision about what's deductible. The balance is an internal reconciliation between partners, not a legal debt, and doesn't decide who owns any asset.

Another venture later: run `ledger_admin_add_member('New venture name', ...)` with new people. It creates that ledger and only its members can see it.
