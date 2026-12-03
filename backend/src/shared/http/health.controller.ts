import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { errorResponseSchema } from './error.schema.js';
import { HealthService } from './health.service.js';

const healthResponseSchema = z.object({
  status: z.literal('ok'),
  serverDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export interface HealthRoutesDependencies {
  healthService?: HealthService;
}

export async function healthRoutes(app: FastifyInstance, deps: HealthRoutesDependencies = {}) {
  const healthService = deps.healthService ?? new HealthService();
  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  typedApp.get(
    '/api/health',
    {
      schema: {
        tags: ['Saúde'],
        summary: 'Verificar status do serviço',
        description:
          'Retorna o status do serviço e a data de referência oficial do servidor (RN16), validando conectividade com o banco. Endpoint público.',
        response: {
          200: healthResponseSchema,
          503: errorResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const result = await healthService.getHealthStatus();
      return reply.status(200).send(result);
    },
  );
}
