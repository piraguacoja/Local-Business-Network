import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* Integration test for the value-moving functions against the emulator:
   scanCustomer (stamp, replay, cooldown, full card, unknown code, no claim),
   redeemReward (spend, replay, not full), voidStamp (undo, cooldown handed
   back, repeat, a colleague's stamp, a spent stamp, another shop) and
   joinMerchant (attribution, rejoin, first touch wins, junk terminal, anonymous
   caller, no profile). Run after `seed`. */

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

// --- joinMerchant ------------------------------------------------------------
const joinerUid = `joiner-${Date.now()}`;
const joinerToken = crypto.randomUUID();
await db.collection('customers').doc(joinerUid).set({
  displayName: 'Pau Serra',
  email: 'pau@example.com',
  avatar: '',
  identityToken: joinerToken,
  isAnonymous: false,
  followedMerchants: [],
  createdAt: FieldValue.serverTimestamp(),
  updatedAt: FieldValue.serverTimestamp(),
});
await getAuth(app).createUser({ uid: joinerUid, email: `j-${Date.now()}@example.com` });
const joinerCustom = await getAuth(app).createCustomToken(joinerUid);
const joinerId = ((await (await fetch(`${AUTH}/accounts:signInWithCustomToken?key=demo`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ token: joinerCustom, returnSecureToken: true }),
})).json()) as { idToken: string }).idToken;
const join = (joinSlug: string, terminal: string | undefined, token = joinerId) =>
  call('joinMerchant', { joinSlug, terminal }, token);
const joinerDoc = () => db.collection('customers').doc(joinerUid).get();

console.log('\n15. joining a shop that does not exist');
check('refused', (await join('no-such-shop', 'counter')).error?.status, 'NOT_FOUND');

console.log('\n16. first join, from till-2');
const first16 = (await join('cafe-nero', 'till-2')).result!;
check('new card', first16.newCard, true);
check('new to the network', first16.newToNetwork, true);
const joinedCard = await db.collection('customers').doc(joinerUid)
  .collection('cards').doc('cafe-nero').get();
check('card starts at zero — joining grants no stamp', joinedCard.data()?.stamps, 0);
const via = (await joinerDoc()).data()?.joinedVia;
check('attributed to the shop', via?.merchantId, 'cafe-nero');
check('attributed to the till', via?.terminal, 'till-2');
check('follows the shop', (await joinerDoc()).data()?.followedMerchants, ['cafe-nero']);
const joinRow = await db.collection('joins').doc(`${joinerUid}_cafe-nero`).get();
check('join recorded for the merchant', joinRow.data()?.newToNetwork, true);

console.log('\n17. scanning the poster again');
const again17 = (await join('cafe-nero', 'till-2')).result!;
check('no second card', again17.newCard, false);

console.log('\n18. joining a second shop — first touch keeps the credit');
const second = (await join('green-grocer', 'counter')).result!;
check('new card', second.newCard, true);
check('not new to the network', second.newToNetwork, false);
check('credit stays with the first shop', (await joinerDoc()).data()?.joinedVia?.merchantId, 'cafe-nero');

console.log('\n19. a junk terminal is dropped, not stored');
await join('sharp-barber', '<script>alert(1)</script>');
const junk = await db.collection('joins').doc(`${joinerUid}_sharp-barber`).get();
check('terminal stored as null', junk.data()?.terminal, null);

console.log('\n20. an anonymous session cannot hold a card');
const anon = (await (await fetch(`${AUTH}/accounts:signUp?key=demo`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ returnSecureToken: true }),
})).json()) as { idToken: string };
check('refused', (await join('cafe-nero', 'counter', anon.idToken)).error?.status, 'FAILED_PRECONDITION');

console.log('\n21. an account with no profile yet');
const bare = await signIn(null);
check('refused', (await join('cafe-nero', 'counter', bare)).error?.status, 'FAILED_PRECONDITION');

console.log(`\n${failures === 0 ? '✓ all checks passed' : `✗ ${failures} check(s) failed`}`);
process.exit(failures === 0 ? 0 : 1);
