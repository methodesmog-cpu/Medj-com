import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type ConfirmationResult,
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
  needsEmailVerification: boolean;
  profile: DirectoryProfile | null;
  phoneNumber: string;
  authError: string | null;
  clearAuthError: () => void;
  isSigningIn: boolean;
  canUseRedirect: boolean;
  phoneConfirmationPending: boolean;
  pendingPhoneDisplay: string;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  startPhoneSignIn: (phoneInput: string, recaptchaContainerId: string) => Promise<boolean>;
  confirmPhoneCode: (code: string, displayNameInput?: string) => Promise<boolean>;
  cancelPhoneSignIn: () => void;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<boolean>;
  sendPasswordReset: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  refreshUserVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateProfileInfo: (
    displayName: string,
    bio: string,
    phoneNumber: string,
    isDiscoverable: boolean
  ) => Promise<void>;
}

function isTopLevelWindow(): boolean {
  try {
    return typeof window !== 'undefined' && window.self === window.top;
  } catch {
    return false;
  }
}

function normalizeE164Phone(raw: string): string {
  let cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (!cleaned.startsWith('+')) {
    throw new Error(
      'Indiquez l’indicatif du pays au début du numéro (ex. +33612345678 ou +213551234567).'
    );
  }
  const digits = cleaned.slice(1).replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    throw new Error('Numéro de téléphone invalide (7 à 15 chiffres attendus après +).');
  }
  return `+${digits}`;
}

function formatAuthError(err: unknown, context: 'google' | 'phone' | 'email' = 'google'): string {
  if (err instanceof Error && !('code' in err)) {
    return err.message;
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Le domaine « ${host} » n'est pas autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).`;
    case 'auth/operation-not-allowed':
      if (context === 'phone') {
        return "La connexion par numéro de téléphone n'est pas encore activée dans Firebase Console (Authentication → Sign-in method → Téléphone).";
      }
      if (context === 'email') {
        return "La connexion par e-mail et mot de passe n'est pas encore activée dans Firebase Console (Authentication → Sign-in method → Adresse e-mail/Mot de passe).";
      }
      return "Ce mode de connexion n'est pas encore activé dans Firebase Console.";
    case 'auth/billing-not-enabled':
      return "L'envoi de vrais SMS nécessite d'activer la facturation sur le projet Firebase, ou d'utiliser un numéro de test dans Firebase Console (Authentication → Sign-in method → Téléphone).";
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Numéro invalide. Saisissez le format international (ex. +33612345678 ou +213551234567).';
    case 'auth/invalid-verification-code':
      return 'Code SMS incorrect. Vérifiez les 6 chiffres reçus et réessayez.';
    case 'auth/code-expired':
      return 'Ce code SMS a expiré. Demandez un nouveau code.';
    case 'auth/captcha-check-failed':
      return 'La vérification anti-robot a échoué. Vérifiez que votre domaine est autorisé dans Firebase ou réessayez.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou utilisez « Mot de passe oublié ».';
    case 'auth/invalid-email':
      return 'Adresse e-mail invalide.';
    case 'auth/weak-password':
      return 'Mot de passe trop court (6 caractères minimum requis).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Adresse e-mail ou mot de passe incorrect.';
    case 'auth/popup-blocked':
      return 'La fenêtre Google a été bloquée sur votre téléphone. Utilisez « Connexion par redirection » ci-dessous ou autorisez les pop-ups.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Ce navigateur intégré ne supporte pas la fenêtre pop-up. Ouvrez le lien dans Chrome/Safari ou essayez la connexion par redirection.';
    case 'auth/network-request-failed':
      return 'Erreur de connexion Internet. Vérifiez votre réseau et réessayez.';
    case 'auth/web-storage-unsupported':
      return 'Le stockage du navigateur est désactivé (navigation privée stricte). Activez les cookies ou ouvrez dans Chrome/Safari.';
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Patientez quelques instants avant de réessayer.';
    default:
      if (context === 'phone') {
        return code
          ? `Impossible d'envoyer ou de valider le code SMS (${code}).`
          : "Impossible de vérifier le numéro de téléphone.";
      }
      if (context === 'email') {
        return code
          ? `Impossible de finaliser la connexion par e-mail (${code}).`
          : 'Impossible de se connecter avec cette adresse e-mail.';
      }
      return code
        ? `Impossible de se connecter avec Google (${code}). Essayez la connexion par redirection ou un autre mode.`
        : 'Impossible de se connecter avec Google. Essayez la connexion par redirection ou un autre mode.';
  }
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [profile, setProfile] = useState<DirectoryProfile | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [phoneConfirmationPending, setPhoneConfirmationPending] = useState(false);
  const [pendingPhoneDisplay, setPendingPhoneDisplay] = useState('');

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const canUseRedirect = isTopLevelWindow();

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const syncUserDocuments = useCallback(
    async (firebaseUser: User, explicitDisplayName?: string) => {
      const uid = firebaseUser.uid;
      const email = sanitizeString(firebaseUser.email ?? '', VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH);

      let authPhone = '';
      if (firebaseUser.phoneNumber) {
        try {
          authPhone = sanitizePhoneNumber(firebaseUser.phoneNumber);
        } catch {
          authPhone = '';
        }
      }

      const fallbackName =
        email.split('@')[0] ||
        (authPhone ? `Membre ${authPhone.replace(/\D/g, '').slice(-4)}` : 'Utilisateur');
      const displayName = sanitizeDisplayName(
        explicitDisplayName ?? firebaseUser.displayName,
        fallbackName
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
            phoneNumber: authPhone,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (photoURL) payload.photoURL = photoURL;
          await setDoc(privateRef, payload);
          setPhoneNumber(authPhone);
        } else {
          const existing = privateSnap.data();
          const currentPhone =
            typeof existing.phoneNumber === 'string' && existing.phoneNumber
              ? existing.phoneNumber
              : authPhone;
          setPhoneNumber(currentPhone);

          const shouldUpdateName = Boolean(explicitDisplayName && existing.displayName !== displayName);
          if (
            existing.email !== email ||
            (!existing.phoneNumber && authPhone) ||
            shouldUpdateName ||
            (photoURL && existing.photoURL !== photoURL)
          ) {
            const updatePayload: Record<string, unknown> = {
              email,
              displayName: shouldUpdateName ? displayName : existing.displayName || displayName,
              phoneNumber: currentPhone,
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
          const initialHash = authPhone ? await hashPhoneNumber(authPhone) : '';
          const payload: Record<string, unknown> = {
            uid,
            displayName,
            bio: '',
            hasPhone: Boolean(initialHash),
            phoneHash: initialHash,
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
          const existingDir = dirSnap.data() as DirectoryProfile;
          if (explicitDisplayName && existingDir.displayName !== displayName) {
            await updateDoc(directoryRef, {
              displayName,
              updatedAt: serverTimestamp(),
            });
            setProfile({ ...existingDir, displayName });
          } else {
            setProfile(existingDir);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, directoryPath);
      }
    },
    []
  );

  useEffect(() => {
    if (canUseRedirect) {
      void getRedirectResult(auth).catch((err) => {
        setAuthError(formatAuthError(err, 'google'));
      });
    }

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setEmailVerifiedState(Boolean(currentUser?.emailVerified));
      setAuthReady(true);

      const isAuthorized = Boolean(
        currentUser && (currentUser.emailVerified || currentUser.phoneNumber)
      );
      if (currentUser && isAuthorized) {
        void syncUserDocuments(currentUser).catch((err) => {
          console.error('Erreur de synchronisation du profil:', err);
        });
      } else {
        setProfile(null);
        setPhoneNumber('');
      }
    });
    return unsubscribe;
  }, [canUseRedirect, syncUserDocuments]);

  const signInWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err, 'google'));
      setIsSigningIn(false);
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (
        canUseRedirect &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(formatAuthError(redirectErr, 'google'));
        }
      } else if (code !== 'auth/popup-closed-by-user') {
        setAuthError(formatAuthError(err, 'google'));
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [canUseRedirect]);

  const clearRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors if DOM node already removed
      }
      recaptchaRef.current = null;
    }
  };

  const startPhoneSignIn = useCallback(
    async (phoneInput: string, recaptchaContainerId: string): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const normalized = normalizeE164Phone(phoneInput);
        clearRecaptcha();
        const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, {
          size: 'invisible',
        });
        recaptchaRef.current = verifier;
        const confirmation = await signInWithPhoneNumber(auth, normalized, verifier);
        confirmationRef.current = confirmation;
        setPendingPhoneDisplay(normalized);
        setPhoneConfirmationPending(true);
        return true;
      } catch (err) {
        clearRecaptcha();
        setAuthError(formatAuthError(err, 'phone'));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    []
  );

  const confirmPhoneCode = useCallback(
    async (code: string, displayNameInput?: string): Promise<boolean> => {
      if (!confirmationRef.current) {
        setAuthError('Session SMS expirée. Veuillez redemander un code.');
        setPhoneConfirmationPending(false);
        return false;
      }
      const cleanedCode = code.trim().replace(/\s+/g, '');
      if (cleanedCode.length < 4) {
        setAuthError('Saisissez le code SMS reçu sur votre téléphone.');
        return false;
      }

      setAuthError(null);
      setIsSigningIn(true);
      try {
        const credential = await confirmationRef.current.confirm(cleanedCode);
        const trimmedName = displayNameInput?.trim();
        if (trimmedName) {
          const safeName = sanitizeDisplayName(trimmedName);
          await updateProfile(credential.user, { displayName: safeName });
          await syncUserDocuments(credential.user, safeName);
        }
        confirmationRef.current = null;
        clearRecaptcha();
        setPhoneConfirmationPending(false);
        setPendingPhoneDisplay('');
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err, 'phone'));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [syncUserDocuments]
  );

  const cancelPhoneSignIn = useCallback(() => {
    confirmationRef.current = null;
    clearRecaptcha();
    setPhoneConfirmationPending(false);
    setPendingPhoneDisplay('');
    setAuthError(null);
  }, []);

  const signInWithEmail = useCallback(async (emailInput: string, password: string): Promise<boolean> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const email = emailInput.trim();
      if (!email || !password) {
        throw new Error('Veuillez renseigner votre adresse e-mail et votre mot de passe.');
      }
      await signInWithEmailAndPassword(auth, email, password);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (displayNameInput: string, emailInput: string, password: string): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const email = emailInput.trim();
        const safeName = sanitizeDisplayName(displayNameInput, '');
        if (!safeName) {
          throw new Error('Veuillez indiquer votre nom ou pseudo.');
        }
        if (!email) {
          throw new Error('Veuillez saisir une adresse e-mail valide.');
        }
        if (password.length < 6) {
          throw new Error('Choisissez un mot de passe d’au moins 6 caractères.');
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(credential.user, { displayName: safeName });
        await sendEmailVerification(credential.user);
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err, 'email'));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (emailInput: string): Promise<boolean> => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      const email = emailInput.trim();
      if (!email) {
        throw new Error('Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.');
      }
      await sendPasswordResetEmail(auth, email);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
      return false;
    }
  }, []);

  const refreshUserVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      const verified = Boolean(auth.currentUser.emailVerified);
      setEmailVerifiedState(verified);
      if (verified) {
        await syncUserDocuments(auth.currentUser);
      }
      return verified;
    } catch (err) {
      setAuthError(formatAuthError(err, 'email'));
      return false;
    }
  }, [syncUserDocuments]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    confirmationRef.current = null;
    clearRecaptcha();
    setPhoneConfirmationPending(false);
    setPendingPhoneDisplay('');
    await signOut(auth);
    setEmailVerifiedState(false);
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

      if (!cleanPhone && !user.email && user.phoneNumber) {
        throw new Error('Le numéro associé à votre compte téléphone ne peut pas être supprimé.');
      }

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

  const needsEmailVerification = Boolean(user && !emailVerifiedState && !user.phoneNumber);

  return (
    <FirebaseContext.Provider
      value={{
        authReady,
        user,
        needsEmailVerification,
        profile,
        phoneNumber,
        authError,
        clearAuthError,
        isSigningIn,
        canUseRedirect,
        phoneConfirmationPending,
        pendingPhoneDisplay,
        signInWithGoogle,
        signInWithGoogleRedirect,
        startPhoneSignIn,
        confirmPhoneCode,
        cancelPhoneSignIn,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        refreshUserVerification,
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
