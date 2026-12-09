import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeDisplayName, sanitizeString, VALIDATION_CONSTANTS } from '../lib/validation';
import type { CallSession, CallType, IceCandidateDoc } from '../types/messaging';

export function subscribeToActiveCall(
  conversationId: string,
  onUpdate: (call: CallSession | null) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/calls`;
  const q = query(
    collection(db, 'conversations', conversationId, 'calls'),
    where('status', 'in', ['ringing', 'active']),
    limit(5)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      if (snapshot.empty) {
        onUpdate(null);
        return;
      }
      const calls = snapshot.docs.map((d) => d.data() as CallSession);
      calls.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
      onUpdate(calls[0] ?? null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createCallSession(
  conversationId: string,
  callerId: string,
  callerNameInput: string,
  callType: CallType,
  offerSdp: string
): Promise<string> {
  const callRef = doc(collection(db, 'conversations', conversationId, 'calls'));
  const callId = callRef.id;
  const path = `conversations/${conversationId}/calls/${callId}`;
  const callerName = sanitizeDisplayName(callerNameInput, 'Utilisateur');
  const trimmedSdp = offerSdp.slice(0, VALIDATION_CONSTANTS.SDP_MAX_LENGTH);

  try {
    await setDoc(callRef, {
      id: callId,
      conversationId,
      callerId,
      callerName,
      callType,
      status: 'ringing',
      offerSdp: trimmedSdp,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function answerCallSession(
  conversationId: string,
  callId: string,
  calleeId: string,
  answerSdp: string
): Promise<void> {
  const path = `conversations/${conversationId}/calls/${callId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'calls', callId), {
      calleeId,
      answerSdp: answerSdp.slice(0, VALIDATION_CONSTANTS.SDP_MAX_LENGTH),
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endCallSession(
  conversationId: string,
  callId: string
): Promise<void> {
  const path = `conversations/${conversationId}/calls/${callId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'calls', callId), {
      status: 'ended',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Ignore if already ended by the other peer
    const msg = error instanceof Error ? error.message : String(error);
    if (!msg.includes('permission-denied') && !msg.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function addIceCandidateDoc(
  conversationId: string,
  callId: string,
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  const candidateStr = sanitizeString(candidate.candidate ?? '', VALIDATION_CONSTANTS.CANDIDATE_MAX_LENGTH);
  if (!candidateStr) return;

  const candRef = doc(
    collection(db, 'conversations', conversationId, 'calls', callId, 'candidates')
  );
  const candId = candRef.id;
  const path = `conversations/${conversationId}/calls/${callId}/candidates/${candId}`;

  const payload: Record<string, unknown> = {
    id: candId,
    callId,
    senderId,
    candidateStr,
    createdAt: serverTimestamp(),
  };

  if (typeof candidate.sdpMid === 'string' && candidate.sdpMid.length <= 64) {
    payload.sdpMid = candidate.sdpMid;
  }
  if (
    typeof candidate.sdpMLineIndex === 'number' &&
    Number.isInteger(candidate.sdpMLineIndex) &&
    candidate.sdpMLineIndex >= 0 &&
    candidate.sdpMLineIndex <= 32
  ) {
    payload.sdpMLineIndex = candidate.sdpMLineIndex;
  }

  try {
    await setDoc(candRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToRemoteIceCandidates(
  conversationId: string,
  callId: string,
  myUid: string,
  onCandidate: (cand: IceCandidateDoc) => void
): Unsubscribe {
  const path = `conversations/${conversationId}/calls/${callId}/candidates`;
  const q = query(
    collection(db, 'conversations', conversationId, 'calls', callId, 'candidates'),
    limit(100)
  );
  const seen = new Set<string>();

  return onSnapshot(
    q,
    (snapshot) => {
      for (const change of snapshot.docChanges()) {
        if (change.type === 'added') {
          const data = change.doc.data() as IceCandidateDoc;
          if (data.senderId !== myUid && !seen.has(data.id)) {
            seen.add(data.id);
            onCandidate(data);
          }
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
