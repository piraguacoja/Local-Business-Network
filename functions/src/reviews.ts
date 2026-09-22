import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { requireOwner, requireStaff } from './claims.js';

/* =============================================================================
   Asking customers for a Google review — the two shop-initiated routes.

   requestReview  staff, at the till, for the person in front of them.
   askRegulars    an owner, for everyone who keeps coming back.

   Neither offers anything in exchange, and neither filters by who is likely to
   be positive: both would breach Google's policy, and the penalty lands on the
   merchant. All these do is decide *when* a customer is invited; the
   invitation itself appears in the customer's own app, and they can decline it
   there for good.

   A customer who has already tapped through, or asked never to be asked again,
   is skipped by both — a shop cannot override that.
   ========================================================================== */

/** Below this, someone is not yet a regular; asking them is asking a stranger. */
const REGULAR_STAMPS = 3;
/** Never re-ask inside this window, whoever initiates it. */
const REASK_DAYS = 90;
/** One "ask my regulars" a week: a burst of reviews looks fake to Google. */
const REGULARS_COOLDOWN_DAYS = 7;
/** Per run. Enough for a high street shop, small enough to stay a trickle. */
const REGULARS_LIMIT = 50;

type AskStatus = 'invited' | 'asked' | 'tapped' | 'later' | 'never';

interface AskRow {
  status?: AskStatus;
  askedAt?: Timestamp;
  snoozeUntil?: Timestamp | null;
}

/** Whether this shop may put an invitation in front of this customer now. */
function canAsk(row: AskRow | undefined, now = Date.now()): boolean {
  if (!row) return true;
  // Their answer stands: they went, or they said no.
  if (row.status === 'tapped' || row.status === 'never') return false;
  if (row.status === 'invited') return false; // already queued
  if (row.askedAt && now - row.askedAt.toMillis() < REASK_DAYS * 86_400_000) return false;
  return true;
}

const askRef = (uid: string, merchantId: string) =>
  db.collection('customers').doc(uid).collection('reviewAsks').doc(merchantId);

/* --------------------------------------------------------- requestReview */

export type RequestReviewStatus = 'QUEUED' | 'ALREADY_ASKED' | 'DECLINED' | 'NOT_FOUND' | 'NO_PLACE_ID';

export const requestReview = onCall<{ identityToken?: string }, Promise<{ status: RequestReviewStatus }>>(
  async (request) => {
    const staff = requireStaff(request.auth);

    const identityToken = request.data?.identityToken?.trim();
    if (!identityToken) throw new HttpsError('invalid-argument', 'No customer code was supplied.');

    const merchantSnap = await db.collection('merchants').doc(staff.merchantId).get();
    if (!merchantSnap.data()?.googlePlaceId) return { status: 'NO_PLACE_ID' };

    const index = await db.collection('identityIndex').doc(identityToken).get();
    if (!index.exists) return { status: 'NOT_FOUND' };
    const uid = String(index.data()!.uid);

    const ref = askRef(uid, staff.merchantId);
    const existing = (await ref.get()).data() as AskRow | undefined;
    if (existing?.status === 'never') return { status: 'DECLINED' };
    if (!canAsk(existing)) return { status: 'ALREADY_ASKED' };

    // Deliberately not shown on the till — it appears in the customer's own
    // app, in their own time, with a decline they control.
    await ref.set(
      {
        merchantId: staff.merchantId,
        status: 'invited',
        askedAt: FieldValue.serverTimestamp(),
        snoozeUntil: null,
      },
      { merge: true },
    );
    return { status: 'QUEUED' };
  },
);

/* ----------------------------------------------------------- askRegulars */

export interface AskRegularsResult {
  queued: number;
  /** Already invited, already went, or asked not to be. */
  skipped: number;
  regulars: number;
  /** When this shop may run it again. */
  nextRunAt: string;
}

export const askRegulars = onCall<unknown, Promise<AskRegularsResult>>(async (request) => {
  const owner = requireOwner(request.auth);
  const merchantRef = db.collection('merchants').doc(owner.merchantId);
  const merchant = (await merchantRef.get()).data() ?? {};

  if (!merchant.googlePlaceId) {
    throw new HttpsError(
      'failed-precondition',
      'Add your Google Place ID first, or the invitation has nowhere to send anyone.',
    );
  }

  const last = merchant.regularsAskedAt as Timestamp | undefined;
  const cooldownMs = REGULARS_COOLDOWN_DAYS * 86_400_000;
  if (last && Date.now() - last.toMillis() < cooldownMs) {
    throw new HttpsError(
      'resource-exhausted',
      `You asked your regulars on ${last.toDate().toLocaleDateString('en-GB')}. ` +
        'A shop that collects reviews in bursts looks fake to Google — once a week is plenty.',
    );
  }

  const cards = await db
    .collectionGroup('cards')
    .where('merchantId', '==', owner.merchantId)
    .get();

  const regulars = cards.docs
    .filter((d) => Number(d.data().lifetimeStamps ?? 0) >= REGULAR_STAMPS)
    // The parent of customers/{uid}/cards/{merchantId} is the customer.
    .map((d) => d.ref.parent.parent!.id);

  let queued = 0;
  let skipped = 0;
  let batch = db.batch();
  let pending = 0;

  for (const uid of regulars) {
    if (queued >= REGULARS_LIMIT) break;
    const ref = askRef(uid, owner.merchantId);
    const existing = (await ref.get()).data() as AskRow | undefined;
    if (!canAsk(existing)) {
      skipped += 1;
      continue;
    }
    batch.set(
      ref,
      {
        merchantId: owner.merchantId,
        status: 'invited',
        askedAt: FieldValue.serverTimestamp(),
        snoozeUntil: null,
      },
      { merge: true },
    );
    queued += 1;
    pending += 1;
    if (pending === 400) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }
  if (pending > 0) await batch.commit();

  await merchantRef.set({ regularsAskedAt: FieldValue.serverTimestamp() }, { merge: true });

  return {
    queued,
    skipped,
    regulars: regulars.length,
    nextRunAt: new Date(Date.now() + cooldownMs).toISOString(),
  };
});
