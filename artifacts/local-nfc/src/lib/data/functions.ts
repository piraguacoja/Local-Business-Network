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
