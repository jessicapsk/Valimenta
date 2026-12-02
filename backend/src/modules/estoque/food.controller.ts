import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { errorResponseSchema } from '../../shared/http/error.schema.js';
import { requireAuth } from '../../shared/http/middlewares/require-auth.js';
import { OPENAPI_SECURITY_SCHEME } from '../../shared/http/openapi.js';
import {
  correctOpeningDateBodySchema,
  correctOpeningDateResponseSchema,
  createFoodBodySchema,
  createFoodResponseSchema,
  foodIdParamsSchema,
  listCategoriesResponseSchema,
  listFoodsQuerySchema,
  listFoodsResponseSchema,
  openFoodBodySchema,
  openFoodResponseSchema,
  updateFoodBodySchema,
  updateFoodResponseSchema,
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
        tags: ['Categorias'],
        summary: 'Listar categorias',
        description:
          'Retorna o catálogo de categorias de alimentos com o prazo padrão pós-abertura e a data oficial do servidor (US09).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        response: {
          200: listCategoriesResponseSchema,
          401: errorResponseSchema,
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
        tags: ['Alimentos'],
        summary: 'Listar alimentos ativos',
        description:
          'Lista os alimentos ativos (quantidade >= 1) da conta autenticada, com filtros cumulativos por estado, categoria e busca textual parcial. Ordena pela menor data limite efetiva e classifica a situação de validade no servidor (RN04, RN06, RN11–RN13, RN16, RN17).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        querystring: listFoodsQuerySchema,
        response: {
          200: listFoodsResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.listActiveFoods(request.user.contaId, request.query);
      return reply.status(200).send(result);
    },
  );

  typedApp.post(
    '/api/foods',
    {
      preHandler: [requireAuth],
      schema: {
        tags: ['Alimentos'],
        summary: 'Cadastrar alimento',
        description:
          'Cadastra um lote de alimento (US05). Pode mesclar com lote ativo equivalente; exige confirmação explícita quando a data limite efetiva já está vencida (RN10, RN15, RN21).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        body: createFoodBodySchema,
        response: {
          201: createFoodResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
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
        tags: ['Alimentos'],
        summary: 'Abrir lote de alimento',
        description:
          'Registra a abertura total ou parcial de um lote fechado (US06). Em abertura parcial, divide o lote atomicamente. Bloqueia lote já aberto e data de abertura futura (RN02, RN05, RN08, RN10).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        params: foodIdParamsSchema,
        body: openFoodBodySchema,
        response: {
          200: openFoodResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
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

  typedApp.put(
    '/api/foods/:id',
    {
      preHandler: [requireAuth],
      schema: {
        tags: ['Alimentos'],
        summary: 'Editar alimento',
        description:
          'Edita um lote de alimento (US08). Proíbe reverter ABERTO para FECHADO e alterar quantidade quando existem movimentações; não altera snapshots passados (RN05, RN15, RN21).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        params: foodIdParamsSchema,
        body: updateFoodBodySchema,
        response: {
          200: updateFoodResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.updateFood(
        request.user.contaId,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(result);
    },
  );

  typedApp.patch(
    '/api/foods/:id/opening-date',
    {
      preHandler: [requireAuth],
      schema: {
        tags: ['Alimentos'],
        summary: 'Corrigir data de abertura',
        description:
          'Corrige a data de abertura de um alimento já aberto e recalcula a data limite efetiva (US07). Rejeita alimento fechado e data futura (RN02, RN10).',
        security: [{ [OPENAPI_SECURITY_SCHEME]: [] }],
        params: foodIdParamsSchema,
        body: correctOpeningDateBodySchema,
        response: {
          200: correctOpeningDateResponseSchema,
          400: errorResponseSchema,
          401: errorResponseSchema,
          404: errorResponseSchema,
          422: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await foodService.correctOpeningDate(
        request.user.contaId,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(result);
    },
  );
}
