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

// --------------------------------------------------------------- P5: owners

export interface DashboardResult {
  merchant: { id: string; name: string; stampGoal: number };
  timezone: string;
  totals: {
    stampsToday: number;
    stamps7d: number;
    stamps30d: number;
    rewards30d: number;
    joins30d: number;
    newToNetwork30d: number;
    cardholders: number;
    activeCustomers30d: number;
    repeatRate30d: number;
    voided30d: number;
  };
  daily: { date: string; stamps: number; rewards: number; joins: number }[];
  joinsByTerminal: { terminal: string; joins: number }[];
  staff: {
    uid: string;
    name: string;
    role: string;
    active: boolean;
    stamps30d: number;
    voided30d: number;
  }[];
  recent: {
    kind: 'stamp' | 'reward' | 'join';
    at: string;
    customer: string;
    staff: string | null;
    voided?: boolean;
  }[];
  /** Invitations shown and opened. Never "reviews written" — Google doesn't say. */
  reviews: { configured: boolean; asked: number; tapped: number; declined: number };
  network: {
    cameFrom: { merchantId: string; name: string; customers: number }[];
    wentOn: { merchantId: string; name: string; customers: number }[];
    broughtIn: number;
  };
}

const dashboardFn = httpsCallable<Record<string, never>, DashboardResult>(
  functions,
  'merchantDashboard',
);

/** The caller's own shop only — the merchant comes from their owner claim. */
export async function merchantDashboard() {
  return (await dashboardFn({})).data;
}

const removeStaffFn = httpsCallable<{ uid: string }, { uid: string; removed: boolean }>(
  functions,
  'removeStaff',
);

export async function removeStaff(uid: string) {
  return (await removeStaffFn({ uid })).data;
}

// --------------------------------------------------------------- P5: GDPR

const exportFn = httpsCallable<Record<string, never>, Record<string, unknown>>(
  functions,
  'exportMyData',
);

export async function exportMyData() {
  return (await exportFn({})).data;
}

const deleteFn = httpsCallable<{ confirm: string }, { deleted: boolean }>(
  functions,
  'deleteMyAccount',
);

/** `confirm` must be the literal "DELETE" — the server checks it too. */
export async function deleteMyAccount(confirm: string) {
  return (await deleteFn({ confirm })).data;
}

const rotateFn = httpsCallable<Record<string, never>, { identityToken: string }>(
  functions,
  'rotateIdentityCode',
);

/**
 * Retires the caller's scan code and issues a new one. Stamps, cards and
 * rewards are untouched — they hang off the account, not the code.
 */
export async function rotateIdentityCode() {
  return (await rotateFn({})).data;
}

export type RequestReviewStatus =
  | 'QUEUED'
  | 'ALREADY_ASKED'
  | 'DECLINED'
  | 'NOT_FOUND'
  | 'NO_PLACE_ID';

const requestReviewFn = httpsCallable<{ identityToken: string }, { status: RequestReviewStatus }>(
  functions,
  'requestReview',
);

/** Staff ask the customer in front of them. The invitation appears in *their* app. */
export async function requestReview(identityToken: string) {
  return (await requestReviewFn({ identityToken })).data;
}

export interface AskRegularsResult {
  queued: number;
  skipped: number;
  regulars: number;
  nextRunAt: string;
}

const askRegularsFn = httpsCallable<Record<string, never>, AskRegularsResult>(
  functions,
  'askRegulars',
);

/** Owner queues an invitation for everyone who keeps coming back. Once a week. */
export async function askRegulars() {
  return (await askRegularsFn({})).data;
}
