import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { parseEnv, type EnvConfig } from './config/env.js';
import {
  PrismaAccountRepository,
  type IAccountRepository,
} from './modules/auth/account.repository.js';
import { authRoutes } from './modules/auth/auth.controller.js';
import { AuthService } from './modules/auth/auth.service.js';
import { SESSION_COOKIE_NAME, SessionManager } from './modules/auth/session.manager.js';
import { movementRoutes } from './modules/baixas/movement.controller.js';
import {
  PrismaMovementRepository,
  type IMovementRepository,
} from './modules/baixas/movement.repository.js';
import { MovementService } from './modules/baixas/movement.service.js';
import { validadeCalculatorEngine } from './modules/estoque/domain/validade-calculator.engine.js';
import { foodRoutes } from './modules/estoque/food.controller.js';
import { PrismaFoodRepository, type IFoodRepository } from './modules/estoque/food.repository.js';
import { FoodService } from './modules/estoque/food.service.js';
import { globalErrorHandler } from './shared/http/error-handler.js';
import { healthRoutes } from './shared/http/health.controller.js';
import { HealthService } from './shared/http/health.service.js';
import { buildOpenApiDocument } from './shared/http/openapi.js';

export interface BuildAppOptions {
  env?: Partial<EnvConfig>;
  accountRepository?: IAccountRepository;
  foodRepository?: IFoodRepository;
  movementRepository?: IMovementRepository;
  healthService?: HealthService;
  serverDateProvider?: () => string;
}

export async function buildApp(
  options?: Partial<EnvConfig> | BuildAppOptions,
): Promise<FastifyInstance> {
  const isOptionsObject =
    options !== undefined &&
    ('env' in options ||
      'accountRepository' in options ||
      'foodRepository' in options ||
      'movementRepository' in options ||
      'healthService' in options ||
      'serverDateProvider' in options);
  const customEnv = isOptionsObject ? options.env : options;
  const env = { ...parseEnv(), ...customEnv };

  const app = Fastify({
    logger: env.NODE_ENV !== 'test',
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(globalErrorHandler);

  await app.register(swagger, {
    openapi: buildOpenApiDocument(env),
    transform: jsonSchemaTransform,
  });

  await app.register(cors, {
    origin: env.FRONTEND_ORIGIN,
    credentials: true,
  });

  await app.register(cookie);
  await app.register(jwt, {
    secret: env.JWT_SECRET,
    cookie: {
      cookieName: SESSION_COOKIE_NAME,
      signed: false,
    },
  });

  const accountRepository =
    (isOptionsObject ? options.accountRepository : undefined) ?? new PrismaAccountRepository();
  const authService = new AuthService(accountRepository);
  const sessionManager = new SessionManager({
    isProduction: env.NODE_ENV === 'production',
  });

  const foodRepository =
    (isOptionsObject ? options.foodRepository : undefined) ?? new PrismaFoodRepository();
  const movementRepository =
    (isOptionsObject ? options.movementRepository : undefined) ?? new PrismaMovementRepository();
  const serverDateProvider = isOptionsObject ? options.serverDateProvider : undefined;

  const foodService = new FoodService(foodRepository, validadeCalculatorEngine, serverDateProvider);
  const movementService = new MovementService(
    foodRepository,
    movementRepository,
    validadeCalculatorEngine,
    serverDateProvider,
  );

  await app.register(healthRoutes, {
    healthService: isOptionsObject ? options.healthService : undefined,
  });
  await app.register(authRoutes, { authService, sessionManager });
  await app.register(foodRoutes, { foodService });
  await app.register(movementRoutes, { movementService });

  if (env.NODE_ENV !== 'test') {
    await app.register(swaggerUi, {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
      },
      staticCSP: true,
    });
  }

  return app;
}
