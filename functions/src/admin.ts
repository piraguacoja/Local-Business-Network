import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';

/**
 * The bootstrap module. Every other module imports it, and ES module semantics
 * guarantee this body runs to completion first — which is the only way to be
 * sure of two things:
 *
 *   1. initializeApp() happens before anything calls getFirestore().
 *   2. setGlobalOptions() happens before any onCall() registers itself.
 *
 * Put either of these in index.ts instead and import hoisting defeats them:
 * the functions register with the default region, and Firestore is touched
 * before the app exists.
 */
if (!getApps().length) initializeApp();

setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });

export const db = getFirestore();
