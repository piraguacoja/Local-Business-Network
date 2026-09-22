import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* Integration test for scanCustomer against the emulator. Exercises the four
   outcomes that matter: a stamp, a replayed scan, the cooldown, and a full
   card. Run after `seed`. */

const FN = 'http://127.0.0.1:5101/demo-localnfc/europe-west1/scanCustomer';
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
const MERCHANT = 'cafe-nero';

const { app, db, usingEmulator } = connect();
report(usingEmulator);

let failures = 0;
const check = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failures += 1;
  console.log(`  ${ok ? '✓' : '✗'} ${label}${ok ? '' : `  got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
};

// --- a staff member, with the claim the function requires --------------------
const staffEmail = `till-${Date.now()}@example.com`;
const staff = await getAuth(app).createUser({ email: staffEmail, password: 'test-password' });
await getAuth(app).setCustomUserClaims(staff.uid, { merchantId: MERCHANT, role: 'owner' });

const custom = await getAuth(app).createCustomToken(staff.uid);
const exchanged = await fetch(`${AUTH}/accounts:signInWithCustomToken?key=demo`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ token: custom, returnSecureToken: true }),
});
const { idToken } = (await exchanged.json()) as { idToken: string };

// --- a customer with a code -------------------------------------------------
const customerUid = `test-customer-${Date.now()}`;
const identityToken = crypto.randomUUID();
await db.collection('customers').doc(customerUid).set({
  displayName: 'Maria Solé',
  email: 'maria@example.com',
  avatar: '',
  identityToken,
  isAnonymous: false,
  followedMerchants: [],
  joinedVia: null,
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});
await db.collection('identityIndex').doc(identityToken).set({
  uid: customerUid,
  createdAt: FieldValue.serverTimestamp(),
});

const scan = async (token: string, scanId: string) => {
  const res = await fetch(FN, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ data: { identityToken: token, scanId, terminal: 'test' } }),
  });
  const body = (await res.json()) as { result?: Record<string, unknown>; error?: unknown };
  if (body.error) throw new Error(JSON.stringify(body.error));
  return body.result!;
};

console.log('\n1. a normal scan');
const first = await scan(identityToken, crypto.randomUUID());
check('status', first.status, 'STAMPED');
check('stamps', first.stamps, 1);
check('goal', first.goal, 10);
check('customer name', (first.customer as { name: string }).name, 'Maria Solé');

console.log('\n2. the same scan replayed (double-tap, retry)');
// Clear the cooldown left by test 1, or the retry would be refused for that
// reason instead — and we would learn nothing about idempotency.
await db.collection('customers').doc(customerUid).collection('cards').doc(MERCHANT)
  .set({ lastStampAt: null }, { merge: true });
const replayId = crypto.randomUUID();
await scan(identityToken, replayId);
const replayed = await scan(identityToken, replayId);
check('flagged as replay', replayed.replayed, true);
check('count did not move', replayed.stamps, 2);

console.log('\n3. cooldown (Café Nero allows one per 240 min)');
const tooSoon = await scan(identityToken, crypto.randomUUID());
check('status', tooSoon.status, 'TOO_SOON');
check('has a next eligible time', typeof tooSoon.nextEligibleAt, 'string');

console.log('\n4. a full card is not stamped further');
await db.collection('customers').doc(customerUid).collection('cards').doc(MERCHANT).set(
  { stamps: 10, lastStampAt: null },
  { merge: true },
);
const full = await scan(identityToken, crypto.randomUUID());
check('status', full.status, 'REWARD_DUE');
check('stamps unchanged', full.stamps, 10);
check('reward text passed through', full.rewardText, 'a free coffee');

console.log('\n5. an unknown code');
const unknown = await scan(crypto.randomUUID(), crypto.randomUUID());
check('status', unknown.status, 'NOT_FOUND');

console.log('\n6. a caller with no staff claim is refused');
const civilian = await getAuth(app).createUser({ email: `civ-${Date.now()}@example.com` });
const civToken = await getAuth(app).createCustomToken(civilian.uid);
const civExchange = await fetch(`${AUTH}/accounts:signInWithCustomToken?key=demo`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ token: civToken, returnSecureToken: true }),
});
const { idToken: civId } = (await civExchange.json()) as { idToken: string };
const refused = await fetch(FN, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${civId}` },
  body: JSON.stringify({ data: { identityToken, scanId: crypto.randomUUID() } }),
});
const refusedBody = (await refused.json()) as { error?: { status?: string } };
check('rejected', refusedBody.error?.status, 'PERMISSION_DENIED');

console.log(`\n${failures === 0 ? '✓ all checks passed' : `✗ ${failures} check(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
