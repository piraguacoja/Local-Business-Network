# Firebase setup

## Status — 22 September 2026

The real project exists: **`localnfc-network`** (display name LocalNFC), alias
`prod` in `.firebaserc`. The default alias stays on the emulator's
`demo-localnfc`, so no everyday command can reach production by accident.

| Step | State |
|---|---|
| Project created | ✅ `localnfc-network` |
| Web app registered | ✅ config in `artifacts/local-nfc/.env.production.local` (git-ignored) |
| Firestore database | ✅ `europe-west1` — **permanent, cannot be moved** |
| Security rules + indexes | ✅ deployed with `pnpm run rules:deploy` |
| Authentication | ✅ Email link + Google on, Anonymous off (console, 22 Sep) |
| Cloud Functions | ⏳ needs the Blaze plan |
| Hosting | ✅ https://localnfc-network.web.app — `pnpm run deploy:web` |

**Authentication was started from the console**, deliberately: the API route
that could do it from the CLI upgrades the project to Identity Platform, which
is billed differently. Email link and Google are on, Anonymous is off.
Authorized domains: `localhost`, `localnfc-network.firebaseapp.com`,
`localnfc-network.web.app` — add the real domain when there is one.

**Verified 22 Sep** with a production build served locally: the app reads real
Firestore (never the emulator), the Google button reaches accounts.google.com,
no console errors, and the dev-only `window.__lnfc` handle is absent.

**What works on the real project today:** browsing and signing in. Joining a
shop, stamping, rewards, staff roles, the dashboard and the GDPR export/delete
are Cloud Functions, so they wait for Blaze. The directory is empty until shops
are added.

Hosting sends every path to `index.html` (so `/j/<slug>` links from posters
work) with `Cache-Control: no-cache`, so a redeploy shows up immediately; the
content-hashed files under `/assets/` are cached for a year.

**Which config the app uses:** `pnpm --filter @workspace/local-nfc run dev`
always uses the emulator. `run build` (and `run serve`, which previews that
build) uses the real project, because Vite only reads `.env.production.local`
for production builds.

The sections below are the original step-by-step guide, kept for reference.

## 1. Create the project

1. https://console.firebase.google.com → **Add project** → name it (e.g. `localnfc`).
   Google Analytics is not needed.
2. **Build → Authentication → Get started**, then enable two providers:
   - **Email/Password** → and inside it switch on **Email link (passwordless sign-in)**.
     Leave the password option itself off.
   - **Google** → pick a support email and save.

   Do **not** enable Anonymous. Customers are registered accounts, and the
   rules refuse a profile to an anonymous session anyway.

   Then **Authentication → Settings → Authorized domains**: add the domain the
   app will be served from. `localhost` is there by default. Both email links
   and Google sign-in fail on a domain that isn't listed.
3. **Build → Firestore Database → Create database** → production mode, pick a
   region near your merchants (`europe-west1` for Spain).
4. **Project settings → Your apps → Web (`</>`)** → register an app → copy the
   `firebaseConfig` object.

## 2. Point the app at it

```bash
cp artifacts/local-nfc/.env.example artifacts/local-nfc/.env.local
```

Fill in the six values from `firebaseConfig`. The presence of
`VITE_FIREBASE_API_KEY` is what switches the app off the emulator — nothing else
needs changing.

Then set the real project id for the CLI:

```bash
# .firebaserc — replace "demo-localnfc"
firebase use --add
```

## 3. Push the security rules

The rules are the product's safety model, not boilerplate — push them before
anyone touches the app.

```bash
pnpm run rules:deploy
```

## 4. Seed and grant yourself operator access

```bash
# Service-account key: Project settings → Service accounts → Generate new private key
export GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/serviceAccountKey.json
export FIREBASE_PROJECT_ID=<your-project-id>
unset FIRESTORE_EMULATOR_HOST

pnpm run seed
pnpm run inspect                       # confirm it landed
```

Then open the app, go to `/admin`, and run the `grant-admin` command it prints.

`serviceAccountKey.json` is already in `.gitignore`. Keep it out of the repo.

## 5. Before P1

Cloud Functions requires the **Blaze** plan — a card on file, though the free
quota is generous and this app will sit well inside it. Upgrade under
**Project settings → Usage and billing**. Nothing before P1 needs it.

---

## Working locally (no console access needed)

```bash
pnpm run emulators      # terminal 1 — auth :9099, firestore :8080, UI :4000
pnpm run seed           # terminal 2
pnpm --filter @workspace/local-nfc run dev
```

The emulator uses project `demo-localnfc`, which Firebase treats as fully
offline — no credentials, no billing, no network calls out.

### Dev-only grants

Stamps are server-issued by design, so there is no way to create one from the
UI. Until P1's Cloud Function exists, use the Admin SDK scripts:

```bash
pnpm run inspect                                    # find your uid
pnpm --filter @workspace/scripts run stamp <uid> cafe-nero 7
pnpm --filter @workspace/scripts run grant-admin <uid>
```

`stamp` runs the real write path — appends to the `stampEvents` ledger and
updates the card projection in one transaction — so the model gets exercised
properly rather than faked with a counter.

### Signing in locally

The emulator never sends mail. Enter an email in the dialog and it shows the
generated sign-in link directly; click it, then give a name.

**Continue with Google** opens the emulator's stand-in account picker instead of
real Google: choose **Add new account**, then **Auto-generate user information**
(or type a name and email) and sign in. No Google account is involved.
