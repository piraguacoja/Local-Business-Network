import { getAuth } from 'firebase-admin/auth';
import { Timestamp } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* =============================================================================
   A believable month of activity, so the merchant dashboard has something to
   show. Emulator only — it refuses to run against a live project.

   Creates customers who join shops (with first-touch attribution, some
   arriving via a neighbour), get stamped on separate days by named staff, and
   occasionally claim a reward. Writes the same shapes the Cloud Functions
   write: stampEvents + card projection, redemptions, joins, joinedVia.

   Run after `seed`. Safe to re-run: every run adds a fresh cohort.
   ========================================================================== */

const { app, db, usingEmulator } = connect();
report(usingEmulator);
if (!usingEmulator) {
  console.error('seed-activity writes fake customers. Emulator only.');
  process.exit(1);
}

const SHOPS = ['cafe-nero', 'green-grocer', 'sharp-barber'] as const;
const TERMINALS = ['counter', 'till-2', 'window', 'nfc'];
const NAMES = [
  'Laia Font', 'Jordi Mas', 'Marta Soler', 'Pol Vila', 'Clara Serra', 'Arnau Puig',
  'Júlia Roig', 'Oriol Camps', 'Noa Riera', 'Biel Pons', 'Emma Costa', 'Nil Ferrer',
  'Ona Vidal', 'Martí Sala', 'Carla Bosch', 'Pau Mora', 'Aina Gil', 'Èric Rius',
  'Mia Prat', 'Hugo Sanz', 'Lola Marín', 'Leo Ruiz',
];

// Deterministic-enough randomness, so a screenshot is reproducible run to run.
let seedN = 20260922;
const rand = () => ((seedN = (seedN * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const daysAgo = (d: number, hour = 9 + Math.floor(rand() * 10)) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(hour, Math.floor(rand() * 60), 0, 0);
  return Timestamp.fromDate(t);
};

// ---------------------------------------------------------------- staff
const staffIds: Record<string, string[]> = {};
for (const shop of SHOPS) {
  const merchant = await db.collection('merchants').doc(shop).get();
  if (!merchant.exists) {
    console.error(`No merchant "${shop}". Run \`pnpm run seed\` first.`);
    process.exit(1);
  }
  staffIds[shop] = [];
  for (const [i, name] of [`${shop.split('-')[0]} owner`, `${shop.split('-')[0]} weekend`].entries()) {
    const uid = `staff-${shop}-${i}`;
    const role = i === 0 ? 'owner' : 'staff';
    await getAuth(app).getUser(uid).catch(() =>
      getAuth(app).createUser({ uid, email: `${uid}@example.com`, displayName: name }),
    );
    await getAuth(app).setCustomUserClaims(uid, { merchantId: shop, role });
    await db.collection('merchants').doc(shop).collection('staff').doc(uid).set(
      { email: `${uid}@example.com`, role, displayName: name, active: true },
      { merge: true },
    );
    staffIds[shop]!.push(uid);
  }
}

// ---------------------------------------------------------------- customers
const run = Date.now().toString(36);
let stamps = 0;
let rewards = 0;
let joins = 0;

for (const [n, name] of NAMES.entries()) {
  const uid = `demo-${run}-${n}`;
  const token = crypto.randomUUID();
  const home = pick(SHOPS);
  // Most people join one or two shops; a few become regulars across the street.
  const extra = SHOPS.filter((s) => s !== home && rand() < 0.45);
  const shops = [home, ...extra];
  const firstDay = 5 + Math.floor(rand() * 24);

  const customerRef = db.collection('customers').doc(uid);
  await customerRef.set({
    displayName: name,
    email: `${uid}@example.com`,
    avatar: '',
    identityToken: token,
    isAnonymous: false,
    followedMerchants: shops,
    joinedVia: { merchantId: home, terminal: pick(TERMINALS), at: daysAgo(firstDay) },
    createdAt: daysAgo(firstDay),
    updatedAt: daysAgo(0),
  });
  await db.collection('identityIndex').doc(token).set({ uid, createdAt: daysAgo(firstDay) });

  for (const [k, shop] of shops.entries()) {
    const joinDay = Math.max(0, firstDay - k * (2 + Math.floor(rand() * 6)));
    const goal = (await db.collection('merchants').doc(shop).get()).data()?.stampGoal ?? 10;
    const terminal = k === 0 ? pick(TERMINALS) : pick(['counter', 'nfc']);

    await db.collection('joins').doc(`${uid}_${shop}`).set({
      customerUid: uid,
      merchantId: shop,
      terminal,
      newToNetwork: k === 0,
      at: daysAgo(joinDay),
    });
    joins += 1;

    // Visits: café regulars come often, the barber rarely.
    const visitEvery = shop === 'cafe-nero' ? 2 : shop === 'green-grocer' ? 5 : 12;
    // Regulars arrive part-way through a card they started before this month,
    // or no one would ever reach a reward inside a 30-day window.
    let cardStamps = k === 0 ? Math.floor(rand() * (goal - 1)) : 0;
    let lifetime = cardStamps;
    let claimed = 0;
    let last: Timestamp | null = null;
    let lastRedeemed: Timestamp | null = null;

    for (let d = joinDay; d >= 0; d -= visitEvery + Math.floor(rand() * visitEvery)) {
      if (rand() < 0.2) continue; // skipped a visit
      const at = daysAgo(d);
      const ev = db.collection('stampEvents').doc();
      await ev.set({
        customerUid: uid,
        merchantId: shop,
        staffUid: pick(staffIds[shop]!),
        terminal: 'web',
        at,
        prevStampAt: last,
        idempotencyKey: ev.id,
        ...(rand() < 0.03 ? { voidedAt: at, voidedBy: staffIds[shop]![0], voidReason: 'Wrong customer' } : {}),
      });
      stamps += 1;
      cardStamps += 1;
      lifetime += 1;
      last = at;

      if (cardStamps >= goal && d > 0) {
        const redeemAt = daysAgo(Math.max(0, d - 1));
        await db.collection('redemptions').doc().set({
          customerUid: uid,
          merchantId: shop,
          staffUid: pick(staffIds[shop]!),
          rewardText: 'demo reward',
          goal,
          stampsBefore: cardStamps,
          at: redeemAt,
        });
        rewards += 1;
        claimed += 1;
        cardStamps = 0;
        lastRedeemed = redeemAt;
      }
    }

    await customerRef.collection('cards').doc(shop).set({
      merchantId: shop,
      stamps: cardStamps,
      lifetimeStamps: lifetime,
      rewardsClaimed: claimed,
      lastStampAt: last,
      lastRedeemedAt: lastRedeemed,
      joinedAt: daysAgo(joinDay),
      joinedVia: { terminal },
      updatedAt: daysAgo(0),
    });
  }
}

console.log(`✓ ${NAMES.length} customers, ${joins} joins, ${stamps} stamps, ${rewards} rewards`);
console.log('  Owners to sign in as for the dashboard (claims already set):');
for (const shop of SHOPS) console.log(`    ${shop}: staff-${shop}-0@example.com`);
process.exit(0);
