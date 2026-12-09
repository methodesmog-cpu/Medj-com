import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Video, VideoOff } from 'lucide-react';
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
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(callType === 'video');
  const [statusLabel, setStatusLabel] = useState(
    mode === 'outgoing' ? 'Initialisation micro & caméra...' : 'Connexion à l’appel...'
  );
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

  // Elapsed timer while connected
  useEffect(() => {
    if (!isConnected) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isConnected]);

  // Cleanup media and PeerConnection on unmount
  const cleanupResources = () => {
    candidateUnsubRef.current?.();
    candidateUnsubRef.current = null;
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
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
          stream.getTracks().forEach((t) => t.stop());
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
          setStatusLabel('Connecté');
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'connected') {
            setIsConnected(true);
            setStatusLabel('Connecté');
          } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
            setStatusLabel('Connexion interrompue');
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
          setStatusLabel('En attente de réponse...');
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

          setStatusLabel('Connecté');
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
          setMediaError(
            "L'accès au microphone ou à la caméra a été refusé par le navigateur. Veuillez autoriser ces permissions dans la barre d'adresse."
          );
        } else if (msg.includes('NotFound')) {
          setMediaError('Aucun microphone ou caméra détecté sur cet appareil.');
        } else {
          setMediaError("Impossible de démarrer l'appel audio/vidéo.");
        }
        setStatusLabel('Erreur périphérique');
      }
    };

    void start();

    return () => {
      cancelled = true;
      cleanupResources();
    };
  }, []);

  // Apply remote SDP answer when callee accepts outgoing call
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
          setStatusLabel('Connecté');
        });
    }
  }, [activeCallFromDb, mode]);

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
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
      className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-between p-6 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Appel audio ou vidéo"
    >
      {/* Top Info */}
      <div className="w-full max-w-4xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={conversationTitle} size="md" />
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              {conversationTitle}
            </h2>
            <p className="text-xs text-slate-300 flex items-center gap-2">
              <span>{callType === 'video' ? 'Appel vidéo' : 'Appel audio'}</span>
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

      {/* Main Media Stage */}
      <div className="relative w-full max-w-4xl flex-1 my-6 rounded-2xl overflow-hidden bg-[#0F1623] border border-slate-800 flex items-center justify-center">
        <audio ref={remoteAudioRef} autoPlay className="hidden" />

        {mediaError ? (
          <div className="max-w-md p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-red-400">{mediaError}</p>
            <p className="text-xs text-slate-400">
              Vérifiez les autorisations de votre navigateur puis réessayez.
            </p>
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

            {/* Local Picture-in-Picture Preview */}
            <div className="absolute bottom-4 right-4 w-36 sm:w-48 aspect-video rounded-xl overflow-hidden border border-slate-700 bg-slate-900 shadow-lg">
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
                  Caméra coupée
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

      {/* Bottom Controls */}
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={toggleMic}
          disabled={Boolean(mediaError)}
          aria-label={micEnabled ? 'Couper le micro' : 'Activer le micro'}
          title={micEnabled ? 'Couper le micro' : 'Activer le micro'}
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
            aria-label={camEnabled ? 'Couper la caméra' : 'Activer la caméra'}
            title={camEnabled ? 'Couper la caméra' : 'Activer la caméra'}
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
          aria-label="Raccrocher"
          title="Raccrocher"
          className="px-6 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Raccrocher</span>
        </button>
      </div>
    </div>
  );
}
