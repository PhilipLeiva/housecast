/** Seconds as 3:07, or 1:02:03 from an hour up. */
export const clock = (seconds: number): string => {
  const s = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  const rest = `${String(Math.floor((s % 3600) / 60)).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest;
};
