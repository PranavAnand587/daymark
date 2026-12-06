export function getDefaultDuration(estimatedMinutes: number | null | undefined, defaultMinutes: number): number {
  return estimatedMinutes && estimatedMinutes > 0 ? estimatedMinutes : defaultMinutes;
}
