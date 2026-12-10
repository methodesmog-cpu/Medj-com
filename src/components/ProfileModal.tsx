import React, { useState } from 'react';
import { LogOut, Phone, ShieldCheck, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { VALIDATION_CONSTANTS } from '../lib/validation';
import { Avatar } from './Avatar';

interface ProfileModalProps {
  onClose: () => void;
}

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { user, profile, phoneNumber: savedPhone, updateProfileInfo, signOutUser } = useFirebase();
  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? user?.displayName ?? ''
  );
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [phoneInput, setPhoneInput] = useState(savedPhone ?? '');
  const [isDiscoverable, setIsDiscoverable] = useState(profile?.isDiscoverable ?? true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setIsSaving(true);
    setSavedNotice(false);
    setErrorMsg(null);
    try {
      await updateProfileInfo(displayName, bio, phoneInput, isDiscoverable);
      setSavedNotice(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de mettre à jour le profil.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 id="profile-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Mon profil
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <Avatar
              name={displayName || 'Utilisateur'}
              photoURL={profile?.photoURL ?? user?.photoURL ?? undefined}
              size="lg"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                {displayName || 'Utilisateur'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user?.email || user?.phoneNumber || savedPhone}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Nom affiché
            </label>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={VALIDATION_CONSTANTS.DISPLAY_NAME_MAX_LENGTH}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Numéro de téléphone (optionnel)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profile-phone"
                type="tel"
                maxLength={VALIDATION_CONSTANTS.PHONE_MAX_LENGTH}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="Ex. +33 6 12 34 56 78 ou +213 555 12 34 56"
                className="w-full pl-9 pr-3 py-2 text-sm font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>
            <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                Votre numéro reste privé. Seule une empreinte sécurisée permet à vos contacts de vous retrouver s&apos;ils le connaissent déjà.
              </span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Statut ou fonction (optionnel)
            </label>
            <input
              id="profile-bio"
              type="text"
              maxLength={VALIDATION_CONSTANTS.BIO_MAX_LENGTH}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Ex. Designer produit, disponible"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
            />
          </div>

          <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
            <input
              type="checkbox"
              checked={isDiscoverable}
              onChange={(e) => setIsDiscoverable(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-600"
            />
            <div className="space-y-0.5">
              <span className="block text-sm font-medium text-slate-900 dark:text-white">
                Apparaître dans l&apos;annuaire
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                Permet aux autres membres de démarrer une discussion avec vous. Votre e-mail et votre numéro restent privés.
              </span>
            </div>
          </label>

          {errorMsg && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}

          {savedNotice && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              Profil mis à jour avec succès.
            </p>
          )}

          <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={isSaving || !displayName.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSaving ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
