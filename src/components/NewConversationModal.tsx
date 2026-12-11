import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Mail,
  MessageSquarePlus,
  Pencil,
  Phone,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getCandidatePhoneHashes,
  hashEmailAddress,
  isValidEmailLookup,
  normalizePhoneDigits,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import {
  findDirectoryProfilesByEmail,
  findDirectoryProfilesByPhone,
} from '../services/messagingService';
import type { Conversation, DirectoryProfile, UserContact } from '../types/messaging';
import { Avatar } from './Avatar';

interface NewConversationModalProps {
  currentUid: string;
  directory: DirectoryProfile[];
  userContacts: UserContact[];
  blockedUids: Set<string>;
  existingConversations: Conversation[];
  onStartDirect: (target: DirectoryProfile) => Promise<void>;
  onCreateGroup: (title: string, memberUids: string[]) => Promise<void>;
  onBlockContact: (target: { uid: string; displayName: string; photoURL?: string }) => Promise<void>;
  onUnblockContact: (blockedUid: string) => Promise<void>;
  onSaveContact: (input: {
    contactUid: string;
    displayName: string;
    phone?: string;
    email?: string;
    added: boolean;
    hidden: boolean;
  }) => Promise<void>;
  onDeleteContact: (target: {
    uid: string;
    displayName: string;
    phone?: string;
    email?: string;
  }) => Promise<void>;
  onClose: () => void;
}

export function NewConversationModal({
  currentUid,
  directory,
  userContacts,
  blockedUids,
  onStartDirect,
  onCreateGroup,
  onBlockContact,
  onUnblockContact,
  onSaveContact,
  onDeleteContact,
  onClose,
}: NewConversationModalProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [contactFilter, setContactFilter] = useState<'all' | 'added'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPhoneHashes, setSearchPhoneHashes] = useState<string[]>([]);
  const [searchEmailHash, setSearchEmailHash] = useState('');

  // Phone lookup state
  const [phoneLookupInput, setPhoneLookupInput] = useState('');
  const [phoneLookupResults, setPhoneLookupResults] = useState<DirectoryProfile[] | null>(null);
  const [phoneLookupError, setPhoneLookupError] = useState<string | null>(null);
  const [isSearchingPhone, setIsSearchingPhone] = useState(false);

  // Email lookup state (directly below phone lookup)
  const [emailLookupInput, setEmailLookupInput] = useState('');
  const [emailLookupResults, setEmailLookupResults] = useState<DirectoryProfile[] | null>(null);
  const [emailLookupError, setEmailLookupError] = useState<string | null>(null);
  const [isSearchingEmail, setIsSearchingEmail] = useState(false);

  // Contact edit / delete / busy state
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [groupTitle, setGroupTitle] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [extraProfiles, setExtraProfiles] = useState<DirectoryProfile[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Live search hashing for phone numbers & email addresses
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

    if (isValidEmailLookup(searchQuery)) {
      void hashEmailAddress(searchQuery).then((hash) => {
        if (active) setSearchEmailHash(hash);
      });
    } else {
      setSearchEmailHash('');
    }
    return () => {
      active = false;
    };
  }, [searchQuery]);

  const userContactsMap = useMemo(() => {
    const map = new Map<string, UserContact>();
    for (const c of userContacts) {
      map.set(c.contactUid, c);
    }
    return map;
  }, [userContacts]);

  const combinedDirectory = useMemo(() => {
    const map = new Map<string, DirectoryProfile>();
    for (const p of directory) map.set(p.uid, p);
    for (const p of extraProfiles) {
      if (!map.has(p.uid)) map.set(p.uid, p);
    }
    // Ensure saved non-hidden contacts remain accessible even if beyond initial directory limit
    for (const c of userContacts) {
      if (!c.hidden && !map.has(c.contactUid)) {
        map.set(c.contactUid, {
          uid: c.contactUid,
          displayName: c.displayName,
          isDiscoverable: true,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        });
      }
    }
    return Array.from(map.values());
  }, [directory, extraProfiles, userContacts]);

  const addedContactsCount = useMemo(() => {
    let count = 0;
    for (const p of combinedDirectory) {
      if (p.uid === currentUid) continue;
      const saved = userContactsMap.get(p.uid);
      if (saved?.added && !saved.hidden) count += 1;
    }
    return count;
  }, [combinedDirectory, currentUid, userContactsMap]);

  const otherUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhoneDigits(searchQuery);

    return combinedDirectory
      .filter((p) => {
        if (p.uid === currentUid) return false;
        const saved = userContactsMap.get(p.uid);
        if (saved?.hidden) return false;
        if (contactFilter === 'added' && !saved?.added) return false;

        if (!q) return true;
        const effectiveName = (saved?.displayName || p.displayName).toLowerCase();
        const savedPhoneDigits = saved?.phone ? normalizePhoneDigits(saved.phone) : '';

        const matchesText =
          effectiveName.includes(q) ||
          p.displayName.toLowerCase().includes(q) ||
          (p.bio ?? '').toLowerCase().includes(q) ||
          (saved?.phone ?? '').toLowerCase().includes(q) ||
          (saved?.email ?? '').toLowerCase().includes(q) ||
          (qDigits.length >= 3 && savedPhoneDigits.includes(qDigits));

        const matchesPhone = Boolean(
          p.phoneHash && searchPhoneHashes.length > 0 && searchPhoneHashes.includes(p.phoneHash)
        );
        const matchesEmail = Boolean(
          p.emailHash && searchEmailHash && p.emailHash === searchEmailHash
        );
        return matchesText || matchesPhone || matchesEmail;
      })
      .sort((a, b) => {
        const savedA = userContactsMap.get(a.uid);
        const savedB = userContactsMap.get(b.uid);
        if (Boolean(savedA?.added) !== Boolean(savedB?.added)) {
          return savedA?.added ? -1 : 1;
        }
        const nameA = savedA?.displayName || a.displayName;
        const nameB = savedB?.displayName || b.displayName;
        return nameA.localeCompare(nameB, 'fr');
      });
  }, [
    combinedDirectory,
    currentUid,
    userContactsMap,
    contactFilter,
    searchQuery,
    searchPhoneHashes,
    searchEmailHash,
  ]);

  const selfProfile = useMemo(
    () => directory.find((p) => p.uid === currentUid),
    [directory, currentUid]
  );

  const mergeExtraProfiles = (matches: DirectoryProfile[]) => {
    if (matches.length === 0) return;
    setExtraProfiles((prev) => {
      const seen = new Set(prev.map((x) => x.uid));
      const additions = matches.filter((x) => !seen.has(x.uid));
      return additions.length > 0 ? [...prev, ...additions] : prev;
    });
  };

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
      mergeExtraProfiles(filtered);
    } catch (err) {
      setPhoneLookupError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSearchingPhone(false);
    }
  };

  const handleEmailLookup = async () => {
    setEmailLookupError(null);
    if (!isValidEmailLookup(emailLookupInput)) {
      setEmailLookupResults(null);
      setEmailLookupError(t.emailInvalidHint);
      return;
    }

    setIsSearchingEmail(true);
    try {
      const matches = await findDirectoryProfilesByEmail(emailLookupInput);
      const filtered = matches.filter((p) => p.uid !== currentUid);
      setEmailLookupResults(filtered);
      mergeExtraProfiles(filtered);
    } catch (err) {
      setEmailLookupError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSearchingEmail(false);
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
    const saved = userContactsMap.get(target.uid);
    const effectiveTarget = saved?.displayName
      ? { ...target, displayName: saved.displayName }
      : target;
    setIsSubmitting(true);
    try {
      await onStartDirect(effectiveTarget);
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

  const openEditForContact = (
    person: DirectoryProfile,
    prefillPhone?: string,
    prefillEmail?: string
  ) => {
    const saved = userContactsMap.get(person.uid);
    setConfirmDeleteUid(null);
    setActionError(null);
    setEditingUid(person.uid);
    setEditName(saved?.displayName || person.displayName);
    setEditPhone(saved?.phone ?? prefillPhone ?? '');
    setEditEmail(saved?.email ?? prefillEmail ?? '');
  };

  const handleSaveEdit = async (person: DirectoryProfile) => {
    const cleanName = editName.trim() || person.displayName;
    setBusyUid(person.uid);
    setActionError(null);
    try {
      await onSaveContact({
        contactUid: person.uid,
        displayName: cleanName,
        phone: editPhone.trim(),
        email: editEmail.trim(),
        added: true,
        hidden: false,
      });
      setEditingUid(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleQuickAddContact = async (
    person: DirectoryProfile,
    prefillPhone?: string,
    prefillEmail?: string
  ) => {
    const saved = userContactsMap.get(person.uid);
    setBusyUid(person.uid);
    setActionError(null);
    try {
      await onSaveContact({
        contactUid: person.uid,
        displayName: saved?.displayName || person.displayName,
        phone: saved?.phone || prefillPhone || '',
        email: saved?.email || prefillEmail || '',
        added: true,
        hidden: false,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleBlock = async (person: DirectoryProfile, displayName: string) => {
    const isBlocked = blockedUids.has(person.uid);
    setBusyUid(person.uid);
    setActionError(null);
    try {
      if (isBlocked) {
        await onUnblockContact(person.uid);
      } else {
        await onBlockContact({
          uid: person.uid,
          displayName,
          photoURL: person.photoURL,
        });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmDelete = async (person: DirectoryProfile, displayName: string) => {
    const saved = userContactsMap.get(person.uid);
    setBusyUid(person.uid);
    setActionError(null);
    try {
      await onDeleteContact({
        uid: person.uid,
        displayName,
        phone: saved?.phone,
        email: saved?.email,
      });
      setConfirmDeleteUid(null);
      setEditingUid((prev) => (prev === person.uid ? null : prev));
      setPhoneLookupResults((prev) => (prev ? prev.filter((x) => x.uid !== person.uid) : prev));
      setEmailLookupResults((prev) => (prev ? prev.filter((x) => x.uid !== person.uid) : prev));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyUid(null);
    }
  };

  const renderLookupMatchCard = (
    match: DirectoryProfile,
    matchBadgeLabel: string,
    prefillPhone?: string,
    prefillEmail?: string
  ) => {
    const saved = userContactsMap.get(match.uid);
    const effectiveName = saved?.displayName || match.displayName;
    const isAdded = Boolean(saved?.added && !saved.hidden);
    const isBlocked = blockedUids.has(match.uid);
    const isSelected = selectedUids.includes(match.uid);
    const isBusy = busyUid === match.uid;

    return (
      <div key={match.uid} className="px-3 py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar name={effectiveName} photoURL={match.photoURL} size="sm" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {effectiveName}
                </p>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                  · {matchBadgeLabel}
                </span>
                {isAdded && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/70 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                    <Check className="w-2.5 h-2.5" />
                    <span>{t.addedBadge}</span>
                  </span>
                )}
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

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {!isAdded && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleQuickAddContact(match, prefillPhone, prefillEmail)}
              className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3 h-3" />
              <span>{t.addToContactsBtn}</span>
            </button>
          )}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => openEditForContact(match, prefillPhone, prefillEmail)}
            className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            <span>{t.modifyContactBtn}</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleToggleBlock(match, effectiveName)}
            className={`min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
              isBlocked
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
            }`}
          >
            {isBlocked ? <ShieldCheck className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
            <span>{isBlocked ? t.unblockShort : t.blockShort}</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirmDelete(match, effectiveName)}
            className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-100 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>{t.delete}</span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-conv-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col max-h-[92dvh]">
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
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
        <div className="px-4 sm:px-5 pt-3 pb-1 shrink-0">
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

        {/* Scrollable Content Area */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
          {/* 1. Add Recipient by Phone Number */}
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
                {phoneLookupResults.map((match) =>
                  renderLookupMatchCard(match, t.phoneFound, phoneLookupInput.trim(), undefined)
                )}
              </div>
            )}
          </div>

          {/* 2. Add Recipient by Email (directly below Phone lookup) */}
          <div className="p-3 rounded-xl bg-blue-50/65 dark:bg-slate-800/45 border border-blue-200/70 dark:border-slate-700/80 space-y-2">
            <label
              htmlFor="add-by-email-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t.addByEmailTitle}</span>
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Mail className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="add-by-email-input"
                  type="email"
                  dir="ltr"
                  value={emailLookupInput}
                  onChange={(e) => {
                    setEmailLookupInput(e.target.value);
                    setEmailLookupError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleEmailLookup();
                    }
                  }}
                  placeholder={t.addByEmailPlaceholder}
                  className="w-full ps-8 pe-3 py-2 text-xs sm:text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={isSearchingEmail}
                onClick={() => void handleEmailLookup()}
                className="min-h-[38px] px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSearchingEmail ? t.searchingPhone : t.addByPhoneBtn}
              </button>
            </div>

            {emailLookupError && (
              <p className="text-xs text-amber-700 dark:text-amber-300">{emailLookupError}</p>
            )}

            {emailLookupResults !== null && emailLookupResults.length === 0 && !emailLookupError && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{t.emailNotRegistered}</p>
            )}

            {emailLookupResults && emailLookupResults.length > 0 && (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                {emailLookupResults.map((match) =>
                  renderLookupMatchCard(
                    match,
                    t.emailFound,
                    undefined,
                    emailLookupInput.trim().toLowerCase()
                  )
                )}
              </div>
            )}
          </div>

          {actionError && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label={t.close}
                className="p-0.5 text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Shared Search + All / Added Contact Filter */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchContactExtendedPlaceholder}
                className="w-full ps-9 pe-8 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={t.clearSearch}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute end-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              <button
                type="button"
                onClick={() => setContactFilter('all')}
                className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  contactFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.filterAllContacts}
              </button>
              <button
                type="button"
                onClick={() => setContactFilter('added')}
                className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  contactFilter === 'added'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.filterAddedContacts} ({addedContactsCount})
              </button>
            </div>
          </div>

          {mode === 'direct' ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {selfProfile && !searchQuery.trim() && contactFilter === 'all' && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSelectDirect(selfProfile)}
                  className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-start cursor-pointer"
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
                  <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
                    {t.openBtn}
                  </span>
                </button>
              )}

              {otherUsers.length === 0 ? (
                <div className="p-6 text-center space-y-1.5">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {t.noOtherMembers}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {contactFilter === 'added' && !searchQuery.trim()
                      ? t.noAddedContactsHint
                      : t.noOtherMembersHint}
                  </p>
                </div>
              ) : (
                otherUsers.map((person) => {
                  const saved = userContactsMap.get(person.uid);
                  const effectiveName = saved?.displayName || person.displayName;
                  const isRenamed = Boolean(
                    saved?.displayName && saved.displayName !== person.displayName
                  );
                  const isAdded = Boolean(saved?.added && !saved.hidden);
                  const isBlocked = blockedUids.has(person.uid);
                  const isEditing = editingUid === person.uid;
                  const isConfirmDelete = confirmDeleteUid === person.uid;
                  const isBusy = busyUid === person.uid;

                  const matchedByPhone = Boolean(
                    person.phoneHash &&
                      searchPhoneHashes.length > 0 &&
                      searchPhoneHashes.includes(person.phoneHash)
                  );
                  const matchedByEmail = Boolean(
                    person.emailHash && searchEmailHash && person.emailHash === searchEmailHash
                  );

                  return (
                    <div
                      key={person.uid}
                      className="px-3.5 sm:px-4 py-3 space-y-2.5 bg-white dark:bg-slate-900 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <button
                          type="button"
                          disabled={isSubmitting || isEditing}
                          onClick={() => void handleSelectDirect(person)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-start cursor-pointer disabled:cursor-default"
                        >
                          <Avatar name={effectiveName} photoURL={person.photoURL} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {effectiveName}
                              </p>
                              {isAdded && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/70 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                                  <Check className="w-2.5 h-2.5" />
                                  <span>{t.addedBadge}</span>
                                </span>
                              )}
                              {person.hasPhone && (
                                <span
                                  title={t.phoneFound}
                                  className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0"
                                >
                                  <Phone className="w-3 h-3" />
                                  {matchedByPhone && <span>{t.phoneFound}</span>}
                                </span>
                              )}
                              {matchedByEmail && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                                  <Mail className="w-3 h-3" />
                                  <span>{t.emailFound}</span>
                                </span>
                              )}
                              {isBlocked && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 shrink-0">
                                  <Ban className="w-3 h-3" />
                                  <span>{t.contactBlockedBadge}</span>
                                </span>
                              )}
                            </div>

                            {isRenamed && (
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                                {person.displayName}
                              </p>
                            )}
                            {(saved?.phone || saved?.email) && (
                              <p
                                className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tabular"
                                dir="ltr"
                              >
                                {[saved.phone, saved.email].filter(Boolean).join(' · ')}
                              </p>
                            )}
                            {person.bio && !saved?.phone && !saved?.email && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {person.bio}
                              </p>
                            )}
                          </div>
                        </button>

                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSelectDirect(person)}
                          className="min-h-[32px] px-2.5 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.writeBtn}
                        </button>
                      </div>

                      {/* Inline Action Bar: Add / Edit / Block-Unblock / Delete */}
                      {!isEditing && !isConfirmDelete && (
                        <div className="flex flex-wrap items-center gap-1.5 ps-[52px]">
                          {!isAdded && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleQuickAddContact(person)}
                              className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors cursor-pointer"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>{t.addToContactsBtn}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditForContact(person)}
                            className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>{t.modifyContactBtn}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleBlock(person, effectiveName)}
                            className={`min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                              isBlocked
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                            }`}
                          >
                            {isBlocked ? (
                              <ShieldCheck className="w-3 h-3" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            <span>{isBlocked ? t.unblockShort : t.blockShort}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setEditingUid(null);
                              setConfirmDeleteUid(person.uid);
                            }}
                            className="min-h-[28px] inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-100 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t.delete}</span>
                          </button>
                        </div>
                      )}

                      {/* Inline Edit / Modify Contact Form */}
                      {isEditing && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                          <input
                            type="text"
                            maxLength={VALIDATION_CONSTANTS.DISPLAY_NAME_MAX_LENGTH}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder={t.contactNamePlaceholder}
                            className="w-full px-2.5 py-1.5 text-xs sm:text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="tel"
                              dir="ltr"
                              maxLength={VALIDATION_CONSTANTS.PHONE_MAX_LENGTH}
                              value={editPhone}
                              onChange={(e) => setEditPhone(e.target.value)}
                              placeholder={t.contactPhoneOptionalPlaceholder}
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                            />
                            <input
                              type="email"
                              dir="ltr"
                              maxLength={VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH}
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder={t.contactEmailOptionalPlaceholder}
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-0.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingUid(null)}
                              className="min-h-[32px] px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || !editName.trim()}
                              onClick={() => void handleSaveEdit(person)}
                              className="min-h-[32px] px-3 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              {isBusy ? t.saving : t.save}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Inline Delete Contact Confirmation */}
                      {isConfirmDelete && (
                        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 space-y-2">
                          <p className="text-xs font-medium text-red-700 dark:text-red-300">
                            {t.confirmDeleteContact}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleConfirmDelete(person, effectiveName)}
                              className="flex-1 min-h-[32px] px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
                            >
                              {t.delete}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteUid(null)}
                              className="flex-1 min-h-[32px] px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleCreateGroup(e)} className="space-y-3">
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

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {t.participantsCount} ({selectedUids.length + 1}/{VALIDATION_CONSTANTS.PARTICIPANTS_MAX})
                  </span>
                  <span>{t.includedAuto}</span>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {otherUsers.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t.groupEmptyHint}
                    </div>
                  ) : (
                    otherUsers.map((person) => {
                      const saved = userContactsMap.get(person.uid);
                      const effectiveName = saved?.displayName || person.displayName;
                      const isSelected = selectedUids.includes(person.uid);
                      return (
                        <button
                          key={person.uid}
                          type="button"
                          onClick={() => toggleMember(person.uid)}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-start cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={effectiveName} photoURL={person.photoURL} size="sm" />
                            <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {effectiveName}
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
    </div>
  );
}
