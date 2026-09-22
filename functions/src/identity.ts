import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import { db } from './admin.js';

/* =============================================================================
   rotateIdentityCode — a customer replaces their scan code.

   The code only ever attracts stamps, so a leaked one is not an emergency.
   But a customer who has shown theirs on a screen, a photo or a livestream
   should be able to retire it, and each Wallet pass (P6) will carry the code,
   so the mechanism has to exist before those are issued.

   Stamps, cards and rewards are untouched: they hang off the account, not the
   code. The old token is deleted from the lookup table in the same
   transaction that adds the new one, so a scan resolves to exactly one of them
   and never to both.
   ========================================================================== */

/** Long enough that nobody rotates in a loop; short enough to retry a mistake. */
const COOLDOWN_SECONDS = 60;

export const rotateIdentityCode = onCall(async (request) => {
  const auth = request.auth;
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token.firebase?.sign_in_provider === 'anonymous') {
    throw new HttpsError('failed-precondition', 'Sign in first.');
  }

  const customerRef = db.collection('customers').doc(auth.uid);

  return db.runTransaction(async (tx) => {
    const customer = await tx.get(customerRef);
    if (!customer.exists) {
      throw new HttpsError('failed-precondition', 'Your profile isn’t ready yet.');
    }

    const lastRotated = customer.data()?.codeRotatedAt as Timestamp | undefined;
    if (lastRotated && Date.now() - lastRotated.toMillis() < COOLDOWN_SECONDS * 1000) {
      throw new HttpsError(
        'resource-exhausted',
        'You just changed your code. Wait a minute and try again.',
      );
    }

    const oldToken = customer.data()?.identityToken as string | undefined;
    const identityToken = randomUUID();

    tx.set(db.collection('identityIndex').doc(identityToken), {
      uid: auth.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    // The old token stops resolving the moment this commits.
    if (oldToken) tx.delete(db.collection('identityIndex').doc(oldToken));

    tx.set(
      customerRef,
      {
        identityToken,
        codeRotatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return { identityToken };
  });
});
