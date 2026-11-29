import { prisma } from '../../shared/database/prisma.js';
import { formatUtcMsToPureDate } from '../../shared/date/server-date.js';
import type { FoodRecord } from '../estoque/food.repository.js';
import type { MotivoDescarte, TipoMovimentacao } from './movement.schema.js';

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
  novaQuantidadeAlimento: number;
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

function toPureDate(date: Date): string {
  return formatUtcMsToPureDate(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export class PrismaMovementRepository implements IMovementRepository {
  /**
   * Executa atomicamente dentro de `prisma.$transaction` (RNF05, RN17, RN20, RN21):
   * 1. Decrementa `alimento.quantidade` filtrando estritamente por `id` e `contaId`;
   * 2. Insere o registro imutável em `Movimentacao` contendo `nomeSnapshot` e `categoriaSnapshot`.
   */
  public async registerMovementAtomically(
    params: RegisterMovementAtomicParams,
  ): Promise<RegisterMovementAtomicResult> {
    return prisma.$transaction(async (tx) => {
      const updatedAlimento = await tx.alimento.update({
        where: {
          id: params.alimentoId,
          contaId: params.contaId,
        },
        data: {
          quantidade: params.novaQuantidadeAlimento,
        },
        include: {
          categoria: true,
        },
      });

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
        updatedFood: {
          id: updatedAlimento.id,
          contaId: updatedAlimento.contaId,
          categoriaId: updatedAlimento.categoriaId,
          nome: updatedAlimento.nome,
          quantidade: updatedAlimento.quantidade,
          estado: updatedAlimento.estado,
          validadeOriginal: toPureDate(updatedAlimento.validadeOriginal),
          dataAbertura: updatedAlimento.dataAbertura
            ? toPureDate(updatedAlimento.dataAbertura)
            : null,
          prazoAberturaDias: updatedAlimento.prazoAberturaDias,
          dataLimiteEfetiva: toPureDate(updatedAlimento.dataLimiteEfetiva),
          possuiMovimentacoes: true,
          criadoEm: updatedAlimento.criadoEm,
          atualizadoEm: updatedAlimento.atualizadoEm,
          categoria: {
            id: updatedAlimento.categoria.id,
            nome: updatedAlimento.categoria.nome,
            prazoPadraoDias: updatedAlimento.categoria.prazoPadraoDias,
          },
        },
      };
    });
  }
}
