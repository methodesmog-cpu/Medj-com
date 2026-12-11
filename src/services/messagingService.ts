import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ALLOWED_EMOJIS,
  getCandidatePhoneHashes,
  hashEmailAddress,
  sanitizeDisplayName,
  sanitizePhotoUrl,
  sanitizeString,
  VALIDATION_CONSTANTS,
} from '../lib/validation';
import type {
  AllowedEmoji,
  BlockedContact,
  Conversation,
  DirectoryProfile,
  Message,
  MessageAttachment,
  MessageDeliveryStatus,
  ReactionsMap,
  UserContact,
} from '../types/messaging';

export function getMessageDeliveryInfo(
  message: Pick<Message, 'senderId' | 'deliveredTo' | 'readBy'>,
  participantIds: string[]
): { status: MessageDeliveryStatus; label: string } {
  const others = participantIds.filter((id) => id !== message.senderId);
  if (others.length === 0) {
    return { status: 'read', label: 'Note enregistrée' };
  }

  const readCount = others.filter((id) => message.readBy?.includes(id)).length;
  if (readCount > 0) {
    if (others.length === 1) {
      return { status: 'read', label: 'Message lu' };
    }
    return {
      status: 'read',
      label: readCount === others.length ? 'Lu par tous' : `Lu par ${readCount}/${others.length}`,
    };
  }

  const deliveredCount = others.filter((id) => message.deliveredTo?.includes(id)).length;
  if (deliveredCount > 0) {
    if (others.length === 1) {
      return { status: 'delivered', label: 'Message reçu' };
    }
    return {
      status: 'delivered',
      label:
        deliveredCount === others.length
          ? 'Reçu par tous'
          : `Reçu par ${deliveredCount}/${others.length}`,
    };
  }

  return { status: 'sent', label: 'Message envoyé' };
}

export function getConversationLastMessageStatus(
  conv: Conversation,
  currentUid: string
): { status: MessageDeliveryStatus; label: string } | null {
  if (!conv.lastMessageText || conv.lastMessageSenderId !== currentUid) {
    return null;
  }
  const others = conv.participantIds.filter((id) => id !== currentUid);
  if (others.length === 0) {
    return { status: 'read', label: 'Note enregistrée' };
  }
  const readCount = others.filter((id) => conv.lastMessageReadBy?.includes(id)).length;
  if (readCount > 0) {
    return { status: 'read', label: 'Message lu' };
  }
  const deliveredCount = others.filter((id) => conv.lastMessageDeliveredTo?.includes(id)).length;
  if (deliveredCount > 0) {
    return { status: 'delivered', label: 'Message reçu' };
  }
  return { status: 'sent', label: 'Message envoyé' };
}

export function subscribeToDirectory(
  onUpdate: (profiles: DirectoryProfile[]) => void
): Unsubscribe {
  const path = 'directory';
  const q = query(
    collection(db, path),
    where('isDiscoverable', '==', true),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as DirectoryProfile);
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function findDirectoryProfilesByPhone(
  phoneInput: string
): Promise<DirectoryProfile[]> {
  const hashes = await getCandidatePhoneHashes(phoneInput);
  if (hashes.length === 0) return [];
  const path = 'directory';
  try {
    const q = query(
      collection(db, path),
      where('isDiscoverable', '==', true),
      where('phoneHash', 'in', hashes),
      limit(5)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DirectoryProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function findDirectoryProfilesByEmail(
  emailInput: string
): Promise<DirectoryProfile[]> {
  const hash = await hashEmailAddress(emailInput);
  if (!hash) return [];
  const path = 'directory';
  try {
    const q = query(
      collection(db, path),
      where('isDiscoverable', '==', true),
      where('emailHash', '==', hash),
      limit(5)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DirectoryProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToUserContacts(
  uid: string,
  onUpdate: (contacts: UserContact[]) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(collection(db, 'users', uid, 'contacts'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as UserContact);
      list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function upsertUserContact(
  currentUid: string,
  input: {
    contactUid: string;
    displayName: string;
    phone?: string;
    email?: string;
    added: boolean;
    hidden: boolean;
  }
): Promise<void> {
  if (!currentUid || !input.contactUid || currentUid === input.contactUid) return;
  const path = `users/${currentUid}/contacts/${input.contactUid}`;
  const ref = doc(db, 'users', currentUid, 'contacts', input.contactUid);
  const displayName = sanitizeDisplayName(input.displayName, 'Utilisateur');
  const phone = sanitizeString(input.phone ?? '', VALIDATION_CONSTANTS.PHONE_MAX_LENGTH);
  const email = sanitizeString(input.email ?? '', VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName,
        phone,
        email,
        added: Boolean(input.added),
        hidden: Boolean(input.hidden),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        contactUid: input.contactUid,
        displayName,
        phone,
        email,
        added: Boolean(input.added),
        hidden: Boolean(input.hidden),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToBlockedContacts(
  uid: string,
  onUpdate: (blocked: BlockedContact[]) => void
): Unsubscribe {
  const path = `users/${uid}/blocked`;
  const q = query(collection(db, 'users', uid, 'blocked'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as BlockedContact);
      list.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function blockContact(
  currentUid: string,
  target: { uid: string; displayName: string; photoURL?: string }
): Promise<void> {
  if (!currentUid || !target.uid || currentUid === target.uid) return;
  const path = `users/${currentUid}/blocked/${target.uid}`;
  const payload: Record<string, unknown> = {
    blockedUid: target.uid,
    displayName: sanitizeDisplayName(target.displayName, 'Utilisateur'),
    createdAt: serverTimestamp(),
  };
  const cleanPhoto = sanitizePhotoUrl(target.photoURL);
  if (cleanPhoto) {
    payload.photoURL = cleanPhoto;
  }
  try {
    await setDoc(doc(db, 'users', currentUid, 'blocked', target.uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function unblockContact(
  currentUid: string,
  blockedUid: string
): Promise<void> {
  if (!currentUid || !blockedUid) return;
  const path = `users/${currentUid}/blocked/${blockedUid}`;
  try {
    await deleteDoc(doc(db, 'users', currentUid, 'blocked', blockedUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToConversations(
  uid: string,
  onUpdate: (conversations: Conversation[]) => void
): Unsubscribe {
  const path = 'conversations';
  const q = query(
    collection(db, path),
    where('participantIds', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Conversation);
      list.sort((a, b) => {
        const tA = a.lastMessageAt?.toMillis?.() ?? 0;
        const tB = b.lastMessageAt?.toMillis?.() ?? 0;
        return tB - tA;
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToMessages(
  conversationId: string,
  onUpdate: (messages: Message[]) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Message);
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createDirectConversation(
  currentUid: string,
  targetProfile: DirectoryProfile,
  existingConversations: Conversation[]
): Promise<string> {
  const isSelf = currentUid === targetProfile.uid;
  const existing = existingConversations.find((c) => {
    if (c.type !== 'direct') return false;
    if (isSelf) {
      return c.participantIds.length === 1 && c.participantIds[0] === currentUid;
    }
    return (
      c.participantIds.length === 2 &&
      c.participantIds.includes(currentUid) &&
      c.participantIds.includes(targetProfile.uid)
    );
  });

  if (existing) {
    return existing.id;
  }

  const convRef = doc(collection(db, 'conversations'));
  const convId = convRef.id;
  const participantIds = isSelf ? [currentUid] : [currentUid, targetProfile.uid];
  const title = isSelf
    ? 'Notes personnelles'
    : sanitizeDisplayName(targetProfile.displayName, 'Discussion');

  try {
    await setDoc(convRef, {
      id: convId,
      type: 'direct',
      title,
      createdBy: currentUid,
      participantIds,
      lastMessageText: '',
      lastMessageSenderId: '',
      lastMessageDeliveredTo: [],
      lastMessageReadBy: [],
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}`);
  }
}

export async function createGroupConversation(
  currentUid: string,
  titleInput: string,
  memberUids: string[]
): Promise<string> {
  const convRef = doc(collection(db, 'conversations'));
  const convId = convRef.id;
  const uniqueMembers = Array.from(new Set([currentUid, ...memberUids])).slice(
    0,
    VALIDATION_CONSTANTS.PARTICIPANTS_MAX
  );
  const title =
    sanitizeString(titleInput, VALIDATION_CONSTANTS.TITLE_MAX_LENGTH) || 'Nouveau salon';

  try {
    await setDoc(convRef, {
      id: convId,
      type: 'group',
      title,
      createdBy: currentUid,
      participantIds: uniqueMembers,
      lastMessageText: '',
      lastMessageSenderId: '',
      lastMessageDeliveredTo: [],
      lastMessageReadBy: [],
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}`);
  }
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  senderNameInput: string,
  textInput: string,
  replyTo?: { id: string; text: string; senderName: string } | null,
  attachment?: MessageAttachment | null
): Promise<void> {
  const text = sanitizeString(textInput, VALIDATION_CONSTANTS.MESSAGE_TEXT_MAX_LENGTH);
  if (!text && !attachment) return;

  const senderName = sanitizeDisplayName(senderNameInput, 'Utilisateur');
  const msgRef = doc(collection(db, 'conversations', conversationId, 'messages'));
  const msgId = msgRef.id;
  const convRef = doc(db, 'conversations', conversationId);

  const msgPayload: Record<string, unknown> = {
    id: msgId,
    conversationId,
    senderId,
    senderName,
    text,
    deliveredTo: [senderId],
    readBy: [senderId],
    edited: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (attachment) {
    msgPayload.attachmentName = sanitizeString(
      attachment.attachmentName,
      VALIDATION_CONSTANTS.ATTACHMENT_NAME_MAX_LENGTH
    );
    msgPayload.attachmentType = sanitizeString(
      attachment.attachmentType,
      VALIDATION_CONSTANTS.ATTACHMENT_TYPE_MAX_LENGTH
    );
    msgPayload.attachmentSize = Math.min(
      VALIDATION_CONSTANTS.ATTACHMENT_SIZE_MAX,
      Math.max(1, Math.round(attachment.attachmentSize))
    );
    msgPayload.attachmentData = attachment.attachmentData.slice(
      0,
      VALIDATION_CONSTANTS.ATTACHMENT_DATA_MAX_LENGTH
    );
  }

  if (replyTo) {
    msgPayload.replyToId = sanitizeString(replyTo.id, VALIDATION_CONSTANTS.ID_MAX_LENGTH);
    msgPayload.replyToText = sanitizeString(
      replyTo.text || 'Pièce jointe',
      VALIDATION_CONSTANTS.REPLY_TEXT_MAX_LENGTH
    );
    msgPayload.replyToSenderName = sanitizeDisplayName(replyTo.senderName, 'Utilisateur');
  }

  const rawPreview = text || (attachment ? `📎 ${attachment.attachmentName}` : '');
  const previewText = sanitizeString(rawPreview, VALIDATION_CONSTANTS.LAST_MESSAGE_TEXT_MAX_LENGTH);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, msgPayload);
    batch.update(convRef, {
      lastMessageText: previewText,
      lastMessageSenderId: senderId,
      lastMessageDeliveredTo: [senderId],
      lastMessageReadBy: [senderId],
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `conversations/${conversationId}/messages/${msgId}`
    );
  }
}

export async function acknowledgeConversationDelivered(
  conversationId: string,
  uid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      lastMessageDeliveredTo: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background receipt update
  }
}

export async function acknowledgeMessagesReceipt(
  conversationId: string,
  uid: string,
  messages: Message[],
  conversation: Conversation | null
): Promise<void> {
  const pendingMsgs = messages.filter(
    (m) =>
      m.senderId !== uid &&
      (!m.deliveredTo?.includes(uid) || !m.readBy?.includes(uid))
  );

  const needsConvUpdate = Boolean(
    conversation &&
      conversation.lastMessageSenderId &&
      conversation.lastMessageSenderId !== uid &&
      (!conversation.lastMessageDeliveredTo?.includes(uid) ||
        !conversation.lastMessageReadBy?.includes(uid))
  );

  if (pendingMsgs.length === 0 && !needsConvUpdate) {
    return;
  }

  try {
    const batch = writeBatch(db);
    for (const msg of pendingMsgs.slice(0, 100)) {
      batch.update(doc(db, 'conversations', conversationId, 'messages', msg.id), {
        deliveredTo: arrayUnion(uid),
        readBy: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
    }
    if (needsConvUpdate) {
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessageDeliveredTo: arrayUnion(uid),
        lastMessageReadBy: arrayUnion(uid),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch {
    // Non-fatal background receipt update
  }
}

export async function editMessage(
  conversationId: string,
  messageId: string,
  newTextInput: string,
  isLatestMessage: boolean,
  senderId: string
): Promise<void> {
  const text = sanitizeString(newTextInput, VALIDATION_CONSTANTS.MESSAGE_TEXT_MAX_LENGTH);
  if (!text) return;

  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  try {
    if (isLatestMessage) {
      const batch = writeBatch(db);
      batch.update(msgRef, {
        text,
        edited: true,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessageText: sanitizeString(text, VALIDATION_CONSTANTS.LAST_MESSAGE_TEXT_MAX_LENGTH),
        lastMessageSenderId: senderId,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(msgRef, {
        text,
        edited: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function deleteMessage(
  conversationId: string,
  messageId: string,
  previousMessage: Message | null,
  isLatestMessage: boolean
): Promise<void> {
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  try {
    if (isLatestMessage) {
      const batch = writeBatch(db);
      batch.delete(msgRef);
      const prevPreview = previousMessage
        ? previousMessage.text || (previousMessage.attachmentName ? `📎 ${previousMessage.attachmentName}` : '')
        : '';
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessageText: sanitizeString(
          prevPreview,
          VALIDATION_CONSTANTS.LAST_MESSAGE_TEXT_MAX_LENGTH
        ),
        lastMessageSenderId: '',
        lastMessageDeliveredTo: [],
        lastMessageReadBy: [],
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await deleteDoc(msgRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: AllowedEmoji,
  uid: string,
  currentReactions?: ReactionsMap
): Promise<void> {
  if (!ALLOWED_EMOJIS.includes(emoji)) return;

  const nextReactions: ReactionsMap = {};
  for (const key of ALLOWED_EMOJIS) {
    const existingList = currentReactions?.[key];
    if (existingList && existingList.length > 0) {
      nextReactions[key] = [...existingList];
    }
  }

  const list = nextReactions[emoji] ?? [];
  if (list.includes(uid)) {
    const filtered = list.filter((id) => id !== uid);
    if (filtered.length > 0) {
      nextReactions[emoji] = filtered;
    } else {
      delete nextReactions[emoji];
    }
  } else if (list.length < VALIDATION_CONSTANTS.PARTICIPANTS_MAX) {
    nextReactions[emoji] = [...list, uid];
  }

  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  try {
    await updateDoc(msgRef, {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function renameGroupConversation(
  conversationId: string,
  newTitleInput: string
): Promise<void> {
  const title = sanitizeString(newTitleInput, VALIDATION_CONSTANTS.TITLE_MAX_LENGTH);
  if (!title) return;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      title,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function updateGroupParticipants(
  conversationId: string,
  participantIds: string[]
): Promise<void> {
  const bounded = Array.from(new Set(participantIds)).slice(
    0,
    VALIDATION_CONSTANTS.PARTICIPANTS_MAX
  );
  if (bounded.length === 0) return;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      participantIds: bounded,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function leaveGroupConversation(
  conversationId: string,
  currentParticipantIds: string[],
  uid: string
): Promise<void> {
  const nextIds = currentParticipantIds.filter((id) => id !== uid);
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      participantIds: nextIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function deleteConversation(conversationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}`);
  }
}
