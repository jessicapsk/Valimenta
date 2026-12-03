import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../database/prisma.js';
import { obterDataReferenciaServidor } from '../date/server-date.js';
import { ServiceUnavailableError } from '../domain/errors.js';

export interface HealthStatusDTO {
  status: 'ok';
  serverDate: string;
}

export class HealthService {
  private readonly db: PrismaClient;

  constructor(db: PrismaClient = defaultPrisma) {
    this.db = db;
  }

  public async getHealthStatus(): Promise<HealthStatusDTO> {
    try {
      await this.db.$queryRaw`SELECT 1`;
    } catch (error: unknown) {
      if (error instanceof ServiceUnavailableError) {
        throw error;
      }
      throw new ServiceUnavailableError(
        'Não foi possível conectar ao banco de dados.',
        'DATABASE_UNAVAILABLE',
      );
    }

    return {
      status: 'ok',
      serverDate: obterDataReferenciaServidor(),
    };
  }
}
