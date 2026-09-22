import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Merchant, Offer } from './types';

/* =============================================================================
   Writes a client is allowed to make.

   Conspicuously absent: anything that adds a stamp or claims a reward. Those
   are Cloud Functions behind a staff claim (P1/P2) and the security rules deny
   them from here — see firestore.rules.
   ========================================================================== */

/* --------------------------------------------------------------- following */

export async function followMerchant(uid: string, merchantId: string): Promise<void> {
  await updateDoc(doc(db, 'customers', uid), {
    followedMerchants: arrayUnion(merchantId),
    updatedAt: serverTimestamp(),
  });
}

export async function unfollowMerchant(uid: string, merchantId: string): Promise<void> {
  await updateDoc(doc(db, 'customers', uid), {
    followedMerchants: arrayRemove(merchantId),
    updatedAt: serverTimestamp(),
  });
}

/* ------------------------------------------------------------------ profile */

export async function updateProfile(
  uid: string,
  fields: { displayName?: string; email?: string; avatar?: string },
): Promise<void> {
  await updateDoc(doc(db, 'customers', uid), {
    ...fields,
    updatedAt: serverTimestamp(),
  });
}

/* -------------------------------------------------------- operator surfaces */

export type MerchantDraft = Omit<Merchant, 'id'>;

export async function createMerchant(id: string, draft: MerchantDraft): Promise<void> {
  // The document id is the slug, so /nfc/<id> and /j/<id> stay human-readable.
  await setDoc(doc(db, 'merchants', id), draft);
}

export async function updateMerchant(
  id: string,
  fields: Partial<MerchantDraft>,
): Promise<void> {
  await updateDoc(doc(db, 'merchants', id), fields);
}

export type OfferDraft = Omit<Offer, 'id'>;

export async function createOffer(draft: OfferDraft): Promise<void> {
  await addDoc(collection(db, 'offers'), {
    ...draft,
    expiresAt: Timestamp.fromDate(new Date(draft.expiresAt)),
  });
}

export async function setOfferActive(id: string, isActive: boolean): Promise<void> {
  await updateDoc(doc(db, 'offers', id), { isActive });
}

export async function deleteOffer(id: string): Promise<void> {
  await deleteDoc(doc(db, 'offers', id));
}
