import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  Phone,
  RefreshCw,
  Sun,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { useLanguage } from '../contexts/LanguageContext';
import { BrandLogo } from './BrandLogo';
import { LanguageSelector } from './LanguageSelector';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

type CardMode = 'signup' | 'signin';
type SignInSubTab = 'email' | 'sms';

const RECAPTCHA_CONTAINER_ID = 'medjcom-recaptcha-container';

function GoogleGlyph() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthScreen({ isDark, onToggleTheme }: AuthScreenProps) {
  const {
    user,
    needsEmailVerification,
    signInWithGoogle,
    signInWithGoogleRedirect,
    startPhoneSignIn,
    confirmPhoneCode,
    cancelPhoneSignIn,
    phoneConfirmationPending,
    pendingPhoneDisplay,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshUserVerification,
    signOutUser,
    canUseRedirect,
    isSigningIn,
    authError,
    clearAuthError,
  } = useFirebase();

  const { t } = useLanguage();

  const [cardMode, setCardMode] = useState<CardMode>('signup');
  const [signInSubTab, setSignInSubTab] = useState<SignInSubTab>('email');
  const [forgotMode, setForgotMode] = useState(false);

  // Sign Up state
  const [signUpName, setSignUpName] = useState('');
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);

  // Sign In (Email / SMS) state
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [smsPhoneInput, setSmsPhoneInput] = useState('');
  const [smsDisplayName, setSmsDisplayName] = useState('');
  const [smsCode, setSmsCode] = useState('');

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [checkingVerification, setCheckingVerification] = useState(false);

  const switchCardMode = (next: CardMode) => {
    setCardMode(next);
    setForgotMode(false);
    setInfoMessage(null);
    clearAuthError();
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    const ok = await signUpWithEmail(signUpName, signUpEmail, signUpPassword, signUpPhone);
    if (ok) {
      setInfoMessage(t.accountCreatedVerifyNotice);
    }
  };

  const handleSignInEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    if (forgotMode) {
      const ok = await sendPasswordReset(signInEmail);
      if (ok) {
        setInfoMessage(t.resetSentNotice);
        setForgotMode(false);
      }
      return;
    }
    await signInWithEmail(signInEmail, signInPassword);
  };

  const handlePhoneSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    const ok = await startPhoneSignIn(smsPhoneInput, RECAPTCHA_CONTAINER_ID);
    if (ok) {
      setSmsCode('');
      setInfoMessage(t.smsSentNotice);
    }
  };

  const handlePhoneConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    await confirmPhoneCode(smsCode, smsDisplayName);
  };

  const handleCheckVerified = async () => {
    setInfoMessage(null);
    setCheckingVerification(true);
    try {
      const verified = await refreshUserVerification();
      if (!verified) {
        setInfoMessage(t.verifyEmailNotYet);
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    setInfoMessage(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setInfoMessage(t.verifyEmailResent);
    }
  };

  return (
    <div className="min-h-dvh overflow-x-hidden bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0F1623]/85 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          <BrandLogo size="md" compactMobile />

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#fonctionnalites"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navFeatures}
            </a>
            <a
              href="#securite"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              {t.navPrivacy}
            </a>
          </nav>

          {/* Theme toggle placed right next to the Arabic language side */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? t.themeLight : t.themeDark}
              title={isDark ? t.themeLightTitle : t.themeDarkTitle}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <LanguageSelector variant="inline" />
          </div>
        </div>
      </header>

      {/* Main Hero + Sign Up / Sign In Card */}
      <main className="flex-1 flex flex-col justify-center">
        <div className="max-w-6xl mx-auto w-full px-3 sm:px-6 py-6 sm:py-8 lg:py-14 space-y-10 sm:space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-4">
                <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15] [text-wrap:balance]">
                  {t.heroTitleBefore}{' '}
                  <span
                    dir="ltr"
                    className="inline-block bg-gradient-to-r from-indigo-600 to-blue-600 dark:from-indigo-400 dark:to-blue-400 bg-clip-text text-transparent"
                  >
                    MEDJ-COM
                  </span>
                </h1>
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  {t.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <PWAInstallButton />
              </div>
            </div>

            {/* Interactive Sign Up / Sign In Card */}
            <div className="lg:col-span-6">
              <div className="bg-white dark:bg-[#0F1623] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5 dark:shadow-black/30">
                {needsEmailVerification ? (
                  <div className="p-6 sm:p-7 space-y-5">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Mail className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          {t.verifyEmailTitle}
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          {t.verifyEmailBodyBefore}{' '}
                          <span dir="ltr" className="font-semibold text-slate-900 dark:text-white">
                            {user?.email}
                          </span>
                          {t.verifyEmailBodyAfter}
                        </p>
                      </div>
                    </div>

                    {authError && (
                      <div
                        role="alert"
                        className="p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
                      >
                        {authError}
                      </div>
                    )}

                    {infoMessage && (
                      <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{infoMessage}</span>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={checkingVerification}
                        onClick={() => void handleCheckVerified()}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl transition-all cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-4 h-4 ${checkingVerification ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {checkingVerification ? t.verifying : t.verifyEmailCheckBtn}
                        </span>
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleResendVerification()}
                          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          {t.verifyEmailResendBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void signOutUser()}
                          className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          {t.switchAccount}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Primary Mode Switch: Sign Up / Sign In */}
                    <div className="p-1.5 sm:p-2 bg-slate-50/90 dark:bg-[#131C2E] border-b border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => switchCardMode('signup')}
                        className={`min-h-[42px] py-2 px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          cardMode === 'signup'
                            ? 'bg-white dark:bg-[#0F1623] text-indigo-600 dark:text-indigo-400 shadow-2xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <UserPlus className="w-4 h-4 shrink-0" />
                        <span>{t.tabSignUp}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => switchCardMode('signin')}
                        className={`min-h-[42px] py-2 px-2.5 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          cardMode === 'signin'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>{t.tabSignIn}</span>
                      </button>
                    </div>

                    <div className="p-4 sm:p-7 space-y-4 sm:space-y-5">
                      {authError && (
                        <div
                          role="alert"
                          className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs sm:text-sm text-red-700 dark:text-red-300 space-y-2.5"
                        >
                          <p>{authError}</p>
                          {canUseRedirect && (
                            <button
                              type="button"
                              disabled={isSigningIn}
                              onClick={() => void signInWithGoogleRedirect()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                            >
                              <span>{t.redirectMobileBtn}</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {infoMessage && (
                        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{infoMessage}</span>
                        </div>
                      )}

                      {/* Quick Google Button (Sign Up & Sign In) */}
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          disabled={isSigningIn}
                          className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-slate-800 dark:text-white bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 rounded-xl shadow-2xs transition-colors cursor-pointer"
                        >
                          <GoogleGlyph />
                          <span>{isSigningIn ? t.openingGoogle : t.continueWithGoogle}</span>
                        </button>

                        {canUseRedirect && (
                          <button
                            type="button"
                            disabled={isSigningIn}
                            onClick={() => void signInWithGoogleRedirect()}
                            className="w-full text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                          >
                            {t.redirectMobileHint}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                        <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                          {t.orWithEmail}
                        </span>
                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                      </div>

                      {cardMode === 'signup' ? (
                        <form onSubmit={(e) => void handleSignUpSubmit(e)} className="space-y-3.5">
                          <div>
                            <label
                              htmlFor="signup-name"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              {t.fullNameLabel}
                            </label>
                            <input
                              id="signup-name"
                              type="text"
                              required
                              maxLength={80}
                              value={signUpName}
                              onChange={(e) => setSignUpName(e.target.value)}
                              placeholder={t.fullNamePlaceholder}
                              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="signup-phone"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              {t.phoneOptionalLabel}
                            </label>
                            <input
                              id="signup-phone"
                              type="tel"
                              dir="ltr"
                              maxLength={24}
                              autoComplete="tel"
                              value={signUpPhone}
                              onChange={(e) => setSignUpPhone(e.target.value)}
                              placeholder={t.phonePlaceholder}
                              className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                            />
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                              {t.phoneSignupHint}
                            </p>
                          </div>

                          <div>
                            <label
                              htmlFor="signup-email"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              {t.emailLabel}
                            </label>
                            <input
                              id="signup-email"
                              type="email"
                              dir="ltr"
                              required
                              autoComplete="email"
                              value={signUpEmail}
                              onChange={(e) => setSignUpEmail(e.target.value)}
                              placeholder={t.emailPlaceholder}
                              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="signup-password"
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                            >
                              {t.passwordLabel}
                            </label>
                            <div className="relative">
                              <input
                                id="signup-password"
                                type={showSignUpPassword ? 'text' : 'password'}
                                dir="ltr"
                                required
                                minLength={6}
                                autoComplete="new-password"
                                value={signUpPassword}
                                onChange={(e) => setSignUpPassword(e.target.value)}
                                placeholder={t.passwordPlaceholder}
                                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                onClick={() => setShowSignUpPassword((v) => !v)}
                                aria-label={showSignUpPassword ? t.hidePassword : t.showPassword}
                                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                              >
                                {showSignUpPassword ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={isSigningIn}
                            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                          >
                            <span>{isSigningIn ? t.processing : t.signUpBtn}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => switchCardMode('signin')}
                            className="w-full py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                          >
                            {t.alreadyHaveAccount}
                          </button>
                        </form>
                      ) : (
                        <div className="space-y-4">
                          {/* Sub-tabs Email / SMS */}
                          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#090D16]">
                            <button
                              type="button"
                              onClick={() => {
                                setSignInSubTab('email');
                                clearAuthError();
                                setInfoMessage(null);
                              }}
                              className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                signInSubTab === 'email'
                                  ? 'bg-white dark:bg-[#162033] text-slate-900 dark:text-white shadow-2xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>{t.subTabEmail}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSignInSubTab('sms');
                                clearAuthError();
                                setInfoMessage(null);
                              }}
                              className={`py-1.5 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                                signInSubTab === 'sms'
                                  ? 'bg-white dark:bg-[#162033] text-slate-900 dark:text-white shadow-2xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{t.subTabSms}</span>
                            </button>
                          </div>

                          {signInSubTab === 'email' ? (
                            <form
                              onSubmit={(e) => void handleSignInEmailSubmit(e)}
                              className="space-y-3.5"
                            >
                              <div>
                                <label
                                  htmlFor="signin-email"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                                >
                                  {t.emailLabel}
                                </label>
                                <input
                                  id="signin-email"
                                  type="email"
                                  dir="ltr"
                                  required
                                  autoComplete="email"
                                  value={signInEmail}
                                  onChange={(e) => setSignInEmail(e.target.value)}
                                  placeholder={t.emailPlaceholder}
                                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                              </div>

                              {!forgotMode && (
                                <div>
                                  <div className="flex items-center justify-between mb-1">
                                    <label
                                      htmlFor="signin-password"
                                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                                    >
                                      {t.passwordLabel}
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setForgotMode(true);
                                        clearAuthError();
                                        setInfoMessage(null);
                                      }}
                                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                      {t.forgotPassword}
                                    </button>
                                  </div>
                                  <div className="relative">
                                    <input
                                      id="signin-password"
                                      type={showSignInPassword ? 'text' : 'password'}
                                      dir="ltr"
                                      required
                                      minLength={6}
                                      autoComplete="current-password"
                                      value={signInPassword}
                                      onChange={(e) => setSignInPassword(e.target.value)}
                                      placeholder={t.passwordPlaceholder}
                                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setShowSignInPassword((v) => !v)}
                                      aria-label={
                                        showSignInPassword ? t.hidePassword : t.showPassword
                                      }
                                      className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                                    >
                                      {showSignInPassword ? (
                                        <EyeOff className="w-4 h-4" />
                                      ) : (
                                        <Eye className="w-4 h-4" />
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}

                              <button
                                type="submit"
                                disabled={isSigningIn}
                                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                              >
                                <span>
                                  {isSigningIn
                                    ? t.processing
                                    : forgotMode
                                    ? t.resetPasswordBtn
                                    : t.signInBtn}
                                </span>
                                <ArrowRight className="w-4 h-4" />
                              </button>

                              {forgotMode ? (
                                <button
                                  type="button"
                                  onClick={() => setForgotMode(false)}
                                  className="w-full py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                                >
                                  {t.backToSignIn}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => switchCardMode('signup')}
                                  className="w-full py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                >
                                  {t.needAccount}
                                </button>
                              )}
                            </form>
                          ) : !phoneConfirmationPending ? (
                            <form
                              onSubmit={(e) => void handlePhoneSendCode(e)}
                              className="space-y-3.5"
                            >
                              <div>
                                <label
                                  htmlFor="sms-name"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                                >
                                  {t.fullNameLabel}
                                </label>
                                <input
                                  id="sms-name"
                                  type="text"
                                  maxLength={80}
                                  value={smsDisplayName}
                                  onChange={(e) => setSmsDisplayName(e.target.value)}
                                  placeholder={t.fullNamePlaceholder}
                                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="sms-phone"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                                >
                                  {t.phoneIntlLabel}
                                </label>
                                <input
                                  id="sms-phone"
                                  type="tel"
                                  dir="ltr"
                                  required
                                  autoComplete="tel"
                                  value={smsPhoneInput}
                                  onChange={(e) => setSmsPhoneInput(e.target.value)}
                                  placeholder="+213 5 51 23 45 67"
                                  className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                  {t.phoneIntlExample}
                                </p>
                              </div>

                              <button
                                type="submit"
                                disabled={isSigningIn}
                                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                              >
                                <span>{isSigningIn ? t.sendingSms : t.sendSmsBtn}</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </form>
                          ) : (
                            <form
                              onSubmit={(e) => void handlePhoneConfirm(e)}
                              className="space-y-3.5"
                            >
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {t.smsStep2Desc}{' '}
                                <span dir="ltr" className="font-semibold text-slate-800 dark:text-white">
                                  {pendingPhoneDisplay}
                                </span>
                              </p>
                              <div>
                                <label
                                  htmlFor="sms-code"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                                >
                                  {t.smsCodeLabel}
                                </label>
                                <input
                                  id="sms-code"
                                  type="text"
                                  dir="ltr"
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  required
                                  autoFocus
                                  maxLength={10}
                                  value={smsCode}
                                  onChange={(e) => setSmsCode(e.target.value)}
                                  placeholder="123456"
                                  className="w-full px-3.5 py-2.5 text-base tracking-widest font-mono-tabular bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={isSigningIn}
                                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                              >
                                <span>{isSigningIn ? t.verifying : t.validateCodeBtn}</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={cancelPhoneSignIn}
                                className="w-full py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {t.changePhoneBtn}
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div id={RECAPTCHA_CONTAINER_ID} />

                <div className="px-4 sm:px-7 py-3 bg-slate-50/80 dark:bg-[#131C2E]/80 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 empty:hidden">
                  <PWAInstallButton compact alwaysShowGuide showGuideTrigger />
                </div>
              </div>
            </div>
          </div>

          {/* Feature Highlights */}
          <div
            id="fonctionnalites"
            className="pt-8 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-6"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{t.feat1Title}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.feat1Desc}
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{t.feat2Title}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.feat2Desc}
              </p>
            </div>
            <div id="securite" className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{t.feat3Title}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.feat3Desc}
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
