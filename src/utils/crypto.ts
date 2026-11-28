import { EncryptedKeyBackup, WrappedGroupKey } from '../types';

const DB_NAME = 'simple_chat_keystore';
const STORE_NAME = 'identity_keys';

function openKeyStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveKeyPairToIDB(
  uid: string,
  privateJwk: JsonWebKey,
  publicJwk: JsonWebKey
): Promise<void> {
  const db = await openKeyStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ privateJwk, publicJwk }, uid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadKeyPairFromIDB(
  uid: string
): Promise<{ privateJwk: JsonWebKey; publicJwk: JsonWebKey } | null> {
  try {
    const db = await openKeyStore();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(uid);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearKeyPairFromIDB(uid: string): Promise<void> {
  try {
    const db = await openKeyStore();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(uid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore IDB errors on cleanup
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function computeKeyFingerprint(publicJwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: publicJwk.crv,
    kty: publicJwk.kty,
    x: publicJwk.x,
    y: publicJwk.y,
  });
  const digest = await window.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(canonical)
  );
  const bytes = new Uint8Array(digest);
  return Array.from(bytes.slice(0, 12))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(':')
    .replace(/(.{11}):/g, '$1 ');
}

export interface UserIdentityKeys {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
  fingerprint: string;
}

export async function initializeUserE2EEKeys(uid: string): Promise<UserIdentityKeys> {
  const existing = await loadKeyPairFromIDB(uid);
  if (existing?.privateJwk && existing?.publicJwk) {
    const privateKey = await window.crypto.subtle.importKey(
      'jwk',
      existing.privateJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey', 'deriveBits']
    );
    const publicKey = await window.crypto.subtle.importKey(
      'jwk',
      existing.publicJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      []
    );
    const fingerprint = await computeKeyFingerprint(existing.publicJwk);
    return {
      privateKey,
      publicKey,
      privateJwk: existing.privateJwk,
      publicJwk: existing.publicJwk,
      fingerprint,
    };
  }

  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const privateJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const publicJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  await saveKeyPairToIDB(uid, privateJwk, publicJwk);
  const fingerprint = await computeKeyFingerprint(publicJwk);

  return {
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    privateJwk,
    publicJwk,
    fingerprint,
  };
}

// Passphrase-protected key backup (PBKDF2 -> AES-GCM) for cross-device key recovery
async function deriveBackupAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function createEncryptedKeyBackup(
  privateJwk: JsonWebKey,
  publicJwk: JsonWebKey,
  passphrase: string
): Promise<EncryptedKeyBackup> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const aesKey = await deriveBackupAesKey(passphrase, salt);
  const payload = new TextEncoder().encode(JSON.stringify({ privateJwk, publicJwk }));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    aesKey,
    payload
  );
  return {
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    wrappedKey: bytesToBase64(new Uint8Array(encrypted)),
  };
}

export async function restoreEncryptedKeyBackup(
  uid: string,
  backup: EncryptedKeyBackup,
  passphrase: string
): Promise<UserIdentityKeys> {
  const salt = base64ToBytes(backup.salt);
  const iv = base64ToBytes(backup.iv);
  const wrapped = base64ToBytes(backup.wrappedKey);
  const aesKey = await deriveBackupAesKey(passphrase, salt);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    aesKey,
    wrapped as unknown as BufferSource
  );
  const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as {
    privateJwk: JsonWebKey;
    publicJwk: JsonWebKey;
  };
  await saveKeyPairToIDB(uid, parsed.privateJwk, parsed.publicJwk);
  return initializeUserE2EEKeys(uid);
}

// Pairwise ECDH -> AES-256-GCM shared key derivation
export async function derivePairwiseSharedKey(
  myPrivateKey: CryptoKey,
  peerPublicJwk: JsonWebKey
): Promise<CryptoKey> {
  const peerPublicKey = await window.crypto.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return window.crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function encryptWithKey(
  plaintext: string,
  key: CryptoKey
): Promise<{ cipherText: string; iv: string }> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded
  );
  return {
    cipherText: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptWithKey(
  cipherText: string,
  ivStr: string,
  key: CryptoKey
): Promise<string> {
  const cipherBytes = base64ToBytes(cipherText);
  const iv = base64ToBytes(ivStr);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    cipherBytes as unknown as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}

// Group Room AES-256-GCM key generation & ECDH member wrapping
export async function generateGroupAesKey(): Promise<CryptoKey> {
  return window.crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function wrapGroupKeyForMember(
  groupKey: CryptoKey,
  myPrivateKey: CryptoKey,
  myPublicJwk: JsonWebKey,
  memberPublicJwk: JsonWebKey
): Promise<WrappedGroupKey> {
  const rawGroupKey = await window.crypto.subtle.exportKey('raw', groupKey);
  const pairwiseKey = await derivePairwiseSharedKey(myPrivateKey, memberPublicJwk);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    pairwiseKey,
    rawGroupKey
  );
  return {
    encryptedKey: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    senderPublicKeyJwk: myPublicJwk,
  };
}

export async function unwrapGroupKey(
  wrapped: WrappedGroupKey,
  myPrivateKey: CryptoKey
): Promise<CryptoKey> {
  const pairwiseKey = await derivePairwiseSharedKey(myPrivateKey, wrapped.senderPublicKeyJwk);
  const encryptedBytes = base64ToBytes(wrapped.encryptedKey);
  const iv = base64ToBytes(wrapped.iv);
  const rawGroupKey = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    pairwiseKey,
    encryptedBytes as unknown as BufferSource
  );
  return window.crypto.subtle.importKey(
    'raw',
    rawGroupKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

// WebRTC Encoded Streams E2EE Frame Transform (when both peers support createEncodedStreams)
const SCE2_MAGIC = [0x53, 0x43, 0x45, 0x32]; // "SCE2"

export function supportsWebRtcFrameE2EE(): boolean {
  return (
    typeof RTCRtpSender !== 'undefined' &&
    'createEncodedStreams' in RTCRtpSender.prototype &&
    typeof TransformStream !== 'undefined'
  );
}

export function attachWebRtcFrameEncryption(
  sender: RTCRtpSender,
  key: CryptoKey,
  kind: 'audio' | 'video' = 'audio',
  isEncryptionActive: () => boolean = () => true
): boolean {
  try {
    const anySender = sender as unknown as {
      createEncodedStreams?: () => { readable: ReadableStream; writable: WritableStream };
    };
    if (!anySender.createEncodedStreams) return false;
    const { readable, writable } = anySender.createEncodedStreams();
    const unencryptedHeaderSize = kind === 'video' ? 10 : 2;

    const transform = new TransformStream({
      async transform(encodedFrame, controller) {
        try {
          if (!isEncryptionActive()) {
            controller.enqueue(encodedFrame);
            return;
          }
          const data = new Uint8Array(encodedFrame.data);
          if (data.byteLength <= unencryptedHeaderSize + 4) {
            controller.enqueue(encodedFrame);
            return;
          }
          const headerLen = unencryptedHeaderSize;
          const header = data.slice(0, headerLen);
          const payload = data.slice(headerLen);
          const iv = window.crypto.getRandomValues(new Uint8Array(12));
          const encrypted = await window.crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv as unknown as BufferSource },
            key,
            payload
          );
          const encBytes = new Uint8Array(encrypted);
          const out = new Uint8Array(headerLen + 4 + 12 + encBytes.length);
          out.set(header, 0);
          out.set(SCE2_MAGIC, headerLen);
          out.set(iv, headerLen + 4);
          out.set(encBytes, headerLen + 16);
          encodedFrame.data = out.buffer;
          controller.enqueue(encodedFrame);
        } catch {
          controller.enqueue(encodedFrame);
        }
      },
    });
    readable.pipeThrough(transform).pipeTo(writable).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function attachWebRtcFrameDecryption(
  receiver: RTCRtpReceiver,
  key: CryptoKey,
  kind: 'audio' | 'video' = 'audio'
): boolean {
  try {
    const anyReceiver = receiver as unknown as {
      createEncodedStreams?: () => { readable: ReadableStream; writable: WritableStream };
    };
    if (!anyReceiver.createEncodedStreams) return false;
    const { readable, writable } = anyReceiver.createEncodedStreams();
    const unencryptedHeaderSize = kind === 'video' ? 10 : 2;

    const transform = new TransformStream({
      async transform(encodedFrame, controller) {
        try {
          const data = new Uint8Array(encodedFrame.data);
          const headerLen = unencryptedHeaderSize;
          if (data.byteLength <= headerLen + 16) {
            controller.enqueue(encodedFrame);
            return;
          }
          // Check for "SCE2" magic tag; pass unencrypted DTLS-SRTP frames straight through
          const hasMagic =
            data[headerLen] === SCE2_MAGIC[0] &&
            data[headerLen + 1] === SCE2_MAGIC[1] &&
            data[headerLen + 2] === SCE2_MAGIC[2] &&
            data[headerLen + 3] === SCE2_MAGIC[3];
          if (!hasMagic) {
            controller.enqueue(encodedFrame);
            return;
          }

          const header = data.slice(0, headerLen);
          const iv = data.slice(headerLen + 4, headerLen + 16);
          const encrypted = data.slice(headerLen + 16);
          const decrypted = await window.crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: iv as unknown as BufferSource },
            key,
            encrypted
          );
          const decBytes = new Uint8Array(decrypted);
          const out = new Uint8Array(headerLen + decBytes.length);
          out.set(header, 0);
          out.set(decBytes, headerLen);
          encodedFrame.data = out.buffer;
          controller.enqueue(encodedFrame);
        } catch {
          // Pass frame through if key transition occurred
          controller.enqueue(encodedFrame);
        }
      },
    });
    readable.pipeThrough(transform).pipeTo(writable).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
