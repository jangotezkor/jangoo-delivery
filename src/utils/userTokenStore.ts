// Customer token persistence: localStorage + Telegram CloudStorage (shared across launch types).
const KEY = 'jangoo_user_token';
const TOKEN_RE = /^usr_[A-Za-z0-9_-]{20,200}$/;

function cloud() {
  try {
    const wa = window.Telegram?.WebApp;
    if (wa?.CloudStorage && wa.isVersionAtLeast?.('6.9')) return wa.CloudStorage;
  } catch {}
  return null;
}

export function getLocalUserToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveUserToken(token: string): void {
  try { localStorage.setItem(KEY, token); } catch {}
  try { cloud()?.setItem(KEY, token, () => {}); } catch {}
}

export function restoreUserTokenFromCloud(timeoutMs = 1500): Promise<string | null> {
  return new Promise(resolve => {
    let done = false;
    const finish = (v: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (v) { try { localStorage.setItem(KEY, v); } catch {} }
      resolve(v);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      const c = cloud();
      if (!c) return finish(null);
      c.getItem(KEY, (err, value) => {
        if (err || !value || !TOKEN_RE.test(value)) return finish(null);
        finish(value);
      });
    } catch {
      finish(null);
    }
  });
}

export function clearUserToken(onlyIf?: string | null): void {
  const c = cloud();
  if (onlyIf) {
    try { if (localStorage.getItem(KEY) === onlyIf) localStorage.removeItem(KEY); } catch {}
    try {
      c?.getItem(KEY, (err, value) => {
        if (!err && value === onlyIf) { try { c.removeItem(KEY, () => {}); } catch {} }
      });
    } catch {}
    return;
  }
  try { localStorage.removeItem(KEY); } catch {}
  try { c?.removeItem(KEY, () => {}); } catch {}
}
