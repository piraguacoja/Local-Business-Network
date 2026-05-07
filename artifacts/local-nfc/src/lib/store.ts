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

const KEYS = {
  companies: 'lnfc_companies',
  offers: 'lnfc_offers',
  users: 'lnfc_users',
  bonusCards: 'lnfc_bonus_cards',
  currentUserId: 'lnfc_current_user_id',
  seeded: 'lnfc_seeded',
};

function genId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

const daysFromNow = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
};

const SEED_COMPANIES: Company[] = [
  {
    id: 'cafe-nero',
    name: 'Café Nero',
    category: 'Coffee',
    description:
      'Artisan espresso and seasonal pastries in the heart of the city. We source our beans directly from farms in Ethiopia and Colombia.',
    logo: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=400&h=400&fit=crop&auto=format',
    socialLinks: {
      website: 'https://caffenero.com',
      instagram: 'caffenero',
      mapsUrl: 'https://maps.google.com/?q=Café+Nero',
    },
    nfcSlug: 'cafe-nero',
    subscriptionActive: true,
  },
  {
    id: 'green-grocer',
    name: 'The Green Grocer',
    category: 'Fresh Produce',
    description:
      'Farm-direct vegetables and fruits, delivered daily. Supporting local growers and sustainable agriculture since 2015.',
    logo: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&h=400&fit=crop&auto=format',
    socialLinks: {
      website: 'https://thegreengrocers.com',
      instagram: 'thegreengrocers',
      facebook: 'thegreengrocers',
      mapsUrl: 'https://maps.google.com/?q=The+Green+Grocer',
    },
    nfcSlug: 'green-grocer',
    subscriptionActive: true,
  },
];

const SEED_OFFERS: Omit<Offer, 'id'>[] = [
  {
    companyId: 'cafe-nero',
    title: 'Free Croissant',
    description: 'Get a free croissant with any coffee purchase.',
    expiresAt: daysFromNow(30),
    isActive: true,
  },
  {
    companyId: 'cafe-nero',
    title: 'Happy Hour -20%',
    description: '20% off all drinks from 3–5 pm every weekday.',
    expiresAt: daysFromNow(14),
    isActive: true,
  },
  {
    companyId: 'green-grocer',
    title: 'Weekend Box Deal',
    description: 'Mixed vegetable box for €12 instead of €18. Limited stock.',
    expiresAt: daysFromNow(7),
    isActive: true,
  },
];

export function seedData(): void {
  if (!read(KEYS.seeded, false)) {
    save(KEYS.companies, SEED_COMPANIES);
    save(
      KEYS.offers,
      SEED_OFFERS.map((o) => ({ ...o, id: genId() }))
    );
    save(KEYS.seeded, true);
  }
}

export function resetAndReseed(): void {
  localStorage.removeItem(KEYS.seeded);
  localStorage.removeItem(KEYS.companies);
  localStorage.removeItem(KEYS.offers);
  seedData();
}

export function getCompanies(): Company[] {
  return read<Company[]>(KEYS.companies, []);
}

export function getCompany(id: string): Company | null {
  return getCompanies().find((c) => c.id === id) ?? null;
}

export function getCompanyBySlug(slug: string): Company | null {
  return getCompanies().find((c) => c.nfcSlug === slug) ?? null;
}

export function createCompany(data: Omit<Company, 'id'>): Company {
  const company: Company = { ...data, id: genId() };
  const list = getCompanies();
  list.push(company);
  save(KEYS.companies, list);
  return company;
}

export function updateCompany(id: string, data: Partial<Company>): void {
  const list = getCompanies().map((c) => (c.id === id ? { ...c, ...data } : c));
  save(KEYS.companies, list);
}

export function getOffers(companyId?: string): Offer[] {
  const now = new Date();
  return read<Offer[]>(KEYS.offers, []).filter((o) => {
    if (!o.isActive) return false;
    if (new Date(o.expiresAt) < now) return false;
    if (companyId && o.companyId !== companyId) return false;
    return true;
  });
}

export function getAllOffers(): Offer[] {
  return read<Offer[]>(KEYS.offers, []);
}

export function createOffer(data: Omit<Offer, 'id'>): Offer {
  const offer: Offer = { ...data, id: genId() };
  const list = getAllOffers();
  list.push(offer);
  save(KEYS.offers, list);
  return offer;
}

export function updateOffer(id: string, data: Partial<Offer>): void {
  const list = getAllOffers().map((o) => (o.id === id ? { ...o, ...data } : o));
  save(KEYS.offers, list);
}

export function deleteOffer(id: string): void {
  save(
    KEYS.offers,
    getAllOffers().filter((o) => o.id !== id)
  );
}

export function getUser(id: string): User | null {
  return read<User[]>(KEYS.users, []).find((u) => u.id === id) ?? null;
}

export function findUserByEmail(email: string): User | null {
  return read<User[]>(KEYS.users, []).find((u) => u.email === email) ?? null;
}

export function saveUser(user: User): void {
  const list = read<User[]>(KEYS.users, []);
  const idx = list.findIndex((u) => u.id === user.id);
  if (idx >= 0) list[idx] = user;
  else list.push(user);
  save(KEYS.users, list);
}

export function createUser(name: string, email: string): User {
  const existing = findUserByEmail(email);
  if (existing) return existing;
  const user: User = {
    id: genId(),
    name,
    email,
    avatar: '',
    followedCompanies: [],
  };
  const list = read<User[]>(KEYS.users, []);
  list.push(user);
  save(KEYS.users, list);
  return user;
}

export function getCurrentUserId(): string | null {
  return localStorage.getItem(KEYS.currentUserId);
}

export function setCurrentUserId(id: string | null): void {
  if (id) localStorage.setItem(KEYS.currentUserId, id);
  else localStorage.removeItem(KEYS.currentUserId);
}

export function followCompany(userId: string, companyId: string): User | null {
  const user = getUser(userId);
  if (!user) return null;
  if (!user.followedCompanies.includes(companyId)) {
    user.followedCompanies = [...user.followedCompanies, companyId];
    saveUser(user);
  }
  return user;
}

export function unfollowCompany(userId: string, companyId: string): User | null {
  const user = getUser(userId);
  if (!user) return null;
  user.followedCompanies = user.followedCompanies.filter((id) => id !== companyId);
  saveUser(user);
  return user;
}

export function getBonusCard(userId: string, companyId: string): BonusCard | null {
  return (
    read<BonusCard[]>(KEYS.bonusCards, []).find(
      (b) => b.userId === userId && b.companyId === companyId
    ) ?? null
  );
}

export function getUserBonusCards(userId: string): BonusCard[] {
  return read<BonusCard[]>(KEYS.bonusCards, []).filter((b) => b.userId === userId);
}

export function awardPoint(userId: string, companyId: string): BonusCard {
  const list = read<BonusCard[]>(KEYS.bonusCards, []);
  const idx = list.findIndex((b) => b.userId === userId && b.companyId === companyId);
  if (idx >= 0) {
    list[idx] = { ...list[idx], points: list[idx].points + 1 };
    save(KEYS.bonusCards, list);
    return list[idx];
  }
  const card: BonusCard = { id: genId(), userId, companyId, points: 1 };
  list.push(card);
  save(KEYS.bonusCards, list);
  return card;
}

export function getTier(points: number): string {
  if (points >= 10) return 'Gold';
  if (points >= 5) return 'Silver';
  return 'Member';
}
