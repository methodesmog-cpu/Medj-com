import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  FileText,
  Image as ImageIcon,
  Info,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Moon,
  MoreVertical,
  Paperclip,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smile,
  Sun,
  Trash2,
  User,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  ALLOWED_EMOJIS,
  COMPOSER_EMOJIS,
  formatFileSize,
  isSafePreviewImageType,
  prepareFileAttachment,
  sanitizeDisplayName,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import { endCallSession, subscribeToActiveCall } from '../services/callService';
import {
  acknowledgeConversationDelivered,
  acknowledgeMessagesReceipt,
  blockContact,
  createDirectConversation,
  createGroupConversation,
  deleteConversation,
  deleteMessage,
  editMessage,
  getConversationLastMessageStatus,
  leaveGroupConversation,
  renameGroupConversation,
  sendMessage,
  subscribeToBlockedContacts,
  subscribeToConversations,
  subscribeToDirectory,
  subscribeToMessages,
  subscribeToUserContacts,
  toggleMessageReaction,
  unblockContact,
  updateGroupParticipants,
  upsertUserContact,
} from '../services/messagingService';
import type {
  AllowedEmoji,
  BlockedContact,
  CallSession,
  CallType,
  Conversation,
  DirectoryProfile,
  Message,
  MessageAttachment,
  UserContact,
} from '../types/messaging';
import {
  initAudioUnlock,
  loadSoundPrefs,
  playMessageSound,
  saveSoundPrefs,
  triggerBrowserNotification,
  type SoundPreferences,
} from '../lib/soundEngine';
import {
  loadWallpaperPref,
  resolveWallpaperUrl,
  saveWallpaperPref,
  type WallpaperPref,
} from '../lib/wallpapers';
import { Avatar } from './Avatar';
import { BrandLogo } from './BrandLogo';
import { CallOverlay } from './CallOverlay';
import { ConversationInfoDrawer } from './ConversationInfoDrawer';
import { LanguageSelector } from './LanguageSelector';
import { MessageBubble } from './MessageBubble';
import { NewConversationModal } from './NewConversationModal';
import { ProfileModal } from './ProfileModal';
import { PWAInstallButton } from './PWAInstallButton';
import { SoundSettingsModal } from './SoundSettingsModal';
import { WallpaperModal } from './WallpaperModal';

interface ChatWorkspaceProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

function formatConversationTime(conv: Conversation, localeTag: string): string {
  const date = conv.lastMessageAt?.toDate?.();
  if (!date) return '';
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString(localeTag, { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString(localeTag, { day: 'numeric', month: 'short' });
}

function formatDateHeading(
  date: Date,
  localeTag: string,
  todayLabel: string,
  yesterdayLabel: string
): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return todayLabel;
  if (diffDays === 1) return yesterdayLabel;
  return date.toLocaleDateString(localeTag, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function ChatWorkspace({ isDark, onToggleTheme }: ChatWorkspaceProps) {
  const { authReady, user, profile, phoneNumber } = useFirebase();
  const { lang, t, option } = useLanguage();
  const uid = user?.uid ?? '';

  const [directory, setDirectory] = useState<DirectoryProfile[]>([]);
  const [userContacts, setUserContacts] = useState<UserContact[]>([]);
  const [blockedContacts, setBlockedContacts] = useState<BlockedContact[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [filterType, setFilterType] = useState<'all' | 'direct' | 'group'>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSoundModal, setShowSoundModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [soundPrefs, setSoundPrefs] = useState<SoundPreferences>(() => loadSoundPrefs());
  const [wallpaperPref, setWallpaperPref] = useState<WallpaperPref>(() => loadWallpaperPref());
  const [dismissPhonePrompt, setDismissPhonePrompt] = useState(false);

  const [composerText, setComposerText] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<MessageAttachment | null>(null);
  const [isPreparingAttachment, setIsPreparingAttachment] = useState(false);
  const [attachmentNotice, setAttachmentNotice] = useState<string | null>(null);
  const [showComposerEmoji, setShowComposerEmoji] = useState(false);
  const [showSendMenu, setShowSendMenu] = useState(false);
  const [confirmLastMsgDelete, setConfirmLastMsgDelete] = useState(false);
  const [headerContactConfirm, setHeaderContactConfirm] = useState<'block' | 'delete' | null>(null);
  const [headerActionBusy, setHeaderActionBusy] = useState(false);
  const [contactContextMenu, setContactContextMenu] = useState<{
    conv: Conversation;
    x: number;
    y: number;
    confirmDelete: boolean;
  } | null>(null);
  const [contextMenuBusy, setContextMenuBusy] = useState(false);
  const [mobileActionMessage, setMobileActionMessage] = useState<Message | null>(null);
  const [confirmMobileDelete, setConfirmMobileDelete] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const [activeCallFromDb, setActiveCallFromDb] = useState<CallSession | null>(null);
  const [callOverlay, setCallOverlay] = useState<{
    mode: 'outgoing' | 'incoming';
    callType: CallType;
    incomingCall?: CallSession;
    activeCallId?: string;
  } | null>(null);

  const [isDictating, setIsDictating] = useState(false);
  const [dictationNotice, setDictationNotice] = useState<string | null>(null);
  const [incomingToast, setIncomingToast] = useState<{
    convId: string;
    title: string;
    preview: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const contactContextMenuRef = useRef<HTMLDivElement | null>(null);
  const deliveredConvCacheRef = useRef<Set<string>>(new Set());
  const initialConvHydratedRef = useRef(false);
  const seenConvTimestampsRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubDir = subscribeToDirectory((profiles) => {
      setDirectory(profiles);
    });

    const unsubContacts = subscribeToUserContacts(uid, (contacts) => {
      setUserContacts(contacts);
    });

    const unsubBlocked = subscribeToBlockedContacts(uid, (blocked) => {
      setBlockedContacts(blocked);
    });

    const unsubConvs = subscribeToConversations(uid, (list) => {
      setConversations(list);
      setLoadingConversations(false);
    });

    return () => {
      unsubDir();
      unsubContacts();
      unsubBlocked();
      unsubConvs();
    };
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid || !activeConvId) {
      setMessages([]);
      setActiveCallFromDb(null);
      return;
    }

    setLoadingMessages(true);
    const unsubMessages = subscribeToMessages(activeConvId, (list) => {
      setMessages(list);
      setLoadingMessages(false);
    });

    const unsubCall = subscribeToActiveCall(activeConvId, (call) => {
      setActiveCallFromDb(call);
    });

    return () => {
      unsubMessages();
      unsubCall();
    };
  }, [authReady, uid, activeConvId]);

  // Close call overlay if remote peer ended the call
  useEffect(() => {
    if (
      callOverlay?.activeCallId &&
      activeCallFromDb === null
    ) {
      setCallOverlay(null);
    }
  }, [activeCallFromDb, callOverlay?.activeCallId]);

  useEffect(() => {
    const cleanupAudio = initAudioUnlock();
    return () => {
      cleanupAudio();
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!threadSearch.trim()) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeConvId, threadSearch]);

  const blockedUids = useMemo(
    () => new Set(blockedContacts.map((b) => b.blockedUid)),
    [blockedContacts]
  );

  const activeWallpaperUrl = useMemo(
    () => resolveWallpaperUrl(wallpaperPref),
    [wallpaperPref]
  );

  const userContactsMap = useMemo(() => {
    const map = new Map<string, UserContact>();
    for (const c of userContacts) {
      map.set(c.contactUid, c);
    }
    return map;
  }, [userContacts]);

  const directoryMap = useMemo(() => {
    const map = new Map<string, DirectoryProfile>();
    for (const item of directory) {
      const saved = userContactsMap.get(item.uid);
      map.set(
        item.uid,
        saved?.displayName ? { ...item, displayName: saved.displayName } : item
      );
    }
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
    return map;
  }, [directory, userContacts, userContactsMap]);

  const getConversationDisplay = (conv: Conversation) => {
    if (conv.type === 'group') {
      const count = conv.participantIds.length;
      return {
        title: conv.title,
        photoURL: undefined,
        isGroup: true,
        subtitle: `${count} ${count > 1 ? t.participantPlural : t.participantSingular}`,
        directPeerUid: null as string | null,
      };
    }

    if (conv.participantIds.length === 1) {
      return {
        title: t.personalNotes,
        photoURL: profile?.photoURL ?? user?.photoURL ?? undefined,
        isGroup: false,
        subtitle: t.personalSpace,
        directPeerUid: null as string | null,
      };
    }

    const otherUid = conv.participantIds.find((id) => id !== uid) ?? null;
    const otherProfile = otherUid ? directoryMap.get(otherUid) : undefined;
    const savedContact = otherUid ? userContactsMap.get(otherUid) : undefined;
    return {
      title: savedContact?.displayName || otherProfile?.displayName || conv.title,
      photoURL: otherProfile?.photoURL,
      isGroup: false,
      subtitle: otherProfile?.bio || t.directChatLabel,
      directPeerUid: otherUid,
    };
  };

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const activeDirectPeerUid = useMemo(() => {
    if (!activeConversation || activeConversation.type !== 'direct' || activeConversation.participantIds.length !== 2) {
      return null;
    }
    return activeConversation.participantIds.find((id) => id !== uid) ?? null;
  }, [activeConversation, uid]);

  const isActivePeerBlocked = Boolean(activeDirectPeerUid && blockedUids.has(activeDirectPeerUid));

  const canDeleteActiveConv = Boolean(
    activeConversation &&
      (activeConversation.createdBy === uid ||
        (activeConversation.type === 'direct' && activeConversation.participantIds.includes(uid)))
  );

  useEffect(() => {
    setHeaderContactConfirm(null);
    setContactContextMenu(null);
    setShowSendMenu(false);
    setShowComposerEmoji(false);
    setConfirmLastMsgDelete(false);
  }, [activeConvId]);

  const openContactContextMenu = (e: React.MouseEvent, conv: Conversation) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 256;
    const menuHeight = 270;
    const clampedX = Math.max(12, Math.min(e.clientX, window.innerWidth - menuWidth - 12));
    const clampedY = Math.max(12, Math.min(e.clientY, window.innerHeight - menuHeight - 12));
    setContactContextMenu({ conv, x: clampedX, y: clampedY, confirmDelete: false });
  };

  useEffect(() => {
    if (!contactContextMenu || !contactContextMenuRef.current) return;
    const el = contactContextMenuRef.current;
    el.style.left = `${contactContextMenu.x}px`;
    el.style.top = `${contactContextMenu.y}px`;
  }, [contactContextMenu]);

  useEffect(() => {
    if (!contactContextMenu) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setContactContextMenu(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [contactContextMenu]);

  useEffect(() => {
    if (activeConvId && !loadingConversations && !activeConversation) {
      setActiveConvId(null);
      setShowInfoDrawer(false);
    }
  }, [activeConvId, activeConversation, loadingConversations]);

  // Reset notification snapshot cache on user change
  useEffect(() => {
    initialConvHydratedRef.current = false;
    seenConvTimestampsRef.current.clear();
  }, [uid]);

  // Play receive sound & browser notification when a new message arrives in any conversation
  useEffect(() => {
    if (!authReady || !uid || loadingConversations) return;

    if (!initialConvHydratedRef.current) {
      for (const conv of conversations) {
        const millis = conv.lastMessageAt?.toMillis?.() ?? 0;
        seenConvTimestampsRef.current.set(conv.id, millis);
      }
      initialConvHydratedRef.current = true;
      return;
    }

    let shouldPlayReceive = false;
    let toastCandidate: { convId: string; title: string; preview: string } | null = null;
    for (const conv of conversations) {
      const millis = conv.lastMessageAt?.toMillis?.() ?? 0;
      const prevMillis = seenConvTimestampsRef.current.get(conv.id) ?? 0;
      if (millis > prevMillis) {
        seenConvTimestampsRef.current.set(conv.id, millis);
        if (
          conv.lastMessageSenderId &&
          conv.lastMessageSenderId !== uid &&
          !blockedUids.has(conv.lastMessageSenderId)
        ) {
          shouldPlayReceive = true;
          const disp = getConversationDisplay(conv);
          const previewText = conv.lastMessageText || t.incomingMsgLabel;
          if (conv.id !== activeConvId) {
            toastCandidate = {
              convId: conv.id,
              title: disp.title,
              preview: previewText,
            };
          }
          if (soundPrefs.browserNotifications) {
            triggerBrowserNotification(disp.title, previewText, () => {
              setActiveConvId(conv.id);
            });
          }
        }
      }
    }

    if (shouldPlayReceive) {
      playMessageSound('receive', soundPrefs);
    }
    if (toastCandidate) {
      setIncomingToast(toastCandidate);
    }
  }, [authReady, uid, loadingConversations, conversations, soundPrefs, activeConvId, blockedUids]);

  useEffect(() => {
    if (!incomingToast) return;
    const timer = window.setTimeout(() => setIncomingToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [incomingToast]);

  // Mark incoming conversation previews as delivered ("Reçu") when user is online
  useEffect(() => {
    if (!authReady || !uid || conversations.length === 0) return;
    for (const conv of conversations) {
      if (
        conv.lastMessageText &&
        conv.lastMessageSenderId &&
        conv.lastMessageSenderId !== uid &&
        !conv.lastMessageDeliveredTo?.includes(uid)
      ) {
        const cacheKey = `${conv.id}:${conv.lastMessageAt?.toMillis?.() ?? 0}`;
        if (!deliveredConvCacheRef.current.has(cacheKey)) {
          deliveredConvCacheRef.current.add(cacheKey);
          void acknowledgeConversationDelivered(conv.id, uid);
        }
      }
    }
  }, [authReady, uid, conversations]);

  // Mark messages in the open conversation as delivered & read ("Reçu" + "Lu")
  useEffect(() => {
    if (!authReady || !uid || !activeConvId || messages.length === 0) return;
    void acknowledgeMessagesReceipt(activeConvId, uid, messages, activeConversation);
  }, [authReady, uid, activeConvId, messages, activeConversation]);

  const filteredConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filterType !== 'all' && conv.type !== filterType) return false;
      if (!q) return true;
      const disp = getConversationDisplay(conv);
      return (
        disp.title.toLowerCase().includes(q) ||
        conv.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [conversations, filterType, sidebarSearch, directoryMap, userContactsMap, uid]);

  const displayedMessages = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [messages, threadSearch]);

  const handleStartPersonalNotes = async () => {
    if (!uid) return;
    const selfProf: DirectoryProfile = profile ?? {
      uid,
      displayName: sanitizeDisplayName(user?.displayName, t.you),
      photoURL: user?.photoURL ?? undefined,
      isDiscoverable: true,
      createdAt: conversations[0]?.createdAt,
      updatedAt: conversations[0]?.updatedAt,
    };
    const convId = await createDirectConversation(uid, selfProf, conversations);
    setActiveConvId(convId);
  };

  const processSelectedFile = async (file: File) => {
    setAttachmentNotice(null);
    setIsPreparingAttachment(true);
    try {
      const prepared = await prepareFileAttachment(file);
      setPendingAttachment(prepared);
    } catch (err) {
      setAttachmentNotice(
        err instanceof Error ? err.message : t.attachFailed
      );
    } finally {
      setIsPreparingAttachment(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processSelectedFile(file);
  };

  const handleComposerPaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await processSelectedFile(file);
          return;
        }
      }
    }
  };

  const latestMessage = useMemo(
    () => (messages.length > 0 ? messages[messages.length - 1] : null),
    [messages]
  );

  const latestOwnMessage = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].senderId === uid) return messages[i];
    }
    return null;
  }, [messages, uid]);

  const startEditingInComposer = (msg: Message) => {
    if (msg.senderId !== uid) return;
    setEditingMessage(msg);
    setReplyTo(null);
    setPendingAttachment(null);
    setAttachmentNotice(null);
    setShowSendMenu(false);
    setShowComposerEmoji(false);
    setMobileActionMessage(null);
    setConfirmMobileDelete(false);
    setComposerText(msg.text);
    setTimeout(() => {
      composerRef.current?.focus();
    }, 30);
  };

  const cancelEditingInComposer = () => {
    setEditingMessage(null);
    setComposerText('');
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeConvId || !uid || isSending || isPreparingAttachment || isActivePeerBlocked) return;
    setComposerError(null);
    const trimmed = composerText.trim();

    if (editingMessage) {
      if (!trimmed) return;
      setIsSending(true);
      const targetMsg = editingMessage;
      setEditingMessage(null);
      setComposerText('');
      setShowComposerEmoji(false);
      setShowSendMenu(false);
      try {
        await handleEditMessage(targetMsg.id, trimmed);
      } finally {
        setIsSending(false);
        composerRef.current?.focus();
      }
      return;
    }

    if (!trimmed && !pendingAttachment) return;

    const senderName = profile?.displayName ?? user?.displayName ?? t.userFallback;
    setIsSending(true);
    setComposerText('');
    const currentReply = replyTo;
    const currentAttachment = pendingAttachment;
    setReplyTo(null);
    setPendingAttachment(null);
    setAttachmentNotice(null);
    setShowComposerEmoji(false);
    setShowSendMenu(false);

    try {
      await sendMessage(
        activeConvId,
        uid,
        senderName,
        trimmed,
        currentReply
          ? {
              id: currentReply.id,
              text: currentReply.text || (currentReply.attachmentName ? `📎 ${currentReply.attachmentName}` : ''),
              senderName: currentReply.senderName,
            }
          : null,
        currentAttachment
      );
      playMessageSound('send', soundPrefs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
        setComposerError(t.blockedByPeerError);
      } else {
        setComposerError(msg);
      }
    } finally {
      setIsSending(false);
      composerRef.current?.focus();
    }
  };

  const handleChangeSoundPrefs = (next: SoundPreferences) => {
    setSoundPrefs(next);
    saveSoundPrefs(next);
  };

  const handleChangeWallpaperPref = (next: WallpaperPref) => {
    setWallpaperPref(next);
    saveWallpaperPref(next);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    if (!activeConvId || !uid) return;
    setComposerError(null);
    try {
      const latestId = messages[messages.length - 1]?.id;
      await editMessage(activeConvId, messageId, newText, messageId === latestId, uid);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeConvId) return;
    setComposerError(null);
    try {
      const idx = messages.findIndex((m) => m.id === messageId);
      const isLatest = idx === messages.length - 1;
      const previousMsg = idx > 0 ? messages[idx - 1] : null;
      if (editingMessage?.id === messageId) {
        setEditingMessage(null);
        setComposerText('');
      }
      await deleteMessage(activeConvId, messageId, previousMsg, isLatest);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleToggleReaction = async (messageId: string, emoji: AllowedEmoji) => {
    if (!activeConvId || !uid) return;
    const target = messages.find((m) => m.id === messageId);
    await toggleMessageReaction(activeConvId, messageId, emoji, uid, target?.reactions);
  };

  const insertComposerEmoji = (emoji: string) => {
    const el = composerRef.current;
    if (el && typeof el.selectionStart === 'number' && typeof el.selectionEnd === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      setComposerText((prev) => `${prev.slice(0, start)}${emoji}${prev.slice(end)}`);
      requestAnimationFrame(() => {
        el.focus();
        const nextPos = start + emoji.length;
        el.setSelectionRange(nextPos, nextPos);
      });
    } else {
      setComposerText((prev) => `${prev}${emoji}`);
      composerRef.current?.focus();
    }
  };

  const handleToggleDictation = () => {
    setDictationNotice(null);
    if (isDictating) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore stop failure
      }
      recognitionRef.current = null;
      setIsDictating(false);
      return;
    }

    type SpeechRecognitionCtor = new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setDictationNotice(t.dictationUnsupported);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-US' : 'fr-FR';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const transcript = event.results[lastIdx]?.[0]?.transcript?.trim();
        if (transcript) {
          setComposerText((prev) => (prev ? `${prev.trim()} ${transcript}` : transcript));
        }
      };

      recognition.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setDictationNotice(t.micDenied);
        } else if (ev.error === 'audio-capture') {
          setDictationNotice(t.micUnavailable);
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setDictationNotice(t.micUnavailable);
        }
        setIsDictating(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsDictating(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsDictating(true);
    } catch {
      setDictationNotice(t.micUnavailable);
      setIsDictating(false);
      recognitionRef.current = null;
    }
  };

  const activeDisplay = activeConversation ? getConversationDisplay(activeConversation) : null;

  return (
    <div className="h-dvh w-full max-w-full overflow-hidden flex bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* In-app incoming message banner */}
      {incomingToast && (
        <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:end-4 z-50 sm:w-80">
          <div className="bg-white/95 dark:bg-[#0F1623]/95 backdrop-blur-md border border-indigo-200 dark:border-indigo-800 rounded-2xl shadow-xl p-3 flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveConvId(incomingToast.convId);
                setIncomingToast(null);
              }}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-start cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {incomingToast.title}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {incomingToast.preview}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setIncomingToast(null)}
              aria-label={t.close}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {/* Desktop Compact Navigation Rail */}
      <nav
        aria-label={t.homeTooltip}
        className="hidden lg:flex w-[68px] border-e border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0B101B] flex-col items-center justify-between py-4 shrink-0"
      >
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => {
              setActiveConvId(null);
              setFilterType('all');
            }}
            title="MEDJ-COM"
            aria-label={t.homeTooltip}
            className="cursor-pointer transition-transform hover:scale-105"
          >
            <BrandLogo size="md" iconOnly />
          </button>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterType('all')}
              title={t.allChats}
              aria-label={t.allChats}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                filterType === 'all'
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <MessageCircle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setFilterType('direct')}
              title={t.directMessages}
              aria-label={t.directMessages}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                filterType === 'direct'
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <User className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setFilterType('group')}
              title={t.groupRooms}
              aria-label={t.groupRooms}
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                filterType === 'group'
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <Users className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              title={t.addContactBtn}
              aria-label={t.addContactBtn}
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-600 to-blue-600 text-white hover:from-indigo-700 hover:to-blue-700 shadow-xs transition-all cursor-pointer mt-2"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setShowWallpaperModal(true)}
            aria-label={t.wallpaperModalTitle}
            title={t.wallpaperBtn}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              wallpaperPref.id !== 'default'
                ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/60'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowSoundModal(true)}
            aria-label={t.soundsAndNotifs}
            title={t.soundsAndNotifs}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              soundPrefs.preset === 'silencieux'
                ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
            }`}
          >
            {soundPrefs.preset === 'silencieux' ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            title={t.myProfile}
            aria-label={t.myProfile}
            className="rounded-full ring-2 ring-transparent hover:ring-indigo-500/40 transition-all cursor-pointer"
          >
            <Avatar
              name={profile?.displayName ?? user?.displayName ?? t.userFallback}
              photoURL={profile?.photoURL ?? user?.photoURL ?? undefined}
              size="sm"
            />
          </button>
        </div>
      </nav>

      {/* Conversations List Sidebar */}
      <aside
        className={`${
          activeConvId ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-[330px] border-e border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0F1623] flex-col shrink-0 h-full min-w-0 overflow-hidden`}
      >
        {/* Sidebar Top Header */}
        <div className="px-3 sm:px-3.5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 min-w-0">
          <div className="lg:hidden min-w-0">
            <BrandLogo size="sm" compactMobile />
          </div>
          <div className="hidden lg:flex items-center gap-2 min-w-0">
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              MEDJ<span className="text-indigo-600 dark:text-indigo-400">-COM</span>
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* Light/Dark theme toggle placed right beside the language selector (Arabic side) on ALL screens */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? t.themeLight : t.themeDark}
              title={isDark ? t.themeLightTitle : t.themeDarkTitle}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <LanguageSelector variant="dropdown" />
            <div className="hidden sm:inline-flex">
              <PWAInstallButton compact alwaysShowGuide />
            </div>
            <button
              type="button"
              onClick={() => setShowSoundModal(true)}
              aria-label={t.soundsAndNotifs}
              title={t.soundsAndNotifs}
              className={`lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
                soundPrefs.preset === 'silencieux'
                  ? 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
              }`}
            >
              {soundPrefs.preset === 'silencieux' ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Add Contact + Search & Filter Bar */}
        <div className="p-3 space-y-2.5 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl shadow-2xs transition-all whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>{t.addContactBtn}</span>
            </button>
            <div className="sm:hidden shrink-0">
              <PWAInstallButton compact alwaysShowGuide showGuideTrigger />
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full ps-9 pe-3 py-2 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200/90 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#090D16] rounded-xl">
            {[
              { id: 'all', label: t.filterAll },
              { id: 'direct', label: t.filterDirect },
              { id: 'group', label: t.filterGroup },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id as 'all' | 'direct' | 'group')}
                className={`py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === tab.id
                    ? 'bg-white dark:bg-[#162033] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Optional Phone Number Completion Prompt */}
        {!phoneNumber && !dismissPhonePrompt && (
          <div className="mx-3 mt-2.5 px-3 py-2.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900/60 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-indigo-950 dark:text-indigo-200 truncate">
                {t.addPhoneBannerTitle}
              </p>
              <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80 truncate">
                {t.addPhoneBannerDesc}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors cursor-pointer"
              >
                {t.add}
              </button>
              <button
                type="button"
                onClick={() => setDismissPhonePrompt(true)}
                aria-label={t.hide}
                className="p-1 text-indigo-500 hover:text-indigo-800 dark:hover:text-indigo-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConversations ? (
            <div className="p-2 space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="flex items-center gap-3 p-2.5 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-800/70 rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {sidebarSearch.trim() ? t.noMatchingChats : t.noChatsYet}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.emptySidebarDesc}
              </p>
              {!sidebarSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>{t.startChatBtn}</span>
                </button>
              )}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const disp = getConversationDisplay(conv);
              const isSelected = conv.id === activeConvId;
              const lastStatus = getConversationLastMessageStatus(conv, uid);
              const statusLabel = lastStatus
                ? lastStatus.status === 'sent'
                  ? t.statusSent
                  : lastStatus.status === 'delivered'
                  ? t.statusDelivered
                  : t.statusRead
                : undefined;
              return (
                <div
                  key={conv.id}
                  onContextMenu={(e) => openContactContextMenu(e, conv)}
                  className={`group relative rounded-xl flex items-center gap-1 transition-colors ${
                    isSelected
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/50'
                      : 'hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      setShowThreadSearch(false);
                      setThreadSearch('');
                      setReplyTo(null);
                      setEditingMessage(null);
                      setComposerText('');
                      setComposerError(null);
                      setPendingAttachment(null);
                      setAttachmentNotice(null);
                      setShowSendMenu(false);
                      setMobileActionMessage(null);
                    }}
                    className="flex-1 min-w-0 px-3 py-2.5 flex items-center gap-3 text-start cursor-pointer"
                  >
                    <Avatar
                      name={disp.title}
                      photoURL={disp.photoURL}
                      isGroup={disp.isGroup}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-sm font-semibold truncate flex items-center gap-1.5 ${
                            isSelected
                              ? 'text-indigo-700 dark:text-indigo-300'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          <span className="truncate">{disp.title}</span>
                          {disp.directPeerUid && blockedUids.has(disp.directPeerUid) && (
                            <Ban className="w-3 h-3 text-red-500 shrink-0" />
                          )}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                          {formatConversationTime(conv, option.localeTag)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 mt-0.5 min-w-0">
                        {lastStatus && (
                          <span
                            title={statusLabel}
                            className={`shrink-0 ${
                              lastStatus.status === 'read'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {lastStatus.status === 'sent' ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCheck className="w-3.5 h-3.5" />
                            )}
                          </span>
                        )}
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {conv.lastMessageText || t.noMessageSent}
                        </p>
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openContactContextMenu(e, conv)}
                    aria-label={t.threadDetails}
                    title={t.threadDetails}
                    className="me-1.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 opacity-80 md:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0 cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* User Profile Bar (visible on tablet/mobile or quick info) */}
        <button
          type="button"
          onClick={() => setShowProfileModal(true)}
          className="px-3 sm:px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-start cursor-pointer"
        >
          <Avatar
            name={profile?.displayName ?? user?.displayName ?? t.userFallback}
            photoURL={profile?.photoURL ?? user?.photoURL ?? undefined}
            size="sm"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {profile?.displayName ?? user?.displayName ?? t.userFallback}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
              {phoneNumber || profile?.bio || user?.email}
            </p>
          </div>
          <Settings className="w-4 h-4 text-slate-400 shrink-0 lg:hidden" />
        </button>
      </aside>

      {/* Main Chat Panel */}
      <main
        className={`${
          activeConvId ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col min-w-0 h-full bg-slate-50/70 dark:bg-[#090D16]`}
      >
        {activeConversation && activeDisplay ? (
          <>
            {/* Conversation Header */}
            <header
              onContextMenu={(e) => openContactContextMenu(e, activeConversation)}
              className="px-3 sm:px-6 py-2.5 sm:py-3 bg-white/90 dark:bg-[#0F1623]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 sm:gap-4 shrink-0"
            >
              <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveConvId(null);
                    setShowInfoDrawer(false);
                  }}
                  aria-label={t.backToChats}
                  className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center -ms-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
                <Avatar
                  name={activeDisplay.title}
                  photoURL={activeDisplay.photoURL}
                  isGroup={activeDisplay.isGroup}
                  size="md"
                />
                <div className="min-w-0">
                  <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    {activeDisplay.title}
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeDisplay.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isActivePeerBlocked}
                  onClick={() =>
                    setCallOverlay({
                      mode: 'outgoing',
                      callType: 'audio',
                    })
                  }
                  aria-label={isActivePeerBlocked ? t.callBlockedHint : t.audioCallBtn}
                  title={isActivePeerBlocked ? t.callBlockedHint : t.audioCallBtn}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={isActivePeerBlocked}
                  onClick={() =>
                    setCallOverlay({
                      mode: 'outgoing',
                      callType: 'video',
                    })
                  }
                  aria-label={isActivePeerBlocked ? t.callBlockedHint : t.videoCallBtn}
                  title={isActivePeerBlocked ? t.callBlockedHint : t.videoCallBtn}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowWallpaperModal(true)}
                  aria-label={t.wallpaperModalTitle}
                  title={t.wallpaperBtn}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    wallpaperPref.id !== 'default'
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowThreadSearch((v) => !v);
                    setThreadSearch('');
                  }}
                  aria-label={t.searchInThread}
                  title={t.searchInThread}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    showThreadSearch
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Search className="w-4 h-4" />
                </button>

                {activeDirectPeerUid && (
                  isActivePeerBlocked ? (
                    <button
                      type="button"
                      disabled={headerActionBusy}
                      onClick={() => void unblockContact(uid, activeDirectPeerUid)}
                      aria-label={t.unblockContact}
                      title={t.unblockContact}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors cursor-pointer shrink-0"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden lg:inline">{t.unblockShort}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setHeaderContactConfirm((v) => (v === 'block' ? null : 'block'))}
                      aria-label={t.blockContact}
                      title={t.blockContact}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                        headerContactConfirm === 'block'
                          ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200'
                          : 'border-amber-200/80 dark:border-amber-900/50 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden lg:inline">{t.blockShort}</span>
                    </button>
                  )
                )}

                {canDeleteActiveConv && (
                  <button
                    type="button"
                    onClick={() => setHeaderContactConfirm((v) => (v === 'delete' ? null : 'delete'))}
                    aria-label={activeDirectPeerUid ? t.deleteContactBtn : t.deleteConversation}
                    title={activeDirectPeerUid ? t.deleteContactBtn : t.deleteConversation}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                      headerContactConfirm === 'delete'
                        ? 'bg-red-100 dark:bg-red-950/60 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                        : 'border-red-200/80 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xl:inline">{t.delete}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowInfoDrawer((v) => !v)}
                  aria-label={t.threadDetails}
                  title={t.threadDetails}
                  className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                    showInfoDrawer
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Inline Header Contact Action Confirmation (Block / Block & Delete / Delete Contact) */}
            {headerContactConfirm && (
              <div className="px-3 sm:px-6 py-2.5 bg-amber-50/95 dark:bg-[#141A29] border-b border-amber-200/90 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
                  {headerContactConfirm === 'block'
                    ? t.confirmBlockContact
                    : activeDirectPeerUid
                    ? t.confirmDeleteContact
                    : t.confirmDeleteConversation}
                </p>
                <div className="flex flex-wrap items-center gap-2 ms-auto">
                  {activeDirectPeerUid && !isActivePeerBlocked && canDeleteActiveConv && (
                    <button
                      type="button"
                      disabled={headerActionBusy}
                      onClick={async () => {
                        if (!activeDirectPeerUid) return;
                        setHeaderActionBusy(true);
                        try {
                          await blockContact(uid, {
                            uid: activeDirectPeerUid,
                            displayName: activeDisplay.title,
                            photoURL: activeDisplay.photoURL,
                          });
                          await deleteConversation(activeConversation.id);
                          const saved = userContactsMap.get(activeDirectPeerUid);
                          await upsertUserContact(uid, {
                            contactUid: activeDirectPeerUid,
                            displayName: activeDisplay.title,
                            phone: saved?.phone,
                            email: saved?.email,
                            added: false,
                            hidden: true,
                          });
                          setHeaderContactConfirm(null);
                          setActiveConvId(null);
                          setShowInfoDrawer(false);
                        } catch (err) {
                          setComposerError(err instanceof Error ? err.message : String(err));
                        } finally {
                          setHeaderActionBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {t.blockAndDeleteBtn}
                    </button>
                  )}

                  {headerContactConfirm === 'block' && activeDirectPeerUid && !isActivePeerBlocked && (
                    <button
                      type="button"
                      disabled={headerActionBusy}
                      onClick={async () => {
                        setHeaderActionBusy(true);
                        try {
                          await blockContact(uid, {
                            uid: activeDirectPeerUid,
                            displayName: activeDisplay.title,
                            photoURL: activeDisplay.photoURL,
                          });
                          setHeaderContactConfirm(null);
                        } catch (err) {
                          setComposerError(err instanceof Error ? err.message : String(err));
                        } finally {
                          setHeaderActionBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {t.blockShort}
                    </button>
                  )}

                  {headerContactConfirm === 'delete' && canDeleteActiveConv && (
                    <button
                      type="button"
                      disabled={headerActionBusy}
                      onClick={async () => {
                        setHeaderActionBusy(true);
                        try {
                          await deleteConversation(activeConversation.id);
                          if (activeDirectPeerUid) {
                            const saved = userContactsMap.get(activeDirectPeerUid);
                            await upsertUserContact(uid, {
                              contactUid: activeDirectPeerUid,
                              displayName: activeDisplay.title,
                              phone: saved?.phone,
                              email: saved?.email,
                              added: false,
                              hidden: true,
                            });
                          }
                          setHeaderContactConfirm(null);
                          setActiveConvId(null);
                          setShowInfoDrawer(false);
                        } catch (err) {
                          setComposerError(err instanceof Error ? err.message : String(err));
                        } finally {
                          setHeaderActionBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {t.delete}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={headerActionBusy}
                    onClick={() => setHeaderContactConfirm(null)}
                    className="min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                </div>
              </div>
            )}

            {/* Incoming Call Banner */}
            {activeCallFromDb &&
              activeCallFromDb.status === 'ringing' &&
              activeCallFromDb.callerId !== uid &&
              !blockedUids.has(activeCallFromDb.callerId) &&
              !callOverlay && (
                <div className="px-3 sm:px-6 py-2.5 sm:py-3 bg-indigo-600 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <PhoneIncoming className="w-5 h-5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {t.incomingCallTitle} {activeCallFromDb.callerName} (
                        {activeCallFromDb.callType === 'video'
                          ? t.incomingCallVideo
                          : t.incomingCallAudio}
                        )
                      </p>
                      <p className="text-xs text-indigo-100">
                        {t.incomingCallHint}
                        {activeCallFromDb.callType === 'video' ? t.incomingCallVideoHint : ''}.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ms-auto">
                    <button
                      type="button"
                      onClick={() => void endCallSession(activeConversation.id, activeCallFromDb.id)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors cursor-pointer"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>{t.decline}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCallOverlay({
                          mode: 'incoming',
                          callType: activeCallFromDb.callType,
                          incomingCall: activeCallFromDb,
                          activeCallId: activeCallFromDb.id,
                        })
                      }
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-indigo-700 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                    >
                      {activeCallFromDb.callType === 'video' ? (
                        <Video className="w-3.5 h-3.5" />
                      ) : (
                        <Phone className="w-3.5 h-3.5" />
                      )}
                      <span>{t.accept}</span>
                    </button>
                  </div>
                </div>
              )}

            {/* Optional In-Thread Search Bar */}
            {showThreadSearch && (
              <div className="px-4 sm:px-6 py-2.5 bg-white dark:bg-[#0F1623] border-b border-slate-200/80 dark:border-slate-800/80 flex items-center gap-2 shrink-0">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder={t.filterThreadPlaceholder}
                  className="flex-1 text-sm bg-transparent focus:outline-none text-slate-900 dark:text-white"
                />
                {threadSearch && (
                  <button
                    type="button"
                    onClick={() => setThreadSearch('')}
                    aria-label={t.clearSearch}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* Message Stream with Optional Wallpaper Backdrop */}
            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
              {activeWallpaperUrl && (
                <>
                  <img
                    src={activeWallpaperUrl}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-slate-50/45 dark:bg-[#090D16]/60 pointer-events-none"
                  />
                </>
              )}
              <div className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-5">
                {loadingMessages ? (
                  <div className="space-y-4 max-w-4xl mx-auto">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className={`flex ${n % 2 === 0 ? 'justify-end' : 'justify-start'} animate-pulse`}
                      >
                        <div className="h-12 w-56 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                      </div>
                    ))}
                  </div>
                ) : displayedMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2.5">
                    <div className="w-12 h-12 rounded-2xl bg-white/95 dark:bg-[#0F1623]/95 backdrop-blur-xs border border-slate-200 dark:border-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shadow-2xs">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className={activeWallpaperUrl ? 'px-4 py-2 rounded-2xl bg-white/85 dark:bg-[#0F1623]/85 backdrop-blur-xs shadow-xs space-y-1' : 'space-y-1'}>
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {threadSearch.trim() ? t.noSearchMatches : t.conversationReady}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {threadSearch.trim() ? t.tryAnotherKeyword : t.sendFirstMessage}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-4xl mx-auto">
                    {(() => {
                      let latestOwnId: string | null = null;
                      for (let i = displayedMessages.length - 1; i >= 0; i -= 1) {
                        if (displayedMessages[i].senderId === uid) {
                          latestOwnId = displayedMessages[i].id;
                          break;
                        }
                      }
                      return displayedMessages.map((msg, idx) => {
                        const prevMsg = idx > 0 ? displayedMessages[idx - 1] : null;
                        const msgDate = msg.createdAt?.toDate?.();
                        const prevDate = prevMsg?.createdAt?.toDate?.();

                        const isNewDay =
                          msgDate &&
                          (!prevDate ||
                            msgDate.getDate() !== prevDate.getDate() ||
                            msgDate.getMonth() !== prevDate.getMonth() ||
                            msgDate.getFullYear() !== prevDate.getFullYear());

                        const isSameSenderWindow =
                          prevMsg &&
                          !isNewDay &&
                          prevMsg.senderId === msg.senderId &&
                          msgDate &&
                          prevDate &&
                          msgDate.getTime() - prevDate.getTime() < 5 * 60 * 1000;

                        return (
                          <React.Fragment key={msg.id}>
                            {isNewDay && msgDate && (
                              <div className="flex items-center gap-4 my-5">
                                <div className="flex-1 h-px bg-slate-200/80 dark:bg-slate-800/80" />
                                <span
                                  className={`text-xs font-medium capitalize whitespace-nowrap ${
                                    activeWallpaperUrl
                                      ? 'px-3 py-1 rounded-full bg-white/85 dark:bg-[#0F1623]/85 text-slate-700 dark:text-slate-200 backdrop-blur-xs shadow-2xs'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  {formatDateHeading(msgDate, option.localeTag, t.today, t.yesterday)}
                                </span>
                                <div className="flex-1 h-px bg-slate-200/80 dark:bg-slate-800/80" />
                              </div>
                            )}

                          <MessageBubble
                            message={msg}
                            isOwn={msg.senderId === uid}
                            isLatestOwn={msg.id === latestOwnId}
                            participantIds={activeConversation.participantIds}
                            senderProfile={directoryMap.get(msg.senderId)}
                            showHeader={!isSameSenderWindow}
                            currentUid={uid}
                            onReply={(m) => {
                              setEditingMessage(null);
                              setReplyTo(m);
                              composerRef.current?.focus();
                            }}
                            onEdit={handleEditMessage}
                            onRequestEdit={startEditingInComposer}
                            onDelete={handleDeleteMessage}
                            onToggleReaction={handleToggleReaction}
                            onOpenActions={(m) => {
                              setMobileActionMessage(m);
                              setConfirmMobileDelete(false);
                              setShowSendMenu(false);
                            }}
                          />
                        </React.Fragment>
                      );
                    });
                  })()}
                  {isSending && (
                    <div className="flex justify-end mt-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
                        <Clock className="w-3 h-3 animate-spin" />
                        <span>{t.sendingStatus}</span>
                      </span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
              </div>
            </div>

            {/* Message Composer or Blocked Contact Banner */}
            {(showSendMenu || showComposerEmoji) && (
              <div
                aria-hidden="true"
                onClick={() => {
                  setShowSendMenu(false);
                  setShowComposerEmoji(false);
                  setConfirmLastMsgDelete(false);
                }}
                className="fixed inset-0 z-20"
              />
            )}
            <div className="relative z-20 px-3 sm:px-6 py-2.5 sm:py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white/95 dark:bg-[#0F1623]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 shrink-0">
              {isActivePeerBlocked && activeDirectPeerUid ? (
                <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Ban className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <p className="text-xs sm:text-sm font-medium text-amber-900 dark:text-amber-200">
                      {t.contactBlockedBanner}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void unblockContact(uid, activeDirectPeerUid)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{t.unblockContact}</span>
                  </button>
                </div>
              ) : (
              <div className="max-w-4xl mx-auto space-y-2">
                {composerError && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                    <span>{composerError}</span>
                    <button
                      type="button"
                      onClick={() => setComposerError(null)}
                      aria-label={t.close}
                      className="p-0.5 text-red-500 hover:text-red-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {editingMessage && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-indigo-50/90 dark:bg-indigo-950/50 border border-indigo-200/80 dark:border-indigo-900/70 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Pencil className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div className="min-w-0">
                        <span className="font-semibold text-indigo-700 dark:text-indigo-300 block">
                          {t.editingMessageBanner}
                        </span>
                        <p className="text-slate-600 dark:text-slate-400 truncate mt-0.5">
                          {editingMessage.text || editingMessage.attachmentName}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={cancelEditingInComposer}
                      aria-label={t.cancelEdit}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {replyTo && !editingMessage && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {t.replyToPrefix} {replyTo.senderId === uid ? t.yourself : replyTo.senderName}
                      </span>
                      <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {replyTo.text || (replyTo.attachmentName ? `📎 ${replyTo.attachmentName}` : '')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      aria-label={t.cancelReply}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {pendingAttachment && !editingMessage && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900/60 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      {isSafePreviewImageType(pendingAttachment.attachmentType) ? (
                        <img
                          src={pendingAttachment.attachmentData}
                          alt={pendingAttachment.attachmentName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">
                          {pendingAttachment.attachmentName}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          {formatFileSize(pendingAttachment.attachmentSize)} · {t.readyToSend}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingAttachment(null)}
                      aria-label={t.removeAttachment}
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {(dictationNotice || attachmentNotice) && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 px-1">
                    {attachmentNotice || dictationNotice}
                  </p>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFileChange(e)}
                  className="sr-only"
                />

                <form onSubmit={(e) => void handleSendMessage(e)} className="relative flex items-end gap-1.5 sm:gap-2">
                  <div className="relative flex items-center gap-1 sm:gap-1.5">
                    {/* Unified Send Choices (+) Menu — integrated for phone & desktop quick actions */}
                    <button
                      type="button"
                      onClick={() => {
                        setShowSendMenu((v) => !v);
                        setShowComposerEmoji(false);
                        setConfirmLastMsgDelete(false);
                      }}
                      aria-label={t.sendOptions}
                      title={t.sendOptions}
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                        showSendMenu
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400'
                      }`}
                    >
                      <Plus className={`w-4 h-4 transition-transform duration-150 ${showSendMenu ? 'rotate-45' : ''}`} />
                    </button>

                    {/* Direct Desktop / Tablet Composer Quick Buttons */}
                    {!editingMessage && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isPreparingAttachment}
                        aria-label={t.attachFileTitle}
                        title={t.attachFileTitle}
                        className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Paperclip className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowComposerEmoji((v) => !v);
                        setShowSendMenu(false);
                      }}
                      aria-label={t.emojiTitle}
                      title={t.emojiTitle}
                      className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                        showComposerEmoji
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400'
                      }`}
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleDictation()}
                      aria-label={isDictating ? t.dictationStop : t.dictationStart}
                      title={isDictating ? t.dictationStop : t.dictationStart}
                      className={`hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                        isDictating
                          ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-600 dark:text-red-400'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400'
                      }`}
                    >
                      {isDictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>

                    {/* Send Choices Popover Menu */}
                    {showSendMenu && (
                      <div className="absolute bottom-full start-0 mb-2 z-30 w-72 max-w-[calc(100vw-1.5rem)] max-h-[60dvh] overflow-y-auto p-1.5 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl space-y-1">
                        {!editingMessage && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setShowSendMenu(false);
                                fileInputRef.current?.click();
                              }}
                              disabled={isPreparingAttachment}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                            >
                              <Paperclip className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span>{t.attachFileMenu}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowSendMenu(false);
                                cameraInputRef.current?.click();
                              }}
                              disabled={isPreparingAttachment}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                            >
                              <Camera className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                              <span>{t.attachPhotoCamera}</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setShowSendMenu(false);
                            setShowComposerEmoji(true);
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                        >
                          <Smile className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span>{t.emojiTitle}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSendMenu(false);
                            handleToggleDictation();
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
                        >
                          {isDictating ? (
                            <MicOff className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                          ) : (
                            <Mic className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          )}
                          <span>{isDictating ? t.dictationStop : t.dictationStart}</span>
                        </button>

                        <div className="my-1 border-t border-slate-200/80 dark:border-slate-800" />

                        <button
                          type="button"
                          disabled={!latestOwnMessage}
                          onClick={() => {
                            if (latestOwnMessage) {
                              startEditingInComposer(latestOwnMessage);
                            }
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 disabled:opacity-45 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors text-start cursor-pointer"
                        >
                          <Pencil className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <span className="block">{t.editLastSentMenu}</span>
                            {!latestOwnMessage && (
                              <span className="block text-[11px] font-normal text-slate-400 dark:text-slate-500">
                                {t.noMessageToEditYet}
                              </span>
                            )}
                          </div>
                        </button>

                        {!confirmLastMsgDelete || !latestMessage ? (
                          <button
                            type="button"
                            disabled={!latestMessage}
                            onClick={() => {
                              if (latestMessage) setConfirmLastMsgDelete(true);
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center gap-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-45 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors text-start cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <div className="min-w-0">
                              <span className="block">{t.deleteLastMessageMenu}</span>
                              {!latestMessage && (
                                <span className="block text-[11px] font-normal text-slate-400 dark:text-slate-500">
                                  {t.noMessageToDeleteYet}
                                </span>
                              )}
                            </div>
                          </button>
                        ) : (
                          <div className="p-2 rounded-xl bg-red-50 dark:bg-red-950/40 space-y-2">
                            <p className="text-xs font-medium text-red-700 dark:text-red-300">
                              {t.confirmDeleteMsg}
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const targetId = latestMessage.id;
                                  setShowSendMenu(false);
                                  setConfirmLastMsgDelete(false);
                                  void handleDeleteMessage(targetId);
                                }}
                                className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                              >
                                {t.delete}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmLastMsgDelete(false)}
                                className="flex-1 min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {showComposerEmoji && (
                      <div className="absolute bottom-full start-0 mb-2 z-30 w-[min(22rem,calc(100vw-1.5rem))] bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
                        <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {t.emojiTitle} ({COMPOSER_EMOJIS.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowComposerEmoji(false)}
                            aria-label={t.close}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-8 gap-1 p-2 max-h-56 overflow-y-auto">
                          {COMPOSER_EMOJIS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => insertComposerEmoji(emoji)}
                              className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-lg transition-transform active:scale-95 cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <textarea
                    ref={composerRef}
                    rows={1}
                    maxLength={VALIDATION_CONSTANTS.MESSAGE_TEXT_MAX_LENGTH}
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    onPaste={(e) => void handleComposerPaste(e)}
                    placeholder={
                      editingMessage
                        ? t.editingMessageBanner
                        : isPreparingAttachment
                        ? t.preparingFile
                        : isDictating
                        ? t.speakNowDictation
                        : `${t.writeMessageTo} ${activeDisplay.title}...`
                    }
                    className="flex-1 min-h-[44px] px-3.5 sm:px-4 py-2.5 text-sm bg-slate-50 dark:bg-[#090D16] border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 text-slate-900 dark:text-white resize-none max-h-32 leading-relaxed"
                  />

                  <button
                    type="submit"
                    disabled={
                      editingMessage
                        ? !composerText.trim() || isSending
                        : (!composerText.trim() && !pendingAttachment) || isSending || isPreparingAttachment
                    }
                    aria-label={editingMessage ? t.saveEditBtn : t.sendBtn}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 disabled:opacity-50 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {editingMessage ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span className="hidden sm:inline">{t.saveEditBtn}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 rtl:rotate-180" />
                        <span className="hidden sm:inline">{t.sendBtn}</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
              )}
            </div>
          </>
        ) : (
          /* Empty State when no conversation selected */
          <div className="relative flex-1 flex flex-col items-center justify-center p-8 text-center overflow-hidden">
            {activeWallpaperUrl && (
              <>
                <img
                  src={activeWallpaperUrl}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-slate-50/55 dark:bg-[#090D16]/65 pointer-events-none"
                />
              </>
            )}
            <div className="relative z-10 max-w-md space-y-6 p-6 rounded-3xl bg-white/85 dark:bg-[#0F1623]/85 backdrop-blur-md border border-slate-200/70 dark:border-slate-800/70 shadow-sm">
              <div className="flex justify-center">
                <BrandLogo size="lg" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {t.emptyStateTitle}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.emptyStateDesc}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>{t.newConversation}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleStartPersonalNotes()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t.personalNotes}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowWallpaperModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{t.wallpaperBtn}</span>
                </button>
              </div>
              <div className="pt-2 flex justify-center">
                <PWAInstallButton alwaysShowGuide />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Optional Right Info Drawer */}
      {showInfoDrawer && activeConversation && (
        <ConversationInfoDrawer
          conversation={activeConversation}
          currentUid={uid}
          directoryMap={directoryMap}
          allDirectory={directory}
          blockedUids={blockedUids}
          onBlockContact={(target) => blockContact(uid, target)}
          onUnblockContact={(blockedUid) => unblockContact(uid, blockedUid)}
          onRenameGroup={(title) => renameGroupConversation(activeConversation.id, title)}
          onUpdateParticipants={(ids) => updateGroupParticipants(activeConversation.id, ids)}
          onLeaveGroup={async () => {
            await leaveGroupConversation(
              activeConversation.id,
              activeConversation.participantIds,
              uid
            );
            setActiveConvId(null);
            setShowInfoDrawer(false);
          }}
          onDeleteConversation={async () => {
            await deleteConversation(activeConversation.id);
            if (activeDirectPeerUid) {
              const saved = userContactsMap.get(activeDirectPeerUid);
              await upsertUserContact(uid, {
                contactUid: activeDirectPeerUid,
                displayName: activeDisplay?.title || activeConversation.title,
                phone: saved?.phone,
                email: saved?.email,
                added: false,
                hidden: true,
              });
            }
            setActiveConvId(null);
            setShowInfoDrawer(false);
          }}
          onOpenContactMenu={(e) => openContactContextMenu(e, activeConversation)}
          onClose={() => setShowInfoDrawer(false)}
        />
      )}

      {/* Modals */}
      {showNewModal && (
        <NewConversationModal
          currentUid={uid}
          directory={directory}
          userContacts={userContacts}
          blockedUids={blockedUids}
          existingConversations={conversations}
          onStartDirect={async (target) => {
            try {
              const convId = await createDirectConversation(uid, target, conversations);
              setComposerError(null);
              setActiveConvId(convId);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              if (
                msg.includes('permission-denied') ||
                msg.includes('Missing or insufficient permissions')
              ) {
                setComposerError(t.blockedByPeerError);
              }
            }
          }}
          onCreateGroup={async (title, memberUids) => {
            const convId = await createGroupConversation(uid, title, memberUids);
            setActiveConvId(convId);
          }}
          onBlockContact={(target) => blockContact(uid, target)}
          onUnblockContact={(blockedUid) => unblockContact(uid, blockedUid)}
          onSaveContact={(input) => upsertUserContact(uid, input)}
          onDeleteContact={async (target) => {
            const matchingDirectConvs = conversations.filter(
              (c) =>
                c.type === 'direct' &&
                c.participantIds.length === 2 &&
                c.participantIds.includes(uid) &&
                c.participantIds.includes(target.uid)
            );
            for (const c of matchingDirectConvs) {
              await deleteConversation(c.id);
              if (activeConvId === c.id) {
                setActiveConvId(null);
                setShowInfoDrawer(false);
              }
            }
            await upsertUserContact(uid, {
              contactUid: target.uid,
              displayName: target.displayName,
              phone: target.phone,
              email: target.email,
              added: false,
              hidden: true,
            });
          }}
          onClose={() => setShowNewModal(false)}
        />
      )}

      {showProfileModal && (
        <ProfileModal
          blockedContacts={blockedContacts}
          onUnblockContact={(blockedUid) => unblockContact(uid, blockedUid)}
          onOpenWallpaperModal={() => setShowWallpaperModal(true)}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {showSoundModal && (
        <SoundSettingsModal
          prefs={soundPrefs}
          onChangePrefs={handleChangeSoundPrefs}
          onClose={() => setShowSoundModal(false)}
        />
      )}

      {showWallpaperModal && (
        <WallpaperModal
          pref={wallpaperPref}
          onChangePref={handleChangeWallpaperPref}
          onClose={() => setShowWallpaperModal(false)}
        />
      )}

      {callOverlay && activeConversation && activeDisplay && (
        <CallOverlay
          conversationId={activeConversation.id}
          conversationTitle={activeDisplay.title}
          currentUid={uid}
          currentUserName={profile?.displayName ?? user?.displayName ?? t.userFallback}
          mode={callOverlay.mode}
          callType={callOverlay.callType}
          incomingCall={callOverlay.incomingCall}
          activeCallFromDb={activeCallFromDb}
          onCallStarted={(callId) =>
            setCallOverlay((prev) => (prev ? { ...prev, activeCallId: callId } : prev))
          }
          onClose={() => setCallOverlay(null)}
        />
      )}

      {/* Mobile / Touch Message Action Bottom Sheet */}
      {mobileActionMessage && (
        <div
          onClick={() => {
            setMobileActionMessage(null);
            setConfirmMobileDelete(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#0F1623] rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 space-y-3"
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-1 md:hidden" />

            <div className="flex items-start justify-between gap-3 px-1">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {mobileActionMessage.senderId === uid
                    ? t.you
                    : directoryMap.get(mobileActionMessage.senderId)?.displayName ??
                      mobileActionMessage.senderName}
                </p>
                <p className="text-sm text-slate-700 dark:text-slate-200 truncate mt-0.5">
                  {mobileActionMessage.text ||
                    (mobileActionMessage.attachmentName
                      ? `📎 ${mobileActionMessage.attachmentName}`
                      : '')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileActionMessage(null);
                  setConfirmMobileDelete(false);
                }}
                aria-label={t.close}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Emoji Reaction Row */}
            <div className="grid grid-cols-6 gap-1 p-1.5 bg-slate-100 dark:bg-[#090D16] rounded-2xl">
              {ALLOWED_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    const targetId = mobileActionMessage.id;
                    setMobileActionMessage(null);
                    void handleToggleReaction(targetId, emoji);
                  }}
                  className="min-h-[42px] flex items-center justify-center rounded-xl hover:bg-white dark:hover:bg-[#162033] text-lg transition-transform active:scale-95 cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>

            {/* Action Rows */}
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setEditingMessage(null);
                  setReplyTo(mobileActionMessage);
                  setMobileActionMessage(null);
                  setTimeout(() => composerRef.current?.focus(), 30);
                }}
                className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-start cursor-pointer"
              >
                <Reply className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{t.reply}</span>
              </button>

              {mobileActionMessage.senderId === uid && (
                <button
                  type="button"
                  onClick={() => startEditingInComposer(mobileActionMessage)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors text-start cursor-pointer"
                >
                  <Pencil className="w-4 h-4 shrink-0" />
                  <span>{t.editSentMessageBtn}</span>
                </button>
              )}

              {mobileActionMessage.text && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(mobileActionMessage.text);
                    setCopiedNotice(true);
                    setTimeout(() => {
                      setCopiedNotice(false);
                      setMobileActionMessage(null);
                    }, 550);
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-start cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Copy className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>{t.copyText}</span>
                  </span>
                  {copiedNotice && (
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {t.copiedNotice}
                    </span>
                  )}
                </button>
              )}

              {/* Delete available for ALL messages (sent or received) */}
              {!confirmMobileDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmMobileDelete(true)}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-start cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>{t.deleteMessageBtn}</span>
                </button>
              ) : (
                <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 space-y-2.5">
                  <p className="text-xs font-medium text-red-800 dark:text-red-200">
                    {t.confirmDeleteMsg}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = mobileActionMessage.id;
                        setMobileActionMessage(null);
                        setConfirmMobileDelete(false);
                        void handleDeleteMessage(targetId);
                      }}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors cursor-pointer"
                    >
                      {t.delete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmMobileDelete(false)}
                      className="flex-1 min-h-[44px] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Right-Click Contact / Conversation Context Menu */}
      {contactContextMenu && (() => {
        const targetConv = contactContextMenu.conv;
        const disp = getConversationDisplay(targetConv);
        const peerUid = disp.directPeerUid;
        const isBlocked = Boolean(peerUid && blockedUids.has(peerUid));
        const isOwner = targetConv.createdBy === uid;
        const canDeleteTarget =
          isOwner || (targetConv.type === 'direct' && targetConv.participantIds.includes(uid));

        return (
          <>
            <div
              aria-hidden="true"
              onClick={() => setContactContextMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContactContextMenu(null);
              }}
              className="fixed inset-0 z-50"
            />
            <div
              ref={contactContextMenuRef}
              role="menu"
              className="fixed z-50 w-64 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-1.5 space-y-1"
            >
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2.5">
                <Avatar
                  name={disp.title}
                  photoURL={disp.photoURL}
                  isGroup={disp.isGroup}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {disp.title}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {isBlocked ? t.contactBlockedBadge : disp.subtitle}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveConvId(targetConv.id);
                  setShowInfoDrawer(true);
                  setContactContextMenu(null);
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-start cursor-pointer"
              >
                <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>{t.threadDetails}</span>
              </button>

              {(peerUid || canDeleteTarget) && (
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
              )}

              {peerUid && (
                isBlocked ? (
                  <button
                    type="button"
                    disabled={contextMenuBusy}
                    onClick={async () => {
                      setContextMenuBusy(true);
                      try {
                        await unblockContact(uid, peerUid);
                        setContactContextMenu(null);
                      } catch (err) {
                        setComposerError(err instanceof Error ? err.message : String(err));
                      } finally {
                        setContextMenuBusy(false);
                      }
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors text-start cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{t.unblockContact}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={contextMenuBusy}
                    onClick={async () => {
                      setContextMenuBusy(true);
                      try {
                        await blockContact(uid, {
                          uid: peerUid,
                          displayName: disp.title,
                          photoURL: disp.photoURL,
                        });
                        setContactContextMenu(null);
                      } catch (err) {
                        setComposerError(err instanceof Error ? err.message : String(err));
                      } finally {
                        setContextMenuBusy(false);
                      }
                    }}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors text-start cursor-pointer"
                  >
                    <Ban className="w-4 h-4 shrink-0" />
                    <span>{t.blockContact}</span>
                  </button>
                )
              )}

              {peerUid && !isBlocked && canDeleteTarget && (
                <button
                  type="button"
                  disabled={contextMenuBusy}
                  onClick={async () => {
                    setContextMenuBusy(true);
                    try {
                      await blockContact(uid, {
                        uid: peerUid,
                        displayName: disp.title,
                        photoURL: disp.photoURL,
                      });
                      await deleteConversation(targetConv.id);
                      const saved = userContactsMap.get(peerUid);
                      await upsertUserContact(uid, {
                        contactUid: peerUid,
                        displayName: disp.title,
                        phone: saved?.phone,
                        email: saved?.email,
                        added: false,
                        hidden: true,
                      });
                      if (activeConvId === targetConv.id) {
                        setActiveConvId(null);
                        setShowInfoDrawer(false);
                      }
                      setContactContextMenu(null);
                    } catch (err) {
                      setComposerError(err instanceof Error ? err.message : String(err));
                    } finally {
                      setContextMenuBusy(false);
                    }
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-start cursor-pointer"
                >
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>{t.blockAndDeleteBtn}</span>
                </button>
              )}

              {canDeleteTarget && (
                !contactContextMenu.confirmDelete ? (
                  <button
                    type="button"
                    disabled={contextMenuBusy}
                    onClick={() =>
                      setContactContextMenu((prev) =>
                        prev ? { ...prev, confirmDelete: true } : null
                      )
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-start cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>{peerUid ? t.deleteContactBtn : t.deleteConversation}</span>
                  </button>
                ) : (
                  <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-900/60 space-y-2">
                    <p className="text-xs text-red-700 dark:text-red-300">
                      {peerUid ? t.confirmDeleteContact : t.confirmDeleteConversation}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={contextMenuBusy}
                        onClick={async () => {
                          setContextMenuBusy(true);
                          try {
                            await deleteConversation(targetConv.id);
                            if (peerUid) {
                              const saved = userContactsMap.get(peerUid);
                              await upsertUserContact(uid, {
                                contactUid: peerUid,
                                displayName: disp.title,
                                phone: saved?.phone,
                                email: saved?.email,
                                added: false,
                                hidden: true,
                              });
                            }
                            if (activeConvId === targetConv.id) {
                              setActiveConvId(null);
                              setShowInfoDrawer(false);
                            }
                            setContactContextMenu(null);
                          } catch (err) {
                            setComposerError(err instanceof Error ? err.message : String(err));
                          } finally {
                            setContextMenuBusy(false);
                          }
                        }}
                        className="flex-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
                      >
                        {t.delete}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setContactContextMenu((prev) =>
                            prev ? { ...prev, confirmDelete: false } : null
                          )
                        }
                        className="flex-1 min-h-[34px] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  </div>
                )
              )}
            </div>
          </>
        );
      })()}
    </div>
  );
}
