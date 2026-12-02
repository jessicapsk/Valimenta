import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../shared/http/error.schema.js';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
import { OPENAPI_SECURITY_SCHEME } from '../../shared/http/openapi.js';
import {
  authAccountResponseSchema,
  loginBodySchema,
  logoutResponseSchema,
  registerBodySchema,
} from './auth.schema.js';
import type { AuthService } from './auth.service.js';
import type { SessionManager } from './session.manager.js';

export interface AuthRoutesDependencies {
  authService: AuthService;
  sessionManager: SessionManager;
}

export async function authRoutes(app: FastifyInstance, deps: AuthRoutesDependencies) {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.post(
    '/api/auth/register',
    {
      schema: {
        tags: ['Autenticação'],
        summary: 'Criar conta',
        description:
          'Cadastra uma nova conta (US01). Valida e normaliza o e-mail, exige senha com no mínimo 8 caracteres, persiste apenas o hash bcrypt e já emite o Cookie de sessão.',
        body: registerBodySchema,
        response: {
          201: authAccountResponseSchema,
          400: errorResponseSchema,
          409: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const conta = await deps.authService.register(request.body);
      await deps.sessionManager.issueSessionCookie(reply, {
        contaId: conta.id,
        email: conta.email,
      });
      return reply.status(201).send({ conta });
    },
  );

  typedApp.post(
    '/api/auth/login',
    {
      schema: {
        tags: ['Autenticação'],
        summary: 'Fazer login',
        description:
          'Autentica e-mail e senha (US02). Em sucesso, emite o JWT no Cookie HttpOnly. Credenciais inválidas retornam mensagem neutra (HTTP 401).',
        body: loginBodySchema,
        response: {
          200: authAccountResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const conta = await deps.authService.login(request.body);
      await deps.sessionManager.issueSessionCookie(reply, {
        contaId: conta.id,
        email: conta.email,
      });
      return reply.status(200).send({ conta });
    },
  );

  typedApp.get(
    '/api/auth/me',
    {
      preHandler: [requireAuth],
      schema: {
        tags: ['Autenticação'],
        summary: 'Consultar conta autenticada',
        description:
          'Retorna os dados públicos da conta da sessão ativa (US03). Requer Cookie de sessão válido.',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        response: {
          200: authAccountResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const conta = await deps.authService.getProfile(request.user.contaId);
      return reply.status(200).send({ conta });
    },
  );

  typedApp.post(
    '/api/auth/logout',
    {
      schema: {
        tags: ['Autenticação'],
        summary: 'Encerrar sessão',
        description:
          'Revoga o Cookie de sessão do navegador (US04). É idempotente: pode ser chamado mesmo sem sessão ativa.',
        response: {
          200: logoutResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      deps.sessionManager.clearSessionCookie(reply);
      return reply.status(200).send({ message: 'Sessão encerrada com sucesso.' });
    },
  );
}
