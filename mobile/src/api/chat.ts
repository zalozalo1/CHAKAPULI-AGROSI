/**
 * Chat + plant-diagnosis API client.
 *
 * Session CRUD and diagnosis go over plain fetch. The streaming reply uses XHR with
 * progressive `responseText` parsing because React Native's fetch cannot read a response
 * body incrementally, and the built-in EventSource is GET-only with no auth header — XHR
 * lets us POST a body, attach the Bearer token, and read Server-Sent Events as they arrive.
 */
import { Platform } from 'react-native';
import { API_BASE_URL } from '@/config/api';
import type { DiagnosisReport, ProductCard } from '@/types';

export type AgentType = 'main_agent' | 'plant_specialist' | 'region_agent';

export interface BackendChatSession {
  id: string;
  agent_type: string;
  title?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface BackendChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  message_type: 'text' | 'image' | 'diagnosis';
  image_url?: string | null;
  diagnosis_report?: DiagnosisReport | null;
  products?: ProductCard[] | null;
  tool_calls?: Record<string, unknown>[] | null;
  created_at: string;
}

export interface DiagnoseResult {
  session_id: string;
  image_url: string;
  report: DiagnosisReport;
  products?: ProductCard[];
}

async function jsonRequest<T>(
  path: string,
  method: string,
  token: string,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(`Could not reach API at ${API_BASE_URL}.`);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : `Request failed (${res.status}).`);
  }
  return data as T;
}

export const createSession = (token: string, agentType: AgentType = 'main_agent') =>
  jsonRequest<BackendChatSession>('/chat/sessions', 'POST', token, { agent_type: agentType });

export const listSessions = (token: string) =>
  jsonRequest<BackendChatSession[]>('/chat/sessions', 'GET', token);

export const getMessages = (token: string, sessionId: string) =>
  jsonRequest<BackendChatMessage[]>(`/chat/sessions/${sessionId}/messages`, 'GET', token);

/** Uploads a plant photo for diagnosis. Returns the (new or existing) session and the report. */
export async function diagnose(
  token: string,
  imageUri: string,
  sessionId?: string,
  message?: string,
  useKindwise = false,
): Promise<DiagnoseResult> {
  const name = (imageUri.split('/').pop() || 'plant.jpg').split('?')[0];
  const ext = name.split('.').pop()?.toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const form = new FormData();
  if (Platform.OS === 'web') {
    // On web the RN {uri,name,type} shape isn't a real file — fetch the blob and append that.
    const blob = await (await fetch(imageUri)).blob();
    form.append('image', blob, name);
  } else {
    // React Native's FormData accepts this {uri,name,type} file shape on native.
    form.append('image', { uri: imageUri, name, type } as unknown as Blob);
  }
  if (sessionId) form.append('session_id', sessionId);
  if (message?.trim()) form.append('message', message.trim());
  form.append('use_kindwise', useKindwise ? 'true' : 'false');

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/chat/diagnose`, {
      method: 'POST',
      // No Content-Type: let fetch set the multipart boundary.
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new Error(`Could not reach API at ${API_BASE_URL}.`);
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new Error(typeof data?.detail === 'string' ? data.detail : `Diagnosis failed (${res.status}).`);
  }
  return data as DiagnoseResult;
}

export interface StreamStatus {
  kind: 'web_search' | 'query' | string;
  detail?: string;
}

export interface StreamHandlers {
  onStatus?: (status: StreamStatus) => void;
  onProducts?: (products: ProductCard[]) => void;
  onToken?: (text: string) => void;
  onDone?: (sessionId: string) => void;
  onError?: (detail: string) => void;
}

/**
 * Streams an assistant reply. Returns an abort function.
 * Parses SSE frames (separated by a blank line) out of the growing responseText.
 */
export function streamMessage(
  token: string,
  sessionId: string,
  message: string,
  handlers: StreamHandlers,
): () => void {
  const xhr = new XMLHttpRequest();
  xhr.open('POST', `${API_BASE_URL}/chat/sessions/${sessionId}/messages`);
  xhr.responseType = 'text';
  xhr.setRequestHeader('Content-Type', 'application/json');
  xhr.setRequestHeader('Accept', 'text/event-stream');
  xhr.setRequestHeader('Authorization', `Bearer ${token}`);

  let processed = 0;
  let finished = false;

  const dispatch = (rawEvent: string) => {
    let event = 'message';
    let data = '';
    for (const line of rawEvent.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (!data) return;

    let payload: {
      text?: string;
      session_id?: string;
      detail?: string;
      kind?: string;
      products?: ProductCard[];
    } = {};
    try {
      payload = JSON.parse(data);
    } catch {
      return;
    }

    if (event === 'status') handlers.onStatus?.(payload as StreamStatus);
    else if (event === 'products') handlers.onProducts?.(payload.products ?? []);
    else if (event === 'token') handlers.onToken?.(payload.text ?? '');
    else if (event === 'done') {
      finished = true;
      handlers.onDone?.(payload.session_id ?? sessionId);
    } else if (event === 'error') {
      finished = true;
      handlers.onError?.(payload.detail ?? 'error');
    }
  };

  const pump = () => {
    const text = xhr.responseText || '';
    let idx: number;
    while ((idx = text.indexOf('\n\n', processed)) !== -1) {
      const rawEvent = text.slice(processed, idx);
      processed = idx + 2;
      if (rawEvent.trim()) dispatch(rawEvent);
    }
  };

  xhr.onprogress = pump;
  xhr.onload = () => {
    pump();
    if (!finished) handlers.onError?.('stream_closed');
  };
  xhr.onerror = () => {
    if (!finished) handlers.onError?.('network');
  };

  xhr.send(JSON.stringify({ message }));

  return () => {
    try {
      xhr.abort();
    } catch {
      // ignore
    }
  };
}

export interface DiagnoseStreamHandlers {
  onStatus?: (status: StreamStatus) => void;
  onSession?: (sessionId: string, imageUrl?: string) => void;
  onProducts?: (products: ProductCard[]) => void;
  onToken?: (text: string) => void;
  onDone?: (result: DiagnoseResult) => void;
  onError?: (detail: string) => void;
}

/** Streams a plant diagnosis response after uploading the image as multipart form data. */
export function streamDiagnosis(
  token: string,
  imageUri: string,
  sessionId: string | undefined,
  message: string | undefined,
  useKindwise: boolean,
  handlers: DiagnoseStreamHandlers,
): () => void {
  const name = (imageUri.split('/').pop() || 'plant.jpg').split('?')[0];
  const ext = name.split('.').pop()?.toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

  const xhr = new XMLHttpRequest();
  xhr.open('POST', `${API_BASE_URL}/chat/diagnose/stream`);
  xhr.responseType = 'text';
  xhr.setRequestHeader('Accept', 'text/event-stream');
  xhr.setRequestHeader('Authorization', `Bearer ${token}`);

  let processed = 0;
  let finished = false;

  const dispatch = (rawEvent: string) => {
    let event = 'message';
    let data = '';
    for (const line of rawEvent.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (!data) return;

    let payload: {
      text?: string;
      session_id?: string;
      image_url?: string;
      detail?: string;
      kind?: string;
      report?: DiagnosisReport;
      products?: ProductCard[];
    } = {};
    try {
      payload = JSON.parse(data);
    } catch {
      return;
    }

    if (event === 'status') handlers.onStatus?.(payload as StreamStatus);
    else if (event === 'session' && payload.session_id) {
      handlers.onSession?.(payload.session_id, payload.image_url);
    } else if (event === 'products') {
      handlers.onProducts?.(payload.products ?? []);
    } else if (event === 'token') {
      handlers.onToken?.(payload.text ?? '');
    } else if (event === 'done') {
      finished = true;
      handlers.onDone?.({
        session_id: payload.session_id ?? sessionId ?? '',
        image_url: payload.image_url ?? '',
        report: payload.report!,
        products: payload.products ?? [],
      });
    } else if (event === 'error') {
      finished = true;
      handlers.onError?.(payload.detail ?? 'error');
    }
  };

  const pump = () => {
    const text = xhr.responseText || '';
    let idx: number;
    while ((idx = text.indexOf('\n\n', processed)) !== -1) {
      const rawEvent = text.slice(processed, idx);
      processed = idx + 2;
      if (rawEvent.trim()) dispatch(rawEvent);
    }
  };

  xhr.onprogress = pump;
  xhr.onload = () => {
    pump();
    if (!finished) handlers.onError?.('stream_closed');
  };
  xhr.onerror = () => {
    if (!finished) handlers.onError?.('network');
  };

  const send = async () => {
    const form = new FormData();
    if (Platform.OS === 'web') {
      const blob = await (await fetch(imageUri)).blob();
      form.append('image', blob, name);
    } else {
      form.append('image', { uri: imageUri, name, type } as unknown as Blob);
    }
    if (sessionId) form.append('session_id', sessionId);
    if (message?.trim()) form.append('message', message.trim());
    form.append('use_kindwise', useKindwise ? 'true' : 'false');
    xhr.send(form);
  };

  send().catch((err) => {
    finished = true;
    handlers.onError?.(err instanceof Error ? err.message : 'network');
  });

  return () => {
    try {
      xhr.abort();
    } catch {
      // ignore
    }
  };
}
