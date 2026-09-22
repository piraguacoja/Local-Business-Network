import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { requireOwner, type StaffRole } from './claims.js';

interface SetStaffRoleRequest {
  email?: string;
  role?: StaffRole;
}

/**
 * An owner adds someone to their own business, by email. The merchant is taken
 * from the caller's claim, so an owner can never write staff into another shop.
 */
export const setStaffRole = onCall<SetStaffRoleRequest>(
  async (request) => {
    const owner = requireOwner(request.auth);

    const email = request.data?.email?.trim().toLowerCase();
    const role = request.data?.role ?? 'staff';
    if (!email) throw new HttpsError('invalid-argument', 'An email is required.');
    if (role !== 'owner' && role !== 'staff') {
      throw new HttpsError('invalid-argument', 'Role must be owner or staff.');
    }

    let user;
    try {
      user = await getAuth().getUserByEmail(email);
    } catch {
      throw new HttpsError(
        'not-found',
        `No account for ${email}. Ask them to sign in once first.`,
      );
    }

    await getAuth().setCustomUserClaims(user.uid, {
      merchantId: owner.merchantId,
      role,
    });

    await db
      .collection('merchants')
      .doc(owner.merchantId)
      .collection('staff')
      .doc(user.uid)
      .set(
        {
          email,
          role,
          displayName: user.displayName ?? email.split('@')[0],
          active: true,
          addedBy: owner.uid,
          addedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

    return { uid: user.uid, email, role, merchantId: owner.merchantId };
  },
);
