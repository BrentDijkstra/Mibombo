import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
SCOPES.forEach((scope) => googleProvider.addScope(scope));

// In-memory only (never stored in localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedDriveTokenExpiresAt = 0;

export function setDriveAccessToken(token: string | null) {
  cachedDriveAccessToken = token;
  cachedDriveTokenExpiresAt = token ? Date.now() + 50 * 60 * 1000 : 0;
}

export function clearDriveAccessToken() {
  cachedDriveAccessToken = null;
  cachedDriveTokenExpiresAt = 0;
}

export function getCachedDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken || Date.now() >= cachedDriveTokenExpiresAt) {
    return null;
  }
  return cachedDriveAccessToken;
}

/**
 * Must be called directly inside a user click/submit handler so mobile Safari allows the popup.
 * Reuses the in-memory token if still valid.
 */
export async function ensureDriveAccessToken(): Promise<string> {
  const existing = getCachedDriveAccessToken();
  if (existing) return existing;

  const driveProvider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => driveProvider.addScope(scope));
  const currentEmail = auth.currentUser?.email;
  driveProvider.setCustomParameters(
    currentEmail ? { login_hint: currentEmail } : { prompt: 'select_account' },
  );

  const result = await signInWithPopup(auth, driveProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Kon geen toegang krijgen tot Google Drive. Probeer het opnieuw.');
  }
  setDriveAccessToken(credential.accessToken);
  return credential.accessToken;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Controleer de Firebase-configuratie: de client is offline.');
    }
  }
}

export function makeSafeId(prefix = 'doc'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('quota exceeded');
}
