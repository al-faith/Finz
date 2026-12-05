export function pillOffset(index: number, itemWidth: number): number {
  if (!Number.isFinite(index) || !Number.isFinite(itemWidth)) return 0;
  const safeIndex = Math.min(4, Math.max(0, Math.trunc(index)));
  return safeIndex * Math.max(0, itemWidth);
}

export function clampNavDx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(10_000, Math.max(-10_000, value));
}
