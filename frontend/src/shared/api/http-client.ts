export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ApiErrorPayload {
  message?: string;
  code?: string;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestConfig<TPayload extends ApiErrorPayload, TResult> {
  path: string;
  fetchImpl?: typeof fetch;
  method?: HttpMethod;
  body?: unknown;
  fallbackMessage: string;
  fallbackCode?: string;
  map: (payload: TPayload) => TResult | null;
}

function resolveApiBaseUrl(): string {
  const configuredUrl = import.meta.env.VITE_API_URL;
  if (typeof configuredUrl !== 'string' || configuredUrl.trim().length === 0) {
    throw new ApiError(
      'VITE_API_URL não está configurada. Defina a URL base da API no ambiente do frontend.',
      500,
      'MISSING_API_BASE_URL',
    );
  }

  return configuredUrl.trim().replace(/\/+$/, '');
}

function buildRequestInit(method: HttpMethod, body: unknown): RequestInit {
  const init: RequestInit = { method, credentials: 'include' };

  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }

  return init;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function apiRequest<TPayload extends ApiErrorPayload, TResult>(
  config: ApiRequestConfig<TPayload, TResult>,
): Promise<TResult> {
  const {
    path,
    fetchImpl = fetch,
    method = 'GET',
    body,
    fallbackMessage,
    fallbackCode = 'API_ERROR',
    map,
  } = config;

  const response = await fetchImpl(`${resolveApiBaseUrl()}${path}`, buildRequestInit(method, body));
  const rawPayload = await readJson(response);
  const payload = (
    typeof rawPayload === 'object' && rawPayload !== null ? rawPayload : {}
  ) as TPayload;

  if (!response.ok) {
    throw new ApiError(
      payload.message ?? fallbackMessage,
      response.status,
      payload.code ?? fallbackCode,
    );
  }

  const result = map(payload);
  if (result === null) {
    throw new ApiError(fallbackMessage, response.status, fallbackCode);
  }

  return result;
}
