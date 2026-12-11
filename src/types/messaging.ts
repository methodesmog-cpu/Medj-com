import type { Timestamp } from 'firebase/firestore';

export type AllowedEmoji =
  | '👍'
  | '❤️'
  | '😂'
  | '😮'
  | '🎉'
  | '🙏'
  | '🔥'
  | '👏'
  | '😍'
  | '😢'
  | '🤔'
  | '💯';

export type MessageDeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read';

export interface UserPrivate {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  phoneNumber?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DirectoryProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  hasPhone?: boolean;
  phoneHash?: string;
  hasEmail?: boolean;
  emailHash?: string;
  isDiscoverable: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ConversationType = 'direct' | 'group';

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  createdBy: string;
  participantIds: string[];
  lastMessageText: string;
  lastMessageSenderId?: string;
  lastMessageDeliveredTo?: string[];
  lastMessageReadBy?: string[];
  lastMessageAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ReactionsMap = Partial<Record<AllowedEmoji, string[]>>;

export interface MessageAttachment {
  attachmentName: string;
  attachmentType: string;
  attachmentSize: number;
  attachmentData: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  attachmentName?: string;
  attachmentType?: string;
  attachmentSize?: number;
  attachmentData?: string;
  deliveredTo?: string[];
  readBy?: string[];
  replyToId?: string;
  replyToText?: string;
  replyToSenderName?: string;
  reactions?: ReactionsMap;
  edited: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended';

export interface CallSession {
  id: string;
  conversationId: string;
  callerId: string;
  callerName: string;
  calleeId?: string;
  callType: CallType;
  status: CallStatus;
  offerSdp: string;
  answerSdp?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface IceCandidateDoc {
  id: string;
  callId: string;
  senderId: string;
  candidateStr: string;
  sdpMid?: string;
  sdpMLineIndex?: number;
  createdAt: Timestamp;
}

export interface BlockedContact {
  blockedUid: string;
  displayName: string;
  photoURL?: string;
  createdAt: Timestamp;
}

export interface UserContact {
  contactUid: string;
  displayName: string;
  phone?: string;
  email?: string;
  added: boolean;
  hidden: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
