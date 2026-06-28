import Constants from 'expo-constants';
import { Platform } from 'react-native';

declare const process: { env: Record<string, string | undefined> };
declare const __DEV__: boolean;

const PRODUCTION_API_BASE_URL = 'http://20.61.122.250';

type ExpoConstantsWithHost = typeof Constants & {
  manifest?: { debuggerHost?: string };
  manifest2?: { extra?: { expoClient?: { hostUri?: string } } };
};

function getEnvApiUrl() {
  return process.env.EXPO_PUBLIC_API_URL;
}

function getExpoDevHost() {
  const constants = Constants as ExpoConstantsWithHost;
  const hostUri =
    constants.expoConfig?.hostUri ??
    constants.manifest2?.extra?.expoClient?.hostUri ??
    constants.manifest?.debuggerHost;

  if (!hostUri) return undefined;
  return hostUri.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
}

function getDefaultApiUrl() {
  if (!__DEV__) return PRODUCTION_API_BASE_URL;

  const expoHost = getExpoDevHost();
  if (expoHost) return `http://${expoHost}:8000`;
  if (Platform.OS === 'android') return 'http://10.0.2.2:8000';
  return 'http://localhost:8000';
}

export const API_BASE_URL = getEnvApiUrl() || getDefaultApiUrl();
const REQUEST_TIMEOUT_MS = 20000;

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string,
): Promise<T> {
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const upstreamSignal = options.signal;
  if (upstreamSignal?.aborted) {
    controller.abort();
  } else {
    upstreamSignal?.addEventListener("abort", () => controller.abort(), {
      once: true,
    });
  }
  const hasFormDataBody =
    typeof FormData !== 'undefined' && options.body instanceof FormData;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(hasFormDataBody ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers ?? {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
  } catch {
    throw new Error(`Could not reach API at ${API_BASE_URL}. Check Docker and network access.`);
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : 'Request failed.';
    throw new ApiError(detail, response.status, data);
  }

  return data as T;
}
