import React, { useMemo, useState } from 'react';
import { Check, Edit3, LogOut, Plus, Trash2, UserMinus, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { VALIDATION_CONSTANTS } from '../lib/validation';
import type { Conversation, DirectoryProfile } from '../types/messaging';
import { Avatar } from './Avatar';

interface ConversationInfoDrawerProps {
  conversation: Conversation;
  currentUid: string;
  directoryMap: Map<string, DirectoryProfile>;
  allDirectory: DirectoryProfile[];
  onRenameGroup: (title: string) => Promise<void>;
  onUpdateParticipants: (participantIds: string[]) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
  onDeleteConversation: () => Promise<void>;
  onClose: () => void;
}

export function ConversationInfoDrawer({
  conversation,
  currentUid,
  directoryMap,
  allDirectory,
  onRenameGroup,
  onUpdateParticipants,
  onLeaveGroup,
  onDeleteConversation,
  onClose,
}: ConversationInfoDrawerProps) {
  const { t } = useLanguage();
  const isCreator = conversation.createdBy === currentUid;
  const isGroup = conversation.type === 'group';

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState(conversation.title);
  const [showAddMember, setShowAddMember] = useState(false);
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
    setBusy(true);
    try {
      await onUpdateParticipants([...conversation.participantIds, uid]);
      setShowAddMember(false);
    } finally {
      setBusy(false);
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

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/40 backdrop-blur-xs xl:hidden"
      />
      <aside className="fixed inset-y-0 end-0 z-40 w-[88vw] max-w-xs xl:static xl:z-auto xl:w-80 border-s border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full shrink-0 shadow-2xl xl:shadow-none">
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
            {isGroup && isCreator && conversation.participantIds.length < VALIDATION_CONSTANTS.PARTICIPANTS_MAX && (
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
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto bg-slate-50 dark:bg-slate-950">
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
          )}

          <ul className="space-y-2">
            {conversation.participantIds.map((uid) => {
              const member = directoryMap.get(uid);
              const name = member?.displayName ?? (uid === currentUid ? t.you : t.memberFallback);
              const isOwner = uid === conversation.createdBy;
              return (
                <li
                  key={uid}
                  className="flex items-center justify-between gap-2.5 py-1"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={name} photoURL={member?.photoURL} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {name}
                        {uid === currentUid ? ` ${t.youLower}` : ''}
                      </p>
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

        {isCreator && !confirmDelete && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.deleteConversation}</span>
          </button>
        )}

        {isCreator && confirmDelete && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-2.5">
            <p className="text-xs text-red-700 dark:text-red-300">
              {t.confirmDeleteConversation}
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
