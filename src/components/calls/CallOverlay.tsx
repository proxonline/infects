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
import { motion } from 'motion/react';
import { CallSession } from '../../types';
import { Avatar } from '../shared/Avatar';
import { formatDuration } from '../../utils/format';
import { GroupCallParticipant } from '../../services/webrtcService';

const GroupParticipantTile: React.FC<{
  participant: GroupCallParticipant;
  speakerMuted: boolean;
  onAudioBlocked: () => void;
}> = ({ participant, speakerMuted, onAudioBlocked }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const trackSig = participant.stream
    ? participant.stream
        .getTracks()
        .map((t) => `${t.id}:${t.kind}:${t.readyState}:${t.enabled}`)
        .join('|')
    : '';
  const hasLiveVideo =
    !participant.videoOff &&
    Boolean(participant.stream?.getVideoTracks().some((t) => t.readyState === 'live'));

  useEffect(() => {
    const stream = participant.stream;
    if (!stream) return;

    if (hasLiveVideo && videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.muted = Boolean(participant.isLocal || speakerMuted);
      videoRef.current.play().catch((err) => {
        if (!participant.isLocal && err?.name === 'NotAllowedError') {
          onAudioBlocked();
        }
      });
    }

    if (!participant.isLocal && audioRef.current) {
      audioRef.current.srcObject = stream;
      audioRef.current.muted = speakerMuted;
      audioRef.current.play().catch((err) => {
        if (err?.name === 'NotAllowedError') {
          onAudioBlocked();
        }
      });
    }
  }, [participant.stream, participant.isLocal, hasLiveVideo, speakerMuted, trackSig, onAudioBlocked]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`relative rounded-2xl glass-card bg-[var(--bg-elevated)] border overflow-hidden flex flex-col items-center justify-center min-h-[180px] ${
        participant.isSpeaking
          ? 'border-[var(--accent)] shadow-[0_0_24px_-4px_var(--glow-soft)]'
          : 'border-[var(--border-subtle)]'
      }`}
    >
      {!participant.isLocal && <audio ref={audioRef} autoPlay playsInline />}

      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={Boolean(participant.isLocal || speakerMuted)}
          className={`w-full h-full object-cover absolute inset-0 ${
            participant.isLocal ? 'scale-x-[-1]' : ''
          }`}
        />
      ) : (
        <div className="p-6 flex flex-col items-center justify-center gap-3">
          <Avatar src={participant.photoURL} name={participant.name} size="lg" />
        </div>
      )}

      <div className="relative z-10 mt-auto w-full p-3 bg-gradient-to-t from-black/75 via-black/35 to-transparent flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">{participant.name}</p>
          <p className="text-[11px] text-white/75">
            {participant.audioMuted
              ? 'Muted'
              : participant.isLocal
              ? 'Connected'
              : participant.stream
              ? 'Live audio'
              : 'Connecting...'}
          </p>
        </div>
        {participant.audioMuted && (
          <span className="p-1.5 rounded-full bg-red-500/80 text-white shrink-0">
            <MicOff className="w-3 h-3" />
          </span>
        )}
      </div>
    </motion.div>
  );
};

interface CallOverlayProps {
  currentUid: string;
  activeCall: {
    session: CallSession;
    localStream: MediaStream | null;
    remoteStream: MediaStream | null;
    e2eeActive: boolean;
    groupParticipants?: GroupCallParticipant[];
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
      <motion.div
        initial={{ opacity: 0, y: -32, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -24, scale: 0.94 }}
        transition={{ type: 'spring', stiffness: 400, damping: 26 }}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[95] w-[92%] max-w-md glass-elevated bg-[var(--bg-elevated)] border border-[var(--accent)] rounded-2xl p-4 shadow-2xl flex items-center justify-between gap-4 glow-ring"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative">
            <span className="absolute -inset-1 rounded-full bg-[var(--accent)] opacity-35 animate-ping" />
            <Avatar src={incomingCall.callerPhotoURL} name={incomingCall.callerName} size="md" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold truncate">{incomingCall.callerName}</p>
            <p className="text-xs text-[var(--accent)] flex items-center gap-1.5">
              <PhoneIncoming className="w-3.5 h-3.5" />
              Incoming {incomingCall.callType} call
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onRejectIncoming(incomingCall)}
            title="Decline"
            className="p-3 rounded-full bg-red-600 text-white hover:bg-red-500"
          >
            <PhoneOff className="w-4 h-4" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => onAcceptIncoming(incomingCall)}
            title="Accept"
            className="px-4 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 shadow-[0_0_20px_-4px_rgba(16,185,129,0.7)]"
          >
            Accept
          </motion.button>
        </div>
      </motion.div>
    );
  }

  if (!activeCall) return null;

  const { session, e2eeActive, groupParticipants } = activeCall;
  const isVideo = session.callType === 'video';
  const isCaller = session.callerId === currentUid;
  const peerDisplayName = session.isGroup
    ? session.calleeName || `Room: ${session.id}`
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
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[90] bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col justify-between p-6 sm:p-10"
    >
      {/* Dedicated audio element used for voice calls and audio-only fallback */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 text-xs text-[var(--accent)]">
          <Lock className="w-3.5 h-3.5" />
          <span>
            {e2eeActive ? 'ECDH + AES-GCM Frame E2EE' : 'DTLS-SRTP Encrypted Call'}
          </span>
          {session.status === 'connected' && (
            <span className="text-[var(--text-secondary)]">
              ·{' '}
              {session.isGroup
                ? `${peerDisplayName} · ${(groupParticipants?.length || 1)} in call · ${formatDuration(duration)}`
                : hasRemoteVideoTrack
                ? 'Audio & Video Live'
                : hasRemoteAudioTrack
                ? 'Audio Live'
                : 'Connecting media...'}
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
              className="p-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent)]"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="p-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] hover:border-[var(--accent)]"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Media Area */}
      <div className="relative flex-1 flex items-center justify-center my-6 overflow-hidden rounded-3xl glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)]">
        {session.isGroup && groupParticipants ? (
          <div className="w-full h-full p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto auto-rows-fr">
            {groupParticipants.map((p) => (
              <GroupParticipantTile
                key={p.identity}
                participant={p}
                speakerMuted={speakerMuted}
                onAudioBlocked={() => setAudioBlocked(true)}
              />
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
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-primary)]/85 backdrop-blur-md space-y-4 pointer-events-none">
                <Avatar src={peerAvatar} name={peerDisplayName} size="xl" />
                <div className="text-center">
                  <h2 className="font-editorial text-3xl font-semibold">{peerDisplayName}</h2>
                  <p className="text-sm text-[var(--accent)] mt-1 tabular-nums">{statusText}</p>
                </div>
              </div>
            )}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-4 right-4 w-32 sm:w-44 aspect-video rounded-xl object-cover border border-[var(--border-subtle)] bg-black shadow-xl scale-x-[-1]"
            />
          </>
        ) : (
          <div className="flex flex-col items-center space-y-5 p-8">
            <motion.div
              animate={{ scale: [1, 1.05, 1] }}
              transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
              className="relative"
            >
              <span className="absolute -inset-4 rounded-full bg-[var(--accent)] opacity-20 blur-xl" />
              <Avatar src={peerAvatar} name={peerDisplayName} size="xl" />
            </motion.div>
            <div className="text-center space-y-1">
              <h2 className="font-editorial text-3xl font-semibold">{peerDisplayName}</h2>
              <p className="text-sm text-[var(--accent)] tabular-nums">{statusText}</p>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4">
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => {
            const next = !micMuted;
            setMicMuted(next);
            onToggleMic(next);
          }}
          title={micMuted ? 'Unmute microphone' : 'Mute microphone'}
          className={`p-4 rounded-full border ${
            micMuted
              ? 'bg-red-500/20 border-red-500 text-red-300'
              : 'glass-card bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
          }`}
        >
          {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </motion.button>

        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => setSpeakerMuted((prev) => !prev)}
          title={speakerMuted ? 'Unmute incoming audio' : 'Mute incoming audio'}
          className={`p-4 rounded-full border ${
            speakerMuted
              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
              : 'glass-card bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
          }`}
        >
          {speakerMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </motion.button>

        {isVideo && (
          <>
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                const next = !camOff;
                setCamOff(next);
                onToggleCamera(next);
              }}
              title={camOff ? 'Turn camera on' : 'Turn camera off'}
              className={`p-4 rounded-full border ${
                camOff
                  ? 'bg-red-500/20 border-red-500 text-red-300'
                  : 'glass-card bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              {camOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </motion.button>

            {onSwitchCamera && (
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                onClick={onSwitchCamera}
                title="Switch camera"
                className="p-4 rounded-full glass-card bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                <RefreshCw className="w-5 h-5" />
              </motion.button>
            )}
          </>
        )}

        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={() => onEndCall(duration)}
          title="End call"
          className="p-4 rounded-full bg-red-600 text-white hover:bg-red-500 shadow-[0_0_24px_-4px_rgba(220,38,38,0.75)]"
        >
          <PhoneOff className="w-5 h-5" />
        </motion.button>
      </div>
    </motion.div>
  );
};
