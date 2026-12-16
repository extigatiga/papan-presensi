import type { Pengaturan } from './types';

export const MIN_PASSWORD_LENGTH = 6;
export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 menit
export const SESSION_TIMEOUT_MS = 15 * 60 * 1000; // 15 menit

const SESSION_STORAGE_KEY = 'papan_kehadiran_sesi_admin_v1';
const LOGIN_GUARD_STORAGE_KEY = 'papan_kehadiran_batas_login_v1';

interface AdminSession {
  username: string;
  loginPada: number;
  aktivitasTerakhir: number;
}

interface LoginGuardState {
  gagalBerturut: number;
  terkunciHingga: number | null;
}

// Fallback memori jika sessionStorage / localStorage tidak tersedia
let memorySession: AdminSession | null = null;
let memoryGuard: LoginGuardState = { gagalBerturut: 0, terkunciHingga: null };

export function isWebCryptoAvailable(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined' &&
    typeof crypto.subtle.digest === 'function' &&
    typeof crypto.getRandomValues === 'function'
  );
}

export function hasAdminAccount(pengaturan: Pengaturan): boolean {
  return (
    pengaturan.adminUser.trim().length > 0 &&
    pengaturan.adminPassHash.trim().length > 0 &&
    pengaturan.adminSalt.trim().length > 0
  );
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSalt(): string {
  if (!isWebCryptoAvailable()) {
    throw new Error('Web Crypto API tidak tersedia di browser ini.');
  }
  const buffer = new Uint8Array(16);
  crypto.getRandomValues(buffer);
  return bytesToHex(buffer);
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  if (!isWebCryptoAvailable()) {
    throw new Error(
      'Web Crypto API (crypto.subtle) tidak tersedia. Buka aplikasi melalui HTTPS atau localhost.'
    );
  }
  const encoder = new TextEncoder();
  const input = encoder.encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', input);
  return bytesToHex(new Uint8Array(digest));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHash: string
): Promise<boolean> {
  if (!saltHex || !expectedHash) return false;
  const computed = await hashPassword(password, saltHex);
  return timingSafeEqual(computed, expectedHash);
}

export async function createAdminCredentials(
  username: string,
  password: string
): Promise<{ adminUser: string; adminPassHash: string; adminSalt: string }> {
  const cleanUser = username.trim();
  const salt = generateSalt();
  const hash = await hashPassword(password, salt);
  return {
    adminUser: cleanUser,
    adminPassHash: hash,
    adminSalt: salt,
  };
}

function readLoginGuard(): LoginGuardState {
  try {
    const raw = window.localStorage.getItem(LOGIN_GUARD_STORAGE_KEY);
    if (!raw) return memoryGuard;
    const parsed = JSON.parse(raw) as Partial<LoginGuardState>;
    const state: LoginGuardState = {
      gagalBerturut: typeof parsed.gagalBerturut === 'number' ? parsed.gagalBerturut : 0,
      terkunciHingga: typeof parsed.terkunciHingga === 'number' ? parsed.terkunciHingga : null,
    };
    memoryGuard = state;
    return state;
  } catch {
    return memoryGuard;
  }
}

function writeLoginGuard(state: LoginGuardState): void {
  memoryGuard = state;
  try {
    window.localStorage.setItem(LOGIN_GUARD_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

export function getLoginLockStatus(now: number = Date.now()): {
  terkunci: boolean;
  sisaMs: number;
  gagalBerturut: number;
  sisaPercobaan: number;
} {
  const guard = readLoginGuard();
  if (guard.terkunciHingga !== null) {
    const sisa = guard.terkunciHingga - now;
    if (sisa > 0) {
      return {
        terkunci: true,
        sisaMs: sisa,
        gagalBerturut: guard.gagalBerturut,
        sisaPercobaan: 0,
      };
    }
    // Masa kunci sudah habis, reset
    const cleared: LoginGuardState = { gagalBerturut: 0, terkunciHingga: null };
    writeLoginGuard(cleared);
    return {
      terkunci: false,
      sisaMs: 0,
      gagalBerturut: 0,
      sisaPercobaan: MAX_LOGIN_ATTEMPTS,
    };
  }

  return {
    terkunci: false,
    sisaMs: 0,
    gagalBerturut: guard.gagalBerturut,
    sisaPercobaan: Math.max(0, MAX_LOGIN_ATTEMPTS - guard.gagalBerturut),
  };
}

export function recordFailedLogin(now: number = Date.now()): {
  terkunci: boolean;
  sisaMs: number;
  sisaPercobaan: number;
} {
  const current = readLoginGuard();
  const nextCount = current.gagalBerturut + 1;
  if (nextCount >= MAX_LOGIN_ATTEMPTS) {
    const terkunciHingga = now + LOCKOUT_DURATION_MS;
    writeLoginGuard({ gagalBerturut: nextCount, terkunciHingga });
    return {
      terkunci: true,
      sisaMs: LOCKOUT_DURATION_MS,
      sisaPercobaan: 0,
    };
  }
  writeLoginGuard({ gagalBerturut: nextCount, terkunciHingga: null });
  return {
    terkunci: false,
    sisaMs: 0,
    sisaPercobaan: MAX_LOGIN_ATTEMPTS - nextCount,
  };
}

export function resetFailedLogins(): void {
  writeLoginGuard({ gagalBerturut: 0, terkunciHingga: null });
}

export function formatRemainingDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0) {
    return `${minutes} menit ${String(seconds).padStart(2, '0')} detik`;
  }
  return `${seconds} detik`;
}

function readSessionRaw(): AdminSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return memorySession;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (
      typeof parsed.username === 'string' &&
      typeof parsed.loginPada === 'number' &&
      typeof parsed.aktivitasTerakhir === 'number'
    ) {
      memorySession = {
        username: parsed.username,
        loginPada: parsed.loginPada,
        aktivitasTerakhir: parsed.aktivitasTerakhir,
      };
      return memorySession;
    }
    return null;
  } catch {
    return memorySession;
  }
}

function writeSessionRaw(session: AdminSession | null): void {
  memorySession = session;
  try {
    if (session === null) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

export function createAdminSession(username: string): void {
  const now = Date.now();
  writeSessionRaw({
    username,
    loginPada: now,
    aktivitasTerakhir: now,
  });
}

export function getValidAdminSession(now: number = Date.now()): AdminSession | null {
  const session = readSessionRaw();
  if (!session) return null;
  if (now - session.aktivitasTerakhir >= SESSION_TIMEOUT_MS) {
    writeSessionRaw(null);
    return null;
  }
  return session;
}

export function touchAdminSession(now: number = Date.now()): boolean {
  const session = getValidAdminSession(now);
  if (!session) return false;
  writeSessionRaw({
    ...session,
    aktivitasTerakhir: now,
  });
  return true;
}

export function getSessionRemainingMs(now: number = Date.now()): number {
  const session = getValidAdminSession(now);
  if (!session) return 0;
  return Math.max(0, SESSION_TIMEOUT_MS - (now - session.aktivitasTerakhir));
}

export function clearAdminSession(): void {
  writeSessionRaw(null);
}
