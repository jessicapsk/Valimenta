import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { BusinessRuleError } from '../shared/domain/errors.js';
import { HealthService } from '../shared/http/health.service.js';

function createHealthDbMock(queryRawImpl: () => Promise<unknown>): PrismaClient {
  return {
    $queryRaw: vi.fn(queryRawImpl),
  } as unknown as PrismaClient;
}

describe('Healthcheck & Foundation (Issue #22)', () => {
  it('GET /api/health deve retornar HTTP 200 com status ok e serverDate no formato YYYY-MM-DD após consultar o banco (RN16)', async () => {
    const db = createHealthDbMock(async () => 1);
    const app = await buildApp({
      healthService: new HealthService(db),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ status: string; serverDate: string }>();
    expect(body.status).toBe('ok');
    expect(body.serverDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);

    await app.close();
  });

  it('GET /api/health deve retornar HTTP 503 quando a consulta ao banco falhar', async () => {
    const db = createHealthDbMock(async () => {
      throw new Error('db unavailable');
    });
    const app = await buildApp({
      healthService: new HealthService(db),
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/health',
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({
      code: 'DATABASE_UNAVAILABLE',
      message: 'Não foi possível conectar ao banco de dados.',
    });
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);

    await app.close();
  });

  it('Global Error Handler deve traduzir DomainError para o status HTTP correspondente sem try/catch no controller', async () => {
    const app = await buildApp({
      healthService: new HealthService(createHealthDbMock(async () => 1)),
    });
    app.get('/api/test-domain-error', async () => {
      throw new BusinessRuleError('Violação simulada de regra de domínio.', 'TEST_RULE');
    });

    const response = await app.inject({
      method: 'GET',
      url: '/api/test-domain-error',
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({
      code: 'TEST_RULE',
      message: 'Violação simulada de regra de domínio.',
    });

    await app.close();
  });

  it('parseEnv deve falhar rapidamente se variáveis obrigatórias estiverem ausentes fora de test', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: '',
        JWT_SECRET: 'curta',
      }),
    ).toThrow(/Falha na validação das variáveis de ambiente/);
  });

  it('buildOpenApiDocument deve refletir API_BASE_URL configurado no ambiente', async () => {
    const { buildOpenApiDocument } = await import('../shared/http/openapi.js');
    const doc = buildOpenApiDocument(
      parseEnv({
        NODE_ENV: 'test',
        DATABASE_URL:
          'postgresql://valimenta:valimenta_test_pass@localhost:5432/valimenta_test_db?schema=public',
        JWT_SECRET: 'valimenta-test-jwt-secret-min-32-chars',
        API_BASE_URL: 'https://api.valimenta.example',
      }),
    );

    expect(doc.servers?.[0]?.url).toBe('https://api.valimenta.example');
  });
});
