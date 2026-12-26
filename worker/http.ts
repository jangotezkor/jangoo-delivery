// HTTP helpers shared by the API handlers.

import type { Role, Session } from './security';

export class HttpError extends Error {
  status: number;
  code?: string;
  extra?: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, extra?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers });
}

const DEFAULT_MAX_BODY = 1_500_000; // stays below D1's 2 MB row limit (admin image uploads are data URLs)

export async function readJson<T = any>(request: Request, maxBytes = DEFAULT_MAX_BODY): Promise<T> {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > maxBytes) throw new HttpError(413, "So'rov hajmi juda katta");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "So'rov hajmi juda katta");
  if (!text) return {} as T;
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object') throw new Error('not an object');
    return parsed as T;
  } catch {
    throw new HttpError(400, "Noto'g'ri JSON");
  }
}

export function requireSession(session: Session | null): Session {
  if (!session) throw new HttpError(401, "Avtorizatsiyadan o'tilmagan");
  return session;
}

export function requireRole(session: Session | null, roles: Role[]): Session {
  const s = requireSession(session);
  if (!roles.includes(s.role)) throw new HttpError(403, "Bu amal uchun ruxsat yo'q");
  return s;
}

export const STAFF_ROLES: Role[] = ['admin', 'restaurant', 'courier'];

export function num(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** 42000 -> "42 000" (one thousands format for every bot message). */
export function formatSum(value: unknown): string {
  const n = Math.round(Number(value) || 0);
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
