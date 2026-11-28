import {
  auth,
  db,
  collection,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  onSnapshot,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import { CallSession, PublicUser } from '../types';
import {
  attachWebRtcFrameDecryption,
  attachWebRtcFrameEncryption,
  supportsWebRtcFrameE2EE,
} from '../utils/crypto';
import { fetchApiJson } from '../utils/http';
import { Room, RoomEvent, Track } from 'livekit-client';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
];

export interface ActiveWebRtcSession {
  callId: string;
  pc: RTCPeerConnection;
  localStream: MediaStream;
  remoteStream: MediaStream;
  e2eeActive: boolean;
  facingMode: 'user' | 'environment';
  cleanup: () => void;
}

async function acquireUserMediaWithFallback(callType: 'audio' | 'video'): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Browser media capture is unavailable. Ensure HTTPS or camera/microphone permissions are enabled.');
  }

  if (callType === 'video') {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      } catch {
        // Fallback to audio-only if camera is absent or busy so audio still connects
        return await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
      }
    }
  }

  return await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: false,
  });
}

function addTrackToRemoteStream(remoteStream: MediaStream, track: MediaStreamTrack, streamFromEvent?: MediaStream) {
  const existingIds = new Set(remoteStream.getTracks().map((t) => t.id));
  if (streamFromEvent) {
    for (const t of streamFromEvent.getTracks()) {
      if (!existingIds.has(t.id)) {
        remoteStream.addTrack(t);
        existingIds.add(t.id);
      }
    }
  }
  if (!existingIds.has(track.id)) {
    remoteStream.addTrack(track);
  }
}

export async function startOutgoingCall(params: {
  caller: PublicUser;
  callee: PublicUser;
  conversationId?: string;
  callType: 'audio' | 'video';
  sharedKey: CryptoKey | null;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: CallSession['status']) => void;
}): Promise<ActiveWebRtcSession> {
  const localStream = await acquireUserMediaWithFallback(params.callType);

  const frameE2eeCapable = Boolean(params.sharedKey && supportsWebRtcFrameE2EE());
  const pcConfig: RTCConfiguration & { encodedInsertableStreams?: boolean } = {
    iceServers: ICE_SERVERS,
    iceCandidatePoolSize: 8,
    ...(frameE2eeCapable ? { encodedInsertableStreams: true } : {}),
  };

  const pc = new RTCPeerConnection(pcConfig);
  const remoteStream = new MediaStream();

  // Only start encrypting frames once callee confirms frame E2EE support
  let peerConfirmedFrameE2ee = false;
  let senderE2eeReady = false;

  for (const track of localStream.getTracks()) {
    const sender = pc.addTrack(track, localStream);
    if (frameE2eeCapable && params.sharedKey) {
      const kind = track.kind === 'video' ? 'video' : 'audio';
      if (
        attachWebRtcFrameEncryption(
          sender,
          params.sharedKey,
          kind,
          () => peerConfirmedFrameE2ee
        )
      ) {
        senderE2eeReady = true;
      }
    }
  }

  pc.ontrack = (event) => {
    const kind = event.track.kind === 'video' ? 'video' : 'audio';
    if (frameE2eeCapable && params.sharedKey && event.receiver) {
      attachWebRtcFrameDecryption(event.receiver, params.sharedKey, kind);
    }
    addTrackToRemoteStream(remoteStream, event.track, event.streams[0]);
    params.onRemoteStream(new MediaStream(remoteStream.getTracks()));

    event.track.onunmute = () => {
      params.onRemoteStream(new MediaStream(remoteStream.getTracks()));
    };
  };

  const callRef = doc(collection(db, 'calls'));
  const callId = callRef.id;
  const candidatesCol = collection(db, 'calls', callId, 'candidates');

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      addDoc(candidatesCol, {
        uid: params.caller.uid,
        candidate: event.candidate.toJSON(),
        createdAt: Date.now(),
      }).catch(() => {});
    }
  };

  let connectedAt: number | undefined;
  const handleIceOrConnState = () => {
    const ice = pc.iceConnectionState;
    const conn = pc.connectionState;
    if (ice === 'checking' || conn === 'connecting') {
      params.onConnectionStateChange('connecting');
    } else if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
      if (!connectedAt) {
        connectedAt = Date.now();
        updateDoc(callRef, { status: 'connected', connectedAt }).catch(() => {});
      }
      params.onConnectionStateChange('connected');
    } else if (ice === 'failed' || conn === 'failed') {
      updateDoc(callRef, { status: 'failed', endedAt: Date.now() }).catch(() => {});
      params.onConnectionStateChange('failed');
    } else if (ice === 'closed' || conn === 'closed') {
      params.onConnectionStateChange('ended');
    }
  };
  pc.oniceconnectionstatechange = handleIceOrConnState;
  pc.onconnectionstatechange = handleIceOrConnState;

  const offer = await pc.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: params.callType === 'video',
  });
  await pc.setLocalDescription(offer);

  const now = Date.now();
  const callDoc: CallSession = {
    id: callId,
    ...(params.conversationId ? { conversationId: params.conversationId } : {}),
    callerId: params.caller.uid,
    callerName: params.caller.displayName || 'Member',
    callerPhotoURL: params.caller.photoURL || '',
    calleeId: params.callee.uid,
    calleeName: params.callee.displayName || 'Member',
    calleePhotoURL: params.callee.photoURL || '',
    participants: [params.caller.uid, params.callee.uid],
    isGroup: false,
    callType: params.callType,
    status: 'ringing',
    e2eeEnabled: senderE2eeReady,
    callerSupportsFrameE2EE: senderE2eeReady,
    ...(params.caller.publicKeyJwk ? { callerPublicKeyJwk: params.caller.publicKeyJwk } : {}),
    offer: { type: offer.type, sdp: offer.sdp || '' },
    answer: null,
    startedAt: now,
    createdAt: now,
  };

  try {
    await setDoc(callRef, callDoc);
  } catch (err) {
    localStream.getTracks().forEach((t) => t.stop());
    pc.close();
    handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
  }

  let answerApplied = false;
  const seenCandidates = new Set<string>();
  const pendingRemoteCandidates: RTCIceCandidateInit[] = [];

  const flushPendingCandidates = async () => {
    while (pendingRemoteCandidates.length > 0 && pc.remoteDescription && pc.signalingState !== 'closed') {
      const next = pendingRemoteCandidates.shift()!;
      await pc.addIceCandidate(new RTCIceCandidate(next)).catch(() => {});
    }
  };

  const unsubCall = onSnapshot(callRef, async (snap) => {
    const data = snap.data() as CallSession | undefined;
    if (!data) return;

    if (data.calleeSupportsFrameE2EE && senderE2eeReady) {
      peerConfirmedFrameE2ee = true;
    }

    if (data.status === 'rejected' || data.status === 'ended' || data.status === 'missed') {
      params.onConnectionStateChange(data.status);
      return;
    }

    if (data.answer && !answerApplied && pc.signalingState !== 'closed') {
      answerApplied = true;
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer)).catch(() => {});
      await flushPendingCandidates();
    }
  });

  const unsubCandidates = onSnapshot(candidatesCol, (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type === 'added' && !seenCandidates.has(change.doc.id)) {
        seenCandidates.add(change.doc.id);
        const d = change.doc.data() as { uid: string; candidate: RTCIceCandidateInit };
        if (d.uid !== params.caller.uid) {
          if (pc.remoteDescription && pc.signalingState !== 'closed') {
            pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(() => {});
          } else {
            pendingRemoteCandidates.push(d.candidate);
          }
        }
      }
    });
  });

  const cleanup = () => {
    unsubCall();
    unsubCandidates();
    localStream.getTracks().forEach((t) => t.stop());
    if (pc.signalingState !== 'closed') pc.close();
  };

  return {
    callId,
    pc,
    localStream,
    remoteStream,
    e2eeActive: senderE2eeReady,
    facingMode: 'user',
    cleanup,
  };
}

export async function acceptIncomingCall(params: {
  call: CallSession;
  currentUid: string;
  sharedKey: CryptoKey | null;
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: CallSession['status']) => void;
}): Promise<ActiveWebRtcSession> {
  if (!params.call.offer) {
    throw new Error('Incoming call offer is missing.');
  }

  const localStream = await acquireUserMediaWithFallback(params.call.callType);

  const frameE2eeCapable = Boolean(
    params.sharedKey &&
    supportsWebRtcFrameE2EE() &&
    params.call.callerSupportsFrameE2EE
  );
  const pcConfig: RTCConfiguration & { encodedInsertableStreams?: boolean } = {
    iceServers: ICE_SERVERS,
    iceCandidatePoolSize: 8,
    ...(frameE2eeCapable ? { encodedInsertableStreams: true } : {}),
  };

  const pc = new RTCPeerConnection(pcConfig);
  const remoteStream = new MediaStream();

  let e2eeActive = false;
  for (const track of localStream.getTracks()) {
    const sender = pc.addTrack(track, localStream);
    if (frameE2eeCapable && params.sharedKey) {
      const kind = track.kind === 'video' ? 'video' : 'audio';
      if (attachWebRtcFrameEncryption(sender, params.sharedKey, kind, () => true)) {
        e2eeActive = true;
      }
    }
  }

  pc.ontrack = (event) => {
    const kind = event.track.kind === 'video' ? 'video' : 'audio';
    if (frameE2eeCapable && params.sharedKey && event.receiver) {
      attachWebRtcFrameDecryption(event.receiver, params.sharedKey, kind);
    }
    addTrackToRemoteStream(remoteStream, event.track, event.streams[0]);
    params.onRemoteStream(new MediaStream(remoteStream.getTracks()));

    event.track.onunmute = () => {
      params.onRemoteStream(new MediaStream(remoteStream.getTracks()));
    };
  };

  const callRef = doc(db, 'calls', params.call.id);
  const candidatesCol = collection(db, 'calls', params.call.id, 'candidates');

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      addDoc(candidatesCol, {
        uid: params.currentUid,
        candidate: event.candidate.toJSON(),
        createdAt: Date.now(),
      }).catch(() => {});
    }
  };

  const handleIceOrConnState = () => {
    const ice = pc.iceConnectionState;
    const conn = pc.connectionState;
    if (ice === 'checking' || conn === 'connecting') {
      params.onConnectionStateChange('connecting');
    } else if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
      updateDoc(callRef, { status: 'connected', connectedAt: Date.now() }).catch(() => {});
      params.onConnectionStateChange('connected');
    } else if (ice === 'failed' || conn === 'failed') {
      updateDoc(callRef, { status: 'failed', endedAt: Date.now() }).catch(() => {});
      params.onConnectionStateChange('failed');
    } else if (ice === 'closed' || conn === 'closed') {
      params.onConnectionStateChange('ended');
    }
  };
  pc.oniceconnectionstatechange = handleIceOrConnState;
  pc.onconnectionstatechange = handleIceOrConnState;

  await pc.setRemoteDescription(new RTCSessionDescription(params.call.offer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);

  await updateDoc(callRef, {
    status: 'connecting',
    calleeSupportsFrameE2EE: e2eeActive,
    e2eeEnabled: e2eeActive,
    answer: { type: answer.type, sdp: answer.sdp || '' },
  });

  const seenCandidates = new Set<string>();
  const pendingRemoteCandidates: RTCIceCandidateInit[] = [];

  const unsubCall = onSnapshot(callRef, (snap) => {
    const data = snap.data() as CallSession | undefined;
    if (data && (data.status === 'ended' || data.status === 'rejected')) {
      params.onConnectionStateChange(data.status);
    }
  });

  const unsubCandidates = onSnapshot(candidatesCol, (snap) => {
    snap.docChanges().forEach((change) => {
      if (change.type === 'added' && !seenCandidates.has(change.doc.id)) {
        seenCandidates.add(change.doc.id);
        const d = change.doc.data() as { uid: string; candidate: RTCIceCandidateInit };
        if (d.uid !== params.currentUid) {
          if (pc.remoteDescription && pc.signalingState !== 'closed') {
            pc.addIceCandidate(new RTCIceCandidate(d.candidate)).catch(() => {});
          } else {
            pendingRemoteCandidates.push(d.candidate);
          }
        }
      }
    });
  });

  while (pendingRemoteCandidates.length > 0 && pc.remoteDescription && pc.signalingState !== 'closed') {
    const next = pendingRemoteCandidates.shift()!;
    await pc.addIceCandidate(new RTCIceCandidate(next)).catch(() => {});
  }

  const cleanup = () => {
    unsubCall();
    unsubCandidates();
    localStream.getTracks().forEach((t) => t.stop());
    if (pc.signalingState !== 'closed') pc.close();
  };

  return {
    callId: params.call.id,
    pc,
    localStream,
    remoteStream,
    e2eeActive,
    facingMode: 'user',
    cleanup,
  };
}

export async function switchCallCamera(session: ActiveWebRtcSession): Promise<MediaStream | null> {
  const nextFacing = session.facingMode === 'user' ? 'environment' : 'user';
  try {
    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: nextFacing },
      audio: false,
    });
    const newVideoTrack = newStream.getVideoTracks()[0];
    if (!newVideoTrack) return null;

    const sender = session.pc.getSenders().find((s) => s.track?.kind === 'video');
    if (sender) {
      await sender.replaceTrack(newVideoTrack);
    }

    session.localStream.getVideoTracks().forEach((t) => {
      t.stop();
      session.localStream.removeTrack(t);
    });
    session.localStream.addTrack(newVideoTrack);
    session.facingMode = nextFacing;
    return new MediaStream(session.localStream.getTracks());
  } catch {
    return null;
  }
}

export async function endOrRejectCall(
  callId: string,
  status: 'ended' | 'rejected' | 'missed',
  durationSeconds?: number
) {
  await updateDoc(doc(db, 'calls', callId), {
    status,
    endedAt: Date.now(),
    ...(typeof durationSeconds === 'number' ? { durationSeconds } : {}),
  }).catch(() => {});
}

// LiveKit SFU Group Call Connector (with remote track attachment for real audio/video playback)
export async function connectLiveKitGroupCall(params: {
  roomName: string;
  participantName: string;
  callType: 'audio' | 'video';
  onParticipantsChanged: (participants: { identity: string; name: string; isSpeaking: boolean; audioMuted: boolean }[]) => void;
  onDisconnected: () => void;
}): Promise<{ room: Room; disconnect: () => Promise<void> }> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) throw new Error('Authentication required for group calling.');

  const { resp, data: payload } = await fetchApiJson<{ token?: string; url?: string; error?: string }>(
    '/api/calls/livekit-token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        roomName: params.roomName,
        participantName: params.participantName,
      }),
    }
  );
  if (!resp.ok || !payload.token || !payload.url) {
    throw new Error(payload.error || 'Failed to obtain LiveKit call token.');
  }

  const room = new Room();
  const attachedElements: HTMLElement[] = [];

  const syncParticipants = () => {
    const list = [room.localParticipant, ...Array.from(room.remoteParticipants.values())].map((p) => ({
      identity: p.identity,
      name: p.name || p.identity,
      isSpeaking: p.isSpeaking,
      audioMuted: !p.isMicrophoneEnabled,
    }));
    params.onParticipantsChanged(list);
  };

  room.on(RoomEvent.TrackSubscribed, (track) => {
    if (track.kind === Track.Kind.Audio) {
      const el = track.attach();
      el.style.display = 'none';
      document.body.appendChild(el);
      attachedElements.push(el);
    }
    syncParticipants();
  });

  room.on(RoomEvent.TrackUnsubscribed, (track) => {
    track.detach().forEach((el) => el.remove());
    syncParticipants();
  });

  room.on(RoomEvent.ParticipantConnected, syncParticipants);
  room.on(RoomEvent.ParticipantDisconnected, syncParticipants);
  room.on(RoomEvent.ActiveSpeakersChanged, syncParticipants);
  room.on(RoomEvent.TrackMuted, syncParticipants);
  room.on(RoomEvent.TrackUnmuted, syncParticipants);
  room.on(RoomEvent.Disconnected, () => {
    attachedElements.forEach((el) => el.remove());
    params.onDisconnected();
  });

  await room.connect(payload.url, payload.token);
  await room.localParticipant.setMicrophoneEnabled(true);
  if (params.callType === 'video') {
    await room.localParticipant.setCameraEnabled(true);
  }
  syncParticipants();

  return {
    room,
    disconnect: async () => {
      attachedElements.forEach((el) => el.remove());
      await room.disconnect();
    },
  };
}

export function getLocalCameraTrack(room: Room) {
  return room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
}
