import {
  db,
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  arrayUnion,
  arrayRemove,
  increment,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  ChatMessage,
  Conversation,
  GroupRole,
  LinkPreviewData,
  MessageEffectType,
  MessageMediaType,
  PollData,
  PublicUser,
  WrappedGroupKey,
} from '../types';
import {
  derivePairwiseSharedKey,
  encryptWithKey,
  decryptWithKey,
  generateGroupAesKey,
  wrapGroupKeyForMember,
  unwrapGroupKey,
  UserIdentityKeys,
} from '../utils/crypto';
import { extractUrls, fetchLinkPreview } from '../utils/linkPreview';

export async function resolveConversationAesKey(
  conversation: Conversation,
  currentUid: string,
  myKeys: UserIdentityKeys | null,
  usersMap: Record<string, PublicUser>
): Promise<{ aesKey: CryptoKey | null; isE2EE: boolean }> {
  if (!myKeys) return { aesKey: null, isE2EE: false };

  if (!conversation.isGroup) {
    const peerUid = conversation.participants.find((p) => p !== currentUid);
    if (!peerUid) return { aesKey: null, isE2EE: false };
    const peer = usersMap[peerUid];
    if (!peer?.publicKeyJwk) return { aesKey: null, isE2EE: false };
    try {
      const aesKey = await derivePairwiseSharedKey(myKeys.privateKey, peer.publicKeyJwk);
      return { aesKey, isE2EE: true };
    } catch {
      return { aesKey: null, isE2EE: false };
    }
  }

  // Group conversation key unwrapping
  const wrapped = conversation.groupKeys?.[currentUid];
  if (!wrapped) return { aesKey: null, isE2EE: false };
  try {
    const aesKey = await unwrapGroupKey(wrapped, myKeys.privateKey);
    return { aesKey, isE2EE: true };
  } catch {
    return { aesKey: null, isE2EE: false };
  }
}

export async function decryptChatMessage(
  msg: ChatMessage,
  aesKey: CryptoKey | null,
  myKeys: UserIdentityKeys | null
): Promise<ChatMessage> {
  if (msg.deletedForEveryone) {
    return { ...msg, text: 'This message was deleted' };
  }
  if (!msg.isEncrypted || !msg.cipherText || !msg.iv) {
    return msg;
  }

  // First try conversation aesKey
  if (aesKey) {
    try {
      const decrypted = await decryptWithKey(msg.cipherText, msg.iv, aesKey);
      return { ...msg, text: decrypted };
    } catch {
      // Fallback below if senderPublicKeyJwk attached
    }
  }

  // Fallback for 1-to-1 if message carried senderPublicKeyJwk
  if (myKeys && msg.senderPublicKeyJwk) {
    try {
      const pairwise = await derivePairwiseSharedKey(myKeys.privateKey, msg.senderPublicKeyJwk);
      const decrypted = await decryptWithKey(msg.cipherText, msg.iv, pairwise);
      return { ...msg, text: decrypted };
    } catch {
      // Unable to decrypt
    }
  }

  return {
    ...msg,
    text: 'Encrypted message (restore your E2EE key backup in Settings to read)',
  };
}

export async function getOrCreateDirectConversation(
  currentUid: string,
  targetUser: PublicUser,
  existingConvs: Conversation[]
): Promise<Conversation> {
  const existing = existingConvs.find(
    (c) => !c.isGroup && c.participants.includes(targetUser.uid) && c.participants.includes(currentUid)
  );
  if (existing) return existing;

  const sorted = [currentUid, targetUser.uid].sort();
  const deterministicId = `dm_${sorted[0]}_${sorted[1]}`;
  const convRef = doc(db, 'conversations', deterministicId);

  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return { id: snap.id, ...snap.data() } as Conversation;
    }

    const now = Date.now();
    const conv: Conversation = {
      id: deterministicId,
      isGroup: false,
      participants: sorted,
      unreadCounts: { [currentUid]: 0, [targetUser.uid]: 0 },
      typingUsers: {},
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(convRef, conv);
    return conv;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${deterministicId}`);
  }
}

export async function createGroupConversation(params: {
  creator: PublicUser;
  groupName: string;
  groupDescription: string;
  groupPhotoURL?: string;
  members: PublicUser[];
  myKeys: UserIdentityKeys | null;
}): Promise<Conversation> {
  const convRef = doc(collection(db, 'conversations'));
  const now = Date.now();
  const allMemberUids = Array.from(new Set([params.creator.uid, ...params.members.map((m) => m.uid)]));
  const participantRoles: Record<string, GroupRole> = {
    [params.creator.uid]: 'owner',
  };
  for (const m of params.members) {
    if (m.uid !== params.creator.uid) {
      participantRoles[m.uid] = 'member';
    }
  }

  // Wrap group AES key for every member who has a public key
  const groupKeys: Record<string, WrappedGroupKey> = {};
  if (params.myKeys) {
    const roomKey = await generateGroupAesKey();
    const targets = [params.creator, ...params.members];
    for (const member of targets) {
      if (member.publicKeyJwk) {
        try {
          groupKeys[member.uid] = await wrapGroupKeyForMember(
            roomKey,
            params.myKeys.privateKey,
            params.myKeys.publicJwk,
            member.publicKeyJwk
          );
        } catch {
          // Skip member without valid key
        }
      }
    }
  }

  const inviteCode = Math.random().toString(36).slice(2, 10).toUpperCase();
  const conv: Conversation = {
    id: convRef.id,
    isGroup: true,
    participants: allMemberUids,
    participantRoles,
    groupName: params.groupName.trim(),
    groupDescription: params.groupDescription.trim(),
    groupPhotoURL: params.groupPhotoURL || '',
    inviteCode,
    whoCanSend: 'all',
    whoCanEditInfo: 'admins',
    groupKeys,
    unreadCounts: Object.fromEntries(allMemberUids.map((u) => [u, 0])),
    typingUsers: {},
    lastMessage: `${params.creator.displayName} created the group`,
    lastMessageType: 'system',
    lastMessageTime: now,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(convRef, conv);
    await setDoc(doc(db, 'groupInvites', inviteCode), {
      code: inviteCode,
      conversationId: conv.id,
      groupName: conv.groupName,
      createdBy: params.creator.uid,
      createdAt: now,
    });
    return conv;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${conv.id}`);
  }
}

export async function joinGroupByInviteCode(code: string, uid: string): Promise<string> {
  const clean = code.trim().toUpperCase();
  const invSnap = await getDoc(doc(db, 'groupInvites', clean));
  if (!invSnap.exists()) {
    throw new Error('Invalid or expired group invite code.');
  }
  const { conversationId } = invSnap.data() as { conversationId: string };
  const convRef = doc(db, 'conversations', conversationId);
  await updateDoc(convRef, {
    participants: arrayUnion(uid),
    [`participantRoles.${uid}`]: 'member',
    inviteCode: clean,
    updatedAt: Date.now(),
  });
  return conversationId;
}

export async function sendChatMessage(params: {
  conversation: Conversation;
  sender: PublicUser;
  rawText: string;
  aesKey: CryptoKey | null;
  myKeys: UserIdentityKeys | null;
  mediaType?: MessageMediaType;
  mediaUrl?: string;
  storagePath?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  audioDuration?: number;
  stickerId?: string;
  stickerLabel?: string;
  poll?: PollData;
  effect?: MessageEffectType;
  isSpoiler?: boolean;
  location?: { lat: number; lng: number; label?: string };
  sharedContact?: { uid: string; displayName: string; username: string };
  replyTo?: { id: string; senderId: string; senderName: string; previewText: string };
  forwardedFrom?: { senderName: string };
}): Promise<ChatMessage> {
  const msgRef = doc(collection(db, 'conversations', params.conversation.id, 'messages'));
  const now = Date.now();
  const trimmed = params.rawText.trim();

  // Check URLs for link preview
  let linkPreview: LinkPreviewData | null = null;
  const urls = extractUrls(trimmed);
  let effectiveMediaType: MessageMediaType = params.mediaType || 'text';
  if (effectiveMediaType === 'text' && urls.length > 0) {
    effectiveMediaType = 'link';
    linkPreview = await fetchLinkPreview(urls[0]);
  }

  let cipherText: string | undefined;
  let iv: string | undefined;
  let isEncrypted = false;
  let storedText = trimmed;

  if (params.aesKey && trimmed) {
    const enc = await encryptWithKey(trimmed, params.aesKey);
    cipherText = enc.cipherText;
    iv = enc.iv;
    isEncrypted = true;
    storedText = '[End-to-End Encrypted]';
  }

  const ephemeralSec = params.conversation.ephemeralSeconds || 0;
  const expiresAt = ephemeralSec > 0 ? now + ephemeralSec * 1000 : undefined;

  const msg: ChatMessage = {
    id: msgRef.id,
    conversationId: params.conversation.id,
    senderId: params.sender.uid,
    senderName: params.sender.displayName,
    text: storedText,
    ...(cipherText ? { cipherText, iv } : {}),
    isEncrypted,
    senderPublicKeyJwk: params.myKeys?.publicJwk || null,
    mediaType: effectiveMediaType,
    ...(params.mediaUrl ? { mediaUrl: params.mediaUrl } : {}),
    ...(params.storagePath ? { storagePath: params.storagePath } : {}),
    ...(params.fileName ? { fileName: params.fileName } : {}),
    ...(params.fileSize ? { fileSize: params.fileSize } : {}),
    ...(params.mimeType ? { mimeType: params.mimeType } : {}),
    ...(params.audioDuration ? { audioDuration: params.audioDuration } : {}),
    ...(params.stickerId ? { stickerId: params.stickerId } : {}),
    ...(params.stickerLabel ? { stickerLabel: params.stickerLabel } : {}),
    ...(params.poll ? { poll: params.poll, pollVotes: {} } : {}),
    ...(params.effect ? { effect: params.effect } : {}),
    ...(params.isSpoiler ? { isSpoiler: true } : {}),
    ...(expiresAt ? { expiresAt } : {}),
    ...(linkPreview ? { linkPreview } : {}),
    ...(params.location ? { location: params.location } : {}),
    ...(params.sharedContact ? { sharedContact: params.sharedContact } : {}),
    ...(params.replyTo ? { replyTo: params.replyTo } : {}),
    ...(params.forwardedFrom ? { forwardedFrom: params.forwardedFrom } : {}),
    reactions: {},
    deliveredTo: [params.sender.uid],
    readBy: [params.sender.uid],
    createdAt: now,
  };

  try {
    await setDoc(msgRef, msg);

    const previewLabel = isEncrypted
      ? effectiveMediaType === 'image'
        ? 'Encrypted photo'
        : effectiveMediaType === 'video'
        ? 'Encrypted video'
        : effectiveMediaType === 'gif'
        ? 'Encrypted GIF'
        : effectiveMediaType === 'sticker'
        ? 'Encrypted sticker'
        : effectiveMediaType === 'poll'
        ? 'Encrypted poll'
        : effectiveMediaType === 'audio'
        ? 'Encrypted audio'
        : effectiveMediaType === 'document'
        ? `Encrypted file: ${params.fileName || 'Document'}`
        : 'Encrypted message'
      : effectiveMediaType === 'gif'
      ? `GIF${trimmed ? `: ${trimmed}` : ''}`
      : effectiveMediaType === 'sticker'
      ? `Sticker: ${params.stickerLabel || 'Sticker'}`
      : effectiveMediaType === 'poll'
      ? `Poll: ${params.poll?.question || 'Poll'}`
      : effectiveMediaType === 'audio'
      ? params.fileName
        ? `Audio: ${params.fileName}`
        : 'Voice note'
      : trimmed || effectiveMediaType;

    const convUpdates: Record<string, unknown> = {
      lastMessage: previewLabel.slice(0, 200),
      lastMessageType: effectiveMediaType,
      lastMessageSenderId: params.sender.uid,
      lastMessageTime: now,
      lastMessageEncrypted: isEncrypted,
      updatedAt: now,
    };

    for (const uid of params.conversation.participants) {
      if (uid !== params.sender.uid) {
        convUpdates[`unreadCounts.${uid}`] = increment(1);
      }
    }

    await updateDoc(doc(db, 'conversations', params.conversation.id), convUpdates);
    return { ...msg, text: trimmed };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${params.conversation.id}/messages/${msg.id}`);
  }
}

export async function voteInPoll(
  conversationId: string,
  messageId: string,
  optionId: string,
  uid: string,
  allowMultiple: boolean,
  currentVotes: Record<string, string[]> = {}
) {
  const nextVotes: Record<string, string[]> = {};
  for (const [optKey, voters] of Object.entries(currentVotes)) {
    nextVotes[optKey] = Array.isArray(voters) ? [...voters] : [];
  }

  const currentForOption = nextVotes[optionId] || [];
  const alreadyVotedOption = currentForOption.includes(uid);

  if (!allowMultiple) {
    for (const key of Object.keys(nextVotes)) {
      nextVotes[key] = nextVotes[key].filter((u) => u !== uid);
    }
    if (!alreadyVotedOption) {
      nextVotes[optionId] = [...(nextVotes[optionId] || []), uid];
    }
  } else {
    nextVotes[optionId] = alreadyVotedOption
      ? currentForOption.filter((u) => u !== uid)
      : [...currentForOption, uid];
  }

  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      pollVotes: nextVotes,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function editChatMessage(
  conversationId: string,
  messageId: string,
  newPlaintext: string,
  aesKey: CryptoKey | null
) {
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);
  const updates: Record<string, unknown> = {
    isEdited: true,
    editedAt: Date.now(),
  };

  if (aesKey) {
    const enc = await encryptWithKey(newPlaintext.trim(), aesKey);
    updates.cipherText = enc.cipherText;
    updates.iv = enc.iv;
    updates.isEncrypted = true;
    updates.text = '[End-to-End Encrypted]';
  } else {
    updates.text = newPlaintext.trim();
  }

  try {
    await updateDoc(msgRef, updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function deleteMessageForEveryone(conversationId: string, messageId: string) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deletedForEveryone: true,
      text: 'This message was deleted',
      cipherText: '',
      iv: '',
      mediaUrl: '',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function deleteMessageForMe(conversationId: string, messageId: string, uid: string) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deletedFor: arrayUnion(uid),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(
  conversationId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentlyReacted: boolean
) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      [`reactions.${emoji}`]: currentlyReacted ? arrayRemove(uid) : arrayUnion(uid),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export async function togglePinMessage(
  conversationId: string,
  messageId: string,
  previewText: string,
  pin: boolean
) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      isPinned: pin,
    });
    await updateDoc(doc(db, 'conversations', conversationId), {
      pinnedMessageId: pin ? messageId : null,
      pinnedMessageText: pin ? previewText.slice(0, 140) : null,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function markConversationRead(
  conversation: Conversation,
  messages: ChatMessage[],
  uid: string,
  sendReadReceipts: boolean
) {
  try {
    if ((conversation.unreadCounts?.[uid] || 0) > 0) {
      await updateDoc(doc(db, 'conversations', conversation.id), {
        [`unreadCounts.${uid}`]: 0,
      });
    }

    // Mark incoming messages as delivered & read
    const unreadMsgs = messages.filter(
      (m) =>
        m.senderId !== uid &&
        (!(m.deliveredTo || []).includes(uid) || (sendReadReceipts && !(m.readBy || []).includes(uid)))
    );

    for (const m of unreadMsgs.slice(-20)) {
      const updates: Record<string, unknown> = {
        deliveredTo: arrayUnion(uid),
      };
      if (sendReadReceipts) {
        updates.readBy = arrayUnion(uid);
      }
      await updateDoc(doc(db, 'conversations', conversation.id, 'messages', m.id), updates).catch(() => {});
    }
  } catch {
    // Non-fatal read state update
  }
}

export async function setTypingStatus(conversationId: string, uid: string, isTyping: boolean) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      [`typingUsers.${uid}`]: isTyping ? Date.now() : 0,
    });
  } catch {
    // Non-fatal typing indicator
  }
}

export async function loadOlderMessages(
  conversationId: string,
  earliestTimestamp: number,
  aesKey: CryptoKey | null,
  myKeys: UserIdentityKeys | null,
  pageSize = 30
): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('createdAt', '<', earliestTimestamp),
      orderBy('createdAt', 'desc'),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const raw = snap.docs.map((d) => ({ id: d.id, ...d.data() } as ChatMessage)).reverse();
    return Promise.all(raw.map((m) => decryptChatMessage(m, aesKey, myKeys)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `conversations/${conversationId}/messages`);
  }
}

export async function leaveGroupConversation(conversationId: string, uid: string) {
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      participants: arrayRemove(uid),
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}
