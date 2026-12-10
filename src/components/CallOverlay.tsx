import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  addIceCandidateDoc,
  answerCallSession,
  createCallSession,
  endCallSession,
  subscribeToRemoteIceCandidates,
} from '../services/callService';
import type { CallSession, CallType } from '../types/messaging';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  conversationId: string;
  conversationTitle: string;
  currentUid: string;
  currentUserName: string;
  mode: 'outgoing' | 'incoming';
  callType: CallType;
  incomingCall?: CallSession | null;
  activeCallFromDb?: CallSession | null;
  onCallStarted: (callId: string) => void;
  onClose: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function CallOverlay({
  conversationId,
  conversationTitle,
  currentUid,
  currentUserName,
  mode,
  callType,
  incomingCall,
  activeCallFromDb,
  onCallStarted,
  onClose,
}: CallOverlayProps) {
  const { t } = useLanguage();
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(callType === 'video');
  const [statusKey, setStatusKey] = useState<
    'init' | 'connecting' | 'waiting' | 'connected' | 'disconnected' | 'error'
  >(mode === 'outgoing' ? 'init' : 'connecting');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const callIdRef = useRef<string | null>(incomingCall?.id ?? null);
  const answerAppliedRef = useRef(false);
  const candidateUnsubRef = useRef<(() => void) | null>(null);

  const statusLabel = {
    init: t.callInit,
    connecting: t.callConnecting,
    waiting: t.callWaiting,
    connected: t.callConnected,
    disconnected: t.callDisconnected,
    error: t.callDeviceError,
  }[statusKey];

  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isConnected]);

  const cleanupResources = () => {
    candidateUnsubRef.current?.();
    candidateUnsubRef.current = null;
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: callType === 'video',
        });

        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current && callType === 'video') {
          localVideoRef.current.srcObject = stream;
        }

        const pc = new RTCPeerConnection(RTC_CONFIG);
        pcRef.current = pc;

        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream);
        });

        const remoteStream = new MediaStream();
        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((track) => {
            remoteStream.addTrack(track);
          });
          if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = remoteStream;
          }
          if (remoteAudioRef.current) {
            remoteAudioRef.current.srcObject = remoteStream;
          }
          setIsConnected(true);
          setStatusKey('connected');
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setIsConnected(true);
            setStatusKey('connected');
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setStatusKey('disconnected');
          }
        };

        const pendingLocalCandidates: RTCIceCandidateInit[] = [];
        pc.onicecandidate = (event) => {
          if (!event.candidate) return;
          const json = event.candidate.toJSON();
          if (callIdRef.current) {
            void addIceCandidateDoc(conversationId, callIdRef.current, currentUid, json);
          } else {
            pendingLocalCandidates.push(json);
          }
        };

        if (mode === 'outgoing') {
          setStatusKey('waiting');
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          const newCallId = await createCallSession(
            conversationId,
            currentUid,
            currentUserName,
            callType,
            offer.sdp ?? ''
          );
          if (cancelled) return;

          callIdRef.current = newCallId;
          onCallStarted(newCallId);

          for (const c of pendingLocalCandidates) {
            void addIceCandidateDoc(conversationId, newCallId, currentUid, c);
          }

          candidateUnsubRef.current = subscribeToRemoteIceCandidates(
            conversationId,
            newCallId,
            currentUid,
            (cand) => {
              void pc.addIceCandidate(
                new RTCIceCandidate({
                  candidate: cand.candidateStr,
                  sdpMid: cand.sdpMid,
                  sdpMLineIndex: cand.sdpMLineIndex,
                })
              );
            }
          );
        } else if (mode === 'incoming' && incomingCall) {
          callIdRef.current = incomingCall.id;
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: 'offer', sdp: incomingCall.offerSdp })
          );
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);

          await answerCallSession(
            conversationId,
            incomingCall.id,
            currentUid,
            answer.sdp ?? ''
          );

          setStatusKey('connected');
          setIsConnected(true);

          for (const c of pendingLocalCandidates) {
            void addIceCandidateDoc(conversationId, incomingCall.id, currentUid, c);
          }

          candidateUnsubRef.current = subscribeToRemoteIceCandidates(
            conversationId,
            incomingCall.id,
            currentUid,
            (cand) => {
              void pc.addIceCandidate(
                new RTCIceCandidate({
                  candidate: cand.candidateStr,
                  sdpMid: cand.sdpMid,
                  sdpMLineIndex: cand.sdpMLineIndex,
                })
              );
            }
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Permission') || msg.includes('NotAllowed')) {
          setMediaError(t.callPermissionError);
        } else if (msg.includes('NotFound')) {
          setMediaError(t.callNoDeviceError);
        } else {
          setMediaError(t.callGenericError);
        }
        setStatusKey('error');
      }
    };

    void start();

    return () => {
      cancelled = true;
      cleanupResources();
    };
  }, []);

  useEffect(() => {
    if (
      mode === 'outgoing' &&
      activeCallFromDb &&
      activeCallFromDb.id === callIdRef.current &&
      activeCallFromDb.status === 'active' &&
      activeCallFromDb.answerSdp &&
      !answerAppliedRef.current &&
      pcRef.current
    ) {
      answerAppliedRef.current = true;
      void pcRef.current
        .setRemoteDescription(
          new RTCSessionDescription({ type: 'answer', sdp: activeCallFromDb.answerSdp })
        )
        .then(() => {
          setIsConnected(true);
          setStatusKey('connected');
        });
    }
  }, [activeCallFromDb, mode]);

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((tr) => {
      tr.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((tr) => {
      tr.enabled = next;
    });
    setCamEnabled(next);
  };

  const handleHangUp = async () => {
    const id = callIdRef.current;
    cleanupResources();
    if (id) {
      await endCallSession(conversationId, id);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 h-dvh bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-between p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] text-white"
      role="dialog"
      aria-modal="true"
      aria-label={callType === 'video' ? t.callVideoTitle : t.callAudioTitle}
    >
      <div className="w-full max-w-4xl flex items-center justify-between min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={conversationTitle} size="md" />
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              {conversationTitle}
            </h2>
            <p className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{callType === 'video' ? t.callVideoTitle : t.callAudioTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{statusLabel}</span>
              {isConnected && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{formatDuration(elapsedSec)}</span>
                </>
              )}
            </p>
          </div>
        </div>
      </div>

      <div className="relative w-full max-w-4xl flex-1 min-h-0 my-4 sm:my-6 rounded-2xl overflow-hidden bg-[#0F1623] border border-slate-800 flex items-center justify-center">
        <audio ref={remoteAudioRef} autoPlay className="hidden" />

        {mediaError ? (
          <div className="max-w-md p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-red-400">{mediaError}</p>
            <p className="text-xs text-slate-400">{t.callRetryHint}</p>
          </div>
        ) : callType === 'video' ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-cover ${isConnected ? 'block' : 'hidden'}`}
            />
            {!isConnected && (
              <div className="text-center space-y-3 px-4">
                <Avatar name={conversationTitle} size="lg" />
                <p className="text-sm text-slate-300">{statusLabel}</p>
              </div>
            )}

            <div className="absolute bottom-3 end-3 sm:bottom-4 sm:end-4 w-28 sm:w-44 aspect-video rounded-xl overflow-hidden border border-slate-700 bg-slate-900 shadow-lg">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover scale-x-[-1] ${
                  camEnabled ? 'block' : 'hidden'
                }`}
              />
              {!camEnabled && (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  {t.callCamOff}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center px-4">
            <div className="p-4 rounded-full bg-indigo-500/10 border border-indigo-500/30">
              <Avatar name={conversationTitle} size="lg" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-lg font-semibold text-white">
                {conversationTitle}
              </p>
              <p className="text-sm text-slate-400">{statusLabel}</p>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggleMic}
          disabled={Boolean(mediaError)}
          aria-label={micEnabled ? t.muteMic : t.unmuteMic}
          title={micEnabled ? t.muteMic : t.unmuteMic}
          className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            micEnabled
              ? 'bg-slate-800 hover:bg-slate-700 text-white'
              : 'bg-red-500/20 border border-red-500/40 text-red-400'
          }`}
        >
          {micEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
        </button>

        {callType === 'video' && (
          <button
            type="button"
            onClick={toggleCam}
            disabled={Boolean(mediaError)}
            aria-label={camEnabled ? t.disableCam : t.enableCam}
            title={camEnabled ? t.disableCam : t.enableCam}
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              camEnabled
                ? 'bg-slate-800 hover:bg-slate-700 text-white'
                : 'bg-red-500/20 border border-red-500/40 text-red-400'
            }`}
          >
            {camEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => void handleHangUp()}
          aria-label={t.hangUp}
          title={t.hangUp}
          className="px-6 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>{t.hangUp}</span>
        </button>
      </div>
    </div>
  );
}
