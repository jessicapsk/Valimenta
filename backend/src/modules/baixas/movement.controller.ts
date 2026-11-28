import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { MethodNotAllowedError } from '../../shared/domain/errors.js';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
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
        params: movementFoodIdParamsSchema,
        body: registerMovementBodySchema,
        response: {
          201: registerMovementResponseSchema,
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
      handler: async () => {
        throw new MethodNotAllowedError();
      },
    });
  }
}
