// Offset between the server clock and this device's clock, learned from the HTTP `Date` header.
// Used so the 30 s cancel window and ETAs do not depend on a wrong phone clock.
let offsetMs = 0;

export function noteServerDate(res: Response): void {
  try {
    const raw = res.headers.get('Date');
    if (!raw) return;
    const t = Date.parse(raw);
    if (!Number.isFinite(t)) return;
    offsetMs = t - Date.now();
  } catch {
    /* ignore */
  }
}

/** Current time on the server clock (ms). */
export function serverNow(): number {
  return Date.now() + offsetMs;
}

/** Convert a device timestamp to the server clock. */
export function toServerTime(deviceMs: number): number {
  return deviceMs + offsetMs;
}
