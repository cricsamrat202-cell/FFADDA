import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

export interface AdminPanelLock {
  passwordHash: string;
  salt: string;
  iterations: number;
  enabled: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

const LOCK_COLLECTION = 'admin_security';
const LOCK_DOC_ID = 'panel_lock';
const DEFAULT_ITERATIONS = 150000;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  const bytes = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

export async function hashAdminPassword(
  password: string,
  saltHex: string,
  iterations = DEFAULT_ITERATIONS
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure password verification requires HTTPS or a modern browser.');
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const saltBytes = hexToBytes(saltHex);
  const saltBuffer = saltBytes.buffer.slice(
    saltBytes.byteOffset,
    saltBytes.byteOffset + saltBytes.byteLength
  ) as ArrayBuffer;
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derivedBits));
}

export async function loadAdminPanelLock(): Promise<AdminPanelLock | null> {
  const snap = await getDoc(doc(db, LOCK_COLLECTION, LOCK_DOC_ID));
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<AdminPanelLock>;
  if (
    typeof data.passwordHash !== 'string' ||
    typeof data.salt !== 'string' ||
    typeof data.iterations !== 'number'
  ) {
    return null;
  }
  return {
    passwordHash: data.passwordHash,
    salt: data.salt,
    iterations: data.iterations,
    enabled: data.enabled !== false,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    updatedAt: data.updatedAt,
  };
}

export async function saveAdminPanelPassword(newPassword: string): Promise<AdminPanelLock> {
  const clean = newPassword.trim();
  if (clean.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  if (clean.length > 64) {
    throw new Error('Password must be 64 characters or fewer.');
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Admin sign-in is required.');
  }
  const salt = generateSaltHex(16);
  const iterations = DEFAULT_ITERATIONS;
  const passwordHash = await hashAdminPassword(clean, salt, iterations);
  const updatedBy = (user.email || user.uid).slice(0, 160);

  await setDoc(doc(db, LOCK_COLLECTION, LOCK_DOC_ID), {
    passwordHash,
    salt,
    iterations,
    enabled: true,
    updatedBy,
    updatedAt: serverTimestamp(),
  });

  return {
    passwordHash,
    salt,
    iterations,
    enabled: true,
    updatedBy,
  };
}

export async function verifyAdminPanelPassword(
  password: string,
  lock: AdminPanelLock
): Promise<boolean> {
  const candidate = await hashAdminPassword(password.trim(), lock.salt, lock.iterations);
  return constantTimeEqual(candidate, lock.passwordHash);
}
