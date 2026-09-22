import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import { app, usingEmulator } from '@/lib/firebase';

const functions = getFunctions(app, 'europe-west1');

if (usingEmulator) {
  connectFunctionsEmulator(functions, '127.0.0.1', 5101);
}

export type ScanStatus = 'STAMPED' | 'REWARD_DUE' | 'TOO_SOON' | 'NOT_FOUND';

export interface ScanResult {
  status: ScanStatus;
  customer?: { uid: string; name: string };
  merchant: { id: string; name: string };
  stamps: number;
  goal: number;
  rewardText: string;
  lastStampAt: string | null;
  nextEligibleAt?: string;
  replayed?: boolean;
  /** Set on STAMPED — pass to voidStamp to undo it. */
  eventId?: string;
}

const scanFn = httpsCallable<
  { identityToken: string; scanId: string; terminal?: string },
  ScanResult
>(functions, 'scanCustomer');

/** One stamp, issued by the server. There is no client-side equivalent. */
export async function scanCustomer(
  identityToken: string,
  terminal?: string,
): Promise<ScanResult> {
  const result = await scanFn({
    identityToken,
    scanId: crypto.randomUUID(),
    terminal,
  });
  return result.data;
}

const setStaffRoleFn = httpsCallable<
  { email: string; role: 'owner' | 'staff' },
  { uid: string; email: string; role: string; merchantId: string }
>(functions, 'setStaffRole');

export async function setStaffRole(email: string, role: 'owner' | 'staff' = 'staff') {
  return (await setStaffRoleFn({ email, role })).data;
}

export type RedeemStatus = 'REDEEMED' | 'NOT_ELIGIBLE' | 'NOT_FOUND';

export interface RedeemResult {
  status: RedeemStatus;
  customer?: { uid: string; name: string };
  merchant: { id: string; name: string };
  stamps: number;
  goal: number;
  rewardText: string;
  rewardsClaimed: number;
  replayed?: boolean;
}

const redeemFn = httpsCallable<
  { identityToken: string; redemptionId: string },
  RedeemResult
>(functions, 'redeemReward');

/**
 * The second beat of a reward: staff confirm the item was handed over. Takes
 * the customer's code, not their uid, so it only works with the card present.
 * Pass the same `redemptionId` on a retry so the reward is never spent twice.
 */
export async function redeemReward(
  identityToken: string,
  redemptionId: string,
): Promise<RedeemResult> {
  return (await redeemFn({ identityToken, redemptionId })).data;
}

const voidFn = httpsCallable<
  { eventId: string; reason?: string },
  { eventId: string; stamps: number; alreadyVoided?: boolean }
>(functions, 'voidStamp');

/** Undo a stamp issued by mistake. Staff: own stamps, 15 minutes. Owners: any. */
export async function voidStamp(eventId: string, reason?: string) {
  return (await voidFn({ eventId, reason })).data;
}

export interface JoinResult {
  merchant: { id: string; name: string };
  newCard: boolean;
  newToNetwork: boolean;
}

const joinFn = httpsCallable<{ joinSlug: string; terminal?: string }, JoinResult>(
  functions,
  'joinMerchant',
);

/**
 * Takes a card at a shop, from its counter QR or NFC tag. Grants no stamp —
 * the QR is public, so the first stamp comes from staff at the till.
 */
export async function joinMerchant(joinSlug: string, terminal?: string | null) {
  return (await joinFn({ joinSlug, terminal: terminal ?? undefined })).data;
}
