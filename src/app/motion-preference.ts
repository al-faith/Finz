export type MotionPreference = 'system' | 'on' | 'reduce';
export type MotionMode = 'penuh' | 'kurang';

export const MOTION_STORAGE_KEY = 'finz.motion';

export function parseMotionPreference(value: string | null): MotionPreference {
  if (value === 'on' || value === 'reduce' || value === 'system') return value;
  return 'system';
}

export function resolveMotion(preference: MotionPreference, systemReduces: boolean): MotionMode {
  if (preference === 'on') return 'penuh';
  if (preference === 'reduce') return 'kurang';
  return systemReduces ? 'kurang' : 'penuh';
}

export function loadMotionPreference(): MotionPreference {
  try {
    return parseMotionPreference(window.localStorage.getItem(MOTION_STORAGE_KEY));
  } catch {
    return 'system';
  }
}

export function saveMotionPreference(preference: MotionPreference): void {
  try {
    window.localStorage.setItem(MOTION_STORAGE_KEY, preference);
  } catch {
    // Penyimpanan lokal bisa ditolak browser; preferensi tetap berlaku di sesi ini.
  }
}
