import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaFoodRepository } from '../food.repository.js';

const { findManyMock } = vi.hoisted(() => ({ findManyMock: vi.fn() }));

vi.mock('../../../shared/database/prisma.js', () => ({
  prisma: {
    alimento: {
      findMany: findManyMock,
    },
  },
}));

const CONTA_ID = '11111111-1111-4111-8111-111111111111';

const EXPECTED_SELECT = {
  include: {
    categoria: true,
    _count: {
      select: {
        movimentacoes: true,
      },
    },
  },
  orderBy: [{ dataLimiteEfetiva: 'asc' }, { nome: 'asc' }],
};

describe('PrismaFoodRepository.listActiveByConta — filtro por estado (Issue #40)', () => {
  const repository = new PrismaFoodRepository();

  beforeEach(() => {
    findManyMock.mockReset();
    findManyMock.mockResolvedValue([]);
  });

  it('deve incluir AND estado = ABERTO na query mantendo contaId, saldo ativo e ordenação', async () => {
    await repository.listActiveByConta(CONTA_ID, 'ABERTO');

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        estado: 'ABERTO',
      },
      ...EXPECTED_SELECT,
    });
  });

  it('deve incluir AND estado = FECHADO na query mantendo contaId, saldo ativo e ordenação', async () => {
    await repository.listActiveByConta(CONTA_ID, 'FECHADO');

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        estado: 'FECHADO',
      },
      ...EXPECTED_SELECT,
    });
  });

  it('não deve incluir predicado de estado quando o filtro é TODOS (undefined)', async () => {
    await repository.listActiveByConta(CONTA_ID);

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
      },
      ...EXPECTED_SELECT,
    });
  });
});
