import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Edit3,
  LogOut,
  Phone,
  Plus,
  ShieldCheck,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizePhoneDigits, VALIDATION_CONSTANTS } from '../lib/validation';
import { findDirectoryProfilesByPhone } from '../services/messagingService';
import type { Conversation, DirectoryProfile } from '../types/messaging';
import { Avatar } from './Avatar';

interface ConversationInfoDrawerProps {
  conversation: Conversation;
  currentUid: string;
  directoryMap: Map<string, DirectoryProfile>;
  allDirectory: DirectoryProfile[];
  blockedUids: Set<string>;
  onBlockContact: (target: { uid: string; displayName: string; photoURL?: string }) => Promise<void>;
  onUnblockContact: (blockedUid: string) => Promise<void>;
  onRenameGroup: (title: string) => Promise<void>;
  onUpdateParticipants: (participantIds: string[]) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
  onDeleteConversation: () => Promise<void>;
  onOpenContactMenu?: (e: React.MouseEvent) => void;
  onClose: () => void;
}

export function ConversationInfoDrawer({
  conversation,
  currentUid,
  directoryMap,
  allDirectory,
  blockedUids,
  onBlockContact,
  onUnblockContact,
  onRenameGroup,
  onUpdateParticipants,
  onLeaveGroup,
  onDeleteConversation,
  onOpenContactMenu,
  onClose,
}: ConversationInfoDrawerProps) {
  const { t } = useLanguage();
  const isCreator = conversation.createdBy === currentUid;
  const isGroup = conversation.type === 'group';
  const canDelete = isCreator || (!isGroup && conversation.participantIds.includes(currentUid));

  const directPeerUid = useMemo(() => {
    if (isGroup || conversation.participantIds.length !== 2) return null;
    return conversation.participantIds.find((id) => id !== currentUid) ?? null;
  }, [isGroup, conversation.participantIds, currentUid]);

  const directPeerProfile = directPeerUid ? directoryMap.get(directPeerUid) : undefined;
  const isPeerBlocked = Boolean(directPeerUid && blockedUids.has(directPeerUid));

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(conversation.title);
  const [showAddMember, setShowAddMember] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneStatus, setPhoneStatus] = useState<string | null>(null);
  const [searchingPhone, setSearchingPhone] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmBlockDelete, setConfirmBlockDelete] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const nonMembers = useMemo(() => {
    return allDirectory.filter((p) => !conversation.participantIds.includes(p.uid));
  }, [allDirectory, conversation.participantIds]);

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    setBusy(true);
    try {
      await onRenameGroup(titleInput);
      setIsEditingTitle(false);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (uid: string) => {
    if (conversation.participantIds.includes(uid)) return;
    setBusy(true);
    try {
      await onUpdateParticipants([...conversation.participantIds, uid]);
      setShowAddMember(false);
      setPhoneInput('');
      setPhoneStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMemberByPhone = async () => {
    setPhoneStatus(null);
    const digits = normalizePhoneDigits(phoneInput);
    if (digits.length < 6) {
      setPhoneStatus(t.phoneInvalidHint);
      return;
    }
    setSearchingPhone(true);
    try {
      const matches = await findDirectoryProfilesByPhone(phoneInput);
      const candidate = matches.find((p) => !conversation.participantIds.includes(p.uid));
      if (!candidate) {
        setPhoneStatus(matches.length > 0 ? t.allMembersJoined : t.phoneNotRegistered);
        return;
      }
      await handleAddMember(candidate.uid);
    } finally {
      setSearchingPhone(false);
    }
  };

  const handleRemoveMember = async (uid: string) => {
    if (uid === conversation.createdBy) return;
    setBusy(true);
    try {
      await onUpdateParticipants(conversation.participantIds.filter((id) => id !== uid));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmBlock = async () => {
    if (!directPeerUid) return;
    setBusy(true);
    try {
      await onBlockContact({
        uid: directPeerUid,
        displayName: directPeerProfile?.displayName ?? conversation.title,
        photoURL: directPeerProfile?.photoURL,
      });
      setConfirmBlock(false);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmBlockAndDelete = async () => {
    if (!directPeerUid) return;
    setBusy(true);
    try {
      await onBlockContact({
        uid: directPeerUid,
        displayName: directPeerProfile?.displayName ?? conversation.title,
        photoURL: directPeerProfile?.photoURL,
      });
      await onDeleteConversation();
      setConfirmBlockDelete(false);
    } finally {
      setBusy(false);
    }
  };

  const handleUnblock = async () => {
    if (!directPeerUid) return;
    setBusy(true);
    try {
      await onUnblockContact(directPeerUid);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs xl:hidden"
      />
      <aside
        onContextMenu={(e) => {
          if (!directPeerUid || !onOpenContactMenu) return;
          const target = e.target as HTMLElement;
          if (target.closest('input, textarea')) return;
          onOpenContactMenu(e);
        }}
        className="fixed inset-y-0 end-0 z-40 w-[88vw] max-w-xs xl:static xl:z-auto xl:w-80 border-s border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full shrink-0 shadow-2xl xl:shadow-none"
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {t.threadDetails}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isGroup ? t.roomNameLabel : t.chatTypeLabel}
              </span>
              {isGroup && isCreator && !isEditingTitle && (
                <button
                  type="button"
                  onClick={() => {
                    setTitleInput(conversation.title);
                    setIsEditingTitle(true);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{t.rename}</span>
                </button>
              )}
            </div>

            {isEditingTitle ? (
              <form onSubmit={(e) => void handleRenameSubmit(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_CONSTANTS.TITLE_MAX_LENGTH}
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={busy}
                  aria-label={t.confirm}
                  className="p-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(false)}
                  aria-label={t.cancel}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {isGroup
                  ? conversation.title
                  : conversation.participantIds.length === 1
                  ? t.personalNotes
                  : t.directChatLabel}
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t.participantsCount} ({conversation.participantIds.length})
              </span>
              {isGroup &&
                isCreator &&
                conversation.participantIds.length < VALIDATION_CONSTANTS.PARTICIPANTS_MAX && (
                  <button
                    type="button"
                    onClick={() => setShowAddMember((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.add}</span>
                  </button>
                )}
            </div>

            {showAddMember && (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50 dark:bg-slate-950 overflow-hidden">
                <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <Phone className="w-3 h-3 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="tel"
                        dir="ltr"
                        value={phoneInput}
                        onChange={(e) => {
                          setPhoneInput(e.target.value);
                          setPhoneStatus(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAddMemberByPhone();
                          }
                        }}
                        placeholder={t.addByPhonePlaceholder}
                        className="w-full ps-7 pe-2 py-1.5 text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={searchingPhone || busy}
                      onClick={() => void handleAddMemberByPhone()}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {searchingPhone ? t.searchingPhone : t.add}
                    </button>
                  </div>
                  {phoneStatus && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">{phoneStatus}</p>
                  )}
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto">
                  {nonMembers.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500 dark:text-slate-400">
                      {t.allMembersJoined}
                    </p>
                  ) : (
                    nonMembers.map((p) => (
                      <button
                        key={p.uid}
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAddMember(p.uid)}
                        className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-start cursor-pointer"
                      >
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {p.displayName}
                        </span>
                        <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            <ul className="space-y-2">
              {conversation.participantIds.map((uid) => {
                const member = directoryMap.get(uid);
                const name = member?.displayName ?? (uid === currentUid ? t.you : t.memberFallback);
                const isOwner = uid === conversation.createdBy;
                const isBlocked = uid !== currentUid && blockedUids.has(uid);
                return (
                  <li
                    key={uid}
                    onContextMenu={
                      uid !== currentUid && onOpenContactMenu
                        ? (e) => onOpenContactMenu(e)
                        : undefined
                    }
                    className="flex items-center justify-between gap-2.5 py-1 rounded-lg"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={name} photoURL={member?.photoURL} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {name}
                            {uid === currentUid ? ` ${t.youLower}` : ''}
                          </p>
                          {isBlocked && (
                            <span className="text-[11px] font-medium text-red-600 dark:text-red-400 shrink-0">
                              · {t.contactBlockedBadge}
                            </span>
                          )}
                        </div>
                        {isOwner && isGroup && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t.groupCreator}
                          </p>
                        )}
                      </div>
                    </div>
                    {isGroup && isCreator && !isOwner && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveMember(uid)}
                        title={t.removeFromGroup}
                        aria-label={t.removeFromGroup}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {/* Block / Unblock & Block+Delete for 1-on-1 direct chat */}
          {directPeerUid && (
            <>
              {isPeerBlocked ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUnblock()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/50 rounded-lg transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t.unblockContact}</span>
                </button>
              ) : !confirmBlock ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmBlock(true);
                    setConfirmBlockDelete(false);
                    setConfirmDelete(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-lg transition-colors cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>{t.blockContact}</span>
                </button>
              ) : (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 space-y-2.5">
                  <p className="text-xs text-amber-800 dark:text-amber-200">
                    {t.confirmBlockContact}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmBlock(false)}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmBlock()}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-md cursor-pointer"
                    >
                      {t.blockShort}
                    </button>
                  </div>
                </div>
              )}

              {!isPeerBlocked && canDelete && !confirmBlockDelete && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmBlockDelete(true);
                    setConfirmBlock(false);
                    setConfirmDelete(false);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-red-700 dark:text-red-300 bg-red-50/70 dark:bg-red-950/25 border border-red-200/80 dark:border-red-900/60 hover:bg-red-100/80 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>{t.blockAndDeleteBtn}</span>
                </button>
              )}

              {confirmBlockDelete && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-2.5">
                  <p className="text-xs text-red-700 dark:text-red-300">
                    {t.confirmBlockAndDelete}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmBlockDelete(false)}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleConfirmBlockAndDelete()}
                      className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                    >
                      {t.confirm}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {isGroup && !isCreator && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onLeaveGroup()}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.leaveGroup}</span>
            </button>
          )}

          {canDelete && !confirmDelete && (
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(true);
                setConfirmBlock(false);
                setConfirmBlockDelete(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{directPeerUid ? t.deleteContactBtn : t.deleteConversation}</span>
            </button>
          )}

          {canDelete && confirmDelete && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-2.5">
              <p className="text-xs text-red-700 dark:text-red-300">
                {directPeerUid ? t.confirmDeleteContact : t.confirmDeleteConversation}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onDeleteConversation()}
                  className="flex-1 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
                >
                  {t.delete}
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
