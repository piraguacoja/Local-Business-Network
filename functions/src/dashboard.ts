import { onCall } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import { db } from './admin.js';
import { requireOwner } from './claims.js';

/* =============================================================================
   merchantDashboard — what an owner is actually paying for.

   The ledger (stampEvents), redemptions and joins are never client-readable,
   so the dashboard is computed here, for the caller's own shop only, and only
   aggregates leave the server. The one exception is a short recent-activity
   list, which shows first names — the same thing staff see on the till.

   Everything is bucketed by day in the shop's local time, so "today" means the
   shop's today, not UTC's.
   ========================================================================== */

const DAYS = 30;
const DEFAULT_TZ = 'Europe/Madrid';
/** Upper bound on ledger rows read per call. A small shop does a few hundred a month. */
const LEDGER_CAP = 5000;

export interface DashboardResult {
  merchant: { id: string; name: string; stampGoal: number };
  timezone: string;
  totals: {
    stampsToday: number;
    stamps7d: number;
    stamps30d: number;
    rewards30d: number;
    joins30d: number;
    /** Of those joins, how many were brand new to the network — this shop's pull. */
    newToNetwork30d: number;
    /** Everyone holding a card here, all time. */
    cardholders: number;
    /** Customers stamped in the last 30 days. */
    activeCustomers30d: number;
    /** Share of active customers stamped on two or more separate days. */
    repeatRate30d: number;
    voided30d: number;
  };
  /** Oldest first, one entry per day, DAYS long. */
  daily: { date: string; stamps: number; rewards: number; joins: number }[];
  joinsByTerminal: { terminal: string; joins: number }[];
  staff: { uid: string; name: string; role: string; active: boolean; stamps30d: number; voided30d: number }[];
  recent: {
    kind: 'stamp' | 'reward' | 'join';
    at: string;
    customer: string;
    staff: string | null;
    voided?: boolean;
  }[];
  /**
   * Google review invitations. `tapped` is how many customers opened the
   * review form — whether they wrote one is between them and Google.
   */
  reviews: { configured: boolean; asked: number; tapped: number; declined: number };
  network: {
    /** Customers who hold a card here but were brought onto the network by another shop. */
    cameFrom: { merchantId: string; name: string; customers: number }[];
    /** Customers this shop brought onto the network, and the other shops they now also use. */
    wentOn: { merchantId: string; name: string; customers: number }[];
    /** How many customers this shop brought onto the network, all time. */
    broughtIn: number;
  };
}

/** YYYY-MM-DD for an instant, in a timezone. */
function dayKey(d: Date, tz: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

const firstName = (name: unknown): string =>
  String(name ?? '').trim().split(/\s+/)[0] || 'Guest';

/** Firestore `in` takes at most 30 values. */
function chunks<T>(xs: T[], n = 30): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export const merchantDashboard = onCall<unknown, Promise<DashboardResult>>(async (request) => {
  const owner = requireOwner(request.auth);
  const merchantId = owner.merchantId;

  const merchantSnap = await db.collection('merchants').doc(merchantId).get();
  const m = merchantSnap.data() ?? {};
  const tz = typeof m.timezone === 'string' && m.timezone ? m.timezone : DEFAULT_TZ;

  const now = new Date();
  const since = Timestamp.fromMillis(now.getTime() - DAYS * 86_400_000);

  const [
    eventsSnap,
    redemptionsSnap,
    joinsSnap,
    cardholdersAgg,
    rosterSnap,
    allJoinsSnap,
    reviewAsksSnap,
  ] = await Promise.all([
      db.collection('stampEvents')
        .where('merchantId', '==', merchantId)
        .where('at', '>=', since)
        .orderBy('at', 'desc')
        .limit(LEDGER_CAP)
        .get(),
      db.collection('redemptions')
        .where('merchantId', '==', merchantId)
        .where('at', '>=', since)
        .orderBy('at', 'desc')
        .get(),
      db.collection('joins')
        .where('merchantId', '==', merchantId)
        .where('at', '>=', since)
        .orderBy('at', 'desc')
        .get(),
      db.collectionGroup('cards').where('merchantId', '==', merchantId).count().get(),
      db.collection('merchants').doc(merchantId).collection('staff').get(),
      // All-time joins at this shop, for the network view.
      db.collection('joins').where('merchantId', '==', merchantId).get(),
      db.collectionGroup('reviewAsks').where('merchantId', '==', merchantId).get(),
    ]);

  // ------------------------------------------------------------ day buckets
  const days: DashboardResult['daily'] = [];
  const index = new Map<string, number>();
  for (let i = DAYS - 1; i >= 0; i -= 1) {
    const key = dayKey(new Date(now.getTime() - i * 86_400_000), tz);
    if (index.has(key)) continue; // DST can repeat a key; keep the first
    index.set(key, days.length);
    days.push({ date: key, stamps: 0, rewards: 0, joins: 0 });
  }
  const today = dayKey(now, tz);
  const weekAgo = now.getTime() - 7 * 86_400_000;

  // ------------------------------------------------------------ stamps
  let stampsToday = 0;
  let stamps7d = 0;
  let stamps30d = 0;
  let voided30d = 0;
  const perStaff = new Map<string, { stamps: number; voided: number }>();
  const daysPerCustomer = new Map<string, Set<string>>();

  for (const doc of eventsSnap.docs) {
    const e = doc.data();
    const at = (e.at as Timestamp).toDate();
    const staffUid = String(e.staffUid ?? '');
    const s = perStaff.get(staffUid) ?? { stamps: 0, voided: 0 };
    if (e.voidedAt) {
      voided30d += 1;
      s.voided += 1;
      perStaff.set(staffUid, s);
      continue;
    }
    s.stamps += 1;
    perStaff.set(staffUid, s);

    const key = dayKey(at, tz);
    stamps30d += 1;
    if (key === today) stampsToday += 1;
    if (at.getTime() >= weekAgo) stamps7d += 1;
    const bucket = index.get(key);
    if (bucket !== undefined) days[bucket]!.stamps += 1;

    const uid = String(e.customerUid ?? '');
    if (uid) {
      const set = daysPerCustomer.get(uid) ?? new Set<string>();
      set.add(key);
      daysPerCustomer.set(uid, set);
    }
  }

  const active = daysPerCustomer.size;
  const repeaters = [...daysPerCustomer.values()].filter((d) => d.size >= 2).length;

  // ------------------------------------------------------------ rewards, joins
  for (const doc of redemptionsSnap.docs) {
    const bucket = index.get(dayKey((doc.data().at as Timestamp).toDate(), tz));
    if (bucket !== undefined) days[bucket]!.rewards += 1;
  }

  const terminals = new Map<string, number>();
  let newToNetwork30d = 0;
  for (const doc of joinsSnap.docs) {
    const j = doc.data();
    const at = j.at as Timestamp | null;
    if (at) {
      const bucket = index.get(dayKey(at.toDate(), tz));
      if (bucket !== undefined) days[bucket]!.joins += 1;
    }
    if (j.newToNetwork) newToNetwork30d += 1;
    const t = String(j.terminal ?? 'unknown');
    terminals.set(t, (terminals.get(t) ?? 0) + 1);
  }

  // ------------------------------------------------------------ staff
  const roster = new Map(rosterSnap.docs.map((d) => [d.id, d.data()]));
  const staffUids = new Set([...roster.keys(), ...[...perStaff.keys()].filter(Boolean)]);
  const staff: DashboardResult['staff'] = [...staffUids].map((uid) => {
    const r = roster.get(uid);
    const counts = perStaff.get(uid) ?? { stamps: 0, voided: 0 };
    return {
      uid,
      name: String(r?.displayName ?? r?.email ?? (uid === 'dev-script' ? 'Dev script' : 'Former staff')),
      role: String(r?.role ?? 'staff'),
      active: r ? r.active !== false : false,
      stamps30d: counts.stamps,
      voided30d: counts.voided,
    };
  });
  staff.sort((a, b) => Number(b.active) - Number(a.active) || b.stamps30d - a.stamps30d);

  // ------------------------------------------------------------ recent activity
  const recentRaw = [
    ...eventsSnap.docs.slice(0, 20).map((d) => ({
      kind: 'stamp' as const,
      at: (d.data().at as Timestamp).toDate(),
      uid: String(d.data().customerUid ?? ''),
      staffUid: String(d.data().staffUid ?? ''),
      voided: !!d.data().voidedAt,
    })),
    ...redemptionsSnap.docs.slice(0, 20).map((d) => ({
      kind: 'reward' as const,
      at: (d.data().at as Timestamp).toDate(),
      uid: String(d.data().customerUid ?? ''),
      staffUid: String(d.data().staffUid ?? ''),
      voided: false,
    })),
    ...joinsSnap.docs.slice(0, 20).map((d) => ({
      kind: 'join' as const,
      at: ((d.data().at as Timestamp | null) ?? Timestamp.now()).toDate(),
      uid: String(d.data().customerUid ?? ''),
      staffUid: '',
      voided: false,
    })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 20);

  const nameOf = new Map<string, string>();
  for (const group of chunks([...new Set(recentRaw.map((r) => r.uid).filter(Boolean))])) {
    const snaps = await db.getAll(...group.map((uid) => db.collection('customers').doc(uid)));
    for (const s of snaps) nameOf.set(s.id, firstName(s.data()?.displayName));
  }

  const recent: DashboardResult['recent'] = recentRaw.map((r) => ({
    kind: r.kind,
    at: r.at.toISOString(),
    customer: nameOf.get(r.uid) ?? 'Former customer',
    staff: r.staffUid ? String(roster.get(r.staffUid)?.displayName ?? '') || null : null,
    ...(r.voided ? { voided: true } : {}),
  }));

  // ------------------------------------------------------------ network
  // Who holds a card here but was brought onto the network elsewhere, and
  // where the people this shop brought in went next. Built from `joins`, which
  // records the first-touch flag on every row.
  const allJoins = allJoinsSnap.docs.map((d) => d.data());
  const broughtIn = allJoins.filter((j) => j.newToNetwork).map((j) => String(j.customerUid));
  const arrivedFromElsewhere = allJoins.filter((j) => !j.newToNetwork).map((j) => String(j.customerUid));

  const cameFromCounts = new Map<string, number>();
  for (const group of chunks(arrivedFromElsewhere)) {
    const origin = await db.collection('joins')
      .where('customerUid', 'in', group)
      .where('newToNetwork', '==', true)
      .get();
    for (const d of origin.docs) {
      const from = String(d.data().merchantId);
      if (from !== merchantId) cameFromCounts.set(from, (cameFromCounts.get(from) ?? 0) + 1);
    }
  }

  const wentOnCounts = new Map<string, number>();
  for (const group of chunks(broughtIn)) {
    const onward = await db.collection('joins').where('customerUid', 'in', group).get();
    for (const d of onward.docs) {
      const to = String(d.data().merchantId);
      if (to !== merchantId) wentOnCounts.set(to, (wentOnCounts.get(to) ?? 0) + 1);
    }
  }

  const otherIds = [...new Set([...cameFromCounts.keys(), ...wentOnCounts.keys()])];
  const otherNames = new Map<string, string>();
  if (otherIds.length) {
    const snaps = await db.getAll(...otherIds.map((id) => db.collection('merchants').doc(id)));
    for (const s of snaps) otherNames.set(s.id, String(s.data()?.name ?? s.id));
  }
  const rank = (counts: Map<string, number>) =>
    [...counts.entries()]
      .map(([id, customers]) => ({ merchantId: id, name: otherNames.get(id) ?? id, customers }))
      .sort((a, b) => b.customers - a.customers);

  const reviewStatuses = reviewAsksSnap.docs.map((d) => String(d.data().status ?? 'asked'));

  return {
    merchant: { id: merchantId, name: String(m.name ?? ''), stampGoal: Number(m.stampGoal ?? 10) },
    timezone: tz,
    totals: {
      stampsToday,
      stamps7d,
      stamps30d,
      rewards30d: redemptionsSnap.size,
      joins30d: joinsSnap.size,
      newToNetwork30d,
      cardholders: cardholdersAgg.data().count,
      activeCustomers30d: active,
      repeatRate30d: active ? repeaters / active : 0,
      voided30d,
    },
    daily: days,
    joinsByTerminal: [...terminals.entries()]
      .map(([terminal, joins]) => ({ terminal, joins }))
      .sort((a, b) => b.joins - a.joins),
    staff,
    recent,
    reviews: {
      configured: !!m.googlePlaceId,
      asked: reviewStatuses.length,
      tapped: reviewStatuses.filter((s) => s === 'tapped').length,
      declined: reviewStatuses.filter((s) => s === 'never').length,
    },
    network: { cameFrom: rank(cameFromCounts), wentOn: rank(wentOnCounts), broughtIn: broughtIn.length },
  };
});
