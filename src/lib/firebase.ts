import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  deleteUser,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getCountFromServer,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  serverTimestamp,
  type DocumentData,
  type DocumentReference,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
const databaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-ycmegahubos-57d9a13b-1c7a-401d-b905-1ed4b3493bf2';
export const db = getFirestore(app, databaseId);
export const auth = getAuth(app);

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

// Primary Google Sign-In / Sign-Up uses clean basic identity scopes so new users
// are never blocked by sensitive Google Forms OAuth consent prompts on first login.
const authProvider = new GoogleAuthProvider();
authProvider.setCustomParameters({ prompt: 'select_account' });

// Optional Google Forms OAuth provider requested explicitly when a user connects Forms.
const formsProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  formsProvider.addScope(scope);
}
formsProvider.setCustomParameters({ prompt: 'select_account' });

// Strict in-memory token caching (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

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
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function initAuth(
  onAuthSuccess?: (user: User, token: string | null) => void,
  onAuthSignedOut?: () => void
) {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      if (onAuthSignedOut) onAuthSignedOut();
    }
  });
}

export async function setAuthPersistence(rememberMe: boolean): Promise<void> {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
}

async function syncUserProfileNonFatal(user: User, fallbackName?: string) {
  if (!user.emailVerified) return;
  try {
    await setDoc(
      doc(db, 'users', user.uid, 'profile', 'info'),
      {
        uid: user.uid,
        displayName: (user.displayName || fallbackName || 'Founder').slice(0, 120),
        email: (user.email || '').slice(0, 254),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    console.warn('Profile sync skipped after sign-in:', err instanceof Error ? err.message : err);
  }
}

export async function googleSignIn(rememberMe = true): Promise<{ user: User; accessToken: string | null }> {
  try {
    isSigningIn = true;
    await setAuthPersistence(rememberMe);
    const result = await signInWithPopup(auth, authProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }

    await syncUserProfileNonFatal(result.user);
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function registerWithEmail(
  displayName: string,
  email: string,
  password: string,
  rememberMe = true
): Promise<{ user: User; verificationSent: boolean }> {
  try {
    isSigningIn = true;
    await setAuthPersistence(rememberMe);
    const cleanEmail = email.trim();
    const cleanName = displayName.trim().slice(0, 120) || 'Founder';
    const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    try {
      await updateProfile(result.user, { displayName: cleanName });
    } catch {
      // Non-fatal display name update
    }
    let verificationSent = false;
    try {
      await sendEmailVerification(result.user);
      verificationSent = true;
    } catch (err) {
      console.warn('Verification email send failed:', err instanceof Error ? err.message : err);
    }
    return { user: result.user, verificationSent };
  } finally {
    isSigningIn = false;
  }
}

export async function signInWithEmail(
  email: string,
  password: string,
  rememberMe = true
): Promise<User> {
  try {
    isSigningIn = true;
    await setAuthPersistence(rememberMe);
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await syncUserProfileNonFatal(result.user);
    return result.user;
  } finally {
    isSigningIn = false;
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('Sign in first to request a verification email.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  await auth.currentUser.getIdToken(true);
  await syncUserProfileNonFatal(auth.currentUser);
  return auth.currentUser;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const current = auth.currentUser;
  if (!current) return {};
  try {
    const token = await current.getIdToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export async function connectGoogleForms(): Promise<{ accessToken: string | null; user: User }> {
  try {
    isSigningIn = true;
    const result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, formsProvider)
      : await signInWithPopup(auth, formsProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken ?? null;
    return { accessToken: cachedAccessToken, user: result.user };
  } finally {
    isSigningIn = false;
  }
}

export function getAccessToken(): string | null {
  return cachedAccessToken;
}

const PRESERVED_DEVICE_KEYS = new Set(['meridian_theme_v1']);
export const LAST_OWNER_UID_KEY = 'meridian_last_owner_uid_v1';

export function clearLocalWorkspaceData(): number {
  if (typeof window === 'undefined' || !window.localStorage) return 0;
  const keysToRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (key && key.startsWith('meridian_') && !PRESERVED_DEVICE_KEYS.has(key)) {
      keysToRemove.push(key);
    }
  }
  for (const key of keysToRemove) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore individual storage errors
    }
  }
  return keysToRemove.length;
}

export async function signOutUser() {
  cachedAccessToken = null;
  await auth.signOut();
}

export interface StoredVentureState {
  id: string;
  ventureNumber: number;
  status: 'research' | 'building' | 'scaling' | 'active';
  allocatedMillions: number;
  convictionScore: number;
  thesisNotes: string;
  aiBrief?: string;
}

export interface StoredDeal {
  id: string;
  company: string;
  ventureNumber: number;
  stage: 'prospect' | 'diligence' | 'negotiation' | 'closed';
  valueMillions: number;
  contactName: string;
  notes: string;
}

export interface StoredDecision {
  id: string;
  title: string;
  summary: string;
  category: 'strategy' | 'capital' | 'engineering' | 'compliance' | 'policy';
  status: 'open' | 'approved' | 'archived';
}

export interface StoredFormItem {
  id: string;
  formId: string;
  title: string;
  responderUri: string;
  ventureNumber: number;
}

export type FirestorePageCursor = QueryDocumentSnapshot<DocumentData>;

export interface FirestorePage<T> {
  items: T[];
  nextCursor: FirestorePageCursor | null;
  hasMore: boolean;
}

const MAX_BATCH_WRITES = 450;

async function commitDeleteBatches(refs: DocumentReference[]): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < refs.length; i += MAX_BATCH_WRITES) {
    const slice = refs.slice(i, i + MAX_BATCH_WRITES);
    const batch = writeBatch(db);
    for (const ref of slice) {
      batch.delete(ref);
    }
    await batch.commit();
    deleted += slice.length;
  }
  return deleted;
}

function isIndexBuildingError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return code === 'failed-precondition' || msg.includes('requires an index');
}

export async function fetchUserVentureStates(uid: string): Promise<StoredVentureState[]> {
  const path = `users/${uid}/ventureStates`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ventureNumber: Number(data.ventureNumber),
        status: data.status,
        allocatedMillions: Number(data.allocatedMillions),
        convictionScore: Number(data.convictionScore),
        thesisNotes: String(data.thesisNotes ?? ''),
        aiBrief: typeof data.aiBrief === 'string' ? data.aiBrief : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserVentureState(
  uid: string,
  payload: Omit<StoredVentureState, 'id'>,
  exists: boolean
) {
  const docId = `v${payload.ventureNumber}`;
  const path = `users/${uid}/ventureStates/${docId}`;
  const ref = doc(db, 'users', uid, 'ventureStates', docId);
  try {
    if (exists) {
      await updateDoc(ref, {
        status: payload.status,
        allocatedMillions: Math.max(0, Math.min(100000, payload.allocatedMillions)),
        convictionScore: Math.max(1, Math.min(100, Math.round(payload.convictionScore))),
        thesisNotes: payload.thesisNotes.slice(0, 4000),
        ...(payload.aiBrief !== undefined ? { aiBrief: payload.aiBrief.slice(0, 6000) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        ventureNumber: payload.ventureNumber,
        status: payload.status,
        allocatedMillions: Math.max(0, Math.min(100000, payload.allocatedMillions)),
        convictionScore: Math.max(1, Math.min(100, Math.round(payload.convictionScore))),
        thesisNotes: payload.thesisNotes.slice(0, 4000),
        ...(payload.aiBrief !== undefined ? { aiBrief: payload.aiBrief.slice(0, 6000) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

function mapDealDoc(d: QueryDocumentSnapshot<DocumentData>): StoredDeal {
  const data = d.data();
  return {
    id: d.id,
    company: String(data.company ?? ''),
    ventureNumber: Number(data.ventureNumber ?? 1),
    stage: data.stage,
    valueMillions: Number(data.valueMillions ?? 0),
    contactName: String(data.contactName ?? ''),
    notes: String(data.notes ?? ''),
  };
}

export async function fetchUserDealsPage(
  uid: string,
  pageSize = 50,
  cursor?: FirestorePageCursor | null
): Promise<FirestorePage<StoredDeal>> {
  const path = `users/${uid}/deals`;
  const bounded = Math.max(1, Math.min(99, Math.floor(pageSize)));
  const constraints = [
    where('ownerId', '==', uid),
    orderBy('updatedAt', 'desc'),
    orderBy(documentId(), 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(bounded + 1),
  ];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > bounded;
    const pageDocs = hasMore ? snap.docs.slice(0, bounded) : snap.docs;
    return {
      items: pageDocs.map(mapDealDoc),
      nextCursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    if (!cursor && isIndexBuildingError(err)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(bounded))
        );
        return { items: snap.docs.map(mapDealDoc), nextCursor: null, hasMore: false };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchUserDeals(uid: string): Promise<StoredDeal[]> {
  const page = await fetchUserDealsPage(uid, 50);
  return page.items;
}

export async function createUserDeal(uid: string, deal: Omit<StoredDeal, 'id'>) {
  const path = `users/${uid}/deals`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      company: deal.company.trim().slice(0, 160),
      ventureNumber: Math.max(1, Math.min(67, Math.round(deal.ventureNumber))),
      stage: deal.stage,
      valueMillions: Math.max(0, Math.min(100000, Number(deal.valueMillions))),
      contactName: deal.contactName.trim().slice(0, 120),
      notes: deal.notes.trim().slice(0, 1500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserDealStage(uid: string, dealId: string, stage: StoredDeal['stage']) {
  const path = `users/${uid}/deals/${dealId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'deals', dealId), {
      stage,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserDeal(
  uid: string,
  dealId: string,
  deal: Omit<StoredDeal, 'id'>
) {
  const path = `users/${uid}/deals/${dealId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'deals', dealId), {
      company: deal.company.trim().slice(0, 160),
      ventureNumber: Math.max(1, Math.min(67, Math.round(deal.ventureNumber))),
      stage: deal.stage,
      valueMillions: Math.max(0, Math.min(100000, Number(deal.valueMillions))),
      contactName: deal.contactName.trim().slice(0, 120),
      notes: deal.notes.trim().slice(0, 1500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserDeal(uid: string, dealId: string) {
  const path = `users/${uid}/deals/${dealId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'deals', dealId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function mapDecisionDoc(d: QueryDocumentSnapshot<DocumentData>): StoredDecision {
  const data = d.data();
  return {
    id: d.id,
    title: String(data.title ?? ''),
    summary: String(data.summary ?? ''),
    category: data.category,
    status: data.status,
  };
}

export async function fetchUserDecisionsPage(
  uid: string,
  pageSize = 50,
  cursor?: FirestorePageCursor | null
): Promise<FirestorePage<StoredDecision>> {
  const path = `users/${uid}/decisions`;
  const bounded = Math.max(1, Math.min(99, Math.floor(pageSize)));
  const constraints = [
    where('ownerId', '==', uid),
    orderBy('updatedAt', 'desc'),
    orderBy(documentId(), 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(bounded + 1),
  ];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > bounded;
    const pageDocs = hasMore ? snap.docs.slice(0, bounded) : snap.docs;
    return {
      items: pageDocs.map(mapDecisionDoc),
      nextCursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    if (!cursor && isIndexBuildingError(err)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(bounded))
        );
        return { items: snap.docs.map(mapDecisionDoc), nextCursor: null, hasMore: false };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchUserDecisions(uid: string): Promise<StoredDecision[]> {
  const page = await fetchUserDecisionsPage(uid, 50);
  return page.items;
}

export async function createUserDecision(uid: string, decision: Omit<StoredDecision, 'id'>) {
  const path = `users/${uid}/decisions`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      title: decision.title.trim().slice(0, 200),
      summary: decision.summary.trim().slice(0, 3000),
      category: decision.category,
      status: decision.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserDecisionStatus(
  uid: string,
  decisionId: string,
  status: StoredDecision['status']
) {
  const path = `users/${uid}/decisions/${decisionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'decisions', decisionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserDecision(uid: string, decisionId: string) {
  const path = `users/${uid}/decisions/${decisionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'decisions', decisionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function mapFormDoc(d: QueryDocumentSnapshot<DocumentData>): StoredFormItem {
  const data = d.data();
  return {
    id: d.id,
    formId: String(data.formId ?? ''),
    title: String(data.title ?? ''),
    responderUri: String(data.responderUri ?? ''),
    ventureNumber: Number(data.ventureNumber ?? 1),
  };
}

export async function countUserForms(uid: string): Promise<number> {
  const path = `users/${uid}/formsRegistry`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getCountFromServer(q);
    return snap.data().count;
  } catch {
    try {
      const fallback = await fetchFormsRegistry(uid);
      return fallback.length;
    } catch {
      return 0;
    }
  }
}

export async function fetchFormsRegistry(uid: string): Promise<StoredFormItem[]> {
  const path = `users/${uid}/formsRegistry`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapFormDoc);
  } catch (err) {
    if (isIndexBuildingError(err)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(50))
        );
        return snap.docs.map(mapFormDoc);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveFormRegistryItem(uid: string, item: Omit<StoredFormItem, 'id'>) {
  const path = `users/${uid}/formsRegistry`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      formId: item.formId.trim().slice(0, 128),
      title: item.title.trim().slice(0, 200),
      responderUri: item.responderUri.trim().slice(0, 500),
      ventureNumber: Math.max(1, Math.min(67, Math.round(item.ventureNumber))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteFormRegistryItem(uid: string, id: string) {
  const path = `users/${uid}/formsRegistry/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'formsRegistry', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export interface StoredAutomation {
  id: string;
  name: string;
  triggerType: 'deal-stage' | 'weekly-digest' | 'form-intake' | 'compliance-audit' | 'venture-memo';
  actionPrompt: string;
  ventureNumber: number;
  enabled: boolean;
  runCount: number;
  lastOutput?: string;
}

export interface StoredActivityEvent {
  id: string;
  action: string;
  detail: string;
  area: 'ventures' | 'forms' | 'crm' | 'decisions' | 'automations' | 'settings';
  createdAtMs: number;
}

export interface StoredWorkspaceSettings {
  orgName: string;
  orgSlug: string;
  planTier: 'free' | 'starter' | 'growth' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  seatCount: number;
  defaultModel: 'fast' | 'thinking' | 'search';
  focusDivision: string;
}

function mapAutomationDoc(d: QueryDocumentSnapshot<DocumentData>): StoredAutomation {
  const data = d.data();
  return {
    id: d.id,
    name: String(data.name ?? ''),
    triggerType: data.triggerType,
    actionPrompt: String(data.actionPrompt ?? ''),
    ventureNumber: Number(data.ventureNumber ?? 1),
    enabled: Boolean(data.enabled),
    runCount: Number(data.runCount ?? 0),
    lastOutput: typeof data.lastOutput === 'string' ? data.lastOutput : undefined,
  };
}

export async function fetchUserAutomations(uid: string): Promise<StoredAutomation[]> {
  const path = `users/${uid}/automations`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapAutomationDoc);
  } catch (err) {
    if (isIndexBuildingError(err)) {
      try {
        const snap = await getDocs(
          query(collection(db, path), where('ownerId', '==', uid), limit(50))
        );
        return snap.docs.map(mapAutomationDoc);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createUserAutomation(
  uid: string,
  rule: Omit<StoredAutomation, 'id' | 'runCount' | 'lastOutput'>
) {
  const path = `users/${uid}/automations`;
  try {
    const res = await addDoc(collection(db, path), {
      ownerId: uid,
      name: rule.name.trim().slice(0, 160),
      triggerType: rule.triggerType,
      actionPrompt: rule.actionPrompt.trim().slice(0, 1200),
      ventureNumber: Math.max(1, Math.min(67, Math.round(rule.ventureNumber))),
      enabled: Boolean(rule.enabled),
      runCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return res.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleUserAutomation(uid: string, id: string, enabled: boolean) {
  const path = `users/${uid}/automations/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'automations', id), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordAutomationExecution(
  uid: string,
  id: string,
  nextRunCount: number,
  output: string
) {
  const path = `users/${uid}/automations/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'automations', id), {
      runCount: Math.max(0, Math.min(1000000, Math.round(nextRunCount))),
      lastOutput: output.slice(0, 4000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserAutomation(uid: string, id: string) {
  const path = `users/${uid}/automations/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'automations', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function mapActivityDoc(d: QueryDocumentSnapshot<DocumentData>): StoredActivityEvent {
  const data = d.data();
  const ts = data.createdAt;
  const createdAtMs =
    ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
  return {
    id: d.id,
    action: String(data.action ?? ''),
    detail: String(data.detail ?? ''),
    area: data.area,
    createdAtMs,
  };
}

export async function fetchUserActivityPage(
  uid: string,
  pageSize = 25,
  cursor?: FirestorePageCursor | null
): Promise<FirestorePage<StoredActivityEvent>> {
  const path = `users/${uid}/activity`;
  const bounded = Math.max(1, Math.min(99, Math.floor(pageSize)));
  const constraints = [
    where('ownerId', '==', uid),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(bounded + 1),
  ];
  try {
    const snap = await getDocs(query(collection(db, path), ...constraints));
    const hasMore = snap.docs.length > bounded;
    const pageDocs = hasMore ? snap.docs.slice(0, bounded) : snap.docs;
    return {
      items: pageDocs.map(mapActivityDoc),
      nextCursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    if (!cursor && isIndexBuildingError(err)) {
      try {
        const fallbackQ = query(collection(db, path), where('ownerId', '==', uid), limit(bounded));
        const snap = await getDocs(fallbackQ);
        return {
          items: snap.docs.map(mapActivityDoc).sort((a, b) => b.createdAtMs - a.createdAtMs),
          nextCursor: null,
          hasMore: false,
        };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchUserActivity(uid: string): Promise<StoredActivityEvent[]> {
  const page = await fetchUserActivityPage(uid, 25);
  return page.items;
}

export async function logUserActivity(
  uid: string,
  event: Omit<StoredActivityEvent, 'id' | 'createdAtMs'>
) {
  const path = `users/${uid}/activity`;
  try {
    await addDoc(collection(db, path), {
      ownerId: uid,
      action: event.action.trim().slice(0, 120),
      detail: event.detail.trim().slice(0, 600),
      area: event.area,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Never break the user's primary flow if audit logging hits a transient error
    console.error('Activity log write skipped:', err instanceof Error ? err.message : String(err));
  }
}

export async function deleteUserActivityEvent(uid: string, id: string) {
  const path = `users/${uid}/activity/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'activity', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchWorkspaceSettings(uid: string): Promise<StoredWorkspaceSettings | null> {
  const path = `users/${uid}/settings/org`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'org'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      orgName: String(data.orgName ?? 'Meridian Workspace'),
      orgSlug: String(data.orgSlug ?? 'meridian-org'),
      planTier: data.planTier ?? 'free',
      billingCycle: data.billingCycle ?? 'annual',
      seatCount: Number(data.seatCount ?? 5),
      defaultModel: data.defaultModel ?? 'thinking',
      focusDivision: String(data.focusDivision ?? 'all'),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveWorkspaceSettings(
  uid: string,
  settings: StoredWorkspaceSettings,
  existed: boolean
) {
  const path = `users/${uid}/settings/org`;
  const ref = doc(db, 'users', uid, 'settings', 'org');
  const cleanSlug = settings.orgSlug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 80) || 'meridian-org';
  const payload = {
    ownerId: uid,
    orgName: settings.orgName.trim().slice(0, 120) || 'Meridian Workspace',
    orgSlug: cleanSlug,
    planTier: settings.planTier,
    billingCycle: settings.billingCycle,
    seatCount: Math.max(1, Math.min(5000, Math.round(settings.seatCount))),
    defaultModel: settings.defaultModel,
    focusDivision: settings.focusDivision.slice(0, 40),
    updatedAt: serverTimestamp(),
  };
  try {
    if (existed) {
      await updateDoc(ref, {
        orgName: payload.orgName,
        orgSlug: payload.orgSlug,
        planTier: payload.planTier,
        billingCycle: payload.billingCycle,
        seatCount: payload.seatCount,
        defaultModel: payload.defaultModel,
        focusDivision: payload.focusDivision,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, existed ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

const USER_OWNED_COLLECTIONS = [
  'ventureStates',
  'deals',
  'decisions',
  'formsRegistry',
  'automations',
  'activity',
  'dropAlerts',
  'workspaceSync',
] as const;

export interface CloudUserArchive {
  uid: string;
  email: string | null;
  displayName: string | null;
  exportedAtIso: string;
  profile: Record<string, unknown> | null;
  settings: StoredWorkspaceSettings | null;
  collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
}

function serializeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'object' && 'toDate' in (value as Record<string, unknown>)) {
    const fn = (value as { toDate?: unknown }).toDate;
    if (typeof fn === 'function') {
      try {
        return (fn as () => Date).call(value).toISOString();
      } catch {
        return String(value);
      }
    }
  }
  if (Array.isArray(value)) return value.map(serializeFirestoreValue);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return value;
}

export async function exportAllUserCloudData(uid: string): Promise<CloudUserArchive> {
  const archive: CloudUserArchive = {
    uid,
    email: auth.currentUser?.email ?? null,
    displayName: auth.currentUser?.displayName ?? null,
    exportedAtIso: new Date().toISOString(),
    profile: null,
    settings: null,
    collections: {},
  };

  if (auth.currentUser?.emailVerified) {
    try {
      const profileSnap = await getDoc(doc(db, 'users', uid, 'profile', 'info'));
      if (profileSnap.exists()) {
        archive.profile = serializeFirestoreValue(profileSnap.data()) as Record<string, unknown>;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}/profile/info`);
    }

    try {
      archive.settings = await fetchWorkspaceSettings(uid);
    } catch {
      archive.settings = null;
    }

    for (const colName of USER_OWNED_COLLECTIONS) {
      const path = `users/${uid}/${colName}`;
      const batchSize = colName === 'workspaceSync' ? 10 : 100;
      const allDocs: Array<{ id: string; data: Record<string, unknown> }> = [];
      let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
      try {
        while (true) {
          const q: Query<DocumentData> = query(
            collection(db, path),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            ...(lastDoc ? [startAfter(lastDoc)] : []),
            limit(batchSize)
          );
          const snap: QuerySnapshot<DocumentData> = await getDocs(q);
          for (const d of snap.docs) {
            allDocs.push({
              id: d.id,
              data: serializeFirestoreValue(d.data()) as Record<string, unknown>,
            });
          }
          if (snap.docs.length < batchSize) break;
          lastDoc = snap.docs[snap.docs.length - 1];
        }
        archive.collections[colName] = allDocs;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    }
  }

  return archive;
}

export interface AccountDeletionResult {
  ok: boolean;
  deletedCloudDocs: number;
  deletedLocalKeys: number;
  authAccountDeleted: boolean;
  requiresRecentLogin?: boolean;
  error?: string;
}

export async function deleteAllUserDataAndAccount(uid: string): Promise<AccountDeletionResult> {
  const current = auth.currentUser;
  if (!current || current.uid !== uid) {
    return {
      ok: false,
      deletedCloudDocs: 0,
      deletedLocalKeys: 0,
      authAccountDeleted: false,
      error: 'You must be signed in as this account owner to delete it.',
    };
  }

  let deletedCloudDocs = 0;

  if (current.emailVerified) {
    for (const colName of USER_OWNED_COLLECTIONS) {
      const path = `users/${uid}/${colName}`;
      const batchSize = colName === 'workspaceSync' ? 10 : 100;
      try {
        while (true) {
          const q = query(
            collection(db, path),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            limit(batchSize)
          );
          const snap = await getDocs(q);
          if (snap.empty) break;
          const refs = snap.docs.map((d) => doc(db, 'users', uid, colName, d.id));
          deletedCloudDocs += await commitDeleteBatches(refs);
          if (snap.docs.length < batchSize) break;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    }

    // Batch-delete singletons (allowed for verified owner by firestore.rules)
    const singletonRefs: DocumentReference[] = [];
    for (const [colName, docId] of [
      ['settings', 'org'],
      ['profile', 'info'],
    ] as const) {
      const path = `users/${uid}/${colName}/${docId}`;
      try {
        const ref = doc(db, 'users', uid, colName, docId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          singletonRefs.push(ref);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
    if (singletonRefs.length > 0) {
      try {
        deletedCloudDocs += await commitDeleteBatches(singletonRefs);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/settings+profile`);
      }
    }
  }

  if (current.emailVerified) {
    try {
      const headers = await getAuthHeaders();
      if (headers.Authorization) {
        await fetch('/api/billing/account-data', {
          method: 'DELETE',
          headers,
        });
      }
    } catch {
      // Non-fatal: continue deleting local data and auth account
    }
  }

  const deletedLocalKeys = clearLocalWorkspaceData();

  try {
    await deleteUser(current);
    cachedAccessToken = null;
    return {
      ok: true,
      deletedCloudDocs,
      deletedLocalKeys,
      authAccountDeleted: true,
    };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (code.includes('auth/requires-recent-login')) {
      return {
        ok: false,
        deletedCloudDocs,
        deletedLocalKeys,
        authAccountDeleted: false,
        requiresRecentLogin: true,
        error:
          'Your saved workspace data was deleted, but removing the sign-in account itself requires a fresh login. Sign out, sign back in, and click Delete account once more.',
      };
    }
    return {
      ok: false,
      deletedCloudDocs,
      deletedLocalKeys,
      authAccountDeleted: false,
      error: err instanceof Error ? err.message : 'Unable to delete authentication account.',
    };
  }
}

