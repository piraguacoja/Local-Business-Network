import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { requireStaff } from './claims.js';

/* =============================================================================
   scanCustomer — the only path that can create a stamp.

   Called by an authenticated staff member with a `{ merchantId, role }` custom
   claim. The customer's code identifies them; the merchant comes from the
   caller's claim, never from the payload. That is what ties a stamp to a real
   transaction: the person holding the till is the one issuing it.
   ========================================================================== */

export type ScanStatus =
  | 'STAMPED'
  | 'REWARD_DUE'
  | 'TOO_SOON'
  | 'NOT_FOUND';

export interface ScanResult {
  status: ScanStatus;
  customer?: { uid: string; name: string };
  merchant: { id: string; name: string };
  stamps: number;
  goal: number;
  rewardText: string;
  lastStampAt: string | null;
  /** Set on TOO_SOON: when this customer becomes eligible here again. */
  nextEligibleAt?: string;
  /** True when this exact scan was already processed — a double-tap, not a bug. */
  replayed?: boolean;
  /** Set on STAMPED: the ledger event, which voidStamp takes to undo it. */
  eventId?: string;
}

interface ScanRequest {
  identityToken?: string;
  /** Client-generated id, one per scan attempt. Makes the call idempotent. */
  scanId?: string;
  terminal?: string;
}

export const scanCustomer = onCall<ScanRequest, Promise<ScanResult>>(
  async (request) => {
    const staff = requireStaff(request.auth);

    const identityToken = request.data?.identityToken?.trim();
    if (!identityToken) {
      throw new HttpsError('invalid-argument', 'No customer code was supplied.');
    }

    // One scan attempt, one id. A retried or double-tapped call replays the
    // original result instead of adding a second stamp.
    const scanId = request.data?.scanId?.trim();
    if (!scanId || scanId.length < 8) {
      throw new HttpsError('invalid-argument', 'A scanId is required.');
    }

    const merchantSnap = await db.collection('merchants').doc(staff.merchantId).get();
    if (!merchantSnap.exists) {
      throw new HttpsError('failed-precondition', 'That business no longer exists.');
    }
    const merchant = merchantSnap.data()!;
    const merchantInfo = { id: staff.merchantId, name: String(merchant.name ?? '') };
    const goal = Number(merchant.stampGoal ?? 10);
    const rewardText = String(merchant.rewardText ?? 'a reward');
    const cooldownMinutes = Number(merchant.stampCooldownMinutes ?? 240);

    // Resolve the code. Only this side can — clients are denied every read.
    const indexSnap = await db.collection('identityIndex').doc(identityToken).get();
    if (!indexSnap.exists) {
      return {
        status: 'NOT_FOUND',
        merchant: merchantInfo,
        stamps: 0,
        goal,
        rewardText,
        lastStampAt: null,
      };
    }
    const customerUid = String(indexSnap.data()!.uid);

    const customerRef = db.collection('customers').doc(customerUid);
    const cardRef = customerRef.collection('cards').doc(staff.merchantId);
    const eventRef = db.collection('stampEvents').doc(scanId);

    const customerSnap = await customerRef.get();
    const customerName = String(customerSnap.data()?.displayName ?? 'Guest');
    const customer = { uid: customerUid, name: customerName };

    const outcome = await db.runTransaction(async (tx) => {
      const [existingEvent, card] = await Promise.all([
        tx.get(eventRef),
        tx.get(cardRef),
      ]);

      const stamps = Number(card.data()?.stamps ?? 0);
      const lastStampAt = (card.data()?.lastStampAt as Timestamp | undefined) ?? null;

      // Already processed — hand back the same answer.
      if (existingEvent.exists) {
        return {
          status: 'STAMPED' as const,
          stamps,
          lastStampAt,
          replayed: true,
        };
      }

      // A full card is not stamped further. Redemption is a separate,
      // deliberate action (P2) — never a side effect of a scan.
      if (stamps >= goal) {
        return { status: 'REWARD_DUE' as const, stamps, lastStampAt };
      }

      // Cooldown: a café might allow one stamp every 4 hours, a barber one a week.
      if (lastStampAt && cooldownMinutes > 0) {
        const nextEligible = lastStampAt.toMillis() + cooldownMinutes * 60_000;
        if (Date.now() < nextEligible) {
          return {
            status: 'TOO_SOON' as const,
            stamps,
            lastStampAt,
            nextEligibleAt: new Date(nextEligible),
          };
        }
      }

      const at = Timestamp.now();

      // The ledger entry is the fact. The card below is a projection of it.
      tx.set(eventRef, {
        customerUid,
        merchantId: staff.merchantId,
        staffUid: staff.uid,
        terminal: request.data?.terminal ?? null,
        at,
        // What lastStampAt was before this stamp, so voiding it can hand the
        // cooldown back without querying the ledger.
        prevStampAt: lastStampAt,
        idempotencyKey: scanId,
      });

      tx.set(
        cardRef,
        {
          // Denormalised so a merchant's cards can be counted with one
          // collection-group query (the doc id alone is not queryable).
          merchantId: staff.merchantId,
          stamps: stamps + 1,
          lifetimeStamps: Number(card.data()?.lifetimeStamps ?? 0) + 1,
          rewardsClaimed: Number(card.data()?.rewardsClaimed ?? 0),
          lastStampAt: at,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      return { status: 'STAMPED' as const, stamps: stamps + 1, lastStampAt: at };
    });

    return {
      status: outcome.status,
      customer,
      merchant: merchantInfo,
      stamps: outcome.stamps,
      goal,
      rewardText,
      lastStampAt: outcome.lastStampAt?.toDate().toISOString() ?? null,
      ...('nextEligibleAt' in outcome && outcome.nextEligibleAt
        ? { nextEligibleAt: outcome.nextEligibleAt.toISOString() }
        : {}),
      ...('replayed' in outcome && outcome.replayed ? { replayed: true } : {}),
      ...(outcome.status === 'STAMPED' ? { eventId: scanId } : {}),
    };
  },
);
