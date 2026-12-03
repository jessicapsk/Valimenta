import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaFoodRepository } from '../modules/estoque/food.repository.js';

const { findManyMock } = vi.hoisted(() => ({ findManyMock: vi.fn() }));

vi.mock('../shared/database/prisma.js', () => ({
  prisma: {
    alimento: {
      findMany: findManyMock,
    },
  },
}));

const CONTA_ID = '11111111-1111-4111-8111-111111111111';
const CATEGORIA_ID = '22222222-2222-4222-8222-222222222222';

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

describe('PrismaFoodRepository.listActiveByConta — filtros cumulativos (Issues #40 e #42)', () => {
  const repository = new PrismaFoodRepository();

  beforeEach(() => {
    findManyMock.mockReset();
    findManyMock.mockResolvedValue([]);
  });

  it('deve incluir AND estado = ABERTO na query mantendo contaId, saldo ativo e ordenação', async () => {
    await repository.listActiveByConta(CONTA_ID, { estado: 'ABERTO' });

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
    await repository.listActiveByConta(CONTA_ID, { estado: 'FECHADO' });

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

  it('deve incluir AND nome contains case-insensitive sem interpolação SQL (RN06)', async () => {
    await repository.listActiveByConta(CONTA_ID, { search: 'lei' });

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        nome: { contains: 'lei', mode: 'insensitive' },
      },
      ...EXPECTED_SELECT,
    });
  });

  it('deve incluir AND categoriaId na query mantendo contaId e saldo ativo (RN13, RN17)', async () => {
    await repository.listActiveByConta(CONTA_ID, { categoriaId: CATEGORIA_ID });

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        categoriaId: CATEGORIA_ID,
      },
      ...EXPECTED_SELECT,
    });
  });

  it('deve combinar busca textual, estado e categoria em AND lógico com isolamento por conta (RN06, RN13, RN17)', async () => {
    await repository.listActiveByConta(CONTA_ID, {
      estado: 'ABERTO',
      categoriaId: CATEGORIA_ID,
      search: 'LEITE',
    });

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        estado: 'ABERTO',
        categoriaId: CATEGORIA_ID,
        nome: { contains: 'LEITE', mode: 'insensitive' },
      },
      ...EXPECTED_SELECT,
    });
  });

  it('não deve incluir predicado de nome quando a busca é omitida', async () => {
    await repository.listActiveByConta(CONTA_ID, {
      estado: 'ABERTO',
      search: undefined,
    });

    expect(findManyMock).toHaveBeenCalledWith({
      where: {
        contaId: CONTA_ID,
        quantidade: { gte: 1 },
        estado: 'ABERTO',
      },
      ...EXPECTED_SELECT,
    });
  });
});
