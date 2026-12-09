import React, { useState } from 'react';
import { Check, Pencil, Reply, Smile, Trash2, X } from 'lucide-react';
import { ALLOWED_EMOJIS, VALIDATION_CONSTANTS } from '../lib/validation';
import type { AllowedEmoji, DirectoryProfile, Message } from '../types/messaging';
import { Avatar } from './Avatar';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  senderProfile?: DirectoryProfile;
  showHeader: boolean;
  currentUid: string;
  onReply: (message: Message) => void;
  onEdit: (messageId: string, newText: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: AllowedEmoji) => Promise<void>;
}

function formatTime(message: Message): string {
  const date = message.createdAt?.toDate?.();
  if (!date) return '··:··';
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function MessageBubble({
  message,
  isOwn,
  senderProfile,
  showHeader,
  currentUid,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
}: MessageBubbleProps) {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.text);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editText.trim();
    if (!trimmed || trimmed === message.text) {
      setIsEditing(false);
      return;
    }
    setIsSaving(true);
    try {
      await onEdit(message.id, trimmed);
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const reactionEntries = ALLOWED_EMOJIS.filter(
    (emoji) => (message.reactions?.[emoji]?.length ?? 0) > 0
  );

  return (
    <div
      className={`group flex gap-3 ${isOwn ? 'justify-end' : 'justify-start'} ${
        showHeader ? 'mt-4' : 'mt-1'
      }`}
    >
      {!isOwn && (
        <div className="w-8 shrink-0">
          {showHeader && (
            <Avatar
              name={senderProfile?.displayName ?? message.senderName}
              photoURL={senderProfile?.photoURL}
              size="sm"
            />
          )}
        </div>
      )}

      <div className={`max-w-[80%] sm:max-w-[68%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {showHeader && (
          <div
            className={`flex items-center gap-2 mb-1 text-xs text-slate-500 dark:text-slate-400 ${
              isOwn ? 'flex-row-reverse' : ''
            }`}
          >
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {isOwn ? 'Vous' : senderProfile?.displayName ?? message.senderName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-[11px]">{formatTime(message)}</span>
          </div>
        )}

        <div className={`relative flex items-center gap-2 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
          {isEditing ? (
            <form
              onSubmit={(e) => void handleSaveEdit(e)}
              className="w-full min-w-[240px] sm:min-w-[340px] bg-white dark:bg-[#0F1623] border border-indigo-300 dark:border-indigo-700 rounded-2xl p-3 space-y-2 shadow-sm"
            >
              <textarea
                rows={2}
                maxLength={VALIDATION_CONSTANTS.MESSAGE_TEXT_MAX_LENGTH}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                autoFocus
                className="w-full text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white resize-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditText(message.text);
                    setIsEditing(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Annuler</span>
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !editText.trim()}
                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          ) : (
            <div
              className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words whitespace-pre-wrap transition-shadow ${
                isOwn
                  ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white rounded-br-xs shadow-xs'
                  : 'bg-white dark:bg-[#121A2B] text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800/90 rounded-bl-xs shadow-2xs'
              }`}
            >
              {message.replyToText && (
                <div
                  className={`mb-2 px-3 py-1.5 rounded-xl text-xs ${
                    isOwn
                      ? 'bg-white/15 text-indigo-50'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="block font-semibold mb-0.5">
                    {message.replyToSenderName ?? 'Message'}
                  </span>
                  <span className="line-clamp-2 opacity-90">{message.replyToText}</span>
                </div>
              )}

              <span>{message.text}</span>

              {message.edited && (
                <span
                  className={`ml-2 text-[11px] ${
                    isOwn ? 'text-indigo-100/80' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  (modifié)
                </span>
              )}
            </div>
          )}

          {/* Sleek Floating Hover Toolbar */}
          {!isEditing && (
            <div className="relative flex items-center gap-0.5 bg-white/95 dark:bg-[#0F1623]/95 border border-slate-200/90 dark:border-slate-800 rounded-xl px-1 py-0.5 shadow-sm opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 shrink-0">
              <button
                type="button"
                onClick={() => setShowEmojiPicker((v) => !v)}
                aria-label="Réagir"
                title="Réagir"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Smile className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onReply(message)}
                aria-label="Répondre"
                title="Répondre"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Reply className="w-3.5 h-3.5" />
              </button>
              {isOwn && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setEditText(message.text);
                      setIsEditing(true);
                    }}
                    aria-label="Modifier"
                    title="Modifier"
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label="Supprimer"
                      title="Supprimer"
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 px-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => void onDelete(message.id)}
                        className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline px-1 cursor-pointer"
                      >
                        Supprimer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-1 cursor-pointer"
                      >
                        Non
                      </button>
                    </div>
                  )}
                </>
              )}

              {showEmojiPicker && (
                <div
                  className={`absolute bottom-full mb-2 z-20 flex items-center gap-1 p-1.5 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg ${
                    isOwn ? 'right-0' : 'left-0'
                  }`}
                >
                  {ALLOWED_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => {
                        setShowEmojiPicker(false);
                        void onToggleReaction(message.id, emoji);
                      }}
                      className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-sm transition-transform hover:scale-110 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Active Reactions Row */}
        {reactionEntries.length > 0 && (
          <div className={`flex flex-wrap gap-1.5 mt-1.5 ${isOwn ? 'justify-end' : 'justify-start'}`}>
            {reactionEntries.map((emoji) => {
              const uids = message.reactions?.[emoji] ?? [];
              const reactedByMe = uids.includes(currentUid);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => void onToggleReaction(message.id, emoji)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-lg border transition-colors cursor-pointer ${
                    reactedByMe
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                      : 'bg-white dark:bg-[#121A2B] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{emoji}</span>
                  <span className="font-mono-tabular text-[11px] font-medium">{uids.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
