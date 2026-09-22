import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';

/* =============================================================================
   joinMerchant — a registered customer takes a card at a shop.

   Reached from the counter QR (/j/<joinSlug>?t=<terminal>) or an NFC tag. It
   creates the card at zero stamps and records where the customer came from.

   It deliberately grants no stamp. The join QR is public — it is printed on a
   poster — so anything it grants can be claimed from a photo of that poster,
   from anywhere, by anyone. The first stamp comes from staff at the till, the
   same as every other stamp.

   Cards are client-unwritable (firestore.rules), which is why this is a
   function and not a client write.
   ========================================================================== */

export interface JoinResult {
  merchant: { id: string; name: string };
  /** False when the customer already had a card here — a re-scan, not an error. */
  newCard: boolean;
  /** True the first time this customer joins any shop on the network. */
  newToNetwork: boolean;
}

interface JoinRequest {
  joinSlug?: string;
  /** Which counter or tag — from the ?t= on the QR. Free text, sanitised. */
  terminal?: string;
}

const TERMINAL = /^[a-z0-9][a-z0-9-]{0,31}$/i;

export const joinMerchant = onCall<JoinRequest, Promise<JoinResult>>(async (request) => {
  const auth = request.auth;
  if (!auth) throw new HttpsError('unauthenticated', 'Register or sign in first.');
  // Customers are registered accounts. An anonymous session — from an old
  // build, or a hand-rolled client — cannot hold a card.
  if (auth.token.firebase?.sign_in_provider === 'anonymous') {
    throw new HttpsError('failed-precondition', 'Register or sign in first.');
  }

  const joinSlug = request.data?.joinSlug?.trim().toLowerCase();
  if (!joinSlug) throw new HttpsError('invalid-argument', 'Which shop?');
  const rawTerminal = request.data?.terminal?.trim() ?? '';
  const terminal = TERMINAL.test(rawTerminal) ? rawTerminal.toLowerCase() : null;

  const found = await db.collection('merchants').where('joinSlug', '==', joinSlug).limit(1).get();
  // Slugs default to the document id, so fall back to it for older records.
  const merchantSnap = found.empty
    ? await db.collection('merchants').doc(joinSlug).get()
    : found.docs[0]!;
  if (!merchantSnap.exists) {
    throw new HttpsError('not-found', 'That shop isn’t on the network.');
  }
  const merchantId = merchantSnap.id;
  const merchant = { id: merchantId, name: String(merchantSnap.data()?.name ?? '') };

  const customerRef = db.collection('customers').doc(auth.uid);
  const cardRef = customerRef.collection('cards').doc(merchantId);
  const joinRef = db.collection('joins').doc(`${auth.uid}_${merchantId}`);

  return db.runTransaction(async (tx) => {
    const [customer, card] = await Promise.all([tx.get(customerRef), tx.get(cardRef)]);
    if (!customer.exists) {
      // The client creates the profile on first sign-in; this runs after it.
      throw new HttpsError('failed-precondition', 'Your profile isn’t ready yet. Try again.');
    }

    const newToNetwork = !customer.data()?.joinedVia;
    const at = FieldValue.serverTimestamp();

    const profilePatch: Record<string, unknown> = {
      followedMerchants: FieldValue.arrayUnion(merchantId),
      updatedAt: at,
    };
    // First touch wins: the shop that brought someone onto the network keeps
    // the credit, however many others they join afterwards.
    if (newToNetwork) profilePatch.joinedVia = { merchantId, terminal, at };
    tx.set(customerRef, profilePatch, { merge: true });

    if (card.exists) return { merchant, newCard: false, newToNetwork: false };

    tx.set(cardRef, {
      merchantId,
      stamps: 0,
      lifetimeStamps: 0,
      rewardsClaimed: 0,
      lastStampAt: null,
      joinedAt: at,
      joinedVia: { terminal },
      updatedAt: at,
    });
    // Attribution the merchant dashboard (P5) reads: who joined, where, and
    // whether this shop brought them onto the network at all.
    tx.set(joinRef, {
      customerUid: auth.uid,
      merchantId,
      terminal,
      newToNetwork,
      at,
    });

    return { merchant, newCard: true, newToNetwork };
  });
});
