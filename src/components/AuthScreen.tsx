import { ArrowRight, Lock, MessageSquare, Moon, Sun, Users, Zap } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export function AuthScreen({ isDark, onToggleTheme }: AuthScreenProps) {
  const { signInWithGoogle, isSigningIn, authError } = useFirebase();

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
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Passer au thème clair' : 'Passer au thème sombre'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl transition-all shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSigningIn ? 'Connexion...' : 'Se connecter'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-7">
            <div className="space-y-4">
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.1] [text-wrap:balance]">
                La messagerie claire et fluide signée{' '}
                <span className="bg-gradient-to-r from-indigo-600 to-blue-600 dark:from-indigo-400 dark:to-blue-400 bg-clip-text text-transparent">
                  MEDJ-COM
                </span>
                .
              </h1>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                Échangez en direct, animez vos salons de groupe et gardez vos notes personnelles à portée de main dans un espace épuré et instantané.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300"
              >
                {authError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={isSigningIn}
                className="inline-flex items-center gap-3 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 rounded-xl shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{isSigningIn ? 'Ouverture de Google...' : 'Continuer avec Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <PWAInstallButton />
            </div>

            <div
              id="fonctionnalites"
              className="pt-8 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-6"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Zap className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Temps réel</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Messages, réponses et réactions synchronisés sans latence.
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Direct &amp; Salons</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Discussions privées, groupes jusqu&apos;à 25 membres et mémos.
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

          {/* Modern Workspace Preview Card */}
          <div className="lg:col-span-6">
            <div className="bg-white dark:bg-[#0F1623] border border-slate-200/90 dark:border-slate-800 rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5 dark:shadow-black/30">
              {/* Mini Window Header */}
              <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#131C2E]">
                <div className="flex items-center gap-2.5">
                  <BrandLogo size="sm" iconOnly />
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white leading-tight">
                      Salon MEDJ-COM
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      4 membres connectés
                    </p>
                  </div>
                </div>
                <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>

              {/* Conversation Sample */}
              <div className="p-5 space-y-4 bg-slate-50/40 dark:bg-[#090D16]/40">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-display font-bold shrink-0">
                    CM
                  </div>
                  <div className="space-y-1 max-w-[82%]">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Camille</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">09:42</span>
                    </div>
                    <div className="px-4 py-2.5 rounded-2xl rounded-bl-xs bg-white dark:bg-[#131C2E] border border-slate-200/80 dark:border-slate-800 text-sm text-slate-800 dark:text-slate-200 shadow-2xs">
                      Bienvenue sur le nouvel espace MEDJ-COM. Le design est en ligne !
                    </div>
                  </div>
                </div>

                <div className="flex items-start justify-end gap-3">
                  <div className="space-y-1 max-w-[82%] flex flex-col items-end">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-tabular">09:44</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">Vous</span>
                    </div>
                    <div className="px-4 py-2.5 rounded-2xl rounded-br-xs bg-gradient-to-br from-indigo-600 to-blue-600 text-sm text-white shadow-xs">
                      Superbe ! Les discussions et salons sont prêts à démarrer.
                    </div>
                  </div>
                </div>
              </div>

              {/* Mini Composer Bar */}
              <div className="px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F1623] flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
                <span>Écrire un message sur MEDJ-COM...</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">Entrée ↵</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
