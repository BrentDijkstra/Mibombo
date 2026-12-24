import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  auth,
  clearDriveAccessToken,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  setDriveAccessToken,
  testConnection,
} from '../lib/firebase';
import { bootstrapBrentAccount, claimInviteToken } from '../lib/db';
import { BOOTSTRAP_ADMIN_EMAIL, DEFAULT_SITE_CONFIG } from '../lib/constants';
import type {
  Activity,
  Album,
  AppNotification,
  AuditLog,
  AvailabilityOverride,
  ChatMessage,
  HomePhoto,
  IntegrationStatus,
  Invite,
  Meetup,
  Member,
  PageId,
  Photo,
  PotRequest,
  SiteConfig,
  TrashItem,
  UserPrivate,
} from '../types';
import type { ToastMessage } from '../components/UI';

type AccessState = 'loading' | 'signed_out' | 'needs_invite' | 'unverified' | 'ready';

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  accessState: AccessState;
  currentMember: Member | null;
  userPrivate: UserPrivate | null;
  isAdmin: boolean;
  adminMode: boolean;
  setAdminMode: (val: boolean) => void;
  activePage: PageId;
  setActivePage: (page: PageId, targetId?: string) => void;
  selectedTargetId: string;
  clearSelectedTarget: () => void;
  pendingInviteToken: string;
  setPendingInviteToken: (token: string) => void;
  siteConfig: SiteConfig;
  members: Member[];
  meetups: Meetup[];
  activities: Activity[];
  albums: Album[];
  photos: Photo[];
  homePhotos: HomePhoto[];
  availabilityOverrides: AvailabilityOverride[];
  potRequests: PotRequest[];
  notifications: AppNotification[];
  chatMessages: ChatMessage[];
  unreadCount: number;
  invites: Invite[];
  auditLogs: AuditLog[];
  trash: TrashItem[];
  integrations: IntegrationStatus;
  toasts: ToastMessage[];
  toast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;
  loginWithGoogle: () => Promise<string | null>;
  loginWithEmail: (email: string, password: string, register: boolean) => Promise<string | null>;
  redeemInvite: (token: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshAfterBootstrap: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [accessState, setAccessState] = useState<AccessState>('loading');
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [activePage, setActivePageState] = useState<PageId>('hub');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [pendingInviteToken, setPendingInviteToken] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('invite') || '';
    } catch {
      return '';
    }
  });

  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG);
  const [members, setMembers] = useState<Member[]>([]);
  const [meetups, setMeetups] = useState<Meetup[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [homePhotos, setHomePhotos] = useState<HomePhoto[]>([]);
  const [availabilityOverrides, setAvailabilityOverrides] = useState<AvailabilityOverride[]>([]);
  const [potRequests, setPotRequests] = useState<PotRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [trash, setTrash] = useState<TrashItem[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatus>({
    geminiConfigured: false,
    googleMapsConfigured: false,
    whatsappConfigured: false,
    paymentsConfigured: false,
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const bootstrappingRef = useRef(false);

  const toast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setActivePage = useCallback((page: PageId, targetId = '') => {
    setActivePageState(page);
    setSelectedTargetId(targetId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearSelectedTarget = useCallback(() => setSelectedTargetId(''), []);

  // Boot connection check + integration status + public siteConfig
  useEffect(() => {
    testConnection();
    fetch('/api/integrations/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setIntegrations(data);
      })
      .catch(() => {
        // Ignore network errors silently
      });

    const unsubCfg = onSnapshot(
      doc(db, 'siteConfig', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSiteConfig({ ...DEFAULT_SITE_CONFIG, ...(snap.data() as SiteConfig) });
        }
      },
      () => {
        // Fallback to default config if offline/initial
      },
    );
    return unsubCfg;
  }, []);

  const resolveUserAccess = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setUserPrivate(null);
      setIsAdmin(false);
      setAdminMode(false);
      setAccessState('signed_out');
      return;
    }

    if (!firebaseUser.emailVerified && firebaseUser.email !== BOOTSTRAP_ADMIN_EMAIL) {
      setAccessState('unverified');
      return;
    }

    try {
      const email = (firebaseUser.email || '').toLowerCase();
      if (email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified) {
        const privSnap = await getDoc(doc(db, 'userPrivate', firebaseUser.uid));
        if (!privSnap.exists() && !bootstrappingRef.current) {
          bootstrappingRef.current = true;
          await bootstrapBrentAccount(firebaseUser.uid, email, firebaseUser.displayName);
          bootstrappingRef.current = false;
        }
      }

      const [privSnap, adminSnap] = await Promise.all([
        getDoc(doc(db, 'userPrivate', firebaseUser.uid)),
        getDoc(doc(db, 'admins', firebaseUser.uid)),
      ]);

      const adminFlag =
        adminSnap.exists() ||
        (email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified);

      if (privSnap.exists()) {
        setUserPrivate(privSnap.data() as UserPrivate);
        setIsAdmin(adminFlag);
        setAccessState('ready');
      } else if (adminFlag && email === BOOTSTRAP_ADMIN_EMAIL) {
        await bootstrapBrentAccount(firebaseUser.uid, email, firebaseUser.displayName);
        const retryPriv = await getDoc(doc(db, 'userPrivate', firebaseUser.uid));
        if (retryPriv.exists()) {
          setUserPrivate(retryPriv.data() as UserPrivate);
          setIsAdmin(true);
          setAccessState('ready');
        } else {
          setAccessState('needs_invite');
        }
      } else {
        setUserPrivate(null);
        setIsAdmin(false);
        setAccessState('needs_invite');
      }
    } catch (err) {
      console.error('Access resolve error:', err);
      setAccessState('needs_invite');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        clearDriveAccessToken();
      }
      setUser(firebaseUser);
      setAuthReady(true);
      await resolveUserAccess(firebaseUser);
    });
    return unsub;
  }, [resolveUserAccess]);

  // Live group-member Firestore listeners (gated strictly on accessState === 'ready')
  useEffect(() => {
    if (!authReady || !user || accessState !== 'ready') {
      setMembers([]);
      setMeetups([]);
      setActivities([]);
      setAlbums([]);
      setPhotos([]);
      setHomePhotos([]);
      setAvailabilityOverrides([]);
      setPotRequests([]);
      setNotifications([]);
      setChatMessages([]);
      return;
    }

    const unsubs: Array<() => void> = [];

    const listen = <T,>(
      path: string,
      q: ReturnType<typeof query>,
      setter: (items: T[]) => void,
      includeId = true,
    ) => {
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            const items = snap.docs.map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return (includeId ? { id: d.id, ...raw } : raw) as T;
            });
            setter(items);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, path);
          },
        ),
      );
    };

    listen<Member>('members', query(collection(db, 'members'), limit(50)), setMembers, false);
    listen<Meetup>(
      'meetups',
      query(collection(db, 'meetups'), orderBy('scheduledAt', 'asc'), limit(100)),
      setMeetups,
    );
    listen<Activity>(
      'activities',
      query(collection(db, 'activities'), orderBy('createdAt', 'desc'), limit(100)),
      setActivities,
    );
    listen<Album>(
      'albums',
      query(collection(db, 'albums'), orderBy('createdAt', 'desc'), limit(80)),
      setAlbums,
    );
    listen<Photo>(
      'photos',
      query(collection(db, 'photos'), orderBy('createdAt', 'desc'), limit(180)),
      setPhotos,
    );
    listen<HomePhoto>(
      'homePhotos',
      query(collection(db, 'homePhotos'), limit(50)),
      setHomePhotos,
    );
    listen<AvailabilityOverride>(
      'availabilityOverrides',
      query(collection(db, 'availabilityOverrides'), limit(250)),
      setAvailabilityOverrides,
    );
    listen<PotRequest>(
      'potRequests',
      query(collection(db, 'potRequests'), orderBy('createdAt', 'desc'), limit(100)),
      setPotRequests,
    );
    listen<AppNotification>(
      'notifications',
      query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(80)),
      setNotifications,
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'chatMessages'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          const items = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as ChatMessage)
            .reverse();
          setChatMessages(items);
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'chatMessages');
        },
      ),
    );

    // Watch own userPrivate doc so admin unlink/reset immediately revokes access
    unsubs.push(
      onSnapshot(
        doc(db, 'userPrivate', user.uid),
        (snap) => {
          if (!snap.exists()) {
            setUserPrivate(null);
            setIsAdmin(false);
            setAdminMode(false);
            setAccessState('needs_invite');
            toast('Je account is losgekoppeld en gereset door een beheerder.', 'info');
          } else {
            setUserPrivate(snap.data() as UserPrivate);
          }
        },
        () => {
          // Ignore transient listener errors
        },
      ),
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, accessState, toast]);

  // Admin-only live listeners (invites, auditLogs, trash)
  useEffect(() => {
    if (!authReady || !user || accessState !== 'ready' || !isAdmin) {
      setInvites([]);
      setAuditLogs([]);
      setTrash([]);
      return;
    }

    const unsubs: Array<() => void> = [];
    unsubs.push(
      onSnapshot(
        query(collection(db, 'invites'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setInvites(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Invite)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'invites'),
      ),
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AuditLog)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'auditLogs'),
      ),
    );
    unsubs.push(
      onSnapshot(
        query(collection(db, 'trash'), orderBy('deletedAt', 'desc'), limit(60)),
        (snap) => setTrash(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TrashItem)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'trash'),
      ),
    );

    return () => unsubs.forEach((u) => u());
  }, [authReady, user, accessState, isAdmin]);

  const currentMember = useMemo(() => {
    if (!userPrivate) return null;
    return members.find((m) => m.memberKey === userPrivate.memberKey) || null;
  }, [members, userPrivate]);

  const unreadCount = useMemo(() => {
    if (!user) return 0;
    return notifications.filter((n) => !n.readBy?.[user.uid]).length;
  }, [notifications, user]);

  const loginWithGoogle = useCallback(async (): Promise<string | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setDriveAccessToken(credential.accessToken);
      }
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) return 'Inlogvenster is gesloten.';
      return `Inloggen met Google is mislukt: ${msg}`;
    }
  }, []);

  const loginWithEmail = useCallback(
    async (email: string, password: string, register: boolean): Promise<string | null> => {
      try {
        if (register) {
          await createUserWithEmailAndPassword(auth, email.trim(), password);
          toast(
            'Account aangemaakt. Bevestig eerst je e-mailadres voordat je verder kunt.',
            'info',
          );
        } else {
          await signInWithEmailAndPassword(auth, email.trim(), password);
        }
        return null;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('auth/operation-not-allowed')) {
          return 'E-mail/wachtwoord-login staat nog niet aan in de Firebase Console. Log in met Google of vraag een beheerder om E-mail/wachtwoord aan te zetten in Firebase Authentication.';
        }
        if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
          return 'Onjuist e-mailadres of wachtwoord.';
        }
        if (msg.includes('auth/email-already-in-use')) {
          return 'Dit e-mailadres heeft al een account. Kies Inloggen.';
        }
        return `Inloggen mislukt: ${msg}`;
      }
    },
    [toast],
  );

  const redeemInvite = useCallback(
    async (token: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user) return { ok: false, error: 'Log eerst in.' };
      const res = await claimInviteToken({
        token,
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName,
      });
      if (res.ok) {
        setPendingInviteToken('');
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('invite');
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore
        }
        toast('Welkom bij Mibombo Connect! Je account is geactiveerd.', 'success');
        await resolveUserAccess(user);
      }
      return res;
    },
    [resolveUserAccess, toast, user],
  );

  const logout = useCallback(async () => {
    setAdminMode(false);
    clearDriveAccessToken();
    await signOut(auth);
  }, []);

  const refreshAfterBootstrap = useCallback(async () => {
    await resolveUserAccess(auth.currentUser);
  }, [resolveUserAccess]);

  const value: AppContextValue = {
    user,
    authReady,
    accessState,
    currentMember,
    userPrivate,
    isAdmin,
    adminMode: isAdmin && adminMode,
    setAdminMode,
    activePage,
    setActivePage,
    selectedTargetId,
    clearSelectedTarget,
    pendingInviteToken,
    setPendingInviteToken,
    siteConfig,
    members,
    meetups,
    activities,
    albums,
    photos,
    homePhotos,
    availabilityOverrides,
    potRequests,
    notifications,
    chatMessages,
    unreadCount,
    invites,
    auditLogs,
    trash,
    integrations,
    toasts,
    toast,
    dismissToast,
    loginWithGoogle,
    loginWithEmail,
    redeemInvite,
    logout,
    refreshAfterBootstrap,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp moet binnen AppProvider gebruikt worden.');
  return ctx;
}
