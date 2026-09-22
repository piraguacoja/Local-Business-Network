import { FieldValue } from 'firebase-admin/firestore';
import { connect, report } from './admin-app.js';

const uid = process.argv[2];
if (!uid) {
  console.error('Usage: pnpm --filter @workspace/scripts run grant-admin <uid>');
  console.error('The uid is shown on the /admin page when access is refused.');
  process.exit(1);
}

const { db, usingEmulator } = connect();
report(usingEmulator);

await db.collection('admins').doc(uid).set({
  enabled: true,
  grantedAt: FieldValue.serverTimestamp(),
});

console.log(`✓ ${uid} is now an operator. Reload /admin.`);
process.exit(0);
