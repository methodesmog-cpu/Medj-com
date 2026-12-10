import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  hashPhoneNumber,
  sanitizeDisplayName,
  sanitizePhoneNumber,
  sanitizePhotoUrl,
  sanitizeString,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import type { DirectoryProfile } from '../types/messaging';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: DirectoryProfile | null;
  phoneNumber: string;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateProfileInfo: (
    displayName: string,
    bio: string,
    phoneNumber: string,
    isDiscoverable: boolean
  ) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DirectoryProfile | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const syncUserDocuments = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const email = sanitizeString(firebaseUser.email ?? '', VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH);
    const displayName = sanitizeDisplayName(
      firebaseUser.displayName,
      email.split('@')[0] || 'Utilisateur'
    );
    const photoURL = sanitizePhotoUrl(firebaseUser.photoURL);

    // 1. Sync private profile (/users/{uid})
    const privatePath = `users/${uid}`;
    const privateRef = doc(db, 'users', uid);
    try {
      const privateSnap = await getDoc(privateRef);
      if (!privateSnap.exists()) {
        const payload: Record<string, unknown> = {
          uid,
          email,
          displayName,
          phoneNumber: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoURL) payload.photoURL = photoURL;
        await setDoc(privateRef, payload);
        setPhoneNumber('');
      } else {
        const existing = privateSnap.data();
        setPhoneNumber(typeof existing.phoneNumber === 'string' ? existing.phoneNumber : '');
        if (
          existing.email !== email ||
          existing.displayName !== displayName ||
          (photoURL && existing.photoURL !== photoURL)
        ) {
          const updatePayload: Record<string, unknown> = {
            email,
            displayName,
            updatedAt: serverTimestamp(),
          };
          if (photoURL) updatePayload.photoURL = photoURL;
          await updateDoc(privateRef, updatePayload);
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }

    // 2. Sync public directory profile (/directory/{uid})
    const directoryPath = `directory/${uid}`;
    const directoryRef = doc(db, 'directory', uid);
    try {
      const dirSnap = await getDoc(directoryRef);
      if (!dirSnap.exists()) {
        const payload: Record<string, unknown> = {
          uid,
          displayName,
          bio: '',
          hasPhone: false,
          phoneHash: '',
          isDiscoverable: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoURL) payload.photoURL = photoURL;
        await setDoc(directoryRef, payload);
        const createdSnap = await getDoc(directoryRef);
        if (createdSnap.exists()) {
          setProfile(createdSnap.data() as DirectoryProfile);
        }
      } else {
        setProfile(dirSnap.data() as DirectoryProfile);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, directoryPath);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser && currentUser.emailVerified) {
        void syncUserDocuments(currentUser).catch((err) => {
          console.error('Erreur de synchronisation du profil:', err);
        });
      } else {
        setProfile(null);
        setPhoneNumber('');
      }
    });
    return unsubscribe;
  }, [syncUserDocuments]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur de connexion';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Impossible de se connecter avec Google. Veuillez réessayer.');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
    setProfile(null);
    setPhoneNumber('');
  }, []);

  const updateProfileInfo = useCallback(
    async (
      displayNameInput: string,
      bioInput: string,
      phoneInput: string,
      isDiscoverable: boolean
    ) => {
      if (!user) return;
      const uid = user.uid;
      const displayName = sanitizeDisplayName(
        displayNameInput,
        profile?.displayName ?? 'Utilisateur'
      );
      const bio = sanitizeString(bioInput, VALIDATION_CONSTANTS.BIO_MAX_LENGTH);
      const cleanPhone = sanitizePhoneNumber(phoneInput);
      const phoneHash = cleanPhone ? await hashPhoneNumber(cleanPhone) : '';
      const hasPhone = Boolean(cleanPhone);

      const privateRef = doc(db, 'users', uid);
      try {
        await updateDoc(privateRef, {
          displayName,
          phoneNumber: cleanPhone,
          updatedAt: serverTimestamp(),
        });
        setPhoneNumber(cleanPhone);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
      }

      const directoryRef = doc(db, 'directory', uid);
      try {
        await updateDoc(directoryRef, {
          displayName,
          bio,
          hasPhone,
          phoneHash,
          isDiscoverable,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName,
                bio,
                hasPhone,
                phoneHash,
                isDiscoverable,
              }
            : prev
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `directory/${uid}`);
      }
    },
    [user, profile]
  );

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        user,
        profile,
        phoneNumber,
        authError,
        isSigningIn,
        signInWithGoogle,
        signOutUser,
        updateProfileInfo,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase doit être utilisé dans un FirebaseProvider');
  }
  return ctx;
}
