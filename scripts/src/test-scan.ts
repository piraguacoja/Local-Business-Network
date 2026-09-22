import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* Integration test for the value-moving functions against the emulator:
   scanCustomer (stamp, replay, cooldown, full card, unknown code, no claim),
   redeemReward (spend, replay, not full) and voidStamp (undo, cooldown handed
   back, repeat, a colleague's stamp, a spent stamp, another shop). Run after
   `seed`. */

const FN_BASE = 'http://127.0.0.1:5101/demo-localnfc/europe-west1';
const FN = `${FN_BASE}/scanCustomer`;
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

// --- signed-in callers, each with whatever claim the test needs ---------------
const signIn = async (claims: Record<string, string> | null) => {
  const user = await getAuth(app).createUser({
    email: `t-${crypto.randomUUID().slice(0, 8)}@example.com`,
  });
  if (claims) await getAuth(app).setCustomUserClaims(user.uid, claims);
  const custom = await getAuth(app).createCustomToken(user.uid);
  const res = await fetch(`${AUTH}/accounts:signInWithCustomToken?key=demo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return ((await res.json()) as { idToken: string }).idToken;
};

/** Calls a function; returns { result } or { error } without throwing. */
const call = async (name: string, data: unknown, token: string) => {
  const res = await fetch(`${FN_BASE}/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ data }),
  });
  return (await res.json()) as {
    result?: Record<string, unknown>;
    error?: { status?: string; message?: string };
  };
};

const idToken = await signIn({ merchantId: MERCHANT, role: 'owner' });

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

const cardRef = db.collection('customers').doc(customerUid).collection('cards').doc(MERCHANT);
const redeem = (redemptionId: string, token = idToken) =>
  call('redeemReward', { identityToken, redemptionId }, token);
const voidIt = (eventId: string, token = idToken) => call('voidStamp', { eventId }, token);

console.log('\n7. redeeming a full card (still 10/10 from test 4)');
const redemptionId = crypto.randomUUID();
const spent = (await redeem(redemptionId)).result!;
check('status', spent.status, 'REDEEMED');
check('card reset', spent.stamps, 0);
check('rewards claimed', spent.rewardsClaimed, 1);
const ledger = await db.collection('redemptions').doc(redemptionId).get();
check('redemption recorded with its terms', ledger.data()?.rewardText, 'a free coffee');

console.log('\n8. the same confirmation sent twice');
const again = (await redeem(redemptionId)).result!;
check('flagged as replay', again.replayed, true);
check('not spent twice', again.rewardsClaimed, 1);

console.log('\n9. redeeming a card that is not full');
const early = (await redeem(crypto.randomUUID())).result!;
check('status', early.status, 'NOT_ELIGIBLE');

console.log('\n10. undoing a stamp hands the cooldown back');
await cardRef.set({ lastStampAt: null }, { merge: true });
const mistake = (await call('scanCustomer',
  { identityToken, scanId: crypto.randomUUID() }, idToken)).result!;
check('stamped', mistake.status, 'STAMPED');
check('returns its event id', typeof mistake.eventId, 'string');
const undone = (await voidIt(String(mistake.eventId))).result!;
check('card back to 0', undone.stamps, 0);
const rescan = (await call('scanCustomer',
  { identityToken, scanId: crypto.randomUUID() }, idToken)).result!;
check('can be stamped again at once', rescan.status, 'STAMPED');

console.log('\n11. undoing the same stamp twice');
const twice = (await voidIt(String(mistake.eventId))).result!;
check('reported, not repeated', twice.alreadyVoided, true);
check('count unchanged', twice.stamps, 1);

console.log("\n12. staff cannot undo a colleague's stamp");
const colleague = await signIn({ merchantId: MERCHANT, role: 'staff' });
const colleagueTry = await voidIt(String(rescan.eventId), colleague);
check('refused', colleagueTry.error?.status, 'PERMISSION_DENIED');

console.log('\n13. another shop cannot see this shop\'s stamps');
const rival = await signIn({ merchantId: 'sharp-barber', role: 'owner' });
const rivalTry = await voidIt(String(rescan.eventId), rival);
check('looks like it does not exist', rivalTry.error?.status, 'NOT_FOUND');

console.log('\n14. a stamp already spent on a reward cannot be undone');
await cardRef.set({ stamps: 10 }, { merge: true });
await redeem(crypto.randomUUID());
const spentVoid = await voidIt(String(rescan.eventId));
check('refused', spentVoid.error?.status, 'FAILED_PRECONDITION');

console.log(`\n${failures === 0 ? '✓ all checks passed' : `✗ ${failures} check(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
