import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../../shared/database/prisma.js';
import { ConflictError } from '../../shared/domain/errors.js';
import { mapPrismaAlimentoToFoodRecord } from '../estoque/food.mapper.js';
import type { FoodRecord } from '../estoque/food.repository.js';
import type { MotivoDescarte, TipoMovimentacao } from './domain/movement.types.js';

export interface MovementRecord {
  id: string;
  contaId: string;
  alimentoId: string | null;
  tipo: TipoMovimentacao;
  quantidade: number;
  dataHora: Date;
  motivoDescarte: MotivoDescarte | null;
  descricaoOutro: string | null;
  nomeSnapshot: string;
  categoriaSnapshot: string;
}

export interface RegisterMovementAtomicParams {
  contaId: string;
  alimentoId: string;
  tipo: TipoMovimentacao;
  quantidadeBaixa: number;
  motivoDescarte: MotivoDescarte | null;
  descricaoOutro: string | null;
  nomeSnapshot: string;
  categoriaSnapshot: string;
}

export interface RegisterMovementAtomicResult {
  movement: MovementRecord;
  updatedFood: FoodRecord;
}

export interface IMovementRepository {
  registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult>;
}

export class PrismaMovementRepository implements IMovementRepository {
  private readonly db: PrismaClient;

  constructor(db: PrismaClient = defaultPrisma) {
    this.db = db;
  }

  /**
   * Executa atomicamente dentro de `this.db.$transaction` (RNF05, RN17, RN20, RN21):
   * 1. Decrementa condicionalmente `alimento.quantidade` via `updateMany` com guarda de
   *    saldo (`quantidade >= quantidadeBaixa`), evitando cálculo de saldo absoluto fora da
   *    transação e bloqueando baixas concorrentes que deixariam o saldo negativo;
   * 2. Insere o registro imutável em `Movimentacao` contendo `nomeSnapshot` e `categoriaSnapshot`;
   * 3. Relê o alimento atualizado com `_count` para mapear `possuiMovimentacoes` de forma
   *    consistente com o `mapPrismaAlimentoToFoodRecord` compartilhado.
   */
  public async registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult> {
    return this.db.$transaction(async (tx) => {
      const decrementResult = await tx.alimento.updateMany({
        where: {
          id: params.alimentoId,
          contaId: params.contaId,
          quantidade: { gte: params.quantidadeBaixa },
        },
        data: {
          quantidade: { decrement: params.quantidadeBaixa },
        },
      });

      if (decrementResult.count === 0) {
        throw new ConflictError('Saldo insuficiente para registrar a baixa.', 'INSUFFICIENT_STOCK');
      }

      const createdMovement = await tx.movimentacao.create({
        data: {
          contaId: params.contaId,
          alimentoId: params.alimentoId,
          tipo: params.tipo,
          quantidade: params.quantidadeBaixa,
          motivoDescarte: params.motivoDescarte,
          descricaoOutro: params.descricaoOutro,
          nomeSnapshot: params.nomeSnapshot,
          categoriaSnapshot: params.categoriaSnapshot,
        },
      });

      const updatedAlimento = await tx.alimento.findFirst({
        where: {
          id: params.alimentoId,
          contaId: params.contaId,
        },
        include: {
          categoria: true,
          _count: {
            select: {
              movimentacoes: true,
            },
          },
        },
      });

      if (!updatedAlimento) {
        throw new ConflictError('Saldo insuficiente para registrar a baixa.', 'INSUFFICIENT_STOCK');
      }

      return {
        movement: {
          id: createdMovement.id,
          contaId: createdMovement.contaId,
          alimentoId: createdMovement.alimentoId,
          tipo: createdMovement.tipo,
          quantidade: createdMovement.quantidade,
          dataHora: createdMovement.dataHora,
          motivoDescarte: createdMovement.motivoDescarte,
          descricaoOutro: createdMovement.descricaoOutro,
          nomeSnapshot: createdMovement.nomeSnapshot,
          categoriaSnapshot: createdMovement.categoriaSnapshot,
        },
        updatedFood: mapPrismaAlimentoToFoodRecord(updatedAlimento),
      };
    });
  }
}
