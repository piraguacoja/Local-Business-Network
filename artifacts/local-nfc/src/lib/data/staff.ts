import { useEffect, useState } from 'react';
import { onIdTokenChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';

export type StaffRole = 'owner' | 'staff';

export interface StaffClaim {
  merchantId: string;
  role: StaffRole;
}

/**
 * Merchant scope lives on the auth token, not in Firestore, so the server can
 * trust it without a read. Claims only appear on a freshly minted token, which
 * is why `refresh` forces one after a role change.
 */
export function useStaffClaim(): {
  claim: StaffClaim | null;
  loading: boolean;
  refresh: () => Promise<void>;
} {
  const [claim, setClaim] = useState<StaffClaim | null>(null);
  const [loading, setLoading] = useState(true);

  const read = async (user: User | null) => {
    if (!user) {
      setClaim(null);
      setLoading(false);
      return;
    }
    try {
      const token = await user.getIdTokenResult();
      const merchantId = token.claims.merchantId as string | undefined;
      const role = token.claims.role as StaffRole | undefined;
      setClaim(merchantId && (role === 'owner' || role === 'staff') ? { merchantId, role } : null);
    } catch {
      setClaim(null);
    }
    setLoading(false);
  };

  useEffect(() => onIdTokenChanged(auth, read), []);

  return {
    claim,
    loading,
    refresh: async () => {
      const user = auth.currentUser;
      if (!user) return;
      await user.getIdToken(true); // force refresh; claims only land on a new token
      await read(user);
    },
  };
}
