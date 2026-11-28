import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
import {
  createFoodBodySchema,
  createFoodResponseSchema,
  listCategoriesResponseSchema,
} from './food.schema.js';
import type { FoodService } from './food.service.js';

export interface FoodControllerDeps {
  foodService: FoodService;
}

export async function foodRoutes(app: FastifyInstance, deps: FoodControllerDeps): Promise<void> {
  const typedApp = app.withTypeProvider<ZodTypeProvider>();
  const { foodService } = deps;

  typedApp.get(
    '/api/categories',
    {
      preHandler: [requireAuth],
      schema: {
        response: {
          200: listCategoriesResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const result = await foodService.listCategories();
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    '/api/foods',
    {
      preHandler: [requireAuth],
      schema: {
        body: createFoodBodySchema,
        response: {
          201: createFoodResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.createFood(request.user.contaId, request.body);
      return reply.status(201).send(result);
    },
  );
}
