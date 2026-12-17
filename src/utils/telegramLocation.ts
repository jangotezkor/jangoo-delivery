/**
 * Getting the user's position inside the Telegram Mini App.
 *
 * Android Telegram's WebView often never answers navigator.geolocation
 * (or times out), so we first use Telegram's own LocationManager
 * (Bot API 8.0+), and only then fall back to the browser API.
 */

export type GeoResult =
  | { ok: true; lat: number; lng: number; accuracy?: number }
  | { ok: false; reason: 'denied' | 'tg_denied' | 'unavailable' | 'timeout' | 'unsupported' };

type TgLocationData = { latitude: number; longitude: number; horizontal_accuracy?: number | null } | null;

interface TgLocationManager {
  isInited: boolean;
  isLocationAvailable: boolean;
  isAccessRequested: boolean;
  isAccessGranted: boolean;
  init: (cb?: () => void) => void;
  getLocation: (cb: (data: TgLocationData) => void) => void;
  openSettings: () => void;
}

function getTgLocationManager(): TgLocationManager | null {
  const tg: any = typeof window !== 'undefined' ? (window as any).Telegram?.WebApp : undefined;
  if (!tg || !tg.LocationManager) return null;
  try {
    if (typeof tg.isVersionAtLeast === 'function' && !tg.isVersionAtLeast('8.0')) return null;
  } catch {
    return null;
  }
  // Outside a real Telegram client (plain browser) the SDK object exists but has no platform.
  if (!tg.platform || tg.platform === 'unknown') return null;
  return tg.LocationManager as TgLocationManager;
}

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    });
  });
}

async function viaTelegram(lm: TgLocationManager): Promise<GeoResult | null> {
  if (!lm.isInited) {
    const inited = await withTimeout(
      new Promise<boolean>((resolve) => {
        try {
          lm.init(() => resolve(true));
        } catch {
          resolve(false);
        }
      }),
      4000,
      false,
    );
    if (!inited || !lm.isInited) return null;
  }
  if (!lm.isLocationAvailable) return null;
  // User already said "no" to this bot: only Telegram settings can change it.
  if (lm.isAccessRequested && !lm.isAccessGranted) return { ok: false, reason: 'tg_denied' };

  const data = await withTimeout(
    new Promise<TgLocationData>((resolve) => {
      try {
        lm.getLocation((d) => resolve(d));
      } catch {
        resolve(null);
      }
    }),
    25000,
    null,
  );
  if (data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
    return { ok: true, lat: data.latitude, lng: data.longitude, accuracy: data.horizontal_accuracy ?? undefined };
  }
  if (lm.isAccessRequested && !lm.isAccessGranted) return { ok: false, reason: 'tg_denied' };
  return null; // let the browser API try
}

function browserOnce(opts: PositionOptions): Promise<GeoResult> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) =>
        resolve({
          ok: false,
          reason: err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable',
        }),
      opts,
    );
  });
}

async function viaBrowser(): Promise<GeoResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return { ok: false, reason: 'unsupported' };
  // Fast network/cached fix first (works indoors), then a precise GPS fix.
  const quick = await browserOnce({ enableHighAccuracy: false, timeout: 8000, maximumAge: 15000 });
  if (quick.ok || quick.reason === 'denied') return quick;
  return browserOnce({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
}

export async function getCurrentLocation(): Promise<GeoResult> {
  const lm = getTgLocationManager();
  if (lm) {
    const r = await viaTelegram(lm);
    if (r) return r;
  }
  return viaBrowser();
}

/** Opens the bot's location settings in Telegram, if available. */
export function openTelegramLocationSettings(): boolean {
  const lm = getTgLocationManager();
  if (!lm || !lm.isInited) return false;
  try {
    lm.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps listening to the precise GPS for a few seconds and reports every
 * fix that is more accurate than the best one so far. The first fix from a
 * phone is often a Wi-Fi/cell estimate (30-100 m); GPS settles after 5-15 s.
 * Returns a function that stops listening.
 */
export function refineLocation(
  startAccuracy: number | undefined,
  onBetterFix: (fix: { lat: number; lng: number; accuracy: number }) => void,
  onDone: () => void,
  opts: { maxMs?: number; goodEnoughM?: number } = {},
): () => void {
  const maxMs = opts.maxMs ?? 15000;
  const goodEnough = opts.goodEnoughM ?? 12;
  if (typeof navigator === 'undefined' || !navigator.geolocation || (startAccuracy !== undefined && startAccuracy <= goodEnough)) {
    onDone();
    return () => {};
  }
  let best = startAccuracy ?? Infinity;
  let finished = false;
  let watchId: number | null = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    onDone();
  };
  const timer = setTimeout(finish, maxMs);
  try {
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (finished) return;
        const acc = pos.coords.accuracy;
        if (acc < best) {
          best = acc;
          onBetterFix({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: acc });
        }
        if (acc <= goodEnough) finish();
      },
      () => finish(),
      { enableHighAccuracy: true, timeout: maxMs, maximumAge: 0 },
    );
  } catch {
    finish();
  }
  return finish;
}
