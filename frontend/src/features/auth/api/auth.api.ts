import { apiRequest } from '../../../shared/api/http-client.ts';
import type { ApiErrorPayload } from '../../../shared/api/http-client.ts';

export { ApiError } from '../../../shared/api/http-client.ts';

export interface PublicAccountDTO {
  id: string;
  email: string;
}

export interface AuthAccountResponse {
  conta: PublicAccountDTO;
}

export interface RegisterAccountInput {
  email: string;
  senha: string;
}

export interface LoginAccountInput {
  email: string;
  senha: string;
}

interface AccountPayload extends ApiErrorPayload {
  conta?: PublicAccountDTO;
}

interface LogoutPayload extends ApiErrorPayload {
  message?: string;
}

export function registerAccount(
  input: RegisterAccountInput,
  fetchImpl: typeof fetch = fetch,
): Promise<AuthAccountResponse> {
  return apiRequest<AccountPayload, AuthAccountResponse>({
    path: '/api/auth/register',
    method: 'POST',
    body: input,
    fetchImpl,
    fallbackMessage: 'Não foi possível concluir o cadastro.',
    map: ({ conta }) => (conta ? { conta } : null),
  });
}

export function loginAccount(
  input: LoginAccountInput,
  fetchImpl: typeof fetch = fetch,
): Promise<AuthAccountResponse> {
  return apiRequest<AccountPayload, AuthAccountResponse>({
    path: '/api/auth/login',
    method: 'POST',
    body: input,
    fetchImpl,
    fallbackMessage: 'E-mail ou senha incorretos.',
    fallbackCode: 'INVALID_CREDENTIALS',
    map: ({ conta }) => (conta ? { conta } : null),
  });
}

export function fetchCurrentAccount(fetchImpl: typeof fetch = fetch): Promise<AuthAccountResponse> {
  return apiRequest<AccountPayload, AuthAccountResponse>({
    path: '/api/auth/me',
    fetchImpl,
    fallbackMessage: 'Não autenticado.',
    fallbackCode: 'UNAUTHORIZED',
    map: ({ conta }) => (conta ? { conta } : null),
  });
}

export function logoutAccount(fetchImpl: typeof fetch = fetch): Promise<{ message: string }> {
  return apiRequest<LogoutPayload, { message: string }>({
    path: '/api/auth/logout',
    method: 'POST',
    fetchImpl,
    fallbackMessage: 'Não foi possível encerrar a sessão.',
    fallbackCode: 'LOGOUT_ERROR',
    map: ({ message }) => ({ message: message ?? 'Sessão encerrada com sucesso.' }),
  });
}
