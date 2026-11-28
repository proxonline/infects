import { auth, GoogleAuthProvider, signInWithPopup } from '../firebase';
import { parseJsonSafe } from '../utils/http';

// In-memory access token cache (never persisted to localStorage or sessionStorage)
let workspaceAccessToken: string | null = null;

export function clearWorkspaceToken() {
  workspaceAccessToken = null;
}

export function getWorkspaceToken(): string | null {
  return workspaceAccessToken;
}

export async function connectGoogleChatWorkspace(): Promise<string> {
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/chat.spaces');
  provider.addScope('https://www.googleapis.com/auth/chat.messages');

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Google Workspace authorization did not return an access token.');
  }
  workspaceAccessToken = credential.accessToken;
  return workspaceAccessToken;
}

export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
}

export interface GoogleChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { name?: string; displayName?: string };
}

export async function listGoogleChatSpaces(): Promise<GoogleChatSpace[]> {
  if (!workspaceAccessToken) throw new Error('Connect Google Workspace first.');
  const res = await fetch('https://chat.googleapis.com/v1/spaces', {
    headers: { Authorization: `Bearer ${workspaceAccessToken}` },
  });
  const data = await parseJsonSafe<{ spaces?: GoogleChatSpace[]; error?: { message?: string } }>(res);
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to list Google Chat spaces.');
  }
  return data.spaces || [];
}

export async function listGoogleChatMessages(spaceName: string): Promise<GoogleChatMessage[]> {
  if (!workspaceAccessToken) throw new Error('Connect Google Workspace first.');
  const res = await fetch(`https://chat.googleapis.com/v1/${spaceName}/messages?pageSize=25`, {
    headers: { Authorization: `Bearer ${workspaceAccessToken}` },
  });
  const data = await parseJsonSafe<{ messages?: GoogleChatMessage[]; error?: { message?: string } }>(res);
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to load Google Chat messages.');
  }
  return data.messages || [];
}

export async function sendGoogleChatMessage(spaceName: string, text: string): Promise<GoogleChatMessage> {
  if (!workspaceAccessToken) throw new Error('Connect Google Workspace first.');
  const res = await fetch(`https://chat.googleapis.com/v1/${spaceName}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${workspaceAccessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
  });
  const data = await parseJsonSafe<GoogleChatMessage & { error?: { message?: string } }>(res);
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to send Google Chat message.');
  }
  return data;
}
