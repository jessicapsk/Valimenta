import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './http-client.ts';
import type { ApiErrorPayload } from './http-client.ts';

function buildResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

describe('apiRequest — cliente HTTP compartilhado', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('deve usar VITE_API_URL configurada, normalizando barra final, com credentials include', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.valimenta.test/');
    const fetchMock = vi.fn(async () => buildResponse(200, { ok: true }));

    const result = await apiRequest<ApiErrorPayload & { ok?: boolean }, boolean>({
      path: '/api/ping',
      fetchImpl: fetchMock as unknown as typeof fetch,
      fallbackMessage: 'Falha inesperada.',
      map: ({ ok }) => (ok === true ? true : null),
    });

    expect(result).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('https://api.valimenta.test/api/ping', {
      method: 'GET',
      credentials: 'include',
    });
  });

  it('deve lançar erro explícito de configuração quando VITE_API_URL está ausente', async () => {
    vi.stubEnv('VITE_API_URL', '');
    const fetchMock = vi.fn();

    await expect(
      apiRequest<ApiErrorPayload, null>({
        path: '/api/ping',
        fetchImpl: fetchMock as unknown as typeof fetch,
        fallbackMessage: 'Erro padrão.',
        map: () => null,
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      code: 'MISSING_API_BASE_URL',
      message:
        'VITE_API_URL não está configurada. Defina a URL base da API no ambiente do frontend.',
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('deve lançar ApiError com mensagem e código do corpo quando a resposta não é ok', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.valimenta.test');
    const fetchMock = vi.fn(async () =>
      buildResponse(409, { message: 'Conflito.', code: 'CONFLICT' }),
    );

    await expect(
      apiRequest<ApiErrorPayload, null>({
        path: '/api/foods',
        fetchImpl: fetchMock as unknown as typeof fetch,
        fallbackMessage: 'Erro padrão.',
        fallbackCode: 'FALLBACK',
        map: () => null,
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Conflito.',
      statusCode: 409,
      code: 'CONFLICT',
    });
  });

  it('deve lançar ApiError de fallback quando a resposta é ok mas o contrato é inválido', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.valimenta.test');
    const fetchMock = vi.fn(async () => buildResponse(200, {}));

    await expect(
      apiRequest<ApiErrorPayload, null>({
        path: '/api/foods',
        fetchImpl: fetchMock as unknown as typeof fetch,
        fallbackMessage: 'Não foi possível carregar.',
        fallbackCode: 'LOAD_ERROR',
        map: () => null,
      }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
