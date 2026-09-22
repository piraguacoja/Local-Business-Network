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

interface RemoveStaffRequest {
  uid?: string;
}

/**
 * An owner takes someone off their till. Clears the claim (effective the next
 * time that person's token refreshes, within the hour) and marks the roster row
 * inactive rather than deleting it, so the stamps they issued keep a name.
 * An owner cannot remove themselves: a shop must never be left with no owner.
 */
export const removeStaff = onCall<RemoveStaffRequest>(async (request) => {
  const owner = requireOwner(request.auth);
  const uid = request.data?.uid?.trim();
  if (!uid) throw new HttpsError('invalid-argument', 'Who?');
  if (uid === owner.uid) {
    throw new HttpsError('failed-precondition', 'You can’t remove yourself as the owner.');
  }

  const rosterRef = db.collection('merchants').doc(owner.merchantId).collection('staff').doc(uid);
  const row = await rosterRef.get();
  if (!row.exists) throw new HttpsError('not-found', 'They aren’t on your staff list.');

  // Only clear the claim if it still points at this shop — they may have moved
  // to another shop since, and that shop's access is not ours to revoke.
  const user = await getAuth().getUser(uid).catch(() => null);
  if (user?.customClaims?.merchantId === owner.merchantId) {
    await getAuth().setCustomUserClaims(uid, null);
    // Refresh tokens are revoked so the removal bites at the next token refresh
    // rather than whenever the current one happens to expire.
    await getAuth().revokeRefreshTokens(uid);
  }

  await rosterRef.set(
    { active: false, removedBy: owner.uid, removedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return { uid, removed: true };
});
