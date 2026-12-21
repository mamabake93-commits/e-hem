import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  enableNetwork,
  getDocFromServer,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType } from '../types';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    // Auto-detect long polling only when WebChannel is blocked by proxies/firewalls,
    // avoiding forced long-polling watch-stream race conditions (ca9/b815).
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isOfflineError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('the client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('unavailable') ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  );
}

export function isFirestoreInternalAssertionError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    msg.includes('internal assertion failed') ||
    msg.includes('unexpected state (id: ca9)') ||
    msg.includes('unexpected state (id: b815)') ||
    msg.includes('asyncqueue is already failed')
  );
}

let enableNetworkInFlight: Promise<void> | null = null;
let lastEnableNetworkAt = 0;

export async function ensureFirestoreOnline(): Promise<void> {
  const now = Date.now();
  // Avoid repeatedly restarting the Firestore watch stream back-to-back.
  if (enableNetworkInFlight) {
    return enableNetworkInFlight;
  }
  if (now - lastEnableNetworkAt < 5000) {
    return;
  }
  lastEnableNetworkAt = now;
  enableNetworkInFlight = (async () => {
    try {
      await enableNetwork(db);
    } catch {
      // Ignore if network cannot be re-enabled immediately
    } finally {
      enableNetworkInFlight = null;
    }
  })();
  return enableNetworkInFlight;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (isFirestoreInternalAssertionError(error)) {
      console.error('Firestore internal state error during connection check:', error);
      return false;
    }
    if (isOfflineError(error)) {
      await ensureFirestoreOnline();
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        return true;
      } catch (retryError) {
        if (retryError instanceof Error && retryError.message.includes('the client is offline')) {
          console.error('Please check your Firebase configuration.');
          return false;
        }
        return true;
      }
    }
    // Permission denied means server responded and client is online.
    return true;
  }
}

void testConnection();
