import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { requireStaff } from './claims.js';

/* =============================================================================
   Spending and correcting value.

   redeemReward — the second beat of a reward. A scan that finds a full card
   only *reports* REWARD_DUE; nothing is spent until staff hand the item over
   and confirm. It takes the customer's code rather than their uid, so a reward
   can only be spent for someone who is standing at the till with their card.

   voidStamp — undoes a stamp issued by mistake. Staff may void their own for a
   short window; owners may void any of their shop's. A stamp that has already
   been spent on a reward cannot be voided.
   ========================================================================== */

const STAFF_VOID_WINDOW_MINUTES = 15;

/* ------------------------------------------------------------ redeemReward */

export type RedeemStatus = 'REDEEMED' | 'NOT_ELIGIBLE' | 'NOT_FOUND';

export interface RedeemResult {
  status: RedeemStatus;
  customer?: { uid: string; name: string };
  merchant: { id: string; name: string };
  /** Stamps left on the card after this call. */
  stamps: number;
  goal: number;
  rewardText: string;
  /** Lifetime rewards this customer has claimed at this shop. */
  rewardsClaimed: number;
  replayed?: boolean;
}

interface RedeemRequest {
  identityToken?: string;
  /** Client-generated, one per confirmation. Makes the call idempotent. */
  redemptionId?: string;
}

export const redeemReward = onCall<RedeemRequest, Promise<RedeemResult>>(
  async (request) => {
    const staff = requireStaff(request.auth);

    const identityToken = request.data?.identityToken?.trim();
    if (!identityToken) {
      throw new HttpsError('invalid-argument', 'No customer code was supplied.');
    }
    const redemptionId = request.data?.redemptionId?.trim();
    if (!redemptionId || redemptionId.length < 8) {
      throw new HttpsError('invalid-argument', 'A redemptionId is required.');
    }

    const merchantSnap = await db.collection('merchants').doc(staff.merchantId).get();
    if (!merchantSnap.exists) {
      throw new HttpsError('failed-precondition', 'That business no longer exists.');
    }
    const merchant = merchantSnap.data()!;
    const merchantInfo = { id: staff.merchantId, name: String(merchant.name ?? '') };
    const goal = Number(merchant.stampGoal ?? 10);
    const rewardText = String(merchant.rewardText ?? 'a reward');

    const indexSnap = await db.collection('identityIndex').doc(identityToken).get();
    if (!indexSnap.exists) {
      return {
        status: 'NOT_FOUND',
        merchant: merchantInfo,
        stamps: 0,
        goal,
        rewardText,
        rewardsClaimed: 0,
      };
    }
    const customerUid = String(indexSnap.data()!.uid);

    const customerRef = db.collection('customers').doc(customerUid);
    const cardRef = customerRef.collection('cards').doc(staff.merchantId);
    const redemptionRef = db.collection('redemptions').doc(redemptionId);

    const customerSnap = await customerRef.get();
    const customer = {
      uid: customerUid,
      name: String(customerSnap.data()?.displayName ?? 'Guest'),
    };

    const outcome = await db.runTransaction(async (tx) => {
      const [existing, card] = await Promise.all([tx.get(redemptionRef), tx.get(cardRef)]);
      const stamps = Number(card.data()?.stamps ?? 0);
      const rewardsClaimed = Number(card.data()?.rewardsClaimed ?? 0);

      // Already confirmed — a double-tap or a retry. Same answer, nothing spent.
      if (existing.exists) {
        return { status: 'REDEEMED' as const, stamps, rewardsClaimed, replayed: true };
      }

      if (stamps < goal) {
        return { status: 'NOT_ELIGIBLE' as const, stamps, rewardsClaimed };
      }

      const at = Timestamp.now();

      tx.set(redemptionRef, {
        customerUid,
        merchantId: staff.merchantId,
        staffUid: staff.uid,
        // Snapshot the terms: the shop may change its reward or goal later,
        // and this record has to say what was actually given.
        rewardText,
        goal,
        stampsBefore: stamps,
        at,
        idempotencyKey: redemptionId,
      });

      // Spend exactly one card's worth. Scans stop at the goal, so this is
      // normally 0 — but it stays correct if the goal is lowered mid-card.
      const remaining = stamps - goal;
      tx.set(
        cardRef,
        {
          stamps: remaining,
          rewardsClaimed: rewardsClaimed + 1,
          lastRedeemedAt: at,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      return {
        status: 'REDEEMED' as const,
        stamps: remaining,
        rewardsClaimed: rewardsClaimed + 1,
      };
    });

    return {
      status: outcome.status,
      customer,
      merchant: merchantInfo,
      stamps: outcome.stamps,
      goal,
      rewardText,
      rewardsClaimed: outcome.rewardsClaimed,
      ...('replayed' in outcome && outcome.replayed ? { replayed: true } : {}),
    };
  },
);

/* --------------------------------------------------------------- voidStamp */

export interface VoidResult {
  eventId: string;
  /** Stamps left on the card after the void. */
  stamps: number;
  /** True when the stamp had already been voided — a retry, not an error. */
  alreadyVoided?: boolean;
}

interface VoidRequest {
  /** The stamp event id — the scanId the stamp was issued under. */
  eventId?: string;
  reason?: string;
}

export const voidStamp = onCall<VoidRequest, Promise<VoidResult>>(async (request) => {
  const staff = requireStaff(request.auth);

  const eventId = request.data?.eventId?.trim();
  if (!eventId) throw new HttpsError('invalid-argument', 'Which stamp?');
  const reason = (request.data?.reason ?? '').trim().slice(0, 200) || null;

  const eventRef = db.collection('stampEvents').doc(eventId);

  return db.runTransaction(async (tx) => {
    const event = await tx.get(eventRef);
    // "Not found" rather than "not yours": don't confirm that another shop's
    // event id exists.
    if (!event.exists || event.data()!.merchantId !== staff.merchantId) {
      throw new HttpsError('not-found', 'That stamp does not exist.');
    }
    const e = event.data()!;
    const cardRef = db
      .collection('customers')
      .doc(String(e.customerUid))
      .collection('cards')
      .doc(staff.merchantId);
    const card = await tx.get(cardRef);
    const stamps = Number(card.data()?.stamps ?? 0);

    if (e.voidedAt) return { eventId, stamps, alreadyVoided: true };

    const at = e.at as Timestamp;
    if (staff.role !== 'owner') {
      if (e.staffUid !== staff.uid) {
        throw new HttpsError('permission-denied', 'Only the owner can undo a colleague’s stamp.');
      }
      if (Date.now() - at.toMillis() > STAFF_VOID_WINDOW_MINUTES * 60_000) {
        throw new HttpsError(
          'permission-denied',
          `Staff can undo a stamp for ${STAFF_VOID_WINDOW_MINUTES} minutes. Ask the owner.`,
        );
      }
    }

    // A stamp that went into a reward has already been spent.
    const lastRedeemedAt = card.data()?.lastRedeemedAt as Timestamp | undefined;
    if ((lastRedeemedAt && lastRedeemedAt.toMillis() >= at.toMillis()) || stamps <= 0) {
      throw new HttpsError(
        'failed-precondition',
        'That stamp was already used towards a reward.',
      );
    }

    const now = Timestamp.now();
    // The ledger is append-only in spirit: the event is marked, never deleted.
    tx.update(eventRef, { voidedAt: now, voidedBy: staff.uid, voidReason: reason });

    // If this was the latest stamp, hand the cooldown back so the customer can
    // be stamped correctly straight away.
    const cardLast = card.data()?.lastStampAt as Timestamp | undefined;
    const restoresCooldown = !!cardLast && cardLast.isEqual(at);

    tx.set(
      cardRef,
      {
        stamps: stamps - 1,
        lifetimeStamps: Math.max(0, Number(card.data()?.lifetimeStamps ?? 1) - 1),
        ...(restoresCooldown ? { lastStampAt: e.prevStampAt ?? null } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return { eventId, stamps: stamps - 1 };
  });
});
