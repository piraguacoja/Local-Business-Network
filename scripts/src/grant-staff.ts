import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

/* Bootstrap for merchant access. An owner adds their own staff through the
   setStaffRole callable; this script creates the FIRST owner, which by
   definition cannot be done by an owner. */

const [email, merchantId, roleArg] = process.argv.slice(2);
const role = roleArg === 'staff' ? 'staff' : 'owner';

if (!email || !merchantId) {
  console.error(
    'Usage: pnpm --filter @workspace/scripts run grant-staff <email> <merchantId> [owner|staff]',
  );
  console.error('The account must have signed in once so it exists in Auth.');
  process.exit(1);
}

const { app, db, usingEmulator } = connect();
report(usingEmulator);

const merchant = await db.collection('merchants').doc(merchantId).get();
if (!merchant.exists) {
  console.error(`No merchant "${merchantId}". Run the seed script first.`);
  process.exit(1);
}

let user;
try {
  user = await getAuth(app).getUserByEmail(email);
} catch {
  console.error(`No account for ${email}. Ask them to sign in to the app once first.`);
  process.exit(1);
}

await getAuth(app).setCustomUserClaims(user.uid, { merchantId, role });

await db
  .collection('merchants')
  .doc(merchantId)
  .collection('staff')
  .doc(user.uid)
  .set(
    {
      email,
      role,
      displayName: user.displayName ?? email.split('@')[0],
      active: true,
      addedBy: 'bootstrap-script',
      addedAt: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

console.log(`✓ ${email} is ${role} of ${merchant.data()?.name}`);
console.log('  They must sign out and back in — custom claims land on a fresh token.');
process.exit(0);
