import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import {
  BusinessRuleError,
  ConflictError,
  MethodNotAllowedError,
  ResourceNotFoundError,
  UnauthorizedError,
  ValidationDomainError,
} from '../shared/domain/errors.js';
import { globalErrorHandler } from '../shared/http/error-handler.js';

interface ReplyMock {
  statusCode: number;
  payload: unknown;
  status(code: number): ReplyMock;
  send(body: unknown): ReplyMock;
}

interface RequestMock {
  log: { error: ReturnType<typeof vi.fn> };
}

function buildReplyMock(): ReplyMock {
  const reply: ReplyMock = {
    statusCode: 0,
    payload: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(body: unknown) {
      this.payload = body;
      return this;
    },
  };
  return reply;
}

function buildRequestMock(): RequestMock {
  return { log: { error: vi.fn() } };
}

function runHandler(error: Error, request: RequestMock, reply: ReplyMock): void {
  globalErrorHandler(error, request as unknown as FastifyRequest, reply as unknown as FastifyReply);
}

describe('globalErrorHandler — mapeamento centralizado de DomainError (RN, RNF)', () => {
  it.each([
    [new ValidationDomainError('Dado inválido.', 'CODE'), 400],
    [new UnauthorizedError('Não autenticado.', 'CODE'), 401],
    [new ResourceNotFoundError('Recurso ausente.', 'CODE'), 404],
    [new MethodNotAllowedError('Método não permitido.', 'CODE'), 405],
    [new ConflictError('Conflito.', 'CODE'), 409],
    [new BusinessRuleError('Regra violada.', 'CODE'), 422],
  ])('deve mapear %s para o status HTTP %i', (error, expectedStatus) => {
    const request = buildRequestMock();
    const reply = buildReplyMock();

    runHandler(error, request, reply);

    expect(reply.statusCode).toBe(expectedStatus);
    expect(reply.payload).toEqual({ code: 'CODE', message: error.message });
    expect(request.log.error).not.toHaveBeenCalled();
  });

  it('deve registrar log estruturado com o erro e responder 500 no fallback de erros não tratados', () => {
    const error = new Error('Falha inesperada.');
    const request = buildRequestMock();
    const reply = buildReplyMock();

    runHandler(error, request, reply);

    expect(reply.statusCode).toBe(500);
    expect(reply.payload).toEqual({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Erro interno do servidor.',
    });
    expect(request.log.error).toHaveBeenCalledTimes(1);
    expect(request.log.error).toHaveBeenCalledWith({ err: error }, 'Erro não tratado');
  });
});
