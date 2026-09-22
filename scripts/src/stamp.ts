import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* =============================================================================
   Development stand-in for P1's `scanCustomer` Cloud Function.

   It runs the real write path — append a stampEvent, then update the card
   projection in the same transaction — so the model is exercised properly
   rather than faked with a counter. What it does NOT do is authenticate a
   staff member, which is exactly what P1 adds.
   ========================================================================== */

const [uid, merchantId, countArg] = process.argv.slice(2);

if (!uid || !merchantId) {
  console.error('Usage: pnpm --filter @workspace/scripts run stamp <uid> <merchantId> [count]');
  console.error('Example: pnpm --filter @workspace/scripts run stamp abc123 cafe-nero 7');
  process.exit(1);
}

const count = Math.max(1, Number(countArg) || 1);
const { db, usingEmulator } = connect();
report(usingEmulator);

const merchantSnap = await db.collection('merchants').doc(merchantId).get();
if (!merchantSnap.exists) {
  console.error(`No merchant "${merchantId}". Run the seed script first.`);
  process.exit(1);
}

const customerRef = db.collection('customers').doc(uid);
if (!(await customerRef.get()).exists) {
  console.error(`No customer "${uid}". Open the app once so the profile is created.`);
  process.exit(1);
}

const cardRef = customerRef.collection('cards').doc(merchantId);

for (let i = 0; i < count; i += 1) {
  await db.runTransaction(async (tx) => {
    const card = await tx.get(cardRef);
    const stamps = (card.data()?.stamps ?? 0) + 1;
    const lifetime = (card.data()?.lifetimeStamps ?? 0) + 1;
    const at = Timestamp.now();

    // The ledger is the source of truth; the card is a projection of it.
    tx.set(db.collection('stampEvents').doc(), {
      customerUid: uid,
      merchantId,
      staffUid: 'dev-script',
      terminal: 'cli',
      at,
      idempotencyKey: `${uid}:${merchantId}:${at.toMillis()}`,
    });

    tx.set(
      cardRef,
      {
        merchantId,
        stamps,
        lifetimeStamps: lifetime,
        rewardsClaimed: card.data()?.rewardsClaimed ?? 0,
        lastStampAt: at,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });
}

const finalCard = await cardRef.get();
const goal = merchantSnap.data()?.stampGoal ?? 10;
console.log(
  `✓ ${count} stamp${count === 1 ? '' : 's'} → ${merchantSnap.data()?.name}: ` +
    `${finalCard.data()?.stamps}/${goal}`,
);
process.exit(0);
