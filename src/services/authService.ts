import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  signOut,
  deleteUser,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  runTransaction,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  PrivateUser,
  PublicUser,
  UserSettings,
} from '../types';
import {
  initializeUserE2EEKeys,
  clearKeyPairFromIDB,
  UserIdentityKeys,
} from '../utils/crypto';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  privacy: {
    lastSeen: 'everyone',
    onlineStatus: 'everyone',
    profilePhoto: 'everyone',
    statusVisibility: 'everyone',
    readReceipts: true,
    groupInvites: 'everyone',
  },
  appearance: {
    theme: 'amethyst-noir',
    fontSize: 'medium',
    density: 'comfortable',
    wallpaper: 'amethyst-nebula',
    bubbleStyle: 'rounded',
    reducedMotion: false,
  },
  notifications: {
    messages: true,
    groups: true,
    calls: true,
    channels: true,
    sound: true,
    dnd: false,
    browserPush: false,
  },
};

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

export async function claimUniqueUsername(uid: string, desiredRaw: string): Promise<string> {
  const base = normalizeUsername(desiredRaw);
  if (base.length < 3) {
    throw new Error('Username must be at least 3 valid characters (letters, numbers, _, -).');
  }

  let candidate = base.slice(0, 40);
  for (let attempt = 0; attempt < 5; attempt++) {
    const unameRef = doc(db, 'usernames', candidate);
    const claimed = await runTransaction(db, async (tx) => {
      const snap = await tx.get(unameRef);
      if (snap.exists()) {
        if (snap.data()?.uid === uid) return true;
        return false;
      }
      tx.set(unameRef, { uid, createdAt: Date.now() });
      return true;
    });
    if (claimed) return candidate;
    candidate = `${base.slice(0, 32)}_${Math.floor(100 + Math.random() * 900)}`;
  }
  throw new Error('This username is already taken. Please choose another.');
}

let pendingRegistration: Promise<void> | null = null;

export async function registerUserAccount(params: {
  displayName: string;
  username: string;
  email: string;
  password: string;
}): Promise<{ publicUser: PublicUser; privateUser: PrivateUser; keys: UserIdentityKeys }> {
  const cleanUsername = normalizeUsername(params.username);
  if (cleanUsername.length < 3 || cleanUsername.length > 40) {
    throw new Error('Username must be 3–40 characters (letters, numbers, _, -).');
  }

  let releaseGate!: () => void;
  pendingRegistration = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });

  try {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    const uid = cred.user.uid;

    try {
      // Atomically verify and claim unique username
      const unameRef = doc(db, 'usernames', cleanUsername);
      await runTransaction(db, async (tx) => {
        const existing = await tx.get(unameRef);
        if (existing.exists()) {
          throw new Error('That username is already taken.');
        }
        tx.set(unameRef, { uid, createdAt: Date.now() });
      });

      await updateProfile(cred.user, { displayName: params.displayName.trim() });
      await sendEmailVerification(cred.user).catch(() => {});

      const keys = await initializeUserE2EEKeys(uid);
      const now = Date.now();

      const publicUser: PublicUser = {
        uid,
        displayName: params.displayName.trim(),
        username: cleanUsername,
        photoURL: '',
        bio: 'Available on Simple Chat',
        status: 'online',
        lastSeen: now,
        publicKeyJwk: keys.publicJwk,
        keyFingerprint: keys.fingerprint,
        privacy: DEFAULT_USER_SETTINGS.privacy,
        createdAt: now,
        updatedAt: now,
      };

      const privateUser: PrivateUser = {
        uid,
        email: params.email.trim(),
        displayName: params.displayName.trim(),
        username: cleanUsername,
        photoURL: '',
        bio: 'Available on Simple Chat',
        settings: DEFAULT_USER_SETTINGS,
        blockedUids: [],
        mutedIds: [],
        starredMessageRefs: [],
        createdAt: now,
        updatedAt: now,
      };

      await setDoc(doc(db, 'publicUsers', uid), publicUser);
      await setDoc(doc(db, 'users', uid), privateUser);

      return { publicUser, privateUser, keys };
    } catch (err) {
      // Clean up auth user if username claim or profile write failed
      await deleteUser(cred.user).catch(() => {});
      throw err;
    }
  } finally {
    releaseGate();
    pendingRegistration = null;
  }
}

export async function loginWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function loginWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function requestPasswordReset(email: string) {
  if (!email.trim()) throw new Error('Enter your email address first.');
  await sendPasswordResetEmail(auth, email.trim());
}

export async function bootstrapAuthenticatedUser(uid: string): Promise<{
  publicUser: PublicUser;
  privateUser: PrivateUser;
  keys: UserIdentityKeys;
}> {
  if (pendingRegistration) {
    await pendingRegistration;
  }
  const keys = await initializeUserE2EEKeys(uid);
  const pubRef = doc(db, 'publicUsers', uid);
  const privRef = doc(db, 'users', uid);

  let pubSnap;
  let privSnap;
  try {
    [pubSnap, privSnap] = await Promise.all([getDoc(pubRef), getDoc(privRef)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const fbUser = auth.currentUser;
  const now = Date.now();

  if (pubSnap.exists() && privSnap.exists()) {
    const publicUser = pubSnap.data() as PublicUser;
    const rawPrivate = privSnap.data() as PrivateUser;
    const privateUser: PrivateUser = {
      ...rawPrivate,
      settings: {
        privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(rawPrivate.settings?.privacy || {}) },
        appearance: { ...DEFAULT_USER_SETTINGS.appearance, ...(rawPrivate.settings?.appearance || {}) },
        notifications: { ...DEFAULT_USER_SETTINGS.notifications, ...(rawPrivate.settings?.notifications || {}) },
      },
      blockedUids: rawPrivate.blockedUids || [],
      mutedIds: rawPrivate.mutedIds || [],
      starredMessageRefs: rawPrivate.starredMessageRefs || [],
    };
    // Sync public key if device regenerated or missing
    if (!publicUser.publicKeyJwk || publicUser.keyFingerprint !== keys.fingerprint) {
      await updateDoc(pubRef, {
        publicKeyJwk: keys.publicJwk,
        keyFingerprint: keys.fingerprint,
        status: 'online',
        lastSeen: now,
      }).catch(() => {});
      publicUser.publicKeyJwk = keys.publicJwk;
      publicUser.keyFingerprint = keys.fingerprint;
    } else {
      await updateDoc(pubRef, { status: 'online', lastSeen: now }).catch(() => {});
    }
    return { publicUser, privateUser, keys };
  }

  // Migrate legacy `/users/{uid}` or create fresh profile (non-destructive)
  const legacyPriv = privSnap.exists() ? (privSnap.data() as Partial<PrivateUser>) : {};
  const desiredName =
    legacyPriv.displayName || fbUser?.displayName || fbUser?.email?.split('@')[0] || 'Simple Chat Member';
  const desiredUname = legacyPriv.username || fbUser?.email?.split('@')[0] || `member_${uid.slice(0, 6)}`;
  const uniqueUsername = await claimUniqueUsername(uid, desiredUname);

  const publicUser: PublicUser = {
    uid,
    displayName: desiredName,
    username: uniqueUsername,
    photoURL: legacyPriv.photoURL || fbUser?.photoURL || '',
    bio: legacyPriv.bio || 'Available on Simple Chat',
    status: 'online',
    lastSeen: now,
    publicKeyJwk: keys.publicJwk,
    keyFingerprint: keys.fingerprint,
    privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(legacyPriv.settings?.privacy || {}) },
    createdAt: legacyPriv.createdAt || now,
    updatedAt: now,
  };

  const privateUser: PrivateUser = {
    uid,
    email: legacyPriv.email || fbUser?.email || '',
    phone: legacyPriv.phone || '',
    displayName: desiredName,
    username: uniqueUsername,
    photoURL: legacyPriv.photoURL || fbUser?.photoURL || '',
    bio: legacyPriv.bio || 'Available on Simple Chat',
    settings: {
      privacy: { ...DEFAULT_USER_SETTINGS.privacy, ...(legacyPriv.settings?.privacy || {}) },
      appearance: { ...DEFAULT_USER_SETTINGS.appearance, ...(legacyPriv.settings?.appearance || {}) },
      notifications: { ...DEFAULT_USER_SETTINGS.notifications, ...(legacyPriv.settings?.notifications || {}) },
    },
    blockedUids: legacyPriv.blockedUids || [],
    mutedIds: legacyPriv.mutedIds || [],
    starredMessageRefs: legacyPriv.starredMessageRefs || [],
    ...(legacyPriv.encryptedKeyBackup ? { encryptedKeyBackup: legacyPriv.encryptedKeyBackup } : {}),
    createdAt: legacyPriv.createdAt || now,
    updatedAt: now,
  };

  try {
    await setDoc(pubRef, publicUser, { merge: true });
    await setDoc(privRef, privateUser, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  return { publicUser, privateUser, keys };
}

export async function changeUsernameAtomic(
  uid: string,
  currentUsername: string,
  nextRaw: string
): Promise<string> {
  const nextUsername = normalizeUsername(nextRaw);
  if (nextUsername.length < 3 || nextUsername.length > 40) {
    throw new Error('Username must be 3–40 characters (letters, numbers, _, -).');
  }
  if (nextUsername === currentUsername) return currentUsername;

  const oldRef = doc(db, 'usernames', currentUsername);
  const newRef = doc(db, 'usernames', nextUsername);
  const pubRef = doc(db, 'publicUsers', uid);
  const privRef = doc(db, 'users', uid);

  await runTransaction(db, async (tx) => {
    const newSnap = await tx.get(newRef);
    if (newSnap.exists()) {
      throw new Error('That username is already taken.');
    }
    const oldSnap = await tx.get(oldRef);
    if (oldSnap.exists() && oldSnap.data()?.uid === uid) {
      tx.delete(oldRef);
    }
    tx.set(newRef, { uid, createdAt: Date.now() });
    tx.update(pubRef, { username: nextUsername, updatedAt: Date.now() });
    tx.update(privRef, { username: nextUsername, updatedAt: Date.now() });
  });

  return nextUsername;
}

export async function logoutUser(uid?: string) {
  if (uid) {
    await updateDoc(doc(db, 'publicUsers', uid), {
      status: 'offline',
      lastSeen: Date.now(),
    }).catch(() => {});
  }
  await signOut(auth);
}

export async function deleteAccountPermanently(uid: string, username: string) {
  const user = auth.currentUser;
  if (!user) throw new Error('No active session.');

  await runTransaction(db, async (tx) => {
    const unameRef = doc(db, 'usernames', username);
    const unameSnap = await tx.get(unameRef);
    if (unameSnap.exists() && unameSnap.data()?.uid === uid) {
      tx.delete(unameRef);
    }
    tx.delete(doc(db, 'publicUsers', uid));
    tx.delete(doc(db, 'users', uid));
  });

  await clearKeyPairFromIDB(uid);
  await deleteUser(user);
}
