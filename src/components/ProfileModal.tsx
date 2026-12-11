import React, { useState } from 'react';
import { Ban, Image as ImageIcon, LogOut, Phone, ShieldCheck, X } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { useLanguage } from '../contexts/LanguageContext';
import { VALIDATION_CONSTANTS } from '../lib/validation';
import type { BlockedContact } from '../types/messaging';
import { Avatar } from './Avatar';
import { LanguageSelector } from './LanguageSelector';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileModalProps {
  blockedContacts: BlockedContact[];
  onUnblockContact: (blockedUid: string) => Promise<void>;
  onOpenWallpaperModal: () => void;
  onClose: () => void;
}

export function ProfileModal({
  blockedContacts,
  onUnblockContact,
  onOpenWallpaperModal,
  onClose,
}: ProfileModalProps) {
  const { user, profile, phoneNumber: savedPhone, updateProfileInfo, signOutUser } = useFirebase();
  const { t } = useLanguage();
  const [displayName, setDisplayName] = useState(
    profile?.displayName ?? user?.displayName ?? ''
  );
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [phoneInput, setPhoneInput] = useState(savedPhone ?? '');
  const [isDiscoverable, setIsDiscoverable] = useState(profile?.isDiscoverable ?? true);
  const [isSaving, setIsSaving] = useState(false);
  const [unblockingUid, setUnblockingUid] = useState<string | null>(null);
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
      setErrorMsg(err instanceof Error ? err.message : t.profileError);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    setUnblockingUid(blockedUid);
    try {
      await onUnblockContact(blockedUid);
    } finally {
      setUnblockingUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[90dvh]">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2 id="profile-modal-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t.myProfile}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <Avatar
                name={displayName || t.userFallback}
                photoURL={profile?.photoURL ?? user?.photoURL ?? undefined}
                size="lg"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                  {displayName || t.userFallback}
                </p>
                <p dir="ltr" className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user?.email || user?.phoneNumber || savedPhone}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <LanguageSelector variant="inline" showFullNames />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWallpaperModal();
                }}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>{t.wallpaperBtn}</span>
              </button>
              <PWAInstallButton compact alwaysShowGuide />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.displayNameLabel}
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
              {t.profilePhoneLabel}
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profile-phone"
                type="tel"
                dir="ltr"
                maxLength={VALIDATION_CONSTANTS.PHONE_MAX_LENGTH}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={t.phonePlaceholder}
                className="w-full ps-9 pe-3 py-2 text-sm font-mono-tabular bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>
            <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
              <span>{t.profilePhonePrivacy}</span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-bio" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.profileBioLabel}
            </label>
            <input
              id="profile-bio"
              type="text"
              maxLength={VALIDATION_CONSTANTS.BIO_MAX_LENGTH}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t.profileBioPlaceholder}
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
                {t.discoverableTitle}
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">
                {t.discoverableDesc}
              </span>
            </div>
          </label>

          {/* Blocked Contacts Section */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Ban className="w-3.5 h-3.5 text-red-500" />
              <span>
                {t.blockedContactsTitle} ({blockedContacts.length})
              </span>
            </div>
            {blockedContacts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 px-1">
                {t.noBlockedContacts}
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-36 overflow-y-auto">
                {blockedContacts.map((entry) => (
                  <div
                    key={entry.blockedUid}
                    className="px-3 py-2 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={entry.displayName} photoURL={entry.photoURL} size="sm" />
                      <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                        {entry.displayName}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={unblockingUid === entry.blockedUid}
                      onClick={() => void handleUnblock(entry.blockedUid)}
                      className="px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {t.unblockContact}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
          )}

          {savedNotice && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {t.profileSaved}
            </p>
          )}

          <div className="pt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[40px] inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.signOut}</span>
            </button>

            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-3.5 sm:px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                {t.close}
              </button>
              <button
                type="submit"
                disabled={isSaving || !displayName.trim()}
                className="min-h-[40px] px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSaving ? t.saving : t.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
