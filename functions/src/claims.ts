import { HttpsError } from 'firebase-functions/v2/https';
import type { CallableRequest } from 'firebase-functions/v2/https';

/* =============================================================================
   Custom claims carry merchant scope: { merchantId, role }.

   The merchant a stamp belongs to is read from the CALLER's claim, never from
   the request payload — otherwise any staff member could stamp any shop's card
   by changing one field.
   ========================================================================== */

export type StaffRole = 'owner' | 'staff';

export interface StaffContext {
  uid: string;
  merchantId: string;
  role: StaffRole;
}

type Auth = CallableRequest['auth'];

export function requireStaff(auth: Auth): StaffContext {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'Sign in to the staff app first.');
  }

  const merchantId = auth.token.merchantId as string | undefined;
  const role = auth.token.role as StaffRole | undefined;

  if (!merchantId || (role !== 'owner' && role !== 'staff')) {
    throw new HttpsError(
      'permission-denied',
      'This account is not registered to a business.',
    );
  }

  return { uid: auth.uid, merchantId, role };
}

export function requireOwner(auth: Auth): StaffContext {
  const staff = requireStaff(auth);
  if (staff.role !== 'owner') {
    throw new HttpsError('permission-denied', 'Only the owner can do that.');
  }
  return staff;
}
