import { Timestamp } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

const { db, usingEmulator } = connect();
report(usingEmulator);

const daysFromNow = (n: number): Timestamp => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return Timestamp.fromDate(d);
};

const MERCHANTS = [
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
    joinSlug: 'cafe-nero',
    subscriptionActive: true,
    brandColor: '#6B4423',
    stampGoal: 10,
    rewardText: 'a free coffee',
    stampCooldownMinutes: 240,
    locations: [{ lat: 41.3874, lng: 2.1686, address: 'Carrer de Mallorca 231, Barcelona' }],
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
    joinSlug: 'green-grocer',
    subscriptionActive: true,
    brandColor: '#2F7A3E',
    stampGoal: 8,
    rewardText: 'a €10 veg box',
    stampCooldownMinutes: 1440,
    locations: [{ lat: 41.3902, lng: 2.1573, address: 'Carrer d’Aribau 88, Barcelona' }],
  },
  {
    id: 'sharp-barber',
    name: 'Sharp & Co.',
    category: 'Barber',
    description:
      'Cuts, hot towel shaves and beard work. Walk in, or book the chair by the window.',
    logo: '',
    socialLinks: { instagram: 'sharpandco' },
    joinSlug: 'sharp-barber',
    subscriptionActive: true,
    brandColor: '#1F3A5F',
    // A barber measures loyalty in months, not mornings — hence 6 and a week's cooldown.
    stampGoal: 6,
    rewardText: 'a free cut',
    stampCooldownMinutes: 10080,
    locations: [{ lat: 41.3851, lng: 2.1734, address: 'Carrer Gran de Gràcia 12, Barcelona' }],
  },
];

const OFFERS = [
  {
    merchantId: 'cafe-nero',
    title: 'Free Croissant',
    description: 'Get a free croissant with any coffee purchase.',
    expiresAt: daysFromNow(30),
    isActive: true,
  },
  {
    merchantId: 'cafe-nero',
    title: 'Happy Hour −20%',
    description: '20% off all drinks from 3–5 pm every weekday.',
    expiresAt: daysFromNow(14),
    isActive: true,
  },
  {
    merchantId: 'green-grocer',
    title: 'Weekend Box Deal',
    description: 'Mixed vegetable box for €12 instead of €18. Limited stock.',
    expiresAt: daysFromNow(5),
    isActive: true,
  },
  {
    merchantId: 'sharp-barber',
    title: 'Student Tuesdays',
    description: '€5 off any cut on Tuesdays with a student card.',
    expiresAt: daysFromNow(60),
    isActive: true,
  },
];

async function main(): Promise<void> {
  const batch = db.batch();

  for (const merchant of MERCHANTS) {
    const { id, ...data } = merchant;
    batch.set(db.collection('merchants').doc(id), data, { merge: true });
  }

  // Offers are replaced wholesale so re-seeding does not pile up duplicates.
  const existing = await db.collection('offers').get();
  existing.docs.forEach((d) => batch.delete(d.ref));
  for (const offer of OFFERS) {
    batch.set(db.collection('offers').doc(), offer);
  }

  await batch.commit();
  console.log(`✓ ${MERCHANTS.length} merchants, ${OFFERS.length} offers`);
  console.log('  Customer data and the stamp ledger were left untouched.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
