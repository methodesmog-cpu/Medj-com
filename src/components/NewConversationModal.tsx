import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Check, MessageSquarePlus, Phone, Search, UserPlus, Users, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getCandidatePhoneHashes,
  normalizePhoneDigits,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import { findDirectoryProfilesByPhone } from '../services/messagingService';
import type { Conversation, DirectoryProfile } from '../types/messaging';
import { Avatar } from './Avatar';

interface NewConversationModalProps {
  currentUid: string;
  directory: DirectoryProfile[];
  blockedUids: Set<string>;
  existingConversations: Conversation[];
  onStartDirect: (target: DirectoryProfile) => Promise<void>;
  onCreateGroup: (title: string, memberUids: string[]) => Promise<void>;
  onClose: () => void;
}

export function NewConversationModal({
  currentUid,
  directory,
  blockedUids,
  onStartDirect,
  onCreateGroup,
  onClose,
}: NewConversationModalProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPhoneHashes, setSearchPhoneHashes] = useState<string[]>([]);

  const [phoneLookupInput, setPhoneLookupInput] = useState('');
  const [phoneLookupResults, setPhoneLookupResults] = useState<DirectoryProfile[] | null>(null);
  const [phoneLookupError, setPhoneLookupError] = useState<string | null>(null);
  const [isSearchingPhone, setIsSearchingPhone] = useState(false);

  const [groupTitle, setGroupTitle] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [extraProfiles, setExtraProfiles] = useState<DirectoryProfile[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const digits = normalizePhoneDigits(searchQuery);
    if (digits.length >= 6) {
      void getCandidatePhoneHashes(searchQuery).then((hashes) => {
        if (active) setSearchPhoneHashes(hashes);
      });
    } else {
      setSearchPhoneHashes([]);
    }
    return () => {
      active = false;
    };
  }, [searchQuery]);

  const combinedDirectory = useMemo(() => {
    const map = new Map<string, DirectoryProfile>();
    for (const p of directory) map.set(p.uid, p);
    for (const p of extraProfiles) {
      if (!map.has(p.uid)) map.set(p.uid, p);
    }
    return Array.from(map.values());
  }, [directory, extraProfiles]);

  const otherUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedDirectory.filter((p) => {
      if (p.uid === currentUid) return false;
      if (!q) return true;
      const matchesText =
        p.displayName.toLowerCase().includes(q) ||
        (p.bio ?? '').toLowerCase().includes(q);
      const matchesPhone = Boolean(
        p.phoneHash && searchPhoneHashes.length > 0 && searchPhoneHashes.includes(p.phoneHash)
      );
      return matchesText || matchesPhone;
    });
  }, [combinedDirectory, currentUid, searchQuery, searchPhoneHashes]);

  const selfProfile = useMemo(
    () => directory.find((p) => p.uid === currentUid),
    [directory, currentUid]
  );

  const handlePhoneLookup = async () => {
    setPhoneLookupError(null);
    const digits = normalizePhoneDigits(phoneLookupInput);
    if (digits.length < 6) {
      setPhoneLookupResults(null);
      setPhoneLookupError(t.phoneInvalidHint);
      return;
    }

    setIsSearchingPhone(true);
    try {
      const matches = await findDirectoryProfilesByPhone(phoneLookupInput);
      const filtered = matches.filter((p) => p.uid !== currentUid);
      setPhoneLookupResults(filtered);
      if (filtered.length > 0) {
        setExtraProfiles((prev) => {
          const seen = new Set(prev.map((x) => x.uid));
          const additions = filtered.filter((x) => !seen.has(x.uid));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }
    } finally {
      setIsSearchingPhone(false);
    }
  };

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (prev.length >= VALIDATION_CONSTANTS.PARTICIPANTS_MAX - 1) return prev;
      return [...prev, uid];
    });
  };

  const handleSelectDirect = async (target: DirectoryProfile) => {
    setIsSubmitting(true);
    try {
      await onStartDirect(target);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupTitle.trim()) return;
    setIsSubmitting(true);
    try {
      await onCreateGroup(groupTitle, selectedUids);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-conv-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[90dvh]">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2 id="new-conv-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {t.newConversation}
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

        {/* Mode Tabs */}
        <div className="px-4 sm:px-5 pt-3.5 sm:pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'direct'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>{t.modeDirect}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('group')}
              className={`inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'group'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{t.modeGroup}</span>
            </button>
          </div>
        </div>

        {/* Add Recipient by Phone Number Panel */}
        <div className="px-4 sm:px-5 pt-3.5 shrink-0">
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-900/60 space-y-2">
            <label
              htmlFor="add-by-phone-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950 dark:text-indigo-200"
            >
              <UserPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t.addByPhoneTitle}</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Phone className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="add-by-phone-input"
                  type="tel"
                  dir="ltr"
                  value={phoneLookupInput}
                  onChange={(e) => {
                    setPhoneLookupInput(e.target.value);
                    setPhoneLookupError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handlePhoneLookup();
                    }
                  }}
                  placeholder={t.addByPhonePlaceholder}
                  className="w-full ps-8 pe-3 py-2 text-xs sm:text-sm font-mono-tabular bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={isSearchingPhone}
                onClick={() => void handlePhoneLookup()}
                className="min-h-[38px] px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSearchingPhone ? t.searchingPhone : t.addByPhoneBtn}
              </button>
            </div>

            {phoneLookupError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">{phoneLookupError}</p>
            )}

            {phoneLookupResults !== null && phoneLookupResults.length === 0 && !phoneLookupError && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.phoneNotRegistered}</p>
            )}

            {phoneLookupResults && phoneLookupResults.length > 0 && (
              <div className="divide-y divide-indigo-100 dark:divide-indigo-900/50 bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-800/70 rounded-lg overflow-hidden">
                {phoneLookupResults.map((match) => {
                  const isBlocked = blockedUids.has(match.uid);
                  const isSelected = selectedUids.includes(match.uid);
                  return (
                    <div
                      key={match.uid}
                      className="px-3 py-2.5 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={match.displayName} photoURL={match.photoURL} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {match.displayName}
                            </p>
                            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                              · {t.phoneFound}
                            </span>
                            {isBlocked && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 shrink-0">
                                <Ban className="w-3 h-3" />
                                <span>{t.contactBlockedBadge}</span>
                              </span>
                            )}
                          </div>
                          {match.bio && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {match.bio}
                            </p>
                          )}
                        </div>
                      </div>

                      {mode === 'direct' ? (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSelectDirect(match)}
                          className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.writeBtn}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleMember(match.uid)}
                          className={`min-h-[34px] px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-600 text-white'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          {isSelected ? t.done : t.add}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {mode === 'direct' ? (
          <div className="p-4 sm:p-5 flex-1 flex flex-col min-h-0 space-y-3.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchContactPlaceholder}
                className="w-full ps-9 pe-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {selfProfile && !searchQuery.trim() && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSelectDirect(selfProfile)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-start cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={selfProfile.displayName}
                      photoURL={selfProfile.photoURL}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {t.personalNotes}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {t.personalNotesDesc}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
                    {t.openBtn}
                  </span>
                </button>
              )}

              {otherUsers.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.noOtherMembers}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.noOtherMembersHint}
                  </p>
                </div>
              ) : (
                otherUsers.map((person) => {
                  const matchedByPhone = Boolean(
                    person.phoneHash &&
                      searchPhoneHashes.length > 0 &&
                      searchPhoneHashes.includes(person.phoneHash)
                  );
                  const isBlocked = blockedUids.has(person.uid);
                  return (
                    <button
                      key={person.uid}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleSelectDirect(person)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-start cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={person.displayName} photoURL={person.photoURL} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {person.displayName}
                            </p>
                            {person.hasPhone && (
                              <span
                                title={t.phoneFound}
                                className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0"
                              >
                                <Phone className="w-3 h-3" />
                                {matchedByPhone && <span>{t.phoneFound}</span>}
                              </span>
                            )}
                            {isBlocked && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 shrink-0">
                                <Ban className="w-3 h-3" />
                                <span>{t.contactBlockedBadge}</span>
                              </span>
                            )}
                          </div>
                          {person.bio && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {person.bio}
                            </p>
                          )}
                        </div>
                      </div>
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
                        {t.writeBtn}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateGroup(e)} className="p-4 sm:p-5 flex-1 flex flex-col min-h-0 space-y-3.5">
            <div className="space-y-1.5">
              <label htmlFor="group-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.groupNameLabel}
              </label>
              <input
                id="group-title"
                type="text"
                required
                maxLength={VALIDATION_CONSTANTS.TITLE_MAX_LENGTH}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder={t.groupNamePlaceholder}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex-1 flex flex-col min-h-0 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {t.participantsCount} ({selectedUids.length + 1}/{VALIDATION_CONSTANTS.PARTICIPANTS_MAX})
                </span>
                <span>{t.includedAuto}</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {otherUsers.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t.groupEmptyHint}
                  </div>
                ) : (
                  otherUsers.map((person) => {
                    const isSelected = selectedUids.includes(person.uid);
                    return (
                      <button
                        key={person.uid}
                        type="button"
                        onClick={() => toggleMember(person.uid)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-start cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={person.displayName} photoURL={person.photoURL} size="sm" />
                          <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {person.displayName}
                          </span>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                            isSelected
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !groupTitle.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting ? t.creatingGroup : t.createGroupBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
