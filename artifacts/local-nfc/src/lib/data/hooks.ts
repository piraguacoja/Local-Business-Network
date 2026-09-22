import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import {
  toCard,
  toCustomer,
  toMerchant,
  toOffer,
  toReviewAsk,
  type Card,
  type CustomerProfile,
  type Merchant,
  type Offer,
  type ReviewAsk,
} from './types';

/* =============================================================================
   Realtime reads.

   Every hook is an onSnapshot subscription, so a stamp taken at the counter
   lands on the customer's screen without a refetch. Firestore's persistent
   cache serves the first paint, which means these render instantly offline.
   ========================================================================== */

export interface Result<T> {
  data: T;
  loading: boolean;
  error: Error | null;
}

function useCollection<T>(
  q: Query<DocumentData> | null,
  transform: (snap: never) => T,
): Result<T[]> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!q) {
      setData([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      q,
      (snap) => {
        setData(snap.docs.map((d) => transform(d as never)));
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err);
        setLoading(false);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return { data, loading, error };
}

/* -------------------------------------------------------------- merchants */

export function useMerchants(): Result<Merchant[]> {
  const q = useMemo(() => query(collection(db, 'merchants')), []);
  return useCollection(q, toMerchant);
}

export function useMerchant(id: string | undefined): Result<Merchant | null> {
  const [data, setData] = useState<Merchant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!id) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      doc(db, 'merchants', id),
      (snap) => {
        setData(snap.exists() ? toMerchant(snap as never) : null);
        setLoading(false);
        setError(snap.exists() ? null : new Error('Merchant not found'));
      },
      (err) => {
        setError(err);
        setLoading(false);
      },
    );
  }, [id]);

  return { data, loading, error };
}

/* ----------------------------------------------------------------- offers */

/** Every offer, live or not. The admin surface wants all of them. */
export function useAllOffers(): Result<Offer[]> {
  const q = useMemo(() => query(collection(db, 'offers')), []);
  return useCollection(q, toOffer);
}

/** Offers for one merchant, or the whole network when no id is given. */
export function useOffers(merchantId?: string): Result<Offer[]> {
  const q = useMemo(
    () =>
      merchantId
        ? query(collection(db, 'offers'), where('merchantId', '==', merchantId))
        : query(collection(db, 'offers')),
    [merchantId],
  );
  return useCollection(q, toOffer);
}

/* ------------------------------------------------------------------ cards */

export function useMyCards(uid: string | null): Result<Card[]> {
  const q = useMemo(
    () => (uid ? query(collection(db, 'customers', uid, 'cards')) : null),
    [uid],
  );
  return useCollection(q, toCard);
}

export function useReviewAsks(uid: string | null): Result<ReviewAsk[]> {
  const q = useMemo(
    () => (uid ? query(collection(db, 'customers', uid, 'reviewAsks')) : null),
    [uid],
  );
  return useCollection(q, toReviewAsk);
}

/* --------------------------------------------------------------- customer */

export function useCustomer(uid: string | null): Result<CustomerProfile | null> {
  const [data, setData] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!uid) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      doc(db, 'customers', uid),
      (snap) => {
        setData(snap.exists() ? toCustomer(uid, snap.data()) : null);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      },
    );
  }, [uid]);

  return { data, loading, error };
}

/** P0 operator check. P1 replaces this with a merchant-scoped custom claim. */
export function useIsAdmin(uid: string | null): boolean {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!uid) {
      setIsAdmin(false);
      return;
    }
    return onSnapshot(
      doc(db, 'admins', uid),
      (snap) => setIsAdmin(snap.exists()),
      () => setIsAdmin(false),
    );
  }, [uid]);

  return isAdmin;
}
