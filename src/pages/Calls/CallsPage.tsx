import React, { useState } from 'react';
import { Phone, Video, PhoneIncoming, PhoneOutgoing, PhoneMissed, AlertTriangle } from 'lucide-react';
import { CallSession, PublicUser, ServerCapabilities } from '../../types';
import { Avatar } from '../../components/shared/Avatar';
import { formatDuration, formatTimeShort } from '../../utils/format';

interface CallsPageProps {
  currentUid: string;
  calls: CallSession[];
  contacts: PublicUser[];
  capabilities: ServerCapabilities | null;
  onStartDirectCall: (peer: PublicUser, type: 'audio' | 'video') => void;
  onStartGroupCall: (roomName: string, type: 'audio' | 'video') => void;
}

export const CallsPage: React.FC<CallsPageProps> = ({
  currentUid,
  calls,
  contacts,
  capabilities,
  onStartDirectCall,
  onStartGroupCall,
}) => {
  const [filter, setFilter] = useState<'all' | 'missed'>('all');
  const [selectedContactUid, setSelectedContactUid] = useState('');
  const [groupRoom, setGroupRoom] = useState('');

  const visibleCalls = calls.filter((c) => {
    if (filter === 'missed') {
      return (c.status === 'missed' || c.status === 'rejected') && c.callerId !== currentUid;
    }
    return true;
  });

  const livekitReady = Boolean(capabilities?.livekit?.configured);

  return (
    <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-24 md:pb-10">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div>
            <h1 className="font-editorial italic text-3xl text-[var(--accent)]">Calls</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Encrypted 1-to-1 WebRTC calls & LiveKit group rooms
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] self-start">
            <button
              onClick={() => setFilter('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                filter === 'all'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              All Calls
            </button>
            <button
              onClick={() => setFilter('missed')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                filter === 'missed'
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Missed
            </button>
          </div>
        </div>

        {/* Start New 1-to-1 Call */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4">
            <h2 className="font-editorial text-xl font-semibold">Start Direct Call</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Uses peer-to-peer WebRTC signaling over Firestore with STUN NAT traversal.
            </p>
            <div className="flex gap-2">
              <select
                value={selectedContactUid}
                onChange={(e) => setSelectedContactUid(e.target.value)}
                className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3 py-2.5 text-xs"
              >
                <option value="">Select a user...</option>
                {contacts.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} (@{u.username})
                  </option>
                ))}
              </select>
              <button
                disabled={!selectedContactUid}
                onClick={() => {
                  const target = contacts.find((c) => c.uid === selectedContactUid);
                  if (target) onStartDirectCall(target, 'audio');
                }}
                title="Voice call"
                className="p-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-40"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                disabled={!selectedContactUid}
                onClick={() => {
                  const target = contacts.find((c) => c.uid === selectedContactUid);
                  if (target) onStartDirectCall(target, 'video');
                }}
                title="Video call"
                className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] disabled:opacity-40"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Group SFU Call Card (Honest LiveKit status) */}
          <div className="p-5 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] space-y-4">
            <h2 className="font-editorial text-xl font-semibold">Group Call (LiveKit SFU)</h2>
            {livekitReady ? (
              <>
                <p className="text-xs text-[var(--text-secondary)]">
                  Enter a room code to host or join a scalable multi-party call.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={groupRoom}
                    onChange={(e) => setGroupRoom(e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                    placeholder="room-executive-sync"
                    className="flex-1 bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    disabled={groupRoom.length < 3}
                    onClick={() => onStartGroupCall(groupRoom, 'audio')}
                    className="p-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-40"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    disabled={groupRoom.length < 3}
                    onClick={() => onStartGroupCall(groupRoom, 'video')}
                    className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] disabled:opacity-40"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="space-y-1">
                  <p className="font-medium">Group SFU configuration required</p>
                  <p className="opacity-85 leading-relaxed">
                    Missing server environment variables:{' '}
                    <span className="font-mono">
                      {(capabilities?.livekit?.missing || ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET']).join(', ')}
                    </span>
                    . Configure them in Settings Secrets to enable LiveKit group calling.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Call History */}
        <div className="space-y-3">
          <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)]">
            Call History
          </h3>
          {visibleCalls.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-center space-y-2">
              <p className="font-editorial italic text-xl text-[var(--text-secondary)]">
                No recorded calls yet
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Your 1-to-1 and group call history will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-secondary)] border border-[var(--border-subtle)] overflow-hidden">
              {visibleCalls.map((call) => {
                const isOutgoing = call.callerId === currentUid;
                const peerName = isOutgoing ? call.calleeName || 'Member' : call.callerName;
                const peerPhoto = isOutgoing ? call.calleePhotoURL : call.callerPhotoURL;
                const peerUid = isOutgoing ? call.calleeId : call.callerId;
                const isMissed = (call.status === 'missed' || call.status === 'rejected') && !isOutgoing;
                const peerObj = contacts.find((c) => c.uid === peerUid);

                return (
                  <div key={call.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Avatar src={peerPhoto} name={peerName} size="md" />
                      <div className="min-w-0">
                        <p className={`text-sm font-medium truncate ${isMissed ? 'text-red-400' : ''}`}>
                          {peerName}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                          {isMissed ? (
                            <PhoneMissed className="w-3.5 h-3.5 text-red-400" />
                          ) : isOutgoing ? (
                            <PhoneOutgoing className="w-3.5 h-3.5" />
                          ) : (
                            <PhoneIncoming className="w-3.5 h-3.5" />
                          )}
                          <span className="capitalize">{call.callType}</span>
                          <span>·</span>
                          <span>{formatTimeShort(call.createdAt)}</span>
                          {call.durationSeconds ? (
                            <>
                              <span>·</span>
                              <span>{formatDuration(call.durationSeconds)}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {peerObj && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onStartDirectCall(peerObj, 'audio')}
                          title="Call back"
                          className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] hover:opacity-85"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onStartDirectCall(peerObj, 'video')}
                          title="Video call back"
                          className="p-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--accent)] hover:opacity-85"
                        >
                          <Video className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
