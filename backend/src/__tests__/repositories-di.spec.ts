import type { PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { PrismaMovementRepository } from '../modules/baixas/movement.repository.js';
import { PrismaFoodRepository } from '../modules/estoque/food.repository.js';

describe('Injeção de dependência de PrismaClient nos repositories (DRY)', () => {
  it('PrismaFoodRepository deve usar o client injetado em vez do singleton', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const db = {
      categoria: { findMany },
    } as unknown as PrismaClient;

    const repository = new PrismaFoodRepository(db);
    const result = await repository.listCategories();

    expect(result).toEqual([]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('PrismaMovementRepository deve usar o client injetado e mapear possuiMovimentacoes via mapper compartilhado', async () => {
    const now = new Date('2026-10-08T00:00:00.000Z');

    const alimentoRow = {
      id: '11111111-1111-4111-8111-111111111111',
      contaId: '22222222-2222-4222-8222-222222222222',
      categoriaId: '33333333-3333-4333-8333-333333333333',
      nome: 'Leite Integral',
      quantidade: 1,
      estado: 'ABERTO' as const,
      validadeOriginal: now,
      dataAbertura: now,
      prazoAberturaDias: 3,
      dataLimiteEfetiva: now,
      criadoEm: now,
      atualizadoEm: now,
      categoria: {
        id: '33333333-3333-4333-8333-333333333333',
        nome: 'Laticínios',
        prazoPadraoDias: 3,
      },
      _count: { movimentacoes: 1 },
    };

    const movementRow = {
      id: '44444444-4444-4444-8444-444444444444',
      contaId: alimentoRow.contaId,
      alimentoId: alimentoRow.id,
      tipo: 'CONSUMO' as const,
      quantidade: 2,
      dataHora: now,
      motivoDescarte: null,
      descricaoOutro: null,
      nomeSnapshot: alimentoRow.nome,
      categoriaSnapshot: alimentoRow.categoria.nome,
    };

    const tx = {
      alimento: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findFirst: vi.fn().mockResolvedValue(alimentoRow),
      },
      movimentacao: {
        create: vi.fn().mockResolvedValue(movementRow),
      },
    };
    type Tx = typeof tx;

    const transaction = vi.fn(async (callback: (client: Tx) => Promise<unknown>) => callback(tx));
    const db = { $transaction: transaction } as unknown as PrismaClient;

    const repository = new PrismaMovementRepository(db);
    const result = await repository.registerMovementAtomically({
      contaId: alimentoRow.contaId,
      alimentoId: alimentoRow.id,
      tipo: 'CONSUMO',
      quantidadeBaixa: 2,
      motivoDescarte: null,
      descricaoOutro: null,
      nomeSnapshot: alimentoRow.nome,
      categoriaSnapshot: alimentoRow.categoria.nome,
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(tx.alimento.updateMany).toHaveBeenCalledWith({
      where: {
        id: alimentoRow.id,
        contaId: alimentoRow.contaId,
        quantidade: { gte: 2 },
      },
      data: { quantidade: { decrement: 2 } },
    });
    expect(result.movement.id).toBe(movementRow.id);
    expect(result.updatedFood.quantidade).toBe(1);
    expect(result.updatedFood.possuiMovimentacoes).toBe(true);
  });
});
