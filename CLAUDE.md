# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

LocalNFC — a shared loyalty network for a high street. A customer carries **one**
identity card; each member shop keeps its own stamp card against it. Staff scan
the customer at the till, which is what ties a stamp to an actual purchase.

`DESIGN.md` holds the visual system. The build plan — phases, data model,
security model, Wallet architecture — is at
https://claude.ai/code/artifact/487b9c13-c738-4853-8034-8ef67d1fe42a

## Commands

```bash
# Install (pnpm only — npm/yarn are blocked by a preinstall guard)
pnpm install

# 1. Emulators first — nothing works without them in local mode
pnpm run emulators                    # auth :9099, firestore :8080, UI :4000

# 2. Demo merchants and offers
pnpm run seed

# Optional: a believable month of customers, stamps, rewards and joins across
# the three demo shops, so the owner dashboard has something to show. Prints the
# demo owners' emails (e.g. staff-cafe-nero-0@example.com). Emulator only.
pnpm run seed:activity

# 3. The app
pnpm --filter @workspace/local-nfc run dev     # :3000

# Inspect the database (Admin SDK — bypasses rules, unlike curl).
# Prints each customer's full scan code, which you need constantly in dev.
pnpm run inspect

# Integration test for every value-moving function: stamping (replay, cooldown,
# full card, unknown code, no claim), redeeming (replay, card not full) and
# undoing (cooldown handed back, repeat, colleague, spent stamp, other shop),
# joining (attribution, rejoin, first touch wins, junk terminal, anonymous caller),
# the owner dashboard and network view, removing staff, and GDPR export/delete.
pnpm --filter @workspace/scripts run test-scan

# Dev-only grants
pnpm --filter @workspace/scripts run grant-admin <uid>
pnpm --filter @workspace/scripts run grant-staff <email> <merchantId> [owner|staff]
pnpm --filter @workspace/scripts run stamp <uid> <merchantId> [count]

# Typecheck everything
pnpm run typecheck

# Push rules and indexes to the real project (localnfc-network, alias `prod`)
pnpm run rules:deploy

# Production build — targets localnfc-network via .env.production.local
pnpm --filter @workspace/local-nfc run build

# Build and publish to https://localnfc-network.web.app (hosting + rules + indexes).
pnpm run deploy:web

# Deploy the Cloud Functions (Blaze plan; ~2 min).
npx firebase deploy --only functions --project prod

# Operator scripts against the REAL project (they bypass security rules):
#   gcloud auth application-default login          # once per machine
#   FIREBASE_PROJECT_ID=localnfc-network pnpm run seed
```

Note: pnpm 11 runs a silent `pnpm install` before every `pnpm run`. That inner
install carries no pnpm user agent, which is why the `preinstall` guard blocks
`npm`/`yarn`/`bun` by name rather than allowing only `pnpm/*`. It also fails
hard on any dependency whose build script is neither approved nor refused —
when a new one appears, set it to `true` or `false` under `allowBuilds` in
`pnpm-workspace.yaml`.

## Architecture

pnpm monorepo. The backend is **Firebase** — Firestore for data, Firebase Auth
for identity, Cloud Functions (from P1) for anything that moves value.

| Path | Purpose |
|---|---|
| `artifacts/local-nfc` | The React frontend. The only running app today. |
| `functions` | `@workspace/functions` — Cloud Functions. The only thing that can write a stamp. |
| `scripts` | `@workspace/scripts` — Admin SDK operator tools (seed, inspect, grants, stamp, test-scan). |
| `firestore.rules` | The security model. Read this before touching the data layer. |
| `firebase.json`, `.firebaserc` | Emulator config, `demo-localnfc` project. |

### Retired, pending deletion

`artifacts/api-server`, `lib/api-spec`, `lib/api-client-react`, `lib/api-zod`
and `lib/db` are the previous Express + OpenAPI + Drizzle stack. Nothing imports
them any more. They are still on disk only so the change can be reviewed; delete
them and their `tsconfig.json` project references when you are happy.

### Frontend (`artifacts/local-nfc`)

React 19, Vite, Tailwind CSS v4, Wouter, shadcn/ui, framer-motion.

- `src/lib/firebase.ts` — app init. **Auth is registered before Firestore is
  initialised, and that order matters**: Firestore binds its credentials
  provider at init time, so initialising it first makes every request
  unauthenticated. The symptom is subtle — public reads keep working while every
  rule that checks `request.auth` silently denies.
- `src/lib/data/types.ts` — domain types plus the Firestore↔ISO converters.
  Timestamps become ISO strings at this boundary; the UI never sees a `Timestamp`.
- `src/lib/data/hooks.ts` — realtime reads. Every hook is an `onSnapshot`
  subscription, so a stamp lands on the customer's screen with no refetch.
- `src/lib/data/mutations.ts` — the writes a client is allowed to make.
- `src/lib/auth-context.tsx` — registration (email link or Google) and the
  sign-in dialog.

**Emulator vs real project**: `src/lib/firebase.ts` switches on the presence of
`VITE_FIREBASE_API_KEY`. Absent → emulator against `demo-localnfc`. Present →
the real project. The real config lives in `.env.production.local`, which Vite
reads for **builds only**, so `dev` is always the emulator. Never put it in
`.env.local` — that would point everyday development at production.

The real project is **`localnfc-network`**, alias `prod`; Firestore is in
`europe-west1`. The default alias stays `demo-localnfc`, so any CLI command
without `--project prod` hits the emulator's project, never production.
`FIREBASE-SETUP.md` tracks what is and isn't configured on it.
The emulator config carries an `authDomain` even though nothing is hosted
there: Google sign-in refuses to start without one (`auth/auth-domain-config-required`),
and because email links don't need it, a missing one only shows up on the
Google button.

**Routes** (Wouter): `/`, `/explore`, `/company/:id`, `/profile`, `/admin`, plus:

- `/j/:slug?t=<terminal>` — the join page. The counter poster's QR opens it.
  Signed out: the shop and a **Join** button. Signed in: the card is taken
  automatically and the scan code is shown. `/nfc/:slug` renders the same page
  with the terminal recorded as `nfc`. A shop's page links here too
  ("Get this card"), so there is one join flow everywhere.
- `/card/:merchantId` — the establishment card: one shop's card in that shop's
  colours, with the scan code. Until Wallet passes land this *is* the card, and
  its design is what those passes will carry. The code is black on white at
  232px whatever the shop's colour, the screen is kept awake while it is open
  (`src/lib/use-wake-lock.ts`), and a stamp arriving via `onSnapshot` animates in
  with "Stamp added". "My cards" on `/` and `/profile` link here.
- `/m/scan` — the staff till scanner.
- `/m/poster/:merchantId` — the printable counter poster, with a field for the
  terminal it will stand at.
- `/m/dashboard` — the owner's dashboard: headline numbers, stamps per day,
  sign-ups by terminal, the network view, staff management and recent activity.
  Owners only; linked from the till header. Refreshes on request, not live.

**Staff routes (`/m/*`) render without the customer chrome.** `App.tsx` switches
shells on the path: no navbar, no footer, no bottom tab bar. A till screen with
"My cards" in thumb reach invites someone to leave it mid-transaction.

### Cloud Functions (`functions/`)

`src/admin.ts` is the bootstrap module and **every other module must import it
first**. It calls `initializeApp()` and `setGlobalOptions({ region })`. Both have
to happen before anything else runs, and ES module hoisting means putting either
in `index.ts` is too late — Firestore gets touched before the app exists, and
`onCall` registers in the default region instead of `europe-west1`. Both of those
failed exactly this way during P1.

- `scanCustomer` — staff claim required. The merchant comes from the **caller's
  claim**, never the payload, so staff cannot stamp another shop's card.
  Idempotent on a client-supplied `scanId`, which becomes the `stampEvents`
  document id. The replay check runs *before* the cooldown check, so retrying a
  successful scan returns the original success rather than a confusing refusal.
- `setStaffRole` — owner claim required. Sets the custom claim and the roster row.
- `joinMerchant` — a registered customer takes a card at a shop, by `joinSlug`.
  Creates the card at **zero** stamps, follows the shop, and records
  attribution: `customers.joinedVia` (first touch wins — never overwritten) and
  a `joins/{uid}_{merchantId}` row. It grants no stamp on purpose: the join QR
  is printed on a poster, so anything it grants can be claimed from a photo of
  it. Refuses anonymous sessions and accounts with no profile yet.
- `merchantDashboard` — owner claim. Everything on `/m/dashboard`, computed
  from the ledger, `redemptions` and `joins` (none of which a client can read)
  for the caller's shop only. Days are bucketed in the shop's timezone
  (`merchant.timezone`, default `Europe/Madrid`). The network view comes from
  `joins`: who arrived via another shop, and where this shop's newcomers went.
  Cards are counted with a collection-group query on `cards.merchantId`, which
  is why every card write stores `merchantId` even though it is the doc id.
- `removeStaff` — owner claim. Clears the claim, revokes refresh tokens, and
  marks the roster row inactive (never deleted, so past stamps keep a name).
  An owner cannot remove themselves.
- `rotateIdentityCode` — the customer retires their scan code and gets a new
  one. New `identityIndex` row and deletion of the old one happen in the same
  transaction, so a code resolves to exactly one person and never to both.
  Stamps, cards and rewards are untouched: they hang off the uid, not the
  token. One rotation a minute (`codeRotatedAt`). Wallet passes (P6) will carry
  the code, so they must be reissued on rotation.
- `exportMyData` / `deleteMyAccount` — the customer's GDPR rights, caller only.
  Delete needs the literal `confirm: "DELETE"`, refuses shop owners, deletes
  profile, cards, `identityIndex` and `joins`, and **de-identifies** the
  customer's `stampEvents` and `redemptions` (`customerUid: null`, `erasedAt`)
  rather than deleting them, so a shop's historical counts don't change.
- `redeemReward` — the second beat of a reward. A scan that finds a full card
  only *reports* `REWARD_DUE`; nothing is spent until staff hand the item over
  and confirm. Takes the customer's **code, not their uid**, so a reward can only
  be spent for someone standing at the till. Idempotent on a client-supplied
  `redemptionId`; the till reuses the same id on a retry. The `redemptions` row
  snapshots `rewardText` and `goal`, because the shop may change its terms later.
- `voidStamp` — undoes a mistaken stamp by its event id (the `scanId`). Staff:
  their own stamps, for 15 minutes. Owners: any of the shop's. Refuses a stamp
  already spent on a reward. The event is marked `voidedAt`, never deleted. Each
  stamp event stores `prevStampAt`, so voiding the latest stamp hands the
  cooldown back without querying the ledger.

A card's only status is `rewardsClaimed`. There are no tiers.

**Second-generation functions are not public by default.** After the *first*
deploy every callable answered `403 Forbidden` to the app; they need
`roles/run.invoker` for `allUsers` on each Cloud Run service (the callable
protocol does its own auth — the caller's ID token is checked inside the
function, which is what `requireStaff`/`requireOwner` do):

```bash
gcloud run services list --project localnfc-network --region europe-west1 --format='value(metadata.name)' |
  xargs -I{} gcloud run services add-iam-policy-binding {} --region europe-west1 \
    --project localnfc-network --member=allUsers --role=roles/run.invoker --quiet
```

## Theme

Light, dark or the phone's setting, in `src/lib/theme.tsx`, toggled from the
navbar and the till header. The choice is in `localStorage` under `lnfc_theme`
and is **also applied by an inline script in `index.html` before first paint** —
keep the two in step, or a customer opening their card at night gets a white
flash. Dark values live under `.dark` in `src/index.css`.

## Google reviews

Merchants may hold a `googlePlaceId`. With one, a customer is invited to review
that shop — **once**, after their second stamp there or after a reward — from
`components/app/review-ask.tsx`, shown on the home screen and the shop's card.

Three rules, and they are not style preferences:

- **Never offer anything in exchange.** Not a stamp, not a draw, not "help us
  and we'll help you". Incentivised reviews breach Google's policy and, in the
  EU, the Omnibus Directive; the penalty lands on the merchant, not on us.
- **Never ask only the customers likely to be positive.** That is review
  gating, and it breaches the same policy. Everyone eligible is asked.
- **Never make anything conditional on a review being written.** Google does
  not tell us whether one was, `reviewAsks` records only that the invitation
  was shown and whether it was opened, and the dashboard says exactly that.

Shops can also ask directly:

- `requestReview` (staff claim) — from the till, for the customer just served.
  Staff judgement beats a visit count, so this invites on a first visit too.
- `askRegulars` (owner claim) — everyone with 3+ stamps there, up to 50 a run,
  once a week. The cap and the cooldown are the point: reviews arriving in a
  burst look fake to Google and get filtered out.

Both write `status: 'invited'`, which the customer's app treats as "show this
now". Neither can override a `never`, and neither re-asks inside 90 days.

`customers/{uid}/reviewAsks/{merchantId}` is client-written (it carries no
value) and rule-limited to the four customer-set statuses — `invited` is
server-only. "Not now" snoozes 90 days; "tapped" and "never" end it for good.

## Rules you must not break

- **A stamp is never a client-side write.** `customers/{uid}/cards/**` is
  `allow write: if false`. Stamps come from the Admin SDK only — the dev `stamp`
  script today, a Cloud Function behind a staff claim from P1. Making cards
  client-writable reopens the exact hole the merchant-scan model exists to close.
- **The identity QR identifies, it does not authorize.** The payload is a random
  128-bit token, never the uid. `identityIndex/{token} → uid` is server-read
  only. Adding stamps may be code-only; spending a reward takes a second
  confirmation.
- **Attribution is server-written.** `joinedVia` is not a client-creatable field
  on `customers`, or anyone could credit whichever shop they liked.
- **Verify data with `pnpm run inspect`, not `curl`.** The emulator's REST API
  enforces rules, so curling `customers` or `identityIndex` returns an empty
  body — which reads exactly like an empty collection and is not one.

## Driving the app headlessly

For CDP-driven checks, launch Chrome with a **fresh `--user-data-dir` per run**.
Never clear site storage under an open page: Chrome queues the IndexedDB delete
behind the open connection, and every later open of
`firestore/[DEFAULT]/demo-localnfc/main` waits on it forever. The app then sits
on its loading state with no network traffic and no error, which looks exactly
like an app bug and is not one.

## Auth model

**Customers are registered accounts** — an email sign-in link (no password) or
Google. There is no anonymous session: anyone can browse the directory, but a
card and a scan code exist only after registering. The rules enforce it
(`isRegistered()` on customer and `identityIndex` creation), and an anonymous
session left over from an older build is signed out on load.

The customer document is created on first sign-in. Google usually supplies a
name; the email-link path does not, so the dialog asks "What should shops call
you?" before the account counts as signed in. The email link returns to the
exact page it was requested from — a join link keeps its shop and `?t=` — and
the sign-in parameters are stripped from the URL afterwards.

In the emulator no mail is sent: the dialog shows the generated link. Google
opens the emulator's fake account picker, not real Google.

`useAuth()` gives `uid` (null when signed out), `profile` (the customer doc) and
`currentUser` (the profile once it has a name — this is what page-level
signed-in / signed-out branches test). `openLogin("Join Café Nero")` sets the
dialog heading; passing it straight to `onClick` is safe.

## Access model

Two separate things:

- **Network operator** — an `admins/{uid}` document. Manages the whole
  directory at `/admin`. Granted with `grant-admin`. It stays a document rather
  than a claim because it is the bootstrap path that creates the first merchant
  owner.
- **Merchant staff** — a `{ merchantId, role }` custom claim on the auth token.
  Gates `/m/scan` and every callable. An owner adds their own staff by email
  through `setStaffRole`; the *first* owner of a shop is created with
  `grant-staff`, since by definition no owner exists yet to do it.

**Custom claims only appear on a freshly minted token.** After any role change
the client must call `getIdToken(true)` — the scanner's "Refresh access" button
does exactly that.

## Shop branding

`StampCard` takes an optional `brand` (from `brandFrom()`) and `logo`: the
shop's colour paints the header band and the next-stamp ring. Earned stamps stay
amber on every card, because amber means earned value across the whole product.

Merchants store one `brandColor`. Foreground, tint and ink are derived from its
luminance in `src/lib/brand.ts`, so a shop picking pale yellow cannot produce an
unreadable card. Never read `brandColor` directly in a component — call
`brandFrom()` and use what it returns.

## Git

**No AI attribution in this repository.** Commits, merges and pull requests
carry no `Co-Authored-By: Claude` and no `Claude-Session` trailer. Set globally
in `~/.claude/settings.json` under `attribution`; repeated here because the
setting lives on one machine and this rule belongs to the project.

## Key conventions

- **Routing**: Wouter, not React Router. Mounted with `base={import.meta.env.BASE_URL}`.
- **Zod**: import from `zod/v4`, not `zod`.
- **UI components**: shadcn primitives in `src/components/ui/`. Application-level
  design-system pieces — `Button`, `Panel`, `StampCard`, `IdentityCode` — live in
  `src/components/app/`. Compose new surfaces from `components/app/kit.tsx`.
- **No hex literals in application code.** Everything reads the token layer in
  `src/index.css`. Amber (`--accent-fill`) means earned value and nothing else.
- **Shared versions**: pinned in `pnpm-workspace.yaml` under `catalog:`. Use the
  `catalog:` protocol rather than a version string. **`functions/package.json` is
  the one exception**: Cloud Build installs it with npm, which fails on
  `catalog:` (`EUNSUPPORTEDPROTOCOL`), so its versions are written out in full
  and must be kept in step with the catalog by hand.
- **Supply-chain**: `minimumReleaseAge: 1440` is set — pnpm refuses packages
  published less than a day ago. Do not disable it.
