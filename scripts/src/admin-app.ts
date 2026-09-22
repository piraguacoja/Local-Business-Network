import { cert, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'demo-localnfc';

/**
 * Talks to the emulator by default. Point it at the real project by exporting
 * GOOGLE_APPLICATION_CREDENTIALS (a service account key) and FIREBASE_PROJECT_ID,
 * and clearing FIRESTORE_EMULATOR_HOST.
 */
export function connect(): { app: App; db: Firestore; usingEmulator: boolean } {
  const hasServiceAccount = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;

  if (!hasServiceAccount && !process.env.FIRESTORE_EMULATOR_HOST) {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  }

  const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = initializeApp(
    hasServiceAccount && !usingEmulator
      ? { projectId: PROJECT_ID, credential: cert(process.env.GOOGLE_APPLICATION_CREDENTIALS!) }
      : { projectId: PROJECT_ID },
  );

  return { app, db: getFirestore(app), usingEmulator };
}

export function report(usingEmulator: boolean): void {
  console.log(
    usingEmulator
      ? `→ emulator at ${process.env.FIRESTORE_EMULATOR_HOST} (project ${PROJECT_ID})`
      : `→ LIVE project ${PROJECT_ID}`,
  );
}
