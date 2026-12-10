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
  Users,
  Zap,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

type AuthTab = 'google' | 'phone' | 'email';
type EmailMode = 'signin' | 'signup' | 'reset';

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

  const [activeTab, setActiveTab] = useState<AuthTab>('google');
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');

  const [phoneInput, setPhoneInput] = useState('');
  const [phoneDisplayName, setPhoneDisplayName] = useState('');
  const [smsCode, setSmsCode] = useState('');

  const [emailDisplayName, setEmailDisplayName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [checkingVerification, setCheckingVerification] = useState(false);

  const handleSwitchTab = (tab: AuthTab) => {
    setActiveTab(tab);
    setInfoMessage(null);
    clearAuthError();
  };

  const handlePhoneSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    const ok = await startPhoneSignIn(phoneInput, RECAPTCHA_CONTAINER_ID);
    if (ok) {
      setSmsCode('');
      setInfoMessage('Code SMS envoyé. Saisissez les 6 chiffres reçus sur votre téléphone.');
    }
  };

  const handlePhoneConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);
    await confirmPhoneCode(smsCode, phoneDisplayName);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInfoMessage(null);

    if (emailMode === 'signin') {
      await signInWithEmail(emailAddress, password);
      return;
    }

    if (emailMode === 'signup') {
      const ok = await signUpWithEmail(emailDisplayName, emailAddress, password);
      if (ok) {
        setInfoMessage('Compte créé. Vérifiez votre boîte mail pour activer votre accès.');
      }
      return;
    }

    const ok = await sendPasswordReset(emailAddress);
    if (ok) {
      setInfoMessage(
        'Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé.'
      );
      setEmailMode('signin');
    }
  };

  const handleCheckVerified = async () => {
    setInfoMessage(null);
    setCheckingVerification(true);
    try {
      const verified = await refreshUserVerification();
      if (!verified) {
        setInfoMessage(
          "Adresse pas encore confirmée. Cliquez sur le lien reçu par e-mail puis réessayez."
        );
      }
    } finally {
      setCheckingVerification(false);
    }
  };

  const handleResendVerification = async () => {
    setInfoMessage(null);
    const ok = await resendVerificationEmail();
    if (ok) {
      setInfoMessage('Nouvel e-mail de confirmation envoyé.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0F1623]/85 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between gap-8">
          <BrandLogo size="md" />

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#fonctionnalites"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnalités
            </a>
            <a
              href="#securite"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              Confidentialité
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero + Multi-Provider Auth Card */}
      <main className="flex-1 flex flex-col justify-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-10 lg:py-16 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-4">
                <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.1] [text-wrap:balance]">
                  La messagerie claire et fluide signée{' '}
                  <span className="bg-gradient-to-r from-indigo-600 to-blue-600 dark:from-indigo-400 dark:to-blue-400 bg-clip-text text-transparent">
                    MEDJ-COM
                  </span>
                  .
                </h1>
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Échangez en direct par texte, fichiers, audio ou vidéo. Inscrivez-vous librement avec Google, votre numéro de téléphone ou votre e-mail.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <PWAInstallButton />
              </div>
            </div>

            {/* Interactive Auth Card */}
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
                          Confirmez votre adresse e-mail
                        </h2>
                        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                          Un lien d&apos;activation a été envoyé à{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {user?.email}
                          </span>
                          . Ouvrez-le pour accéder à vos discussions.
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
                        <RefreshCw className={`w-4 h-4 ${checkingVerification ? 'animate-spin' : ''}`} />
                        <span>
                          {checkingVerification
                            ? 'Vérification...'
                            : "J'ai confirmé mon e-mail"}
                        </span>
                      </button>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleResendVerification()}
                          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Renvoyer l&apos;e-mail
                        </button>
                        <button
                          type="button"
                          onClick={() => void signOutUser()}
                          className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Changer de compte
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Provider Tabs */}
                    <div className="p-2 bg-slate-50/90 dark:bg-[#131C2E] border-b border-slate-200/80 dark:border-slate-800 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSwitchTab('google')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeTab === 'google'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <GoogleGlyph />
                        <span>Google</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwitchTab('phone')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeTab === 'phone'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Phone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Téléphone</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwitchTab('email')}
                        className={`py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          activeTab === 'email'
                            ? 'bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white shadow-2xs border border-slate-200/80 dark:border-slate-700'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Mail className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>E-mail</span>
                      </button>
                    </div>

                    <div className="p-6 sm:p-7 space-y-5">
                      {authError && (
                        <div
                          role="alert"
                          className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs sm:text-sm text-red-700 dark:text-red-300 space-y-2.5"
                        >
                          <p>{authError}</p>
                          {activeTab === 'google' && canUseRedirect && (
                            <button
                              type="button"
                              disabled={isSigningIn}
                              onClick={() => void signInWithGoogleRedirect()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
                            >
                              <span>Connexion par redirection (mobile)</span>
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

                      {activeTab === 'google' && (
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                              Connexion en un clic
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              Utilisez votre compte Google pour accéder immédiatement à MEDJ-COM.
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => void signInWithGoogle()}
                            disabled={isSigningIn}
                            className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                          >
                            <span>
                              {isSigningIn ? 'Ouverture de Google...' : 'Continuer avec Google'}
                            </span>
                            <ArrowRight className="w-4 h-4" />
                          </button>

                          {canUseRedirect && (
                            <button
                              type="button"
                              disabled={isSigningIn}
                              onClick={() => void signInWithGoogleRedirect()}
                              className="w-full py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                            >
                              Problème de fenêtre pop-up sur téléphone ? Utiliser la redirection
                            </button>
                          )}
                        </div>
                      )}

                      {activeTab === 'phone' && (
                        <div className="space-y-4">
                          <div className="space-y-1">
                            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                              {phoneConfirmationPending
                                ? 'Validation par code SMS'
                                : 'Connexion par téléphone'}
                            </h2>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {phoneConfirmationPending
                                ? `Saisissez le code envoyé au ${pendingPhoneDisplay}.`
                                : 'Recevez un code de vérification par SMS pour créer ou ouvrir votre compte.'}
                            </p>
                          </div>

                          {!phoneConfirmationPending ? (
                            <form onSubmit={(e) => void handlePhoneSendCode(e)} className="space-y-3.5">
                              <div>
                                <label
                                  htmlFor="phone-name"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                                >
                                  Votre nom ou pseudo (facultatif)
                                </label>
                                <input
                                  id="phone-name"
                                  type="text"
                                  maxLength={80}
                                  value={phoneDisplayName}
                                  onChange={(e) => setPhoneDisplayName(e.target.value)}
                                  placeholder="Ex. Camille"
                                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label
                                  htmlFor="phone-e164"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                                >
                                  Numéro de téléphone (avec indicatif pays)
                                </label>
                                <input
                                  id="phone-e164"
                                  type="tel"
                                  required
                                  autoComplete="tel"
                                  value={phoneInput}
                                  onChange={(e) => setPhoneInput(e.target.value)}
                                  placeholder="+33 6 12 34 56 78"
                                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white font-mono-tabular"
                                />
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                  Exemple : +33612345678, +213551234567, +212612345678
                                </p>
                              </div>

                              <button
                                type="submit"
                                disabled={isSigningIn}
                                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-xs transition-all cursor-pointer"
                              >
                                <span>
                                  {isSigningIn ? 'Envoi du SMS...' : 'Recevoir le code SMS'}
                                </span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </form>
                          ) : (
                            <form onSubmit={(e) => void handlePhoneConfirm(e)} className="space-y-3.5">
                              <div>
                                <label
                                  htmlFor="sms-code"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                                >
                                  Code reçu par SMS
                                </label>
                                <input
                                  id="sms-code"
                                  type="text"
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
                                <span>{isSigningIn ? 'Vérification...' : 'Valider le code'}</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={cancelPhoneSignIn}
                                className="w-full py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Modifier le numéro de téléphone
                              </button>
                            </form>
                          )}
                        </div>
                      )}

                      {activeTab === 'email' && (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                              {emailMode === 'signin'
                                ? 'Connexion par e-mail'
                                : emailMode === 'signup'
                                ? 'Créer un compte'
                                : 'Mot de passe oublié'}
                            </h2>
                            <button
                              type="button"
                              onClick={() => {
                                setEmailMode((m) => (m === 'signup' ? 'signin' : 'signup'));
                                clearAuthError();
                                setInfoMessage(null);
                              }}
                              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {emailMode === 'signup' ? 'J’ai déjà un compte' : 'Créer un compte'}
                            </button>
                          </div>

                          <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
                            {emailMode === 'signup' && (
                              <div>
                                <label
                                  htmlFor="email-name"
                                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                                >
                                  Nom ou pseudo
                                </label>
                                <input
                                  id="email-name"
                                  type="text"
                                  required
                                  maxLength={80}
                                  value={emailDisplayName}
                                  onChange={(e) => setEmailDisplayName(e.target.value)}
                                  placeholder="Ex. Camille"
                                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                />
                              </div>
                            )}

                            <div>
                              <label
                                htmlFor="auth-email"
                                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                              >
                                Adresse e-mail
                              </label>
                              <input
                                id="auth-email"
                                type="email"
                                required
                                autoComplete="email"
                                value={emailAddress}
                                onChange={(e) => setEmailAddress(e.target.value)}
                                placeholder="nom@exemple.com"
                                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                              />
                            </div>

                            {emailMode !== 'reset' && (
                              <div>
                                <div className="flex items-center justify-between mb-1.5">
                                  <label
                                    htmlFor="auth-password"
                                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                                  >
                                    Mot de passe
                                  </label>
                                  {emailMode === 'signin' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEmailMode('reset');
                                        clearAuthError();
                                        setInfoMessage(null);
                                      }}
                                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                    >
                                      Oublié ?
                                    </button>
                                  )}
                                </div>
                                <div className="relative">
                                  <input
                                    id="auth-password"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    autoComplete={
                                      emailMode === 'signup' ? 'new-password' : 'current-password'
                                    }
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="6 caractères minimum"
                                    className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={
                                      showPassword
                                        ? 'Masquer le mot de passe'
                                        : 'Afficher le mot de passe'
                                    }
                                    className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                                  >
                                    {showPassword ? (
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
                                  ? 'Traitement...'
                                  : emailMode === 'signin'
                                  ? 'Se connecter'
                                  : emailMode === 'signup'
                                  ? 'Créer mon compte'
                                  : 'Envoyer le lien'}
                              </span>
                              <ArrowRight className="w-4 h-4" />
                            </button>

                            {emailMode === 'reset' && (
                              <button
                                type="button"
                                onClick={() => setEmailMode('signin')}
                                className="w-full py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Retour à la connexion
                              </button>
                            )}
                          </form>
                        </div>
                      )}
                    </div>
                  </>
                )}

                <div id={RECAPTCHA_CONTAINER_ID} />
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
                <span>Temps réel et alertes</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Messages, statuts d&apos;envoi/réception et sons personnalisables synchronisés sans latence.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Direct, Salons &amp; Appels</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Discussions privées, groupes jusqu&apos;à 25 membres, pièces jointes et appels audio/vidéo.
              </p>
            </div>
            <div id="securite" className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Accès cloisonné</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Seuls les participants autorisés accèdent à leurs échanges.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
