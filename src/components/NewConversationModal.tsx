import React, { useEffect, useMemo, useState } from 'react';
import { Check, MessageSquarePlus, Phone, Search, Users, X } from 'lucide-react';
import { hashPhoneNumber, normalizePhoneDigits, VALIDATION_CONSTANTS } from '../lib/validation';
import type { Conversation, DirectoryProfile } from '../types/messaging';
import { Avatar } from './Avatar';

interface NewConversationModalProps {
  currentUid: string;
  directory: DirectoryProfile[];
  existingConversations: Conversation[];
  onStartDirect: (target: DirectoryProfile) => Promise<void>;
  onCreateGroup: (title: string, memberUids: string[]) => Promise<void>;
  onClose: () => void;
}

export function NewConversationModal({
  currentUid,
  directory,
  onStartDirect,
  onCreateGroup,
  onClose,
}: NewConversationModalProps) {
  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPhoneHash, setSearchPhoneHash] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const digits = normalizePhoneDigits(searchQuery);
    if (digits.length >= 6) {
      void hashPhoneNumber(searchQuery).then((h) => {
        if (active) setSearchPhoneHash(h);
      });
    } else {
      setSearchPhoneHash('');
    }
    return () => {
      active = false;
    };
  }, [searchQuery]);

  const otherUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return directory.filter((p) => {
      if (p.uid === currentUid) return false;
      if (!q) return true;
      const matchesText =
        p.displayName.toLowerCase().includes(q) ||
        (p.bio ?? '').toLowerCase().includes(q);
      const matchesPhone = Boolean(searchPhoneHash && p.phoneHash && p.phoneHash === searchPhoneHash);
      return matchesText || matchesPhone;
    });
  }, [directory, currentUid, searchQuery, searchPhoneHash]);

  const selfProfile = useMemo(
    () => directory.find((p) => p.uid === currentUid),
    [directory, currentUid]
  );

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
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-conv-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 id="new-conv-title" className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Nouvelle conversation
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

        {/* Mode Tabs */}
        <div className="px-5 pt-4">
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
              <span>Discussion directe</span>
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
              <span>Salon de groupe</span>
            </button>
          </div>
        </div>

        {mode === 'direct' ? (
          <div className="p-5 flex-1 flex flex-col min-h-0 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par nom ou numéro de téléphone..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {selfProfile && !searchQuery.trim() && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSelectDirect(selfProfile)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={selfProfile.displayName}
                      photoURL={selfProfile.photoURL}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        Notes personnelles
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Espace privé pour vos mémos et fichiers
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap shrink-0">
                    Ouvrir
                  </span>
                </button>
              )}

              {otherUsers.length === 0 ? (
                <div className="p-6 text-center space-y-1">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Aucun autre membre trouvé
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dès qu&apos;un autre utilisateur se connecte avec son compte Google (ou enregistre ce numéro), il apparaîtra ici.
                  </p>
                </div>
              ) : (
                otherUsers.map((person) => {
                  const matchedByPhone = Boolean(
                    searchPhoneHash && person.phoneHash && person.phoneHash === searchPhoneHash
                  );
                  return (
                    <button
                      key={person.uid}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleSelectDirect(person)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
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
                                title="Numéro de téléphone enregistré"
                                className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0"
                              >
                                <Phone className="w-3 h-3" />
                                {matchedByPhone && <span>Numéro trouvé</span>}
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
                        Écrire
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateGroup(e)} className="p-5 flex-1 flex flex-col min-h-0 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="group-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Nom du salon
              </label>
              <input
                id="group-title"
                type="text"
                required
                maxLength={VALIDATION_CONSTANTS.TITLE_MAX_LENGTH}
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="Ex. Projet Architecture, Équipe Design..."
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex-1 flex flex-col min-h-0 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Participants ({selectedUids.length + 1}/{VALIDATION_CONSTANTS.PARTICIPANTS_MAX})
                </span>
                <span>Vous êtes inclus automatiquement</span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {otherUsers.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Vous pouvez créer ce salon maintenant et ajouter des membres ultérieurement.
                  </div>
                ) : (
                  otherUsers.map((person) => {
                    const isSelected = selectedUids.includes(person.uid);
                    return (
                      <button
                        key={person.uid}
                        type="button"
                        onClick={() => toggleMember(person.uid)}
                        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left cursor-pointer"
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
                Annuler
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !groupTitle.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Création...' : 'Créer le salon'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
