import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { MethodNotAllowedError } from '../../shared/domain/errors.js';
import { errorResponseSchema } from '../../shared/http/error.schema.js';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
import { OPENAPI_SECURITY_SCHEME } from '../../shared/http/openapi.js';
import {
  movementFoodIdParamsSchema,
  registerMovementBodySchema,
  registerMovementResponseSchema,
} from './movement.schema.js';
import type { MovementService } from './movement.service.js';

export interface MovementControllerDeps {
  movementService: MovementService;
}

export async function movementRoutes(
  app: FastifyInstance,
  deps: MovementControllerDeps,
): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { movementService } = deps;

  typedApp.post(
    '/api/foods/:id/movements',
    {
      preHandler: [requireAuth],
      schema: {
        tags: ['Movimentações'],
        summary: 'Registrar baixa de alimento',
        description:
          'Registra uma baixa por CONSUMO ou DESCARTE (US14). Decrementa o saldo e grava a movimentação imutável com snapshots de nome e categoria na mesma transação (RN09, RN20, RN21, RNF05).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        params: movementFoodIdParamsSchema,
        body: registerMovementBodySchema,
        response: {
          201: registerMovementResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await movementService.registerMovement(
        request.user.contaId,
        request.params.id,
        request.body,
      );
      return reply.status(201).send(result);
    },
  );

  // RN20 / AGENTS.md §3.4: Histórico de movimentações é estritamente imutável (405 em PUT/PATCH/DELETE)
  for (const method of ['PUT', 'PATCH', 'DELETE'] as const) {
    typedApp.route({
      method,
      url: '/api/movements/:id',
      preHandler: [requireAuth],
      schema: {
        tags: ['Movimentações'],
        summary: 'Método não permitido no histórico',
        description:
          'O histórico de movimentações é estritamente imutável e somente leitura (RN20, US15): PUT, PATCH e DELETE retornam HTTP 405.',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        response: {
          401: errorResponseSchema,
          405: errorResponseSchema,
        },
      },
      handler: async () => {
        throw new MethodNotAllowedError();
      },
    });
  }
}
