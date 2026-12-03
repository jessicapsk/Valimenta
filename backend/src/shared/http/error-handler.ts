import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import {
  BusinessRuleError,
  ConflictError,
  DomainError,
  MethodNotAllowedError,
  ResourceNotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationDomainError,
} from '../domain/errors.js';

function resolveDomainStatusCode(error: DomainError): number | null {
  if (error instanceof ValidationDomainError) {
    return 400;
  }
  if (error instanceof UnauthorizedError) {
    return 401;
  }
  if (error instanceof ResourceNotFoundError) {
    return 404;
  }
  if (error instanceof MethodNotAllowedError) {
    return 405;
  }
  if (error instanceof ConflictError) {
    return 409;
  }
  if (error instanceof BusinessRuleError) {
    return 422;
  }
  if (error instanceof ServiceUnavailableError) {
    return 503;
  }
  return null;
}

export function globalErrorHandler(
  error: FastifyError | Error,
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (error instanceof DomainError) {
    const statusCode = resolveDomainStatusCode(error);
    if (statusCode !== null) {
      return reply.status(statusCode).send({
        code: error.code,
        message: error.message,
      });
    }
  }

  if (hasZodFastifySchemaValidationErrors(error)) {
    const firstIssue = error.validation[0];
    return reply.status(400).send({
      code: 'VALIDATION_ERROR',
      message: firstIssue?.message ?? 'Dados de entrada inválidos.',
      issues: error.validation,
    });
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    return reply.status(400).send({
      code: 'VALIDATION_ERROR',
      message: firstIssue?.message ?? 'Dados de entrada inválidos.',
      issues: error.issues,
    });
  }

  request.log.error({ err: error }, 'Erro não tratado');

  return reply.status(500).send({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Erro interno do servidor.',
  });
}
