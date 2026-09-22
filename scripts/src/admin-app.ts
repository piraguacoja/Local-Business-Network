import {
  applicationDefault,
  cert,
  initializeApp,
  type App,
  type Credential,
} from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID ?? 'demo-localnfc';

/**
 * Talks to the emulator by default. To point it at the real project, set
 * FIREBASE_PROJECT_ID and have credentials in place:
 *
 *   gcloud auth application-default login          # once per machine
 *   FIREBASE_PROJECT_ID=localnfc-network pnpm run seed
 *
 * or, for CI, a service account key in GOOGLE_APPLICATION_CREDENTIALS. Those
 * are the only two the Admin SDK's Firestore client takes — a bare token from
 * `gcloud auth print-access-token` is rejected.
 *
 * Both bypass security rules entirely, so read the command twice before
 * running it against production.
 */
export function connect(): { app: App; db: Firestore; usingEmulator: boolean } {
  const hasServiceAccount = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;
  // Naming a project id explicitly is the opt-in to touching the real one.
  const live = hasServiceAccount || !!process.env.FIREBASE_PROJECT_ID;

  if (!live && !process.env.FIRESTORE_EMULATOR_HOST) {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
  }

  const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;

  let options: { projectId: string; credential?: Credential } = { projectId: PROJECT_ID };
  if (!usingEmulator) {
    options = {
      projectId: PROJECT_ID,
      credential: hasServiceAccount
        ? cert(process.env.GOOGLE_APPLICATION_CREDENTIALS!)
        : applicationDefault(),
    };
  }

  const app = initializeApp(options);

  return { app, db: getFirestore(app), usingEmulator };
}

export function report(usingEmulator: boolean): void {
  console.log(
    usingEmulator
      ? `→ emulator at ${process.env.FIRESTORE_EMULATOR_HOST} (project ${PROJECT_ID})`
      : `→ LIVE project ${PROJECT_ID}`,
  );
}
