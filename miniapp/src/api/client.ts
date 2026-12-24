import { getInitData } from '../lib/tg';
import type { Channel } from './types';

const BASE = '/api';

export class ApiError extends Error {
  status: number;
  code: string;
  channels?: Channel[];
  constructor(status: number, code: string, message: string, channels?: Channel[]) {
    super(message);
    this.status = status;
    this.code = code;
    this.channels = channels;
  }
}

type GateFn = (channels: Channel[]) => void;
type FatalFn = (code: string, message: string) => void;
let gateListener: GateFn = () => {};
let fatalListener: FatalFn = () => {};
export const onGate = (fn: GateFn) => { gateListener = fn; };
export const onFatal = (fn: FatalFn) => { fatalListener = fn; };

const FATAL = new Set(['blocked', 'unauthorized', 'invalid_signature', 'init_data_expired']);

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

interface Opts {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `tma ${getInitData()}`,
    Accept: 'application/json',
  };
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: opts.method ?? 'GET', headers, body, signal: opts.signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError(0, 'network', 'Network error');
  }

  let data: unknown = null;
  const text = await res.text().catch(() => '');
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const err = (data as { error?: { code?: string; message?: string; channels?: Channel[] } } | null)?.error;
    const code = err?.code ?? (res.status === 429 ? 'rate_limited' : 'http_error');
    const e = new ApiError(res.status, code, err?.message ?? `HTTP ${res.status}`, err?.channels);
    if (code === 'subscription_required') gateListener(err?.channels ?? []);
    else if (FATAL.has(code)) fatalListener(code, e.message);
    throw e;
  }
  return data as T;
}

export const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';
