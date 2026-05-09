import { randomUUID } from "node:crypto";

export interface Company {
  id: string;
  name: string;
  category: string;
  description: string;
  logo: string;
  socialLinks: {
    website?: string;
    instagram?: string;
    facebook?: string;
    mapsUrl?: string;
  };
  nfcSlug: string;
  subscriptionActive: boolean;
}

export interface Offer {
  id: string;
  companyId: string;
  title: string;
  description: string;
  expiresAt: string;
  isActive: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  followedCompanies: string[];
}

export interface BonusCard {
  id: string;
  userId: string;
  companyId: string;
  points: number;
}

const daysFromNow = (n: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
};

const SEED_COMPANIES: Company[] = [
  {
    id: "cafe-nero",
    name: "Café Nero",
    category: "Coffee",
    description:
      "Artisan espresso and seasonal pastries in the heart of the city. We source our beans directly from farms in Ethiopia and Colombia.",
    logo: "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=400&h=400&fit=crop&auto=format",
    socialLinks: {
      website: "https://caffenero.com",
      instagram: "caffenero",
      mapsUrl: "https://maps.google.com/?q=Café+Nero",
    },
    nfcSlug: "cafe-nero",
    subscriptionActive: true,
  },
  {
    id: "green-grocer",
    name: "The Green Grocer",
    category: "Fresh Produce",
    description:
      "Farm-direct vegetables and fruits, delivered daily. Supporting local growers and sustainable agriculture since 2015.",
    logo: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&h=400&fit=crop&auto=format",
    socialLinks: {
      website: "https://thegreengrocers.com",
      instagram: "thegreengrocers",
      facebook: "thegreengrocers",
      mapsUrl: "https://maps.google.com/?q=The+Green+Grocer",
    },
    nfcSlug: "green-grocer",
    subscriptionActive: true,
  },
];

const SEED_OFFERS: Omit<Offer, "id">[] = [
  {
    companyId: "cafe-nero",
    title: "Free Croissant",
    description: "Get a free croissant with any coffee purchase.",
    expiresAt: daysFromNow(30),
    isActive: true,
  },
  {
    companyId: "cafe-nero",
    title: "Happy Hour -20%",
    description: "20% off all drinks from 3–5 pm every weekday.",
    expiresAt: daysFromNow(14),
    isActive: true,
  },
  {
    companyId: "green-grocer",
    title: "Weekend Box Deal",
    description: "Mixed vegetable box for €12 instead of €18. Limited stock.",
    expiresAt: daysFromNow(7),
    isActive: true,
  },
];

// ---------------------------------------------------------------------------
// Singletons
// ---------------------------------------------------------------------------

export const companies = new Map<string, Company>();
export const offers = new Map<string, Offer>();
export const users = new Map<string, User>();
export const bonusCards = new Map<string, BonusCard>();
const sessions = new Map<string, string>(); // token → userId

// ---------------------------------------------------------------------------
// Token helpers
// ---------------------------------------------------------------------------

export function createSession(userId: string): string {
  const token = randomUUID();
  sessions.set(token, userId);
  return token;
}

export function resolveSession(token: string): string | null {
  return sessions.get(token) ?? null;
}

export function deleteSession(token: string): void {
  sessions.delete(token);
}

// ---------------------------------------------------------------------------
// Company helpers
// ---------------------------------------------------------------------------

export function getCompanies(): Company[] {
  return Array.from(companies.values());
}

export function getCompany(id: string): Company | null {
  return companies.get(id) ?? null;
}

export function getCompanyBySlug(slug: string): Company | null {
  for (const c of companies.values()) {
    if (c.nfcSlug === slug) return c;
  }
  return null;
}

export function createCompany(data: Omit<Company, "id">): Company {
  const company: Company = { ...data, id: randomUUID() };
  companies.set(company.id, company);
  return company;
}

export function updateCompany(id: string, data: Partial<Company>): Company | null {
  const existing = companies.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...data, id };
  companies.set(id, updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Offer helpers
// ---------------------------------------------------------------------------

export function getActiveOffers(companyId?: string): Offer[] {
  const now = new Date();
  return Array.from(offers.values()).filter((o) => {
    if (!o.isActive) return false;
    if (new Date(o.expiresAt) < now) return false;
    if (companyId && o.companyId !== companyId) return false;
    return true;
  });
}

export function getAllOffers(): Offer[] {
  return Array.from(offers.values());
}

export function getOffer(id: string): Offer | null {
  return offers.get(id) ?? null;
}

export function createOffer(data: Omit<Offer, "id">): Offer {
  const offer: Offer = { ...data, id: randomUUID() };
  offers.set(offer.id, offer);
  return offer;
}

export function updateOffer(id: string, data: Partial<Offer>): Offer | null {
  const existing = offers.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...data, id };
  offers.set(id, updated);
  return updated;
}

export function deleteOffer(id: string): boolean {
  return offers.delete(id);
}

// ---------------------------------------------------------------------------
// User helpers
// ---------------------------------------------------------------------------

export function getUser(id: string): User | null {
  return users.get(id) ?? null;
}

export function findUserByEmail(email: string): User | null {
  for (const u of users.values()) {
    if (u.email === email) return u;
  }
  return null;
}

export function createUser(name: string, email: string): User {
  const existing = findUserByEmail(email);
  if (existing) return existing;
  const user: User = {
    id: randomUUID(),
    name,
    email,
    avatar: "",
    followedCompanies: [],
  };
  users.set(user.id, user);
  return user;
}

export function saveUser(user: User): void {
  users.set(user.id, user);
}

export function followCompany(userId: string, companyId: string): User | null {
  const user = users.get(userId);
  if (!user) return null;
  if (!user.followedCompanies.includes(companyId)) {
    user.followedCompanies = [...user.followedCompanies, companyId];
    users.set(userId, user);
  }
  return user;
}

export function unfollowCompany(userId: string, companyId: string): User | null {
  const user = users.get(userId);
  if (!user) return null;
  user.followedCompanies = user.followedCompanies.filter((id) => id !== companyId);
  users.set(userId, user);
  return user;
}

// ---------------------------------------------------------------------------
// Bonus card helpers
// ---------------------------------------------------------------------------

export function getUserBonusCards(userId: string): BonusCard[] {
  return Array.from(bonusCards.values()).filter((b) => b.userId === userId);
}

export function awardPoint(userId: string, companyId: string): BonusCard {
  const key = `${userId}:${companyId}`;
  const existing = bonusCards.get(key);
  if (existing) {
    const updated = { ...existing, points: existing.points + 1 };
    bonusCards.set(key, updated);
    return updated;
  }
  const card: BonusCard = { id: randomUUID(), userId, companyId, points: 1 };
  bonusCards.set(key, card);
  return card;
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

export function seed(): void {
  companies.clear();
  offers.clear();

  for (const c of SEED_COMPANIES) {
    companies.set(c.id, c);
  }
  for (const o of SEED_OFFERS) {
    const offer: Offer = { ...o, id: randomUUID() };
    offers.set(offer.id, offer);
  }
}

export function resetAndReseed(): void {
  companies.clear();
  offers.clear();
  users.clear();
  bonusCards.clear();
  seed();
}

// Seed on module load
seed();
