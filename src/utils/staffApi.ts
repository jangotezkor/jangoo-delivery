// Staff / CMS requests with an honest result. fetch() does not reject on 4xx/5xx, so every
// staff action goes through staffRequest and callers change local state only when `ok` is true.

export type ActionResult<T = unknown> = { ok: true; data?: T } | { ok: false; error: string; status?: number };

/** Uzbek message for a failed response. 409 keeps the server's own text (it says what conflicted). */
export function staffErrorText(status: number, serverMessage = ''): string {
  if (status === 403) return serverMessage || "Ruxsat yo'q";
  if (status === 409) return serverMessage || "Holat o'zgargan. Sahifani yangilang.";
  if (status === 413) return 'Fayl juda katta';
  if (status === 429) return "Biroz kuting va qayta urinib ko'ring";
  if (status >= 500) return "Server xatosi. Birozdan keyin qayta urinib ko'ring";
  return serverMessage || "So'rovni bajarib bo'lmadi";
}

export interface StaffRequestInit {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

const STAFF_REQUEST_TIMEOUT_MS = 20_000;

/** Never throws: network errors, non-JSON bodies and HTTP errors all become `{ ok: false, error }`. */
export async function staffRequest<T = any>(url: string, init: StaffRequestInit = {}): Promise<ActionResult<T>> {
  const method = init.method || 'GET';
  const headers: Record<string, string> = { ...(init.headers || {}) };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  // One timeout covers the request AND reading the body, so a hanging server can't block the caller forever
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), STAFF_REQUEST_TIMEOUT_MS);
  let res: Response;
  let data: any = null;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: ctl.signal,
    });
    try {
      data = await res.json();
    } catch {
      if (ctl.signal.aborted) throw new Error('timeout');
      data = null; // empty or non-JSON body
    }
  } catch {
    if (ctl.signal.aborted) return { ok: false, error: 'Server javob bermadi, holatni tekshiring', status: 0 };
    return { ok: false, error: "Internet yo'q. Aloqani tekshirib, qayta urinib ko'ring." };
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const serverMessage = data && typeof data.error === 'string' ? data.error : '';
    return { ok: false, error: staffErrorText(res.status, serverMessage), status: res.status };
  }
  return { ok: true, data: (data ?? undefined) as T | undefined };
}
