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
  sanitizeDisplayName,
  sanitizePhotoUrl,
  sanitizeString,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import type { DirectoryProfile } from '../types/messaging';

interface FirebaseContextValue {
  authReady: boolean;
  user: User | null;
  profile: DirectoryProfile | null;
  authError: string | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateProfileInfo: (displayName: string, bio: string, isDiscoverable: boolean) => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<DirectoryProfile | null>(null);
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoURL) payload.photoURL = photoURL;
        await setDoc(privateRef, payload);
      } else {
        const existing = privateSnap.data();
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
  }, []);

  const updateProfileInfo = useCallback(
    async (displayNameInput: string, bioInput: string, isDiscoverable: boolean) => {
      if (!user) return;
      const uid = user.uid;
      const displayName = sanitizeDisplayName(displayNameInput, profile?.displayName ?? 'Utilisateur');
      const bio = sanitizeString(bioInput, VALIDATION_CONSTANTS.BIO_MAX_LENGTH);
      const directoryRef = doc(db, 'directory', uid);
      try {
        await updateDoc(directoryRef, {
          displayName,
          bio,
          isDiscoverable,
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                displayName,
                bio,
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
