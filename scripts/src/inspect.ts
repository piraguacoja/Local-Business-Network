import { connect, report } from './admin-app.js';

/** Dumps what is actually in the database. The Admin SDK bypasses rules, which
 *  is the only honest way to check collections the client is denied by design. */
const { db, usingEmulator } = connect();
report(usingEmulator);

const collections = [
  'merchants',
  'offers',
  'customers',
  'identityIndex',
  'stampEvents',
  'redemptions',
  'admins',
];

for (const name of collections) {
  const snap = await db.collection(name).get();
  console.log(`\n${name}: ${snap.size}`);
  snap.docs.slice(0, 4).forEach((d) => {
    const data = d.data();
    const summary =
      name === 'customers'
        ? `${data.displayName ?? '(unclaimed)'}\n     code: ${data.identityToken}`
        : name === 'merchants'
          ? `${data.name} · goal ${data.stampGoal}`
          : name === 'offers'
            ? `${data.title}`
            : JSON.stringify(data).slice(0, 90);
    console.log(`  ${d.id.slice(0, 24)}  ${summary}`);
  });
}

// Cards live in a subcollection, so they need a collection-group read.
const cards = await db.collectionGroup('cards').get();
console.log(`\ncards (collection group): ${cards.size}`);
cards.docs.forEach((d) =>
  console.log(`  ${d.ref.parent.parent?.id.slice(0, 12)}…/${d.id}: ${d.data().stamps} stamps`),
);

process.exit(0);
