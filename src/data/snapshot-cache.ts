import type { FinanceSnapshot } from './repository.ts';

const CACHE_KEY = 'finz:snapshot-cache:v1';
const CACHE_VERSION = 1;
const MAX_CACHE_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface CachedSnapshotPayload {
  version: number;
  uid: string;
  savedAt: number;
  monthTruncated: boolean;
  data: FinanceSnapshot;
}

export interface SnapshotStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): SnapshotStorage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(
  uid: string,
  data: FinanceSnapshot,
  monthTruncated: boolean,
  storage: SnapshotStorage | null = browserStorage(),
  nowMs = Date.now(),
): void {
  if (!storage || !uid) return;
  try {
    const payload: CachedSnapshotPayload = {
      version: CACHE_VERSION,
      uid,
      savedAt: nowMs,
      monthTruncated,
      data,
    };
    storage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-browsing storage errors.
  }
}

export function loadCachedSnapshot(
  storage: SnapshotStorage | null = browserStorage(),
  nowMs = Date.now(),
): { uid: string; data: FinanceSnapshot; monthTruncated: boolean } | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSnapshotPayload>;
    if (
      parsed.version !== CACHE_VERSION
      || typeof parsed.uid !== 'string'
      || !parsed.uid
      || typeof parsed.savedAt !== 'number'
      || nowMs - parsed.savedAt > MAX_CACHE_AGE_MS
      || !parsed.data
      || typeof parsed.data !== 'object'
      || !Array.isArray(parsed.data.wallets)
      || !Array.isArray(parsed.data.transactions)
      || !parsed.data.profile
    ) {
      return null;
    }
    return {
      uid: parsed.uid,
      data: parsed.data,
      monthTruncated: Boolean(parsed.monthTruncated),
    };
  } catch {
    return null;
  }
}

export function clearCachedSnapshot(storage: SnapshotStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(CACHE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
