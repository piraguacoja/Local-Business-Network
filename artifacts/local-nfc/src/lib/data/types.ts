import type { DocumentData, QueryDocumentSnapshot, Timestamp } from 'firebase/firestore';

/* =============================================================================
   Domain types.

   Firestore Timestamps are converted to ISO strings at this boundary so the UI
   keeps using plain `new Date(...)` and never has to know what a Timestamp is.
   ========================================================================== */

export interface SocialLinks {
  website?: string;
  instagram?: string;
  facebook?: string;
  mapsUrl?: string;
}

export interface MerchantLocation {
  lat: number;
  lng: number;
  address: string;
}

export interface Merchant {
  id: string;
  name: string;
  category: string;
  description: string;
  logo: string;
  socialLinks: SocialLinks;
  /** Powers the public join/discovery URL: /j/<joinSlug>. Grants nothing. */
  joinSlug: string;
  subscriptionActive: boolean;
  /** The shop's own colour. Foreground and tints are derived from it — see
   *  lib/brand.ts — so a badly chosen hex can't produce an unreadable card. */
  brandColor: string;
  /** Per-merchant, never hardcoded: a barber wants 6, a lunch spot 8. */
  stampGoal: number;
  rewardText: string;
  /** Minimum gap between two stamps for the same customer here. */
  stampCooldownMinutes: number;
  locations: MerchantLocation[];
  /**
   * The shop's Google Place ID. Present → returning customers are invited to
   * review the shop. Absent → they are never asked. Nothing is ever offered in
   * exchange: incentivised reviews breach Google's policy and, in the EU, the
   * Omnibus Directive — the penalty would land on the shop.
   */
  googlePlaceId: string;
}

/** Where a review ask sent the customer. Empty when the shop has no Place ID. */
export function reviewUrl(merchant: Pick<Merchant, 'googlePlaceId'>): string {
  const id = merchant.googlePlaceId?.trim();
  return id ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(id)}` : '';
}

/**
 * One row per customer per shop, written by the customer's own client.
 * `asked` is the last time we showed the invitation; `snoozeUntil` is when we
 * may show it again. "Tapped" and "never" both end the asking for good — we
 * cannot tell whether a review was actually written, and it is not our
 * business to check.
 */
export interface ReviewAsk {
  merchantId: string;
  /** 'invited' — queued by the shop (till or "ask my regulars"), not yet seen. */
  status: 'invited' | 'asked' | 'tapped' | 'later' | 'never';
  askedAt: string | null;
  snoozeUntil: string | null;
}

export function toReviewAsk(snap: Snap): ReviewAsk {
  const d = snap.data();
  return {
    merchantId: snap.id,
    status: d.status ?? 'asked',
    askedAt: iso(d.askedAt),
    snoozeUntil: iso(d.snoozeUntil),
  };
}

export interface Offer {
  id: string;
  merchantId: string;
  title: string;
  description: string;
  /** ISO 8601. */
  expiresAt: string;
  isActive: boolean;
}

/** A projection of the stampEvents ledger. Never written by a client. */
export interface Card {
  id: string;
  merchantId: string;
  stamps: number;
  lifetimeStamps: number;
  rewardsClaimed: number;
  lastStampAt: string | null;
  lastRedeemedAt: string | null;
  /** Set by joinMerchant. Null on cards that predate P3. */
  joinedAt: string | null;
}

export interface CustomerProfile {
  uid: string;
  /** Null until the customer claims the account by giving a name. */
  displayName: string | null;
  email: string | null;
  avatar: string;
  /** The QR payload. Identifies; authorizes nothing. */
  identityToken: string;
  isAnonymous: boolean;
  followedMerchants: string[];
  joinedVia: { merchantId: string; terminal: string } | null;
  createdAt: string | null;
}

/* --------------------------------------------------------------- converters */

const iso = (value: unknown): string | null => {
  if (!value) return null;
  if (typeof value === 'string') return value;
  const ts = value as Timestamp;
  return typeof ts?.toDate === 'function' ? ts.toDate().toISOString() : null;
};

type Snap = QueryDocumentSnapshot<DocumentData>;

export function toMerchant(snap: Snap): Merchant {
  const d = snap.data();
  return {
    id: snap.id,
    name: d.name ?? '',
    category: d.category ?? '',
    description: d.description ?? '',
    logo: d.logo ?? '',
    socialLinks: d.socialLinks ?? {},
    joinSlug: d.joinSlug ?? snap.id,
    subscriptionActive: d.subscriptionActive ?? false,
    brandColor: d.brandColor ?? '',
    stampGoal: d.stampGoal ?? 10,
    rewardText: d.rewardText ?? 'a reward',
    stampCooldownMinutes: d.stampCooldownMinutes ?? 240,
    locations: d.locations ?? [],
    googlePlaceId: d.googlePlaceId ?? '',
  };
}

export function toOffer(snap: Snap): Offer {
  const d = snap.data();
  return {
    id: snap.id,
    merchantId: d.merchantId ?? '',
    title: d.title ?? '',
    description: d.description ?? '',
    expiresAt: iso(d.expiresAt) ?? new Date(0).toISOString(),
    isActive: d.isActive ?? false,
  };
}

export function toCard(snap: Snap): Card {
  const d = snap.data();
  return {
    id: snap.id,
    merchantId: snap.id,
    stamps: d.stamps ?? 0,
    lifetimeStamps: d.lifetimeStamps ?? 0,
    rewardsClaimed: d.rewardsClaimed ?? 0,
    lastStampAt: iso(d.lastStampAt),
    lastRedeemedAt: iso(d.lastRedeemedAt),
    joinedAt: iso(d.joinedAt),
  };
}

export function toCustomer(uid: string, d: DocumentData): CustomerProfile {
  return {
    uid,
    displayName: d.displayName ?? null,
    email: d.email ?? null,
    avatar: d.avatar ?? '',
    identityToken: d.identityToken ?? '',
    isAnonymous: d.isAnonymous ?? true,
    followedMerchants: d.followedMerchants ?? [],
    joinedVia: d.joinedVia ?? null,
    createdAt: iso(d.createdAt),
  };
}

/** An offer is live if it is switched on and has not expired. */
export function isLive(offer: Offer, now = Date.now()): boolean {
  return offer.isActive && new Date(offer.expiresAt).getTime() > now;
}
