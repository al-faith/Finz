import { readAiEndpoint, type RuntimeEnv } from '../config/env.ts';
import type { SenFinancialContext, WorkerToolCall } from './sen-tools.ts';

export interface SenConversationTurn {
  sender: 'user' | 'ai';
  messageText: string;
}

export interface SenWorkerReply {
  message: string;
  toolCalls: WorkerToolCall[];
  provider: string;
  model: string;
}

export class SenWorkerError extends Error {
  readonly status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'SenWorkerError';
    this.status = status;
  }
}

function runtimeEnv(): RuntimeEnv {
  return ((import.meta as unknown as { env?: RuntimeEnv }).env ?? {});
}

export function getSenEndpoint(env: RuntimeEnv = runtimeEnv()): string | null {
  return readAiEndpoint(env);
}

export function isSenConfigured(env: RuntimeEnv = runtimeEnv()): boolean {
  return getSenEndpoint(env) !== null;
}

async function readIdToken(): Promise<string> {
  const { getFirebaseAuth } = await import('../auth/firebase.ts');
  const auth = await getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) {
    throw new SenWorkerError('Sesi akun belum aktif. Muat ulang halaman lalu coba lagi.', 401);
  }
  return user.getIdToken();
}

function isToolCall(value: unknown): value is WorkerToolCall {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.id === 'string'
    && typeof candidate.name === 'string'
    && Boolean(candidate.arguments)
    && typeof candidate.arguments === 'object'
    && !Array.isArray(candidate.arguments);
}

export async function askSenWorker(params: {
  message: string;
  imageBase64?: string;
  conversation: SenConversationTurn[];
  financialContext: SenFinancialContext;
  endpoint?: string | null;
  getToken?: () => Promise<string>;
}): Promise<SenWorkerReply> {
  const endpoint = params.endpoint ?? getSenEndpoint();
  if (!endpoint) {
    throw new SenWorkerError('Sen belum aktif. Pakai form Catat manual dulu ya.', 503);
  }

  const token = await (params.getToken ? params.getToken() : readIdToken());
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25_000);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        message: params.message,
        ...(params.imageBase64 ? { imageBase64: params.imageBase64 } : {}),
        conversation: params.conversation.slice(-10),
        financialContext: params.financialContext,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    window.clearTimeout(timer);
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new SenWorkerError('Sen terlalu lama merespons. Coba lagi atau pakai Catat manual ya.', 504);
    }
    throw new SenWorkerError(
      'Tidak bisa terhubung ke server Sen. Cek koneksi/DNS jaringanmu atau pakai Catat manual dulu.',
      0,
    );
  }
  window.clearTimeout(timer);

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const serverMessage = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error.trim()
      : 'Sen sedang tidak bisa merespons. Coba lagi sebentar atau catat manual dulu ya.';
    throw new SenWorkerError(serverMessage, response.status);
  }

  const message = typeof payload.message === 'string' && payload.message.trim()
    ? payload.message.trim()
    : 'Siap, aku sudah membaca pesanmu.';
  const rawCalls = Array.isArray(payload.toolCalls) ? payload.toolCalls : [];

  return {
    message,
    toolCalls: rawCalls.filter(isToolCall),
    provider: typeof payload.provider === 'string' ? payload.provider : 'gemini',
    model: typeof payload.model === 'string' ? payload.model : 'unknown',
  };
}
