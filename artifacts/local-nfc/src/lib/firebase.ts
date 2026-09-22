import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import {
  initializeFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

/**
 * Two modes, chosen by whether a real API key is present.
 *
 *  - No key  → the emulator suite, against the `demo-` project id that Firebase
 *              treats as fully offline (no credentials, no billing, no network).
 *  - Key set → the real project, from VITE_FIREBASE_* in .env.local.
 */
const realKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
export const usingEmulator = !realKey;

const config: FirebaseOptions = usingEmulator
  ? {
      projectId: 'demo-localnfc',
      apiKey: 'demo-key',
      appId: 'demo-app',
      // Google sign-in (popup or redirect) refuses to start without one, even
      // against the emulator. Email links don't need it, so its absence hides.
      authDomain: 'demo-localnfc.firebaseapp.com',
    }
  : {
      apiKey: realKey,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };

export const app = initializeApp(config);

/**
 * Auth is registered on the app BEFORE Firestore is initialised. Firestore
 * binds its credentials provider at init time: initialise it first and it
 * binds to the no-op provider, sends every request unauthenticated, and each
 * rule that checks request.auth silently denies while public reads still work.
 */
export const auth = getAuth(app);

/**
 * Offline persistence is not a nicety here — the staff scan app has to keep
 * working on bad shop wifi, and the customer's card should render instantly
 * from cache while the network catches up.
 */
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (usingEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

// Dev-only handle so the running app can be inspected from the console
// (and from the CDP-driven verification pass). Stripped from production builds.
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__lnfc = { app, auth, db, usingEmulator };
}
