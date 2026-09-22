import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp, type DocumentData } from 'firebase-admin/firestore';
import { db } from './admin.js';

/* =============================================================================
   The customer's rights over their own data (GDPR arts. 15, 17, 20).

   exportMyData    — everything held about the caller, as JSON.
   deleteMyAccount — erases the person. The ledger rows they appear in are
                     kept but de-identified (customerUid removed), because a
                     shop's stamp and reward counts are the shop's records too
                     and must not silently change. Nothing left can be tied
                     back to the person.

   Both act on the caller only — there is no uid parameter to abuse.
   ========================================================================== */

/** Timestamps → ISO strings, recursively, so the export is plain JSON. */
function plain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as DocumentData).map(([k, v]) => [k, plain(v)]));
  }
  return value;
}

function requireCustomer(auth: { uid: string; token: Record<string, unknown> } | undefined) {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  return auth.uid;
}

export const exportMyData = onCall(async (request) => {
  const uid = requireCustomer(request.auth);
  const customerRef = db.collection('customers').doc(uid);

  const [customer, cards, stamps, rewards, joins] = await Promise.all([
    customerRef.get(),
    customerRef.collection('cards').get(),
    db.collection('stampEvents').where('customerUid', '==', uid).get(),
    db.collection('redemptions').where('customerUid', '==', uid).get(),
    db.collection('joins').where('customerUid', '==', uid).get(),
  ]);

  const merchantIds = new Set<string>([
    ...cards.docs.map((d) => d.id),
    ...stamps.docs.map((d) => String(d.data().merchantId)),
    ...rewards.docs.map((d) => String(d.data().merchantId)),
  ]);
  const names = new Map<string, string>();
  if (merchantIds.size) {
    const snaps = await db.getAll(...[...merchantIds].map((id) => db.collection('merchants').doc(id)));
    for (const s of snaps) names.set(s.id, String(s.data()?.name ?? s.id));
  }
  const shop = (id: unknown) => ({ merchantId: String(id), shop: names.get(String(id)) ?? String(id) });

  return {
    exportedAt: new Date().toISOString(),
    about:
      'Everything LocalNFC holds about you. Stamps and rewards are records of visits ' +
      'to each shop; staff identities are withheld.',
    profile: plain(customer.data() ?? null),
    cards: cards.docs.map((d) => ({ ...shop(d.id), ...(plain(d.data()) as object) })),
    stamps: stamps.docs.map((d) => {
      const e = d.data();
      return { ...shop(e.merchantId), at: plain(e.at), voided: !!e.voidedAt };
    }),
    rewards: rewards.docs.map((d) => {
      const r = d.data();
      return { ...shop(r.merchantId), at: plain(r.at), reward: r.rewardText };
    }),
    joins: joins.docs.map((d) => {
      const j = d.data();
      return { ...shop(j.merchantId), at: plain(j.at), via: j.terminal ?? null };
    }),
  };
});

interface DeleteRequest {
  /** Must be the literal string DELETE — a typed confirmation, not a click. */
  confirm?: string;
}

export const deleteMyAccount = onCall<DeleteRequest>(async (request) => {
  const uid = requireCustomer(request.auth);
  if (request.data?.confirm !== 'DELETE') {
    throw new HttpsError('failed-precondition', 'Type DELETE to confirm.');
  }

  const claims = request.auth!.token as { merchantId?: string; role?: string };
  if (claims.role === 'owner') {
    throw new HttpsError(
      'failed-precondition',
      'You own a shop on LocalNFC. Make someone else the owner first, then delete your account.',
    );
  }

  const customerRef = db.collection('customers').doc(uid);
  const customer = await customerRef.get();
  const token = customer.data()?.identityToken as string | undefined;

  const [cards, stamps, rewards, joins] = await Promise.all([
    customerRef.collection('cards').get(),
    db.collection('stampEvents').where('customerUid', '==', uid).get(),
    db.collection('redemptions').where('customerUid', '==', uid).get(),
    db.collection('joins').where('customerUid', '==', uid).get(),
  ]);

  // Batches cap at 500 writes; stay well under.
  const writes: ((b: FirebaseFirestore.WriteBatch) => void)[] = [
    ...cards.docs.map((d) => (b: FirebaseFirestore.WriteBatch) => b.delete(d.ref)),
    ...joins.docs.map((d) => (b: FirebaseFirestore.WriteBatch) => b.delete(d.ref)),
    // De-identify, don't delete: the shop's counts are its records too.
    ...[...stamps.docs, ...rewards.docs].map(
      (d) => (b: FirebaseFirestore.WriteBatch) =>
        b.update(d.ref, { customerUid: null, erasedAt: FieldValue.serverTimestamp() }),
    ),
  ];
  if (token) writes.push((b) => b.delete(db.collection('identityIndex').doc(token)));
  writes.push((b) => b.delete(customerRef));
  if (claims.merchantId) {
    writes.push((b) =>
      b.set(
        db.collection('merchants').doc(claims.merchantId!).collection('staff').doc(uid),
        { active: false, email: null, displayName: 'Deleted account' },
        { merge: true },
      ),
    );
  }

  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    writes.slice(i, i + 400).forEach((w) => w(batch));
    await batch.commit();
  }

  await getAuth().deleteUser(uid);
  return { deleted: true };
});
