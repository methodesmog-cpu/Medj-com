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
import type { LanguageCode } from '../lib/i18n';
import {
  hashEmailAddress,
  hashPhoneNumber,
  sanitizeDisplayName,
  sanitizePhoneNumber,
  sanitizePhotoUrl,
  sanitizeString,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import type { DirectoryProfile } from '../types/messaging';
import { useLanguage } from './LanguageContext';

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
  signUpWithEmail: (
    displayName: string,
    email: string,
    password: string,
    optionalPhone?: string
  ) => Promise<boolean>;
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

function normalizeE164Phone(raw: string, lang: LanguageCode): string {
  let cleaned = raw.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }
  if (!cleaned.startsWith('+')) {
    if (lang === 'ar') {
      throw new Error('أدخل رمز الدولة في بداية الرقم (مثال: +213551234567 أو +33612345678).');
    }
    if (lang === 'en') {
      throw new Error('Include the country code at the start (e.g. +15551234567 or +213551234567).');
    }
    throw new Error(
      'Indiquez l’indicatif du pays au début du numéro (ex. +213551234567 ou +33612345678).'
    );
  }
  const digits = cleaned.slice(1).replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    if (lang === 'ar') throw new Error('رقم الهاتف غير صالح (7 إلى 15 رقماً بعد +).');
    if (lang === 'en') throw new Error('Invalid phone number (7 to 15 digits expected after +).');
    throw new Error('Numéro de téléphone invalide (7 à 15 chiffres attendus après +).');
  }
  return `+${digits}`;
}

function formatAuthError(
  err: unknown,
  context: 'google' | 'phone' | 'email' = 'google',
  lang: LanguageCode = 'fr'
): string {
  if (err instanceof Error && !('code' in err)) {
    return err.message;
  }

  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (lang === 'ar') {
    switch (code) {
      case 'auth/unauthorized-domain':
        return `النطاق « ${host} » غير مصرح به في Firebase (Authentication → Settings → Authorized domains).`;
      case 'auth/operation-not-allowed':
        return context === 'phone'
          ? 'الدخول عبر رسالة SMS يتطلب تفعيل خدمة الهاتف (خطة Blaze) في Firebase Console.'
          : 'طريقة تسجيل الدخول هذه غير مفعلة في Firebase Console.';
      case 'auth/billing-not-enabled':
        return 'إرسال رسائل SMS الحقيقية يتطلب تفعيل الفوترة (Blaze) في Firebase.';
      case 'auth/invalid-phone-number':
      case 'auth/missing-phone-number':
        return 'رقم الهاتف غير صالح. استخدم الصيغة الدولية مثل +213551234567.';
      case 'auth/invalid-verification-code':
        return 'رمز SMS غير صحيح. تحقق من الأرقام الستة وحاول مجدداً.';
      case 'auth/code-expired':
        return 'انتهت صلاحية رمز SMS. اطلب رمزاً جديداً.';
      case 'auth/email-already-in-use':
        return 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل. سجّل الدخول بدلاً من ذلك.';
      case 'auth/invalid-email':
        return 'عنوان البريد الإلكتروني غير صالح.';
      case 'auth/weak-password':
        return 'كلمة المرور قصيرة جداً (6 أحرف على الأقل).';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
      case 'auth/popup-blocked':
        return 'تم حظر نافذة Google على هاتفك. استخدم زر إعادة التوجيه أدناه.';
      case 'auth/network-request-failed':
        return 'خطأ في الاتصال بالإنترنت. تحقق من الشبكة وحاول مجدداً.';
      case 'auth/too-many-requests':
        return 'محاولات كثيرة جداً. انتظر قليلاً ثم أعد المحاولة.';
      default:
        return code ? `تعذرت العملية (${code}).` : 'حدث خطأ أثناء تسجيل الدخول.';
    }
  }

  if (lang === 'en') {
    switch (code) {
      case 'auth/unauthorized-domain':
        return `Domain "${host}" is not authorized in Firebase (Authentication → Settings → Authorized domains).`;
      case 'auth/operation-not-allowed':
        return context === 'phone'
          ? 'SMS phone sign-in is not enabled in Firebase Console (requires Blaze plan).'
          : 'This sign-in provider is not enabled in Firebase Console.';
      case 'auth/billing-not-enabled':
        return 'Sending real SMS messages requires enabling Firebase Blaze billing.';
      case 'auth/invalid-phone-number':
      case 'auth/missing-phone-number':
        return 'Invalid phone number. Use international format (e.g. +15551234567 or +213551234567).';
      case 'auth/invalid-verification-code':
        return 'Incorrect SMS code. Please check the 6 digits and try again.';
      case 'auth/code-expired':
        return 'This SMS code has expired. Request a new code.';
      case 'auth/email-already-in-use':
        return 'An account already exists with this email. Sign in or reset your password.';
      case 'auth/invalid-email':
        return 'Invalid email address.';
      case 'auth/weak-password':
        return 'Password is too short (at least 6 characters required).';
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':
        return 'Incorrect email or password.';
      case 'auth/popup-blocked':
        return 'Google popup was blocked on your device. Use redirect sign-in below.';
      case 'auth/network-request-failed':
        return 'Network error. Check your internet connection and try again.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a moment and try again.';
      default:
        return code ? `Unable to complete sign in (${code}).` : 'Unable to complete sign in.';
    }
  }

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Le domaine « ${host} » n'est pas autorisé dans Firebase (Authentication → Paramètres → Domaines autorisés).`;
    case 'auth/operation-not-allowed':
      if (context === 'phone') {
        return "La connexion par SMS n'est pas activée dans Firebase Console (nécessite le forfait Blaze). Utilisez l'inscription par e-mail ou Google.";
      }
      if (context === 'email') {
        return "La connexion par e-mail et mot de passe n'est pas encore activée dans Firebase Console.";
      }
      return "Ce mode de connexion n'est pas encore activé dans Firebase Console.";
    case 'auth/billing-not-enabled':
      return "L'envoi de vrais SMS nécessite le forfait Blaze sur Firebase.";
    case 'auth/invalid-phone-number':
    case 'auth/missing-phone-number':
      return 'Numéro invalide. Saisissez le format international (ex. +213551234567 ou +33612345678).';
    case 'auth/invalid-verification-code':
      return 'Code SMS incorrect. Vérifiez les 6 chiffres reçus et réessayez.';
    case 'auth/code-expired':
      return 'Ce code SMS a expiré. Demandez un nouveau code.';
    case 'auth/captcha-check-failed':
      return 'La vérification anti-robot a échoué. Vérifiez que votre domaine est autorisé dans Firebase ou réessayez.';
    case 'auth/email-already-in-use':
      return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou réinitialisez votre mot de passe.';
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
          : 'Impossible de vérifier le numéro de téléphone.';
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

function consumePendingSignupPhone(uid: string): string {
  const key = `medjcom_pending_phone_${uid}`;
  try {
    const val = localStorage.getItem(key) ?? '';
    if (val) localStorage.removeItem(key);
    return val;
  } catch {
    return '';
  }
}

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const { lang } = useLanguage();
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
      const pendingSignupPhone = consumePendingSignupPhone(uid);
      if (!authPhone && pendingSignupPhone) {
        authPhone = pendingSignupPhone;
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
      let resolvedPhone = authPhone;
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
          resolvedPhone = currentPhone;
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
        const emailHash = email ? await hashEmailAddress(email) : '';
        const dirSnap = await getDoc(directoryRef);
        if (!dirSnap.exists()) {
          const initialHash = resolvedPhone ? await hashPhoneNumber(resolvedPhone) : '';
          const payload: Record<string, unknown> = {
            uid,
            displayName,
            bio: '',
            hasPhone: Boolean(initialHash),
            phoneHash: initialHash,
            hasEmail: Boolean(emailHash),
            emailHash,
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
          const updates: Record<string, unknown> = {};
          if (explicitDisplayName && existingDir.displayName !== displayName) {
            updates.displayName = displayName;
          }
          if (!existingDir.hasPhone && resolvedPhone) {
            const hash = await hashPhoneNumber(resolvedPhone);
            if (hash) {
              updates.hasPhone = true;
              updates.phoneHash = hash;
            }
          }
          if (!existingDir.emailHash && emailHash) {
            updates.hasEmail = true;
            updates.emailHash = emailHash;
          }
          if (Object.keys(updates).length > 0) {
            updates.updatedAt = serverTimestamp();
            await updateDoc(directoryRef, updates);
            setProfile({ ...existingDir, ...updates } as DirectoryProfile);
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
        setAuthError(formatAuthError(err, 'google', lang));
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
  }, [canUseRedirect, lang, syncUserDocuments]);

  const signInWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err, 'google', lang));
      setIsSigningIn(false);
    }
  }, [lang]);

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
          setAuthError(formatAuthError(redirectErr, 'google', lang));
        }
      } else if (code !== 'auth/popup-closed-by-user') {
        setAuthError(formatAuthError(err, 'google', lang));
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [canUseRedirect, lang]);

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
        const normalized = normalizeE164Phone(phoneInput, lang);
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
        setAuthError(formatAuthError(err, 'phone', lang));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [lang]
  );

  const confirmPhoneCode = useCallback(
    async (code: string, displayNameInput?: string): Promise<boolean> => {
      if (!confirmationRef.current) {
        setAuthError(
          lang === 'ar'
            ? 'انتهت جلسة SMS. يرجى طلب رمز جديد.'
            : lang === 'en'
            ? 'SMS session expired. Please request a new code.'
            : 'Session SMS expirée. Veuillez redemander un code.'
        );
        setPhoneConfirmationPending(false);
        return false;
      }
      const cleanedCode = code.trim().replace(/\s+/g, '');
      if (cleanedCode.length < 4) {
        setAuthError(
          lang === 'ar'
            ? 'أدخل رمز SMS الذي وصلك على هاتفك.'
            : lang === 'en'
            ? 'Enter the SMS code received on your phone.'
            : 'Saisissez le code SMS reçu sur votre téléphone.'
        );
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
        setAuthError(formatAuthError(err, 'phone', lang));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [lang, syncUserDocuments]
  );

  const cancelPhoneSignIn = useCallback(() => {
    confirmationRef.current = null;
    clearRecaptcha();
    setPhoneConfirmationPending(false);
    setPendingPhoneDisplay('');
    setAuthError(null);
  }, []);

  const signInWithEmail = useCallback(
    async (emailInput: string, password: string): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const email = emailInput.trim();
        if (!email || !password) {
          throw new Error(
            lang === 'ar'
              ? 'يرجى إدخال البريد الإلكتروني وكلمة المرور.'
              : lang === 'en'
              ? 'Please enter your email address and password.'
              : 'Veuillez renseigner votre adresse e-mail et votre mot de passe.'
          );
        }
        await signInWithEmailAndPassword(auth, email, password);
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err, 'email', lang));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [lang]
  );

  const signUpWithEmail = useCallback(
    async (
      displayNameInput: string,
      emailInput: string,
      password: string,
      optionalPhone?: string
    ): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const email = emailInput.trim();
        const safeName = sanitizeDisplayName(displayNameInput, '');
        if (!safeName) {
          throw new Error(
            lang === 'ar'
              ? 'يرجى إدخال الاسم أو اللقب.'
              : lang === 'en'
              ? 'Please enter your name or nickname.'
              : 'Veuillez indiquer votre nom ou pseudo.'
          );
        }
        const cleanPhone = optionalPhone?.trim() ? sanitizePhoneNumber(optionalPhone) : '';
        if (!email) {
          throw new Error(
            lang === 'ar'
              ? 'يرجى إدخال بريد إلكتروني صحيح.'
              : lang === 'en'
              ? 'Please enter a valid email address.'
              : 'Veuillez saisir une adresse e-mail valide.'
          );
        }
        if (password.length < 6) {
          throw new Error(
            lang === 'ar'
              ? 'اختر كلمة مرور من 6 أحرف على الأقل.'
              : lang === 'en'
              ? 'Choose a password with at least 6 characters.'
              : 'Choisissez un mot de passe d’au moins 6 caractères.'
          );
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        if (cleanPhone) {
          try {
            localStorage.setItem(`medjcom_pending_phone_${credential.user.uid}`, cleanPhone);
          } catch {
            // Ignore storage errors
          }
        }
        await updateProfile(credential.user, { displayName: safeName });
        await sendEmailVerification(credential.user);
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err, 'email', lang));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [lang]
  );

  const sendPasswordReset = useCallback(
    async (emailInput: string): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const email = emailInput.trim();
        if (!email) {
          throw new Error(
            lang === 'ar'
              ? 'أدخل بريدك الإلكتروني لاستلام رابط الاستعادة.'
              : lang === 'en'
              ? 'Enter your email address to receive the reset link.'
              : 'Saisissez votre adresse e-mail pour recevoir le lien de réinitialisation.'
          );
        }
        await sendPasswordResetEmail(auth, email);
        return true;
      } catch (err) {
        setAuthError(formatAuthError(err, 'email', lang));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [lang]
  );

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err) {
      setAuthError(formatAuthError(err, 'email', lang));
      return false;
    }
  }, [lang]);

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
      setAuthError(formatAuthError(err, 'email', lang));
      return false;
    }
  }, [lang, syncUserDocuments]);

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
