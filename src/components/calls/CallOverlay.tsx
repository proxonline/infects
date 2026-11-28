import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneOff,
  Mic,
  MicOff,
  Video,
  VideoOff,
  RefreshCw,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Lock,
  PhoneIncoming,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CallSession } from '../../types';
import { Avatar } from '../shared/Avatar';
import { formatDuration } from '../../utils/format';

interface CallOverlayProps {
  currentUid: string;
  activeCall: {
    session: CallSession;
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    e2eeActive: boolean;
    groupParticipants?: { identity: string; name: string; isSpeaking: boolean; audioMuted: boolean }[];
  } | null;
  incomingCall: CallSession | null;
  onAcceptIncoming: (call: CallSession) => void;
  onRejectIncoming: (call: CallSession) => void;
  onEndCall: (durationSec: number) => void;
  onToggleMic: (muted: boolean) => void;
  onToggleCamera: (off: boolean) => void;
  onSwitchCamera?: () => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({
  currentUid,
  activeCall,
  incomingCall,
  onAcceptIncoming,
  onRejectIncoming,
  onEndCall,
  onToggleMic,
  onToggleCamera,
  onSwitchCamera,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const remoteTrackSig = activeCall?.remoteStream
    ? activeCall.remoteStream
        .getTracks()
        .map((t) => `${t.id}:${t.kind}:${t.readyState}`)
        .join('|')
    : '';
  const hasRemoteVideoTrack = Boolean(
    activeCall?.remoteStream?.getVideoTracks().some((t) => t.readyState === 'live')
  );
  const hasRemoteAudioTrack = Boolean(
    activeCall?.remoteStream?.getAudioTracks().some((t) => t.readyState === 'live')
  );

  // Reset local mute/camera UI state for each call session
  useEffect(() => {
    setMicMuted(false);
    setCamOff(false);
    setSpeakerMuted(false);
    setAudioBlocked(false);
  }, [activeCall?.session.id]);

  // Bind local camera preview
  useEffect(() => {
    const vid = localVideoRef.current;
    if (vid && activeCall?.localStream) {
      vid.srcObject = activeCall.localStream;
      vid.play().catch(() => {});
    }
  }, [activeCall?.localStream, activeCall?.session.callType]);

  // Bind remote video + audio stream whenever tracks arrive or change
  useEffect(() => {
    const stream = activeCall?.remoteStream;
    if (!stream) return;

    const isVideoCall = activeCall?.session.callType === 'video';
    if (isVideoCall && remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
      remoteVideoRef.current.muted = speakerMuted;
      remoteVideoRef.current.play().catch((err) => {
        if (err?.name === 'NotAllowedError') {
          setAudioBlocked(true);
        }
      });
    }

    // Always bind audio element for audio calls OR if video call only received an audio track
    if ((!isVideoCall || !hasRemoteVideoTrack) && remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.muted = speakerMuted;
      remoteAudioRef.current.play().catch((err) => {
        if (err?.name === 'NotAllowedError') {
          setAudioBlocked(true);
        }
      });
    }
  }, [
    activeCall?.remoteStream,
    activeCall?.session.callType,
    remoteTrackSig,
    hasRemoteVideoTrack,
    speakerMuted,
  ]);

  const handleUnblockAudio = async () => {
    try {
      if (remoteVideoRef.current?.srcObject) {
        remoteVideoRef.current.muted = false;
        await remoteVideoRef.current.play();
      }
      if (remoteAudioRef.current?.srcObject) {
        remoteAudioRef.current.muted = false;
        await remoteAudioRef.current.play();
      }
      setSpeakerMuted(false);
      setAudioBlocked(false);
    } catch {
      // User gesture will retry on next tap
    }
  };

  // Only count duration while genuinely connected
  useEffect(() => {
    if (!activeCall || activeCall.session.status !== 'connected') {
      setDuration(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setDuration(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall?.session.id, activeCall?.session.status]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setFullscreen(false);
    }
  };

  const togglePiP = async () => {
    if (remoteVideoRef.current && document.pictureInPictureEnabled) {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture().catch(() => {});
      } else {
        await remoteVideoRef.current.requestPictureInPicture().catch(() => {});
      }
    }
  };

  // Incoming Call Banner
  if (!activeCall && incomingCall) {
    return (
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[95] w-[92%] max-w-md bg-[var(--bg-elevated)] border border-[var(--accent)] rounded-2xl p-4 shadow-2xl flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={incomingCall.callerPhotoURL} name={incomingCall.callerName} size="md" />
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{incomingCall.callerName}</p>
            <p className="text-xs text-[var(--accent)] flex items-center gap-1.5">
              <PhoneIncoming className="w-3.5 h-3.5" />
              Incoming {incomingCall.callType} call
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => onRejectIncoming(incomingCall)}
            title="Decline"
            className="p-3 rounded-full bg-red-600 text-white hover:bg-red-500 transition"
          >
            <PhoneOff className="w-4 h-4" />
          </button>
          <button
            onClick={() => onAcceptIncoming(incomingCall)}
            title="Accept"
            className="px-4 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 transition"
          >
            Accept
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const { session, e2eeActive, groupParticipants } = activeCall;
  const isVideo = session.callType === 'video';
  const isCaller = session.callerId === currentUid;
  const peerDisplayName = session.isGroup
    ? 'Group Call'
    : isCaller
    ? session.calleeName || session.callerName
    : session.callerName || session.calleeName || 'Member';
  const peerAvatar = isCaller ? session.calleePhotoURL : session.callerPhotoURL;

  const statusText =
    session.status === 'ringing'
      ? 'Ringing...'
      : session.status === 'connecting'
      ? 'Establishing encrypted media...'
      : session.status === 'connected'
      ? formatDuration(duration)
      : session.status === 'failed'
      ? 'Connection failed'
      : 'Call ended';

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[90] bg-[#11110F] text-[#F5F0E7] flex flex-col justify-between p-6 sm:p-10"
    >
      {/* Dedicated audio element used for voice calls and audio-only fallback */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-[#C5A46D]">
          <Lock className="w-3.5 h-3.5" />
          <span>
            {e2eeActive ? 'ECDH + AES-GCM Frame E2EE' : 'DTLS-SRTP Encrypted Call'}
          </span>
          {session.status === 'connected' && (
            <span className="text-[#A7A094]">
              · {hasRemoteVideoTrack ? 'Audio & Video Live' : hasRemoteAudioTrack ? 'Audio Live' : 'Connecting media...'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {audioBlocked && (
            <button
              type="button"
              onClick={handleUnblockAudio}
              className="px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-semibold animate-pulse"
            >
              Tap to Enable Call Audio
            </button>
          )}
          {isVideo && document.pictureInPictureEnabled && (
            <button
              onClick={togglePiP}
              title="Picture-in-Picture"
              className="p-2.5 rounded-xl bg-[#191816] border border-[#373229] hover:border-[#C5A46D]"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="p-2.5 rounded-xl bg-[#191816] border border-[#373229] hover:border-[#C5A46D]"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Media Area */}
      <div className="relative flex-1 flex items-center justify-center my-6 overflow-hidden rounded-2xl bg-[#191816] border border-[#373229]">
        {session.isGroup && groupParticipants ? (
          <div className="w-full h-full p-6 grid grid-cols-2 sm:grid-cols-3 gap-4 overflow-y-auto content-center">
            {groupParticipants.map((p) => (
              <div
                key={p.identity}
                className={`p-5 rounded-2xl bg-[#211F1C] border flex flex-col items-center justify-center gap-3 ${
                  p.isSpeaking ? 'border-[#C5A46D]' : 'border-[#373229]'
                }`}
              >
                <Avatar name={p.name} size="lg" />
                <div className="text-center">
                  <p className="text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-[#A7A094]">
                    {p.audioMuted ? 'Muted' : p.isSpeaking ? 'Speaking' : 'Listening'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : isVideo ? (
          <>
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-cover"
            />
            {(session.status !== 'connected' || !hasRemoteVideoTrack) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#11110F]/80 space-y-4 pointer-events-none">
                <Avatar src={peerAvatar} name={peerDisplayName} size="xl" />
                <div className="text-center">
                  <h2 className="font-editorial text-3xl font-semibold">{peerDisplayName}</h2>
                  <p className="text-sm text-[#C5A46D] mt-1 tabular-nums">{statusText}</p>
                </div>
              </div>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-4 right-4 w-32 sm:w-44 aspect-video rounded-xl object-cover border border-[#373229] bg-black shadow-xl scale-x-[-1]"
            />
          </>
        ) : (
          <div className="flex flex-col items-center space-y-5 p-8">
            <Avatar src={peerAvatar} name={peerDisplayName} size="xl" />
            <div className="text-center space-y-1">
              <h2 className="font-editorial text-3xl font-semibold">{peerDisplayName}</h2>
              <p className="text-sm text-[#C5A46D] tabular-nums">{statusText}</p>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4">
        <button
          onClick={() => {
            const next = !micMuted;
            setMicMuted(next);
            onToggleMic(next);
          }}
          title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
          className={`p-4 rounded-full border transition ${
            micMuted
              ? 'bg-red-500/20 border-red-500 text-red-300'
              : 'bg-[#191816] border-[#373229] text-[#F5F0E7] hover:border-[#C5A46D]'
          }`}
        >
          {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          onClick={() => setSpeakerMuted((prev) => !prev)}
          title={speakerMuted ? 'Unmute incoming audio' : 'Mute incoming audio'}
          className={`p-4 rounded-full border transition ${
            speakerMuted
              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
              : 'bg-[#191816] border-[#373229] text-[#F5F0E7] hover:border-[#C5A46D]'
          }`}
        >
          {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>

        {isVideo && (
          <>
            <button
              onClick={() => {
                const next = !camOff;
                setCamOff(next);
                onToggleCamera(next);
              }}
              title={camOff ? 'Turn camera on' : 'Turn camera off'}
              className={`p-4 rounded-full border transition ${
                camOff
                  ? 'bg-red-500/20 border-red-500 text-red-300'
                  : 'bg-[#191816] border-[#373229] text-[#F5F0E7] hover:border-[#C5A46D]'
              }`}
            >
              {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            {onSwitchCamera && (
              <button
                onClick={onSwitchCamera}
                title="Switch camera"
                className="p-4 rounded-full bg-[#191816] border border-[#373229] text-[#F5F0E7] hover:border-[#C5A46D] transition"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
            )}
          </>
        )}

        <button
          onClick={() => onEndCall(duration)}
          title="End call"
          className="p-4 rounded-full bg-red-600 text-white hover:bg-red-500 transition shadow-lg"
        >
          <PhoneOff className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
