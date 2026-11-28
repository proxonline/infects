import {
  auth,
  db,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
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

export interface GroupCallParticipant {
  identity: string;
  name: string;
  photoURL?: string;
  isSpeaking: boolean;
  audioMuted: boolean;
  videoOff?: boolean;
  isLocal?: boolean;
  stream?: MediaStream | null;
}

export interface ActiveGroupCallSession {
  roomName: string;
  mode: 'mesh' | 'livekit';
  localStream: MediaStream | null;
  setMicMuted: (muted: boolean) => void;
  setCameraOff: (off: boolean) => void;
  switchCamera?: () => Promise<MediaStream | null>;
  disconnect: () => Promise<void>;
}

interface GroupCallMemberDoc {
  uid: string;
  displayName: string;
  photoURL?: string;
  callType: 'audio' | 'video';
  audioMuted: boolean;
  videoOff: boolean;
  joinedAt: number;
  lastSeen: number;
}

interface GroupCallSignalDoc {
  fromUid: string;
  toUid: string;
  type: 'offer' | 'answer' | 'candidate';
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  createdAt: number;
}

// Built-in WebRTC Mesh Group Calling (no external SFU / server keys required)
export async function joinMeshGroupCall(params: {
  roomName: string;
  currentUser: PublicUser;
  callType: 'audio' | 'video';
  onParticipantsChanged: (participants: GroupCallParticipant[]) => void;
  onDisconnected: () => void;
}): Promise<ActiveGroupCallSession> {
  const roomId = params.roomName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  if (roomId.length < 2) {
    throw new Error('Room code must be at least 2 characters.');
  }

  const localStream = await acquireUserMediaWithFallback(params.callType);
  const myUid = params.currentUser.uid;
  const sessionStartTime = Date.now();
  const hasVideo = localStream.getVideoTracks().length > 0;

  let localAudioMuted = false;
  let localVideoOff = params.callType !== 'video' || !hasVideo;
  let facingMode: 'user' | 'environment' = 'user';
  let cleanedUp = false;

  const roomRef = doc(db, 'groupCalls', roomId);
  const membersCol = collection(db, 'groupCalls', roomId, 'members');
  const myMemberRef = doc(db, 'groupCalls', roomId, 'members', myUid);
  const signalsCol = collection(db, 'groupCalls', roomId, 'signals');

  try {
    const existingRoom = await getDoc(roomRef);
    if (!existingRoom.exists()) {
      await setDoc(roomRef, {
        id: roomId,
        callType: params.callType,
        hostUid: myUid,
        createdAt: sessionStartTime,
        updatedAt: sessionStartTime,
      });
    } else {
      await updateDoc(roomRef, {
        callType: params.callType,
        updatedAt: sessionStartTime,
      }).catch(() => {});
    }

    await setDoc(myMemberRef, {
      uid: myUid,
      displayName: params.currentUser.displayName || 'Member',
      photoURL: params.currentUser.photoURL || '',
      callType: params.callType,
      audioMuted: localAudioMuted,
      videoOff: localVideoOff,
      joinedAt: sessionStartTime,
      lastSeen: sessionStartTime,
    });
  } catch (err) {
    localStream.getTracks().forEach((t) => t.stop());
    handleFirestoreError(err, OperationType.WRITE, `groupCalls/${roomId}`);
  }

  interface PeerState {
    pc: RTCPeerConnection;
    remoteStream: MediaStream;
    pendingCandidates: RTCIceCandidateInit[];
    makingOffer: boolean;
  }

  const peers = new Map<string, PeerState>();
  const activeMembers = new Map<string, GroupCallMemberDoc>();
  const seenSignals = new Set<string>();

  const emitParticipants = () => {
    if (cleanedUp) return;
    const now = Date.now();
    const list: GroupCallParticipant[] = [
      {
        identity: myUid,
        name: `${params.currentUser.displayName || 'You'} (You)`,
        photoURL: params.currentUser.photoURL,
        isSpeaking: false,
        audioMuted: localAudioMuted,
        videoOff: localVideoOff,
        isLocal: true,
        stream: new MediaStream(localStream.getTracks()),
      },
    ];

    for (const [uid, member] of activeMembers.entries()) {
      if (uid === myUid) continue;
      if (now - member.lastSeen > 45_000) continue;
      const peer = peers.get(uid);
      const stream =
        peer && peer.remoteStream.getTracks().length > 0
          ? new MediaStream(peer.remoteStream.getTracks())
          : null;
      list.push({
        identity: uid,
        name: member.displayName || 'Member',
        photoURL: member.photoURL,
        isSpeaking: false,
        audioMuted: member.audioMuted,
        videoOff: member.videoOff,
        isLocal: false,
        stream,
      });
    }

    params.onParticipantsChanged(list);
  };

  const flushCandidates = async (peerState: PeerState) => {
    while (
      peerState.pendingCandidates.length > 0 &&
      peerState.pc.remoteDescription &&
      peerState.pc.signalingState !== 'closed'
    ) {
      const next = peerState.pendingCandidates.shift()!;
      await peerState.pc.addIceCandidate(new RTCIceCandidate(next)).catch(() => {});
    }
  };

  const getOrCreatePeer = (peerUid: string): PeerState => {
    const existing = peers.get(peerUid);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
      iceCandidatePoolSize: 8,
    });
    const remoteStream = new MediaStream();
    const state: PeerState = {
      pc,
      remoteStream,
      pendingCandidates: [],
      makingOffer: false,
    };
    peers.set(peerUid, state);

    for (const track of localStream.getTracks()) {
      pc.addTrack(track, localStream);
    }

    pc.ontrack = (event) => {
      addTrackToRemoteStream(remoteStream, event.track, event.streams[0]);
      emitParticipants();
      event.track.onunmute = () => emitParticipants();
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && !cleanedUp) {
        addDoc(signalsCol, {
          fromUid: myUid,
          toUid: peerUid,
          type: 'candidate',
          candidate: event.candidate.toJSON(),
          createdAt: Date.now(),
        }).catch(() => {});
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
        emitParticipants();
      }
    };

    return state;
  };

  const initiateOffer = async (peerUid: string) => {
    const peerState = getOrCreatePeer(peerUid);
    if (peerState.makingOffer || peerState.pc.signalingState === 'closed') return;
    peerState.makingOffer = true;
    try {
      const offer = await peerState.pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      if (peerState.pc.signalingState !== 'stable') return;
      await peerState.pc.setLocalDescription(offer);
      await addDoc(signalsCol, {
        fromUid: myUid,
        toUid: peerUid,
        type: 'offer',
        sdp: { type: offer.type, sdp: offer.sdp || '' },
        createdAt: Date.now(),
      });
    } catch {
      // Peer disconnect during negotiation
    } finally {
      peerState.makingOffer = false;
    }
  };

  const unsubMembers = onSnapshot(membersCol, (snap) => {
    if (cleanedUp) return;
    const now = Date.now();
    const presentUids = new Set<string>();

    snap.docs.forEach((docSnap) => {
      const m = docSnap.data() as GroupCallMemberDoc;
      if (m.uid !== myUid && now - m.lastSeen <= 45_000) {
        presentUids.add(m.uid);
        const prev = activeMembers.get(m.uid);
        const rejoined = Boolean(prev && m.joinedAt > prev.joinedAt);
        if (rejoined) {
          const oldPeer = peers.get(m.uid);
          if (oldPeer) {
            if (oldPeer.pc.signalingState !== 'closed') oldPeer.pc.close();
            peers.delete(m.uid);
          }
        }
        const isNew = !prev || rejoined;
        activeMembers.set(m.uid, m);
        if (isNew && !peers.has(m.uid)) {
          getOrCreatePeer(m.uid);
          // Deterministic tie-breaker prevents dual-offer glare
          if (myUid < m.uid) {
            void initiateOffer(m.uid);
          }
        }
      } else if (m.uid !== myUid) {
        activeMembers.delete(m.uid);
      }
    });

    for (const [peerUid, peerState] of Array.from(peers.entries())) {
      if (!presentUids.has(peerUid)) {
        if (peerState.pc.signalingState !== 'closed') peerState.pc.close();
        peers.delete(peerUid);
        activeMembers.delete(peerUid);
      }
    }

    emitParticipants();
  });

  const signalsQuery = query(signalsCol, where('toUid', '==', myUid));
  const unsubSignals = onSnapshot(signalsQuery, (snap) => {
    if (cleanedUp) return;
    snap.docChanges().forEach((change) => {
      if (change.type !== 'added' || seenSignals.has(change.doc.id)) return;
      seenSignals.add(change.doc.id);

      const sig = change.doc.data() as GroupCallSignalDoc;
      // Ignore leftover signals from older room sessions
      if (sig.createdAt < sessionStartTime - 15_000) {
        deleteDoc(change.doc.ref).catch(() => {});
        return;
      }

      const fromUid = sig.fromUid;
      if (!fromUid || fromUid === myUid) return;

      void (async () => {
        try {
          const peerState = getOrCreatePeer(fromUid);
          const pc = peerState.pc;
          if (pc.signalingState === 'closed') return;

          if (sig.type === 'offer' && sig.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
            await flushCandidates(peerState);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await addDoc(signalsCol, {
              fromUid: myUid,
              toUid: fromUid,
              type: 'answer',
              sdp: { type: answer.type, sdp: answer.sdp || '' },
              createdAt: Date.now(),
            });
          } else if (sig.type === 'answer' && sig.sdp) {
            if (pc.signalingState === 'have-local-offer') {
              await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
              await flushCandidates(peerState);
            }
          } else if (sig.type === 'candidate' && sig.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
            } else {
              peerState.pendingCandidates.push(sig.candidate);
            }
          }
        } catch {
          // Ignore transient signaling race
        } finally {
          deleteDoc(change.doc.ref).catch(() => {});
        }
      })();
    });
  });

  const heartbeatInterval = setInterval(() => {
    if (cleanedUp) return;
    const now = Date.now();
    updateDoc(myMemberRef, { lastSeen: now }).catch(() => {});

    let pruned = false;
    for (const [uid, m] of Array.from(activeMembers.entries())) {
      if (now - m.lastSeen > 45_000) {
        activeMembers.delete(uid);
        const peer = peers.get(uid);
        if (peer) {
          if (peer.pc.signalingState !== 'closed') peer.pc.close();
          peers.delete(uid);
        }
        pruned = true;
      }
    }
    if (pruned) emitParticipants();
  }, 12_000);

  const handleBeforeUnload = () => {
    deleteDoc(myMemberRef).catch(() => {});
  };
  window.addEventListener('beforeunload', handleBeforeUnload);

  emitParticipants();

  const syncMemberMediaFlags = () => {
    setDoc(myMemberRef, {
      uid: myUid,
      displayName: params.currentUser.displayName || 'Member',
      photoURL: params.currentUser.photoURL || '',
      callType: params.callType,
      audioMuted: localAudioMuted,
      videoOff: localVideoOff,
      joinedAt: sessionStartTime,
      lastSeen: Date.now(),
    }).catch(() => {});
  };

  return {
    roomName: roomId,
    mode: 'mesh',
    localStream,
    setMicMuted: (muted: boolean) => {
      localAudioMuted = muted;
      localStream.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
      syncMemberMediaFlags();
      emitParticipants();
    },
    setCameraOff: (off: boolean) => {
      localVideoOff = off;
      localStream.getVideoTracks().forEach((t) => {
        t.enabled = !off;
      });
      syncMemberMediaFlags();
      emitParticipants();
    },
    switchCamera: async () => {
      const nextFacing = facingMode === 'user' ? 'environment' : 'user';
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: nextFacing },
          audio: false,
        });
        const newVideoTrack = newStream.getVideoTracks()[0];
        if (!newVideoTrack) return null;

        for (const { pc } of peers.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(newVideoTrack).catch(() => {});
          }
        }

        localStream.getVideoTracks().forEach((t) => {
          t.stop();
          localStream.removeTrack(t);
        });
        localStream.addTrack(newVideoTrack);
        facingMode = nextFacing;
        emitParticipants();
        return new MediaStream(localStream.getTracks());
      } catch {
        return null;
      }
    },
    disconnect: async () => {
      if (cleanedUp) return;
      cleanedUp = true;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      clearInterval(heartbeatInterval);
      unsubMembers();
      unsubSignals();
      for (const { pc } of peers.values()) {
        if (pc.signalingState !== 'closed') pc.close();
      }
      peers.clear();
      localStream.getTracks().forEach((t) => t.stop());
      await deleteDoc(myMemberRef).catch(() => {});
      params.onDisconnected();
    },
  };
}

// Optional LiveKit SFU Group Call Connector (used only when LIVEKIT_* env vars are present)
export async function connectLiveKitGroupCall(params: {
  roomName: string;
  participantName: string;
  callType: 'audio' | 'video';
  onParticipantsChanged: (participants: GroupCallParticipant[]) => void;
  onDisconnected: () => void;
}): Promise<ActiveGroupCallSession> {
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
    const list: GroupCallParticipant[] = [
      room.localParticipant,
      ...Array.from(room.remoteParticipants.values()),
    ].map((p) => ({
      identity: p.identity,
      name: p.name || p.identity,
      isSpeaking: p.isSpeaking,
      audioMuted: !p.isMicrophoneEnabled,
      videoOff: !p.isCameraEnabled,
      isLocal: p.identity === room.localParticipant.identity,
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
    roomName: params.roomName,
    mode: 'livekit',
    localStream: null,
    setMicMuted: (muted: boolean) => {
      void room.localParticipant.setMicrophoneEnabled(!muted).then(syncParticipants).catch(() => {});
    },
    setCameraOff: (off: boolean) => {
      void room.localParticipant.setCameraEnabled(!off).then(syncParticipants).catch(() => {});
    },
    disconnect: async () => {
      attachedElements.forEach((el) => el.remove());
      await room.disconnect();
    },
  };
}

export function getLocalCameraTrack(room: Room) {
  return room.localParticipant.getTrackPublication(Track.Source.Camera)?.track;
}
