// Attaches the current session token to every same-origin /api/ request.
// Staff/admin sessions take precedence over the customer session.

const STAFF_TOKEN_KEY = 'jangoo_staff_token';
const USER_TOKEN_KEY = 'jangoo_user_token';
export const AUTH_EXPIRED_EVENT = 'jangoo:staff-auth-expired';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function getStaffToken(): string | null {
  return read(STAFF_TOKEN_KEY);
}

export function setStaffToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(STAFF_TOKEN_KEY, token);
    else localStorage.removeItem(STAFF_TOKEN_KEY);
  } catch {}
}

function isApiRequest(input: RequestInfo | URL): boolean {
  try {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin && url.pathname.startsWith('/api/');
  } catch {
    return false;
  }
}

let installed = false;

export function installAuthFetch(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (!isApiRequest(input)) return originalFetch(input, init);

    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    let usedStaffToken = false;
    if (!headers.has('Authorization')) {
      const staffToken = getStaffToken();
      const token = staffToken || read(USER_TOKEN_KEY);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
        usedStaffToken = Boolean(staffToken);
      }
    }

    const response = await originalFetch(input, { ...init, headers });
    if (response.status === 401 && usedStaffToken) {
      // Staff session expired or was revoked: let the app log out.
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    return response;
  };
}
