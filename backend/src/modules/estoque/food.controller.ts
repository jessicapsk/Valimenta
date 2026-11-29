import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
import {
  createFoodBodySchema,
  createFoodResponseSchema,
  foodIdParamsSchema,
  listCategoriesResponseSchema,
  listFoodsQuerySchema,
  listFoodsResponseSchema,
  openFoodBodySchema,
  openFoodResponseSchema,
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

  typedApp.get(
    '/api/foods',
    {
      preHandler: [requireAuth],
      schema: {
        querystring: listFoodsQuerySchema,
        response: {
          200: listFoodsResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.listActiveFoods(request.user.contaId, request.query.estado);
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

  typedApp.post(
    '/api/foods/:id/open',
    {
      preHandler: [requireAuth],
      schema: {
        params: foodIdParamsSchema,
        body: openFoodBodySchema,
        response: {
          200: openFoodResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.openFood(
        request.user.contaId,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(result);
    },
  );
}
